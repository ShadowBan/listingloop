import { describe, it, expect } from 'vitest';

/**
 * Contract tests for POST /api/voice and GET /api/voice
 * Tests FR-008 (text-to-speech conversion and audio streaming)
 *
 * Note: These are integration tests that will call real ElevenLabs API
 * For unit tests, we would mock the external service
 */
describe('POST /api/voice - Text-to-Speech Generation', () => {
	const validRequest = {
		id: 'callout_1',
		text: "We're entering Kenmore, a lakeside city at the north end of Lake Washington. It incorporated in 1998, but the area has been a working waterfront for much longer."
	};

	it('should return 400 if id is missing', async () => {
		const response = await fetch('/api/voice', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ text: 'Some narration text' })
		});

		expect(response.status).toBe(400);
		const data = await response.json();
		expect(data.error).toBeDefined();
		expect(data.error.code).toBe('INVALID_INPUT');
		expect(data.error.message).toContain('id');
	});

	it('should return 400 if text is missing', async () => {
		const response = await fetch('/api/voice', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ id: 'callout_1' })
		});

		expect(response.status).toBe(400);
		const data = await response.json();
		expect(data.error).toBeDefined();
		expect(data.error.code).toBe('INVALID_INPUT');
		expect(data.error.message).toContain('text');
	});

	it('should generate audio and return audioUrl for valid request', async () => {
		const response = await fetch('/api/voice', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(validRequest)
		});

		expect(response.status).toBe(200);
		const data = await response.json();

		// Validate structure
		expect(data).toHaveProperty('audioUrl');
		expect(typeof data.audioUrl).toBe('string');

		// Validate audioUrl format (should be GET /api/voice?id=callout_1)
		expect(data.audioUrl).toMatch(/^\/api\/voice\?id=callout_\d+$/);

		// Duration is optional but should be a number if present
		if (data.duration) {
			expect(typeof data.duration).toBe('number');
			expect(data.duration).toBeGreaterThan(0);
		}
	}, 30000); // 30s timeout for ElevenLabs API calls

	it('should accept optional voice settings', async () => {
		const requestWithSettings = {
			...validRequest,
			id: 'callout_2',
			voice_id: '21m00Tcm4TlvDq8ikWAM',
			stability: 0.5,
			similarity_boost: 0.75
		};

		const response = await fetch('/api/voice', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(requestWithSettings)
		});

		expect([200, 500]).toContain(response.status);
		// We expect either success or API error (not 400 validation error)
		if (response.status === 200) {
			const data = await response.json();
			expect(data).toHaveProperty('audioUrl');
		}
	}, 30000);

	it('should handle short text', async () => {
		const shortTextRequest = {
			id: 'callout_short',
			text: 'Welcome to Seattle.'
		};

		const response = await fetch('/api/voice', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(shortTextRequest)
		});

		expect(response.status).toBe(200);
		const data = await response.json();
		expect(data).toHaveProperty('audioUrl');
	}, 30000);
});

describe('GET /api/voice - Audio Streaming', () => {
	// Setup: Generate an audio file first
	const testCalloutId = 'callout_streaming_test';
	const setupRequest = {
		id: testCalloutId,
		text: "This is a test narration for the audio streaming endpoint."
	};

	it('should return 404 for non-existent audio', async () => {
		const response = await fetch('/api/voice?id=nonexistent_callout_999');

		expect(response.status).toBe(404);
		const data = await response.json();
		expect(data.error).toBeDefined();
		expect(data.error.code).toBe('AUDIO_NOT_FOUND');
	});

	it('should stream audio file with correct headers after generation', async () => {
		// First, generate the audio
		const generateResponse = await fetch('/api/voice', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(setupRequest)
		});

		expect(generateResponse.status).toBe(200);
		const generateData = await generateResponse.json();
		const audioUrl = generateData.audioUrl;

		// Now stream the audio
		const streamResponse = await fetch(audioUrl);

		expect(streamResponse.status).toBe(200);

		// Validate headers
		expect(streamResponse.headers.get('content-type')).toBe('audio/mpeg');
		expect(streamResponse.headers.get('content-length')).toBeTruthy();

		// Validate we can read audio data
		const audioBuffer = await streamResponse.arrayBuffer();
		expect(audioBuffer.byteLength).toBeGreaterThan(0);

		// MP3 files start with ID3 tag or MPEG sync marker (0xFF)
		const firstByte = new Uint8Array(audioBuffer)[0];
		expect([0x49, 0xFF]).toContain(firstByte); // 'I' (ID3) or 0xFF (MPEG)
	}, 60000); // 60s timeout for generation + streaming

	it('should handle missing id query parameter', async () => {
		const response = await fetch('/api/voice');

		// Should return 404 or 400 for missing id
		expect([400, 404]).toContain(response.status);
	});

	it('should serve same audio on multiple requests (caching)', async () => {
		// Generate audio once
		const generateResponse = await fetch('/api/voice', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				id: 'callout_cache_test',
				text: 'This is a caching test.'
			})
		});

		expect(generateResponse.status).toBe(200);
		const { audioUrl } = await generateResponse.json();

		// Request the same audio twice
		const stream1 = await fetch(audioUrl);
		const stream2 = await fetch(audioUrl);

		expect(stream1.status).toBe(200);
		expect(stream2.status).toBe(200);

		const buffer1 = await stream1.arrayBuffer();
		const buffer2 = await stream2.arrayBuffer();

		// Both should return the same audio data
		expect(buffer1.byteLength).toBe(buffer2.byteLength);
		expect(buffer1.byteLength).toBeGreaterThan(0);
	}, 60000);
});
