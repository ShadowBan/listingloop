/**
 * Geo utilities for route processing and position calculations
 * Implements FR-005 (route retrieval) and FR-018 (position tracking)
 */

/**
 * Decode Google Maps encoded polyline to array of {lat, lng} coordinates
 * Uses Google's Polyline encoding algorithm (precision 5)
 *
 * @param {string} encoded - Encoded polyline string
 * @returns {Array<{lat: number, lng: number}>} Decoded coordinates
 */
export function decodePolyline(encoded) {
	if (!encoded || encoded.length === 0) {
		return [];
	}

	const coordinates = [];
	let index = 0;
	let lat = 0;
	let lng = 0;

	while (index < encoded.length) {
		// Decode latitude
		let shift = 0;
		let result = 0;
		let byte;

		do {
			byte = encoded.charCodeAt(index++) - 63;
			result |= (byte & 0x1f) << shift;
			shift += 5;
		} while (byte >= 0x20);

		const dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
		lat += dlat;

		// Decode longitude
		shift = 0;
		result = 0;

		do {
			byte = encoded.charCodeAt(index++) - 63;
			result |= (byte & 0x1f) << shift;
			shift += 5;
		} while (byte >= 0x20);

		const dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
		lng += dlng;

		coordinates.push({
			lat: lat / 1e5,
			lng: lng / 1e5
		});
	}

	return coordinates;
}

/**
 * Calculate distance between two points using Haversine formula
 * Returns distance in meters
 *
 * @param {Object} point1 - {lat, lng}
 * @param {Object} point2 - {lat, lng}
 * @returns {number} Distance in meters
 */
function haversineDistance(point1, point2) {
	const R = 6371000; // Earth's radius in meters
	const lat1 = point1.lat * Math.PI / 180;
	const lat2 = point2.lat * Math.PI / 180;
	const deltaLat = (point2.lat - point1.lat) * Math.PI / 180;
	const deltaLng = (point2.lng - point1.lng) * Math.PI / 180;

	const a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
		Math.cos(lat1) * Math.cos(lat2) *
		Math.sin(deltaLng / 2) * Math.sin(deltaLng / 2);

	const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

	return R * c;
}

/**
 * Build distance table with cumulative distances from route start
 * Each point gets distFromStartM property
 *
 * @param {Array<{lat: number, lng: number}>} points - Route coordinates
 * @returns {Array<{lat: number, lng: number, distFromStartM: number}>} Points with distances
 */
export function buildDistanceTable(points) {
	if (!points || points.length === 0) {
		return [];
	}

	if (points.length === 1) {
		return [{ ...points[0], distFromStartM: 0 }];
	}

	const distanceTable = [];
	let cumulativeDistance = 0;

	distanceTable.push({
		...points[0],
		distFromStartM: 0
	});

	for (let i = 1; i < points.length; i++) {
		const segmentDistance = haversineDistance(points[i - 1], points[i]);
		cumulativeDistance += segmentDistance;

		distanceTable.push({
			...points[i],
			distFromStartM: cumulativeDistance
		});
	}

	return distanceTable;
}

/**
 * Project user's GPS position onto the route to find offset distance
 * Finds nearest point on route and returns distance from start
 *
 * @param {Object} userPos - {lat, lng} User's current position
 * @param {Array} distanceTable - Route points with distFromStartM
 * @returns {Object} {offset_m: number, nearestIndex: number}
 */
export function projectToRoute(userPos, distanceTable) {
	if (!distanceTable || distanceTable.length === 0) {
		return { offset_m: 0, nearestIndex: 0 };
	}

	// Find nearest point on route
	let nearestIndex = 0;
	let minDistance = Infinity;

	for (let i = 0; i < distanceTable.length; i++) {
		const distance = haversineDistance(userPos, distanceTable[i]);
		if (distance < minDistance) {
			minDistance = distance;
			nearestIndex = i;
		}
	}

	// For simple implementation, return the nearest point's offset
	// More sophisticated: interpolate between points if user is between them
	const nearestPoint = distanceTable[nearestIndex];

	// Check if we should interpolate with next segment
	if (nearestIndex < distanceTable.length - 1) {
		const nextPoint = distanceTable[nearestIndex + 1];

		// Calculate projection onto segment
		const segmentDistance = haversineDistance(nearestPoint, nextPoint);
		const distToNearest = haversineDistance(userPos, nearestPoint);
		const distToNext = haversineDistance(userPos, nextPoint);

		// If user is closer to the segment than to either endpoint, interpolate
		if (distToNearest < segmentDistance && distToNext < segmentDistance) {
			// Simple linear interpolation based on distances
			const ratio = distToNearest / (distToNearest + distToNext);
			const interpolatedOffset = nearestPoint.distFromStartM +
				(nextPoint.distFromStartM - nearestPoint.distFromStartM) * ratio;

			return {
				offset_m: interpolatedOffset,
				nearestIndex
			};
		}
	}

	// Default: return nearest point's offset
	return {
		offset_m: nearestPoint.distFromStartM,
		nearestIndex
	};
}
