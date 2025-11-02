import { describe, it, expect } from 'vitest';

/**
 * Contract tests for POST /api/narrate
 * Tests FR-007 (narration text generation)
 *
 * Note: These are integration tests that will call real OpenAI API
 * For unit tests, we would mock the external service
 */
describe('POST /api/narrate - Narration Text Generation', () => {
	const validRequest = {
		kind: 'city-entry',
		name: 'Kenmore',
		context: {
			near_lake: true,
			incorporated: 1998,
			population: 22000,
			notable_feature: 'Home to Kenmore Air Harbor seaplane base'
		}
	};

	it('should return 400 if kind is missing', async () => {
		const response = await fetch('/api/narrate', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name: 'Kenmore' })
		});

		expect(response.status).toBe(400);
		const data = await response.json();
		expect(data.error).toBeDefined();
		expect(data.error.code).toBe('INVALID_INPUT');
		expect(data.error.message).toContain('kind');
	});

	it('should return 400 if name is missing', async () => {
		const response = await fetch('/api/narrate', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ kind: 'city-entry' })
		});

		expect(response.status).toBe(400);
		const data = await response.json();
		expect(data.error).toBeDefined();
		expect(data.error.code).toBe('INVALID_INPUT');
		expect(data.error.message).toContain('name');
	});

	it('should return valid narration text for valid request', async () => {
		const response = await fetch('/api/narrate', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(validRequest)
		});

		expect(response.status).toBe(200);
		const data = await response.json();

		// Validate structure
		expect(data).toHaveProperty('text');
		expect(typeof data.text).toBe('string');

		// Validate text is non-empty and reasonable length
		// FR-007: 15-25 seconds when spoken (~50-100 words)
		const wordCount = data.text.split(/\s+/).length;
		expect(wordCount).toBeGreaterThanOrEqual(30); // At least 30 words
		expect(wordCount).toBeLessThanOrEqual(150); // No more than 150 words
		expect(data.text.length).toBeGreaterThan(0);
	}, 30000); // 30s timeout for OpenAI API calls

	it('should generate narration text without context', async () => {
		const minimalRequest = {
			kind: 'poi',
			name: 'Space Needle'
		};

		const response = await fetch('/api/narrate', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(minimalRequest)
		});

		expect(response.status).toBe(200);
		const data = await response.json();
		expect(data).toHaveProperty('text');
		expect(typeof data.text).toBe('string');
		expect(data.text.length).toBeGreaterThan(0);
	}, 30000);

	it('should handle different location kinds', async () => {
		const kinds = ['city-entry', 'poi', 'destination', 'landmark'];

		for (const kind of kinds) {
			const response = await fetch('/api/narrate', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					kind,
					name: 'Test Location'
				})
			});

			expect([200, 500]).toContain(response.status);
			// We expect either success or API error (not 400 validation error)
			if (response.status === 400) {
				const data = await response.json();
				// Should not fail validation for valid kinds
				expect(data.error.code).not.toBe('INVALID_INPUT');
			}
		}
	}, 60000); // Longer timeout for multiple API calls
});
