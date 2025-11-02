import { describe, it, expect } from 'vitest';

/**
 * Contract tests for POST /api/drivepack
 * Tests FR-005 (route retrieval) and FR-009 (Drive Pack assembly)
 *
 * Note: These are integration tests that will call real APIs
 * For unit tests, we would mock the external services
 */
describe('POST /api/drivepack - Drive Pack Generation', () => {
	const validRequest = {
		origin: 'Bothell, WA',
		destination: 'Lake Forest Park, WA'
	};

	it('should return 400 if origin is missing', async () => {
		const response = await fetch('/api/drivepack', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ destination: 'Lake Forest Park, WA' })
		});

		expect(response.status).toBe(400);
		const data = await response.json();
		expect(data.error).toBeDefined();
		expect(data.error.code).toBe('INVALID_INPUT');
	});

	it('should return 400 if destination is missing', async () => {
		const response = await fetch('/api/drivepack', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ origin: 'Bothell, WA' })
		});

		expect(response.status).toBe(400);
		const data = await response.json();
		expect(data.error).toBeDefined();
		expect(data.error.code).toBe('INVALID_INPUT');
	});

	it('should return valid Drive Pack for valid origin/destination', async () => {
		const response = await fetch('/api/drivepack', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(validRequest)
		});

		expect(response.status).toBe(200);
		const data = await response.json();

		// Validate Drive Pack structure
		expect(data).toHaveProperty('id');
		expect(data).toHaveProperty('polyline');
		expect(data).toHaveProperty('steps');
		expect(data).toHaveProperty('callouts');
		expect(data).toHaveProperty('rules');

		// Validate types
		expect(typeof data.id).toBe('string');
		expect(data.id).toMatch(/^drive_\d+$/);
		expect(typeof data.polyline).toBe('string');
		expect(Array.isArray(data.steps)).toBe(true);
		expect(Array.isArray(data.callouts)).toBe(true);
		expect(typeof data.rules).toBe('object');

		// Validate steps structure
		if (data.steps.length > 0) {
			expect(data.steps[0]).toHaveProperty('start_m');
			expect(data.steps[0]).toHaveProperty('end_m');
			expect(data.steps[0]).toHaveProperty('instruction');
		}

		// Validate callouts structure
		if (data.callouts.length > 0) {
			expect(data.callouts[0]).toHaveProperty('id');
			expect(data.callouts[0]).toHaveProperty('offset_m');
			expect(data.callouts[0]).toHaveProperty('range_m');
			expect(data.callouts[0]).toHaveProperty('text');
			expect(data.callouts[0]).toHaveProperty('audioUrl');
		}

		// Validate rules
		expect(data.rules).toHaveProperty('minGapMs');
		expect(data.rules.minGapMs).toBe(60000);
	}, 60000); // 60s timeout for API calls

	it('should return 404 for invalid locations', async () => {
		const response = await fetch('/api/drivepack', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				origin: 'InvalidLocationXYZ123',
				destination: 'AnotherInvalidLocation456'
			})
		});

		expect([404, 500]).toContain(response.status);
		const data = await response.json();
		expect(data.error).toBeDefined();
	}, 30000);
});
