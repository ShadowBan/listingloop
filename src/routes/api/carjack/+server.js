/**
 * POST /api/carjack
 * Car Jack Mode - Find a random destination within 30 miles of origin
 */

import { json } from '@sveltejs/kit';
import { GOOGLE_MAPS_API_KEY } from '$env/static/private';
import { GoogleMapsClient, createErrorResponse } from '$lib/api/index.js';

// Initialize Google Maps client
const mapsClient = new GoogleMapsClient(GOOGLE_MAPS_API_KEY);

/**
 * Generate a random point within a given radius (in meters) of a center point
 * Uses uniform distribution in a circle
 */
function getRandomPointInRadius(centerLat, centerLng, radiusMeters) {
	// Convert radius to degrees (approximate)
	const radiusInDegrees = radiusMeters / 111320; // meters to degrees (at equator)

	// Generate random angle and distance
	const angle = Math.random() * 2 * Math.PI;
	const distance = Math.sqrt(Math.random()) * radiusInDegrees; // sqrt for uniform distribution

	// Calculate new point
	const lat = centerLat + distance * Math.cos(angle);
	const lng = centerLng + distance * Math.sin(angle) / Math.cos(centerLat * Math.PI / 180);

	return { lat, lng };
}

/**
 * Find a random destination within 30 miles of origin
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request }) {
	try {
		const body = await request.json();
		const { origin } = body;

		// Validate origin
		if (!origin) {
			const errorResponse = createErrorResponse(
				'INVALID_INPUT',
				'origin is required',
				null,
				400
			);
			return json(errorResponse.error, { status: errorResponse.status });
		}

		// Geocode origin to get coordinates
		const geocodeResult = await mapsClient.geocode(origin);

		if (!geocodeResult || !geocodeResult.results || geocodeResult.results.length === 0) {
			const errorResponse = createErrorResponse(
				'GEOCODING_FAILED',
				'Could not find location for origin',
				null,
				400
			);
			return json(errorResponse.error, { status: errorResponse.status });
		}

		const originLocation = geocodeResult.results[0].geometry.location;
		const originLat = originLocation.lat;
		const originLng = originLocation.lng;

		// Generate random point within 30 miles (48,280 meters)
		const radiusMeters = 48280; // 30 miles
		const randomPoint = getRandomPointInRadius(originLat, originLng, radiusMeters);

		// Reverse geocode the random point to get an address
		const reverseResult = await mapsClient.reverseGeocode(randomPoint.lat, randomPoint.lng);

		if (!reverseResult || !reverseResult.results || reverseResult.results.length === 0) {
			// If reverse geocoding fails, try again with a different point
			const retryPoint = getRandomPointInRadius(originLat, originLng, radiusMeters);
			const retryResult = await mapsClient.reverseGeocode(retryPoint.lat, retryPoint.lng);

			if (!retryResult || !retryResult.results || retryResult.results.length === 0) {
				const errorResponse = createErrorResponse(
					'GEOCODING_FAILED',
					'Could not find a valid random destination. Try again!',
					null,
					500
				);
				return json(errorResponse.error, { status: errorResponse.status });
			}

			// Find the most relevant address (prefer locality/city level)
			const destination = findBestAddress(retryResult.results);
			return json({ destination });
		}

		// Find the most relevant address (prefer locality/city level)
		const destination = findBestAddress(reverseResult.results);

		return json({ destination });
	} catch (error) {
		console.error('Car Jack error:', error);

		const errorResponse = createErrorResponse(
			'CAR_JACK_ERROR',
			'Failed to find random destination',
			error.message,
			500
		);
		return json(errorResponse.error, { status: errorResponse.status });
	}
}

/**
 * Find the best address from reverse geocoding results
 * Prefer locality/city level addresses over precise street addresses
 */
function findBestAddress(results) {
	// Try to find a result with locality (city/town)
	for (const result of results) {
		const types = result.types || [];

		// Prefer locality or sublocality
		if (types.includes('locality') || types.includes('sublocality')) {
			return result.formatted_address;
		}
	}

	// Try to find neighborhood or colloquial area
	for (const result of results) {
		const types = result.types || [];

		if (types.includes('neighborhood') || types.includes('colloquial_area')) {
			return result.formatted_address;
		}
	}

	// Fall back to the first result
	return results[0].formatted_address;
}
