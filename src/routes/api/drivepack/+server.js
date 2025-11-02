/**
 * POST /api/drivepack
 * Orchestrate complete drive generation: route → callouts → narration → audio
 * Implements FR-005, FR-006, FR-007, FR-008, FR-009, FR-010
 */

import { json } from '@sveltejs/kit';
import { GOOGLE_MAPS_API_KEY } from '$env/static/private';
import { decodePolyline, buildDistanceTable } from '$lib/geo.js';

/**
 * Generate a complete Drive Pack with route and pre-generated audio
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request, fetch }) {
	try {
		const body = await request.json();
		const { origin, destination } = body;

		// FR-003: Validate both origin and destination are provided
		if (!origin || !destination) {
			return json(
				{
					error: {
						code: 'INVALID_INPUT',
						message: 'origin and destination are required'
					}
				},
				{ status: 400 }
			);
		}

		// FR-005: Retrieve driving route from Google Directions API
		const directionsUrl = new URL('https://maps.googleapis.com/maps/api/directions/json');
		directionsUrl.searchParams.set('origin', origin);
		directionsUrl.searchParams.set('destination', destination);
		directionsUrl.searchParams.set('mode', 'driving');
		directionsUrl.searchParams.set('key', GOOGLE_MAPS_API_KEY);

		const directionsResponse = await fetch(directionsUrl.toString());
		const directionsData = await directionsResponse.json();

		// FR-035, FR-036: Handle API failures
		if (directionsData.status !== 'OK') {
			// Handle specific error cases
			if (directionsData.status === 'ZERO_RESULTS' || directionsData.status === 'NOT_FOUND') {
				return json(
					{
						error: {
							code: 'ROUTE_NOT_FOUND',
							message: 'No route found between these locations',
							details: directionsData.status
						}
					},
					{ status: 404 }
				);
			}

			return json(
				{
					error: {
						code: 'ROUTE_SERVICE_ERROR',
						message: 'Failed to retrieve route',
						details: directionsData.status
					}
				},
				{ status: 500 }
			);
		}

		const route = directionsData.routes[0];
		const leg = route.legs[0];

		// Extract polyline
		const polyline = route.overview_polyline.points;

		// FR-009: Extract turn-by-turn steps
		let cumulativeDistance = 0;
		const steps = leg.steps.map((step) => {
			const start_m = cumulativeDistance;
			const end_m = cumulativeDistance + step.distance.value;
			cumulativeDistance = end_m;

			return {
				start_m,
				end_m,
				instruction: step.html_instructions.replace(/<[^>]*>/g, ''), // Strip HTML
				maneuver: step.maneuver || undefined
			};
		});

		// Decode polyline for callout selection
		const points = decodePolyline(polyline);
		const distanceTable = buildDistanceTable(points);

		// FR-006: Callout selection algorithm (T030)
		const calloutCandidates = selectCalloutLocations(leg, distanceTable);

		// FR-007, FR-008: Generate narration and audio for each callout (T031)
		// FR-038: Graceful degradation - continue even if some callouts fail (T033)
		const callouts = [];
		let calloutIndex = 0;

		for (const candidate of calloutCandidates) {
			try {
				const calloutId = `callout_${calloutIndex}`;

				// Generate narration text
				const narrateResponse = await fetch('/api/narrate', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						kind: candidate.kind,
						name: candidate.name,
						context: candidate.context
					})
				});

				if (!narrateResponse.ok) {
					console.error(`Failed to generate narration for ${candidate.name}`);
					continue; // FR-038: Skip this callout, continue with others
				}

				const { text } = await narrateResponse.json();

				// Generate audio from text
				const voiceResponse = await fetch('/api/voice', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						id: calloutId,
						text
					})
				});

				if (!voiceResponse.ok) {
					console.error(`Failed to generate audio for ${candidate.name}`);
					continue; // FR-038: Skip this callout, continue with others
				}

				const { audioUrl } = await voiceResponse.json();

				// Add completed callout
				callouts.push({
					id: calloutId,
					offset_m: candidate.offset_m,
					range_m: 150, // Standard trigger range
					text,
					audioUrl,
					type: candidate.kind,
					location: candidate.location
				});

				calloutIndex++;
			} catch (error) {
				// FR-038: Graceful degradation - log and continue
				console.error(`Error generating callout for ${candidate.name}:`, error);
			}
		}

		// FR-009: Assemble Drive Pack
		const drivePack = {
			id: `drive_${Date.now()}`,
			polyline,
			steps,
			callouts,
			rules: {
				minGapMs: 60000 // FR-023: 60 second minimum gap
			},
			createdAt: Date.now(),
			origin,
			destination
		};

		return json(drivePack);
	} catch (error) {
		console.error('Drive Pack generation error:', error);

		// FR-035, FR-036: Clear error messages
		return json(
			{
				error: {
					code: 'DRIVE_GENERATION_ERROR',
					message: 'Failed to generate drive pack',
					details: error.message
				}
			},
			{ status: 500 }
		);
	}
}

/**
 * FR-006: Callout selection algorithm
 * Identifies interesting locations along the route for audio narration
 *
 * Strategy for MVP:
 * - Extract locality/city names from route steps
 * - Create callouts for city boundaries and destination
 * - Enforce minimum 2km spacing
 * - Target 3-5 callouts for typical routes
 *
 * @param {Object} leg - Google Directions API leg object
 * @param {Array} distanceTable - Points with cumulative distances
 * @returns {Array} Array of callout candidates
 */
function selectCalloutLocations(leg, distanceTable) {
	const candidates = [];
	const minSpacingMeters = 2000; // 2km minimum spacing
	let lastCalloutOffset = -minSpacingMeters; // Allow first callout immediately

	// Helper: Check if we can add a callout at this offset
	const canAddCallout = (offset) => {
		return offset - lastCalloutOffset >= minSpacingMeters;
	};

	// 1. Start of drive callout (first city/locality from start address)
	const startAddress = leg.start_address;
	const startLocality = extractLocality(startAddress);
	if (startLocality && canAddCallout(0)) {
		candidates.push({
			kind: 'city-entry',
			name: startLocality,
			offset_m: 500, // Slight delay so narration starts after beginning drive
			location: {
				lat: leg.start_location.lat,
				lng: leg.start_location.lng
			},
			context: {
				notable_feature: 'Starting point of your journey'
			}
		});
		lastCalloutOffset = 500;
	}

	// 2. Mid-route callouts from step data
	// Look for steps that mention city/locality names
	let cumulativeDistance = 0;
	for (const step of leg.steps) {
		const stepMidpoint = cumulativeDistance + step.distance.value / 2;
		cumulativeDistance += step.distance.value;

		// Extract location names from step instructions
		const locationName = extractLocationFromInstruction(step.html_instructions);

		if (locationName && canAddCallout(stepMidpoint)) {
			// Find the geographic point at this offset
			const point = findPointAtOffset(distanceTable, stepMidpoint);

			candidates.push({
				kind: 'poi',
				name: locationName,
				offset_m: stepMidpoint,
				location: point ? { lat: point.lat, lng: point.lng } : undefined
			});
			lastCalloutOffset = stepMidpoint;
		}

		// Limit to avoid too many callouts
		if (candidates.length >= 4) break;
	}

	// 3. Destination area callout
	const totalDistance = leg.distance.value;
	const destinationOffset = Math.max(0, totalDistance - 1000); // 1km before arrival

	if (canAddCallout(destinationOffset)) {
		const endLocality = extractLocality(leg.end_address);
		const destPoint = findPointAtOffset(distanceTable, destinationOffset);

		candidates.push({
			kind: 'destination',
			name: endLocality || 'your destination',
			offset_m: destinationOffset,
			location: destPoint ? { lat: destPoint.lat, lng: destPoint.lng } : undefined,
			context: {
				notable_feature: 'Final destination approaching'
			}
		});
	}

	return candidates;
}

/**
 * Extract locality/city name from a formatted address
 * Example: "Bothell, WA 98011, USA" → "Bothell"
 */
function extractLocality(address) {
	if (!address) return null;

	// Simple extraction: first part before comma
	const parts = address.split(',');
	if (parts.length > 0) {
		const locality = parts[0].trim();
		// Filter out numeric addresses (street numbers)
		if (!/^\d+/.test(locality)) {
			return locality;
		}
	}

	return null;
}

/**
 * Extract location names from step instructions
 * Looks for patterns like "toward Kenmore" or "onto Lake City Way"
 */
function extractLocationFromInstruction(htmlInstruction) {
	// Remove HTML tags
	const text = htmlInstruction.replace(/<[^>]*>/g, '');

	// Look for "toward X" or "to X" patterns
	const towardMatch = text.match(/toward\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
	if (towardMatch) return towardMatch[1];

	// Look for "onto Street Name" patterns
	const ontoMatch = text.match(/onto\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+(?:\s+(?:Way|Street|Road|Avenue|Boulevard|Drive|Lane))?)?)/);
	if (ontoMatch && !ontoMatch[1].match(/^(left|right|straight)$/i)) {
		// Only return if it's a proper street name, not a direction
		const name = ontoMatch[1];
		// Filter out very short names (likely not interesting)
		if (name.length > 5) return name;
	}

	return null;
}

/**
 * Find the geographic point at a specific offset along the route
 */
function findPointAtOffset(distanceTable, targetOffset) {
	if (!distanceTable || distanceTable.length === 0) return null;

	// Find the closest point
	for (let i = 0; i < distanceTable.length; i++) {
		if (distanceTable[i].distFromStartM >= targetOffset) {
			return distanceTable[i];
		}
	}

	// If not found, return last point
	return distanceTable[distanceTable.length - 1];
}
