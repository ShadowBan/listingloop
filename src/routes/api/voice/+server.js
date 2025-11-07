/**
 * POST /api/voice - Generate text-to-speech audio using Google Cloud TTS
 * GET /api/voice?id=X - Stream previously generated audio
 * Implements FR-008 (text-to-speech conversion and audio streaming)
 */

import { json } from '@sveltejs/kit';
import { TextToSpeechClient } from '@google-cloud/text-to-speech';
import { GOOGLE_APPLICATION_CREDENTIALS } from '$env/static/private';
import { createErrorResponse } from '$lib/api/index.js';

// In-memory cache for audio files
// Map<calloutId, Buffer>
const audioCache = new Map();

// Initialize Google Cloud TTS client with explicit credentials
// Supports both file path (local dev) and JSON string (Vercel)
let ttsClientConfig;
try {
	// Try to parse as JSON (for Vercel deployment)
	const credentials = JSON.parse(GOOGLE_APPLICATION_CREDENTIALS);
	ttsClientConfig = { credentials };
} catch {
	// Fall back to file path (for local development)
	ttsClientConfig = { keyFilename: GOOGLE_APPLICATION_CREDENTIALS };
}

const ttsClient = new TextToSpeechClient(ttsClientConfig);

/**
 * Generate audio from text using Google Cloud TTS
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request }) {
	try {
		const body = await request.json();
		const { id, text, voice_name, speaking_rate } = body;

		// Validate required fields
		if (!id || !text) {
			const errorResponse = createErrorResponse(
				'INVALID_INPUT',
				'id and text are required',
				null,
				400
			);
			return json(errorResponse.error, { status: errorResponse.status });
		}

		// Validate id pattern (accepts both old and new format for compatibility)
		// Old format: callout_0
		// New format: drive_1762066520562_callout_0
		if (!id.match(/^(drive_\d+_)?callout_\d+$/)) {
			const errorResponse = createErrorResponse(
				'INVALID_INPUT',
				'id must match pattern: callout_<number> or drive_<id>_callout_<number>',
				null,
				400
			);
			return json(errorResponse.error, { status: errorResponse.status });
		}

		// Validate text length
		if (text.length > 5000) {
			const errorResponse = createErrorResponse(
				'INVALID_INPUT',
				'text must not exceed 5000 characters',
				null,
				400
			);
			return json(errorResponse.error, { status: errorResponse.status });
		}

		// Use Journey-D voice (one of Google's best natural voices)
		// Other good options: en-US-Journey-F, en-US-Neural2-J, en-US-Neural2-C
		const voiceName = voice_name || 'en-US-Journey-D';

		// Construct the request
		const ttsRequest = {
			input: { text }, // Use plain text - simpler and more reliable than SSML
			voice: {
				languageCode: 'en-US',
				name: voiceName
			},
			audioConfig: {
				audioEncoding: 'MP3',
				speakingRate: speaking_rate || 0.85, // Slower for better pacing and natural pauses
				pitch: 0.0,
				volumeGainDb: 0.0
			}
		};

		// Call Google Cloud TTS API
		const [response] = await ttsClient.synthesizeSpeech(ttsRequest);

		if (!response.audioContent) {
			throw new Error('No audio content returned from Google TTS');
		}

		// Get audio data as buffer
		const audioBuffer = Buffer.from(response.audioContent);

		// Cache the audio (for backwards compatibility, though not used in serverless)
		audioCache.set(id, audioBuffer);

		// Return audio as base64 data URL for direct playback
		// This works in serverless environments where in-memory cache doesn't persist
		const base64Audio = audioBuffer.toString('base64');
		const audioUrl = `data:audio/mpeg;base64,${base64Audio}`;

		return json({ audioUrl });
	} catch (error) {
		console.error('Google Cloud TTS error:', error);

		const errorResponse = createErrorResponse(
			'TTS_SERVICE_ERROR',
			'Failed to generate audio',
			error.message,
			500
		);
		return json(errorResponse.error, { status: errorResponse.status });
	}
}

/**
 * Stream cached audio file
 * @type {import('./$types').RequestHandler}
 */
export async function GET({ url }) {
	const id = url.searchParams.get('id');

	// Validate id parameter
	if (!id) {
		const errorResponse = createErrorResponse(
			'AUDIO_NOT_FOUND',
			'Audio file not found or session expired',
			null,
			404
		);
		return json(errorResponse.error, { status: errorResponse.status });
	}

	// Retrieve from cache
	const audioBuffer = audioCache.get(id);

	if (!audioBuffer) {
		const errorResponse = createErrorResponse(
			'AUDIO_NOT_FOUND',
			'Audio file not found or session expired',
			null,
			404
		);
		return json(errorResponse.error, { status: errorResponse.status });
	}

	// Stream audio with proper headers
	return new Response(audioBuffer, {
		headers: {
			'Content-Type': 'audio/mpeg',
			'Content-Length': audioBuffer.length.toString(),
			'Cache-Control': 'private, max-age=3600'
		}
	});
}
