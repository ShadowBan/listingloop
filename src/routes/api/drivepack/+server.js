/**
 * POST /api/drivepack
 * Orchestrate complete drive generation: route → callouts → narration → audio
 * Implements FR-005, FR-006, FR-007, FR-008, FR-009, FR-010
 */

import { json } from '@sveltejs/kit';
import { GOOGLE_MAPS_API_KEY } from '$env/static/private';
import { decodePolyline, buildDistanceTable } from '$lib/geo.js';
import {
	GoogleMapsClient,
	GooglePlacesClient,
	generateNarration,
	generateAudio,
	createErrorResponse,
	ApiError,
	createEnrichmentService
} from '$lib/api/index.js';
import { getThemePlaceTypes, getThemeEnrichment } from '$lib/themes.js';

// Initialize Google Maps client
const mapsClient = new GoogleMapsClient(GOOGLE_MAPS_API_KEY);

// Initialize Google Places client
const placesClient = new GooglePlacesClient(GOOGLE_MAPS_API_KEY);

// Initialize enrichment service (combines Wikipedia + Google Places)
const enrichmentService = createEnrichmentService(GOOGLE_MAPS_API_KEY);

/**
 * Generate a complete Drive Pack with route and pre-generated audio
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request, fetch }) {
	try {
		const body = await request.json();
		const { origin, destination, aiProvider, themes } = body;

		// FR-003: Validate both origin and destination are provided
		if (!origin || !destination) {
			const errorResponse = createErrorResponse(
				'INVALID_INPUT',
				'origin and destination are required',
				null,
				400
			);
			return json(errorResponse.error, { status: errorResponse.status });
		}

		// FR-005: Retrieve driving route from Google Directions API using adapter
		const directionsData = await mapsClient.getDirections(origin, destination);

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

		// Find theme-specific POIs if themes are selected
		const themePOIs = themes && themes.length > 0
			? await findThemePOIs(themes, distanceTable, leg.distance.value)
			: [];

		console.log(`🎨 Found ${themePOIs.length} theme-based POIs for themes: ${themes?.join(', ') || 'none'}`);

		// FR-006: Callout selection algorithm (T030)
		// Pass theme POIs to be merged with locality-based callouts
		const calloutCandidates = await selectCalloutLocations(leg, distanceTable, themePOIs);

		// FR-007, FR-008: Generate narration and audio for each callout (T031)
		// FR-038: Graceful degradation - continue even if some callouts fail (T033)
		const callouts = [];
		let calloutIndex = 0;

		// Calculate time context for narration
		const currentTime = new Date();
		const estimatedDurationSeconds = leg.duration?.value || 0;
		const estimatedArrivalTime = new Date(currentTime.getTime() + estimatedDurationSeconds * 1000);

		// Generate unique drive ID first (used in callout IDs to prevent cache collisions)
		const driveId = `drive_${Date.now()}`;
		for (const candidate of calloutCandidates) {
			try {
				// Include drive ID in callout ID to prevent cache collisions between drives
				const calloutId = `${driveId}_callout_${calloutIndex}`;

				// Determine position in narrative (intro, middle, outro)
				let position = 'middle';
				if (calloutIndex === 0) {
					position = 'intro';
				} else if (calloutIndex === calloutCandidates.length - 1) {
					position = 'outro';
				}

				// Get theme-specific place types for targeted POI search
				const placeTypes = getThemePlaceTypes(themes);

				// Enrich location with theme-specific Wikipedia data + Google Places data
				const [themeEnrichment, generalEnrichment] = await Promise.all([
					getThemeEnrichment(themes, candidate.name),
					enrichmentService.smartEnrich(candidate.name, candidate.location, {
						placeTypes: placeTypes.length > 0 ? placeTypes : undefined
					})
				]);

				// Combine enrichments
				const enrichment = {
					...generalEnrichment,
					themeSpecific: themeEnrichment
				};

				// Generate narration text with rich context using adapter
				const { text } = await generateNarration(
					{
						kind: candidate.kind,
						name: candidate.name,
						context: {
							...candidate.context,
							fullAddress: candidate.fullAddress
						},
						location: candidate.location || {},
						enrichment, // Wikipedia and Google Places data
						driveInfo: {
							origin: leg.start_address,
							destination: leg.end_address,
							totalDistance: leg.distance.value,
							currentTime: currentTime.toISOString(),
							estimatedArrivalTime: estimatedArrivalTime.toISOString(),
							estimatedDuration: estimatedDurationSeconds
						},
						position,
						aiProvider: aiProvider || 'gemini',
					themes: themes || []
					},
					request
				);

				// Generate audio from text using adapter
				const { audioUrl } = await generateAudio({ id: calloutId, text }, request);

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
				if (error instanceof ApiError) {
					console.error(
						`API error generating callout for ${candidate.name}:`,
						error.code,
						error.message
					);
				} else {
					console.error(`Error generating callout for ${candidate.name}:`, error);
				}
				// Continue to next callout
			}
		}

		// FR-009: Assemble Drive Pack
		const drivePack = {
		id: driveId,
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
		// Handle ApiError specially to preserve status codes
		if (error instanceof ApiError) {
			const errorResponse = createErrorResponse(error.code, error.message, error.details, error.status);
			return json(errorResponse.error, { status: errorResponse.status });
		}

		// Generic error
		const errorResponse = createErrorResponse(
			'DRIVE_GENERATION_ERROR',
			'Failed to generate drive pack',
			error.message,
			500
		);
		return json(errorResponse.error, { status: errorResponse.status });
	}
}

/**
 * Reverse geocode a lat/lng to get the locality (city/town)
 * Now uses Google Maps adapter
 */
async function reverseGeocode(lat, lng) {
	return await mapsClient.getLocalityForCoordinates(lat, lng);
}

/**
 * Find theme-specific POIs along the route
 * Searches for places matching selected themes using Google Places API
 *
 * @param {Array} themes - User-selected theme IDs (e.g., ['history', 'food'])
 * @param {Array} distanceTable - Route points with distances
 * @param {number} totalDistance - Total route distance in meters
 * @returns {Promise<Array>} Array of theme-based POI candidates
 */
async function findThemePOIs(themes, distanceTable, totalDistance) {
	if (!themes || themes.length === 0 || !distanceTable || distanceTable.length === 0) {
		return [];
	}

	const themePOIs = [];
	const seenPlaceIds = new Set(); // Avoid duplicate places
	const minSpacingMeters = 3000; // 3km minimum spacing between theme POIs

	// Get all Google Places types for selected themes using modular theme system
	const placeTypes = getThemePlaceTypes(themes);
	if (placeTypes.length === 0) return [];

	// Sample points along the route (every 5km to search for POIs)
	const searchInterval = 5000;
	for (let offset = searchInterval; offset < totalDistance - 4000; offset += searchInterval) {
		const point = findPointAtOffset(distanceTable, offset);
		if (!point) continue;

		// Search for nearby places matching theme types
		try {
			const nearbyPlaces = await placesClient.searchNearby(
				point.lat,
				point.lng,
				2000, // Search within 2km radius
				placeTypes[0] // Use first type (Google Places API limitation)
			);

			// Add top-rated, unique places
			for (const place of nearbyPlaces.slice(0, 2)) { // Max 2 per search point
				// Skip if we've already seen this place
				if (seenPlaceIds.has(place.place_id)) continue;

				// Skip low-rated places (unless no rating)
				if (place.rating && place.rating < 3.5) continue;

				// Calculate offset along route for this place
				const placeOffset = findNearestOffsetToPoint(
					distanceTable,
					{ lat: place.geometry.location.lat, lng: place.geometry.location.lng }
				);

				// Check spacing from existing POIs
				const tooClose = themePOIs.some(
					poi => Math.abs(poi.offset_m - placeOffset) < minSpacingMeters
				);
				if (tooClose) continue;

				themePOIs.push({
					kind: 'poi',
					name: place.name,
					offset_m: placeOffset,
					location: {
						lat: place.geometry.location.lat,
						lng: place.geometry.location.lng
					},
					fullAddress: place.vicinity || null,
					context: {
						note: `Theme-based POI (${place.types?.[0] || 'attraction'})`,
						rating: place.rating,
						user_ratings_total: place.user_ratings_total,
						place_id: place.place_id
					}
				});

				seenPlaceIds.add(place.place_id);
			}
		} catch (error) {
			console.error(`Error searching for theme POIs near ${point.lat},${point.lng}:`, error);
			// Continue to next search point
		}
	}

	return themePOIs;
}

/**
 * Find the nearest offset along the route for a given lat/lng point
 */
function findNearestOffsetToPoint(distanceTable, targetPoint) {
	if (!distanceTable || distanceTable.length === 0) return 0;

	let minDistance = Infinity;
	let nearestOffset = 0;

	for (const point of distanceTable) {
		const distance = Math.sqrt(
			Math.pow(point.lat - targetPoint.lat, 2) + Math.pow(point.lng - targetPoint.lng, 2)
		);

		if (distance < minDistance) {
			minDistance = distance;
			nearestOffset = point.distFromStartM;
		}
	}

	return nearestOffset;
}

/**
 * FR-006: Callout selection algorithm
 * Identifies unique towns/neighborhoods along the route for audio narration
 * Now also integrates theme-specific POIs when themes are selected
 *
 * Strategy:
 * - Intro: Start of journey (plays immediately)
 * - Middle: Mix of unique towns/neighborhoods + theme POIs
 * - Outro: 2 miles before destination
 * - Enforce minimum 2km spacing between callouts
 *
 * @param {Object} leg - Google Directions API leg object
 * @param {Array} distanceTable - Points with cumulative distances
 * @param {Array} themePOIs - Theme-specific POIs from Google Places
 * @returns {Promise<Array>} Array of callout candidates
 */
async function selectCalloutLocations(leg, distanceTable, themePOIs = []) {
	const candidates = [];
	const minSpacingMeters = 2000; // 2km minimum spacing
	const seenLocalities = new Set();

	// 1. Start of drive callout (intro) - plays immediately
	const startAddress = leg.start_address;
	const startLocality = extractLocality(startAddress);
	if (startLocality) {
		candidates.push({
			kind: 'city-entry',
			name: startLocality,
			offset_m: 0, // Play immediately at start
			location: {
				lat: leg.start_location.lat,
				lng: leg.start_location.lng
			},
			fullAddress: startAddress,
			context: {
				notable_feature: 'Starting point of your journey'
			}
		});
		seenLocalities.add(startLocality.toLowerCase());
	}

	// 2. Sample points along the route to identify unique towns/neighborhoods
	const totalDistance = leg.distance.value;
	const sampleInterval = 1500; // Sample every 1.5km to catch more towns
	let lastCalloutOffset = 0; // Start after intro

	for (let offset = sampleInterval; offset < totalDistance - 4000; offset += sampleInterval) {
		// Skip if too close to last callout
		if (offset - lastCalloutOffset < minSpacingMeters) {
			continue;
		}

		// Find the geographic point at this offset
		const point = findPointAtOffset(distanceTable, offset);
		if (!point) continue;

		// Actually reverse geocode this point to find the city/town
		const localityAtPoint = await reverseGeocode(point.lat, point.lng);

		// Only add if it's a new unique locality
		if (localityAtPoint && !seenLocalities.has(localityAtPoint.toLowerCase())) {
			candidates.push({
				kind: 'poi',
				name: localityAtPoint,
				offset_m: offset,
				location: { lat: point.lat, lng: point.lng },
				fullAddress: null, // Will be enriched by geocoding in narrate API
				context: {
					note: 'Town or neighborhood along the route'
				}
			});
			seenLocalities.add(localityAtPoint.toLowerCase());
			lastCalloutOffset = offset;
		}
	}

	// 3. Destination area callout (outro) - 2 miles before arrival
	const destinationOffset = Math.max(0, totalDistance - 3218);
	const endLocality = extractLocality(leg.end_address);
	const destPoint = findPointAtOffset(distanceTable, destinationOffset);

	candidates.push({
		kind: 'destination',
		name: endLocality || 'your destination',
		offset_m: destinationOffset,
		location: destPoint ? { lat: destPoint.lat, lng: destPoint.lng } : undefined,
		fullAddress: leg.end_address,
		context: {
			notable_feature: 'Final destination approaching',
			destinationName: leg.end_address // Full destination for outro narration
		}
	});

	// 4. Merge theme POIs with locality-based callouts
	// Combine and sort by offset
	const allCandidates = [...candidates, ...themePOIs].sort((a, b) => a.offset_m - b.offset_m);

	// Enforce spacing and remove duplicates that are too close
	const finalCandidates = [];
	let lastOffset = -Infinity;

	for (const candidate of allCandidates) {
		// Always keep intro (offset 0) and outro (last candidate)
		const isIntro = candidate.offset_m === 0;
		const isOutro = candidate.kind === 'destination';

		if (isIntro || isOutro) {
			finalCandidates.push(candidate);
			lastOffset = candidate.offset_m;
		} else if (candidate.offset_m - lastOffset >= minSpacingMeters) {
			finalCandidates.push(candidate);
			lastOffset = candidate.offset_m;
		}
	}

	return finalCandidates;
}

/**
 * Find the locality/city name near a specific offset by examining nearby steps
 */
function findLocalityNearOffset(steps, targetOffset) {
	let cumulativeDistance = 0;

	for (const step of steps) {
		const stepStart = cumulativeDistance;
		const stepEnd = cumulativeDistance + step.distance.value;

		// Check if target offset is within this step
		if (targetOffset >= stepStart && targetOffset <= stepEnd) {
			// Try to extract a locality from the instruction
			const locality = extractLocationFromInstruction(step.html_instructions);
			if (locality) return locality;

			// If no locality in instruction, extract from start_address
			if (step.start_address) {
				const loc = extractLocality(step.start_address);
				if (loc) return loc;
			}
		}

		cumulativeDistance = stepEnd;
	}

	return null;
}

/**
 * Extract locality/city name from a formatted address
 * Example: "123 Main St, Bothell, WA 98011, USA" → "Bothell"
 * Example: "Bothell, WA 98011, USA" → "Bothell"
 */
function extractLocality(address) {
	if (!address) return null;

	const parts = address.split(',').map(p => p.trim());

	// Try to find the city name (usually first non-numeric part)
	for (const part of parts) {
		// Skip empty parts
		if (!part) continue;

		// Skip parts that start with numbers (street addresses)
		if (/^\d+/.test(part)) continue;

		// Skip state codes (2 letter abbreviations)
		if (/^[A-Z]{2}$/.test(part)) continue;

		// Skip zip codes (5 digits or 5+4 format)
		if (/^\d{5}(-\d{4})?$/.test(part)) continue;

		// Skip country names (USA, United States, etc.)
		if (/^(USA|United States|US)$/i.test(part)) continue;

		// This should be the city/locality
		return part;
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
