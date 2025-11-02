import { describe, it, expect } from 'vitest';
import { decodePolyline, buildDistanceTable, projectToRoute } from '../../src/lib/geo.js';

describe('Polyline Decoding (FR-005)', () => {
	it('should decode a Google Maps encoded polyline into coordinate array', () => {
		// Example encoded polyline (simple line from Google's documentation)
		const encoded = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
		const decoded = decodePolyline(encoded);

		expect(Array.isArray(decoded)).toBe(true);
		expect(decoded.length).toBeGreaterThan(0);
		expect(decoded[0]).toHaveProperty('lat');
		expect(decoded[0]).toHaveProperty('lng');
		expect(typeof decoded[0].lat).toBe('number');
		expect(typeof decoded[0].lng).toBe('number');
	});

	it('should decode to correct precision (within tolerance)', () => {
		const encoded = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
		const decoded = decodePolyline(encoded);

		// First point should be approximately lat: 38.5, lng: -120.2
		expect(decoded[0].lat).toBeCloseTo(38.5, 1);
		expect(decoded[0].lng).toBeCloseTo(-120.2, 1);
	});

	it('should handle empty polyline', () => {
		const decoded = decodePolyline('');
		expect(Array.isArray(decoded)).toBe(true);
		expect(decoded.length).toBe(0);
	});
});

describe('Distance Calculations (FR-018)', () => {
	it('should build distance table with cumulative distances from start', () => {
		const points = [
			{ lat: 47.6062, lng: -122.3321 }, // Seattle
			{ lat: 47.6205, lng: -122.3493 }, // ~2km north
			{ lat: 47.6348, lng: -122.3665 }  // ~2km more north
		];

		const distanceTable = buildDistanceTable(points);

		expect(Array.isArray(distanceTable)).toBe(true);
		expect(distanceTable.length).toBe(3);
		expect(distanceTable[0].distFromStartM).toBe(0); // First point is 0m
		expect(distanceTable[1].distFromStartM).toBeGreaterThan(0); // Second point > 0m
		expect(distanceTable[2].distFromStartM).toBeGreaterThan(distanceTable[1].distFromStartM); // Third > second

		// All points should have lat, lng, distFromStartM
		distanceTable.forEach(point => {
			expect(point).toHaveProperty('lat');
			expect(point).toHaveProperty('lng');
			expect(point).toHaveProperty('distFromStartM');
		});
	});

	it('should calculate reasonable distances (Haversine formula)', () => {
		const points = [
			{ lat: 47.6062, lng: -122.3321 }, // Seattle
			{ lat: 47.6205, lng: -122.3493 }  // Space Needle area (~2km)
		];

		const distanceTable = buildDistanceTable(points);

		// Distance should be approximately 2000m (2km)
		expect(distanceTable[1].distFromStartM).toBeGreaterThan(1500);
		expect(distanceTable[1].distFromStartM).toBeLessThan(2500);
	});

	it('should handle single point (distance = 0)', () => {
		const points = [{ lat: 47.6062, lng: -122.3321 }];
		const distanceTable = buildDistanceTable(points);

		expect(distanceTable.length).toBe(1);
		expect(distanceTable[0].distFromStartM).toBe(0);
	});
});

describe('Route Projection (FR-018)', () => {
	it('should project user position to nearest point on route', () => {
		const userPos = { lat: 47.6100, lng: -122.3350 };
		const distanceTable = [
			{ lat: 47.6062, lng: -122.3321, distFromStartM: 0 },
			{ lat: 47.6205, lng: -122.3493, distFromStartM: 2000 },
			{ lat: 47.6348, lng: -122.3665, distFromStartM: 4000 }
		];

		const result = projectToRoute(userPos, distanceTable);

		expect(result).toHaveProperty('offset_m');
		expect(result).toHaveProperty('nearestIndex');
		expect(typeof result.offset_m).toBe('number');
		expect(typeof result.nearestIndex).toBe('number');
		expect(result.offset_m).toBeGreaterThanOrEqual(0);
		expect(result.nearestIndex).toBeGreaterThanOrEqual(0);
		expect(result.nearestIndex).toBeLessThan(distanceTable.length);
	});

	it('should find nearest point when user is between route segments', () => {
		const userPos = { lat: 47.6133, lng: -122.3407 }; // Between first and second point
		const distanceTable = [
			{ lat: 47.6062, lng: -122.3321, distFromStartM: 0 },
			{ lat: 47.6205, lng: -122.3493, distFromStartM: 2000 }
		];

		const result = projectToRoute(userPos, distanceTable);

		// Should be somewhere between 0m and 2000m
		expect(result.offset_m).toBeGreaterThan(0);
		expect(result.offset_m).toBeLessThan(2000);
	});

	it('should return 0 offset when user is at route start', () => {
		const userPos = { lat: 47.6062, lng: -122.3321 }; // Exact match to start
		const distanceTable = [
			{ lat: 47.6062, lng: -122.3321, distFromStartM: 0 },
			{ lat: 47.6205, lng: -122.3493, distFromStartM: 2000 }
		];

		const result = projectToRoute(userPos, distanceTable);

		expect(result.offset_m).toBeCloseTo(0, 0);
		expect(result.nearestIndex).toBe(0);
	});

	it('should handle user position far from route', () => {
		const userPos = { lat: 48.0000, lng: -123.0000 }; // Far away
		const distanceTable = [
			{ lat: 47.6062, lng: -122.3321, distFromStartM: 0 },
			{ lat: 47.6205, lng: -122.3493, distFromStartM: 2000 }
		];

		const result = projectToRoute(userPos, distanceTable);

		// Should still return a result (snaps to nearest point)
		expect(result).toHaveProperty('offset_m');
		expect(result).toHaveProperty('nearestIndex');
	});
});
