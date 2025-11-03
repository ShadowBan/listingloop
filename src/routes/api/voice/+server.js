/**
 * POST /api/voice - Generate text-to-speech audio using Google Cloud TTS
 * GET /api/voice?id=X - Stream previously generated audio
 * Implements FR-008 (text-to-speech conversion and audio streaming)
 */

import { json } from '@sveltejs/kit';
import { TextToSpeechClient } from '@google-cloud/text-to-speech';
import { GOOGLE_APPLICATION_CREDENTIALS } from '$env/static/private';

// In-memory cache for audio files
// Map<calloutId, Buffer>
const audioCache = new Map();

// Initialize Google Cloud TTS client with explicit credentials
const ttsClient = new TextToSpeechClient({
	keyFilename: GOOGLE_APPLICATION_CREDENTIALS
});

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
			return json(
				{
					error: {
						code: 'INVALID_INPUT',
						message: 'id and text are required'
					}
				},
				{ status: 400 }
			);
		}

		// Validate id pattern (accepts both old and new format for compatibility)
		// Old format: callout_0
		// New format: drive_1762066520562_callout_0
		if (!id.match(/^(drive_\d+_)?callout_\d+$/)) {
			return json(
				{
					error: {
						code: 'INVALID_INPUT',
						message: 'id must match pattern: callout_<number> or drive_<id>_callout_<number>'
					}
				},
				{ status: 400 }
			);
		}

		// Validate text length
		if (text.length > 5000) {
			return json(
				{
					error: {
						code: 'INVALID_INPUT',
						message: 'text must not exceed 5000 characters'
					}
				},
				{ status: 400 }
			);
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

		// Cache the audio
		audioCache.set(id, audioBuffer);

		// Return audioUrl for streaming
		const audioUrl = `/api/voice?id=${id}`;

		return json({ audioUrl });
	} catch (error) {
		console.error('Google Cloud TTS error:', error);

		return json(
			{
				error: {
					code: 'TTS_SERVICE_ERROR',
					message: 'Failed to generate audio',
					details: error.message
				}
			},
			{ status: 500 }
		);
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
		return json(
			{
				error: {
					code: 'AUDIO_NOT_FOUND',
					message: 'Audio file not found or session expired'
				}
			},
			{ status: 404 }
		);
	}

	// Retrieve from cache
	const audioBuffer = audioCache.get(id);

	if (!audioBuffer) {
		return json(
			{
				error: {
					code: 'AUDIO_NOT_FOUND',
					message: 'Audio file not found or session expired'
				}
			},
			{ status: 404 }
		);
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
