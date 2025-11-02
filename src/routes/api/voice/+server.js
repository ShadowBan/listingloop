/**
 * POST /api/voice - Generate text-to-speech audio using ElevenLabs
 * GET /api/voice?id=X - Stream previously generated audio
 * Implements FR-008 (text-to-speech conversion and audio streaming)
 */

import { json } from '@sveltejs/kit';
import { ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID } from '$env/static/private';

// In-memory cache for audio files
// Map<calloutId, Buffer>
const audioCache = new Map();

/**
 * Generate audio from text using ElevenLabs API
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request }) {
	try {
		const body = await request.json();
		const { id, text, voice_id, stability, similarity_boost } = body;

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

		// Validate text length (ElevenLabs can handle much longer text)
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

		// Use provided voice_id or default from env
		const voiceId = voice_id || ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';

		// Prepare voice settings
		const voiceSettings = {
			stability: stability ?? 0.5,
			similarity_boost: similarity_boost ?? 0.75
		};

		// Call ElevenLabs API
		const response = await fetch(
			`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
			{
				method: 'POST',
				headers: {
					'Accept': 'audio/mpeg',
					'Content-Type': 'application/json',
					'xi-api-key': ELEVENLABS_API_KEY
				},
				body: JSON.stringify({
					text,
					model_id: 'eleven_monolingual_v1',
					voice_settings: voiceSettings
				})
			}
		);

		if (!response.ok) {
			const errorText = await response.text();
			throw new Error(`ElevenLabs API error: ${response.status} ${errorText}`);
		}

		// Get audio data as buffer
		const audioBuffer = Buffer.from(await response.arrayBuffer());

		// Cache the audio
		audioCache.set(id, audioBuffer);

		// Return audioUrl for streaming
		const audioUrl = `/api/voice?id=${id}`;

		return json({ audioUrl });
	} catch (error) {
		console.error('ElevenLabs API error:', error);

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
