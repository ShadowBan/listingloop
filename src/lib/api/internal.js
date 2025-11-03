/**
 * Internal API Adapter
 * Provides typed, reusable functions for calling internal SvelteKit API routes
 * Solves the hardcoded localhost URL problem
 */

import { jsonRequest } from './client.js';

/**
 * Get the base URL for internal API calls
 * Uses relative URLs for same-origin requests (works in both dev and production)
 *
 * @param {Request} [request] - SvelteKit request object (for server-side calls)
 * @returns {string} Base URL
 */
function getBaseUrl(request) {
	// Server-side: use the request origin
	if (request && request.url) {
		const url = new URL(request.url);
		return url.origin;
	}

	// Client-side or default: use relative URLs (same origin)
	return '';
}

/**
 * Generate narration text for a location using AI
 *
 * @param {Object} params - Narration parameters
 * @param {string} params.kind - Location kind: 'city-entry' | 'poi' | 'destination' | 'landmark'
 * @param {string} params.name - Location name
 * @param {Object} [params.context] - Additional context about the location
 * @param {Object} [params.location] - Coordinates {lat, lng}
 * @param {Object} [params.enrichment] - Wikipedia and Google Places data
 * @param {Object} [params.driveInfo] - Drive context (origin, destination, timing)
 * @param {string} [params.position='middle'] - Position in narrative: 'intro' | 'middle' | 'outro'
 * @param {string} [params.aiProvider] - AI provider to use: 'openai' | 'gemini'
 * @param {Request} [request] - SvelteKit request object (for server-side calls)
 * @returns {Promise<{text: string, provider: string}>} Generated narration
 */
export async function generateNarration(params, request) {
	const baseUrl = getBaseUrl(request);
	const url = `${baseUrl}/api/narrate`;

	return await jsonRequest(url, {
		method: 'POST',
		body: params,
		timeout: 45000 // AI calls can take longer
	});
}

/**
 * Generate TTS audio from text
 *
 * @param {Object} params - Audio generation parameters
 * @param {string} params.id - Unique callout ID (used for caching)
 * @param {string} params.text - Text to convert to speech
 * @param {string} [params.voice_name] - Voice to use (default: 'en-US-Journey-D')
 * @param {number} [params.speaking_rate] - Speaking rate 0.25-4.0 (default: 0.85)
 * @param {Request} [request] - SvelteKit request object (for server-side calls)
 * @returns {Promise<{audioUrl: string}>} URL to stream the audio
 */
export async function generateAudio(params, request) {
	const baseUrl = getBaseUrl(request);
	const url = `${baseUrl}/api/voice`;

	return await jsonRequest(url, {
		method: 'POST',
		body: params,
		timeout: 30000 // TTS can take a while
	});
}

/**
 * Get the audio streaming URL for a callout
 * This is a convenience function that doesn't make a request,
 * just constructs the correct URL
 *
 * @param {string} calloutId - The callout ID
 * @param {Request} [request] - SvelteKit request object (for server-side calls)
 * @returns {string} Audio streaming URL
 */
export function getAudioStreamUrl(calloutId, request) {
	const baseUrl = getBaseUrl(request);
	return `${baseUrl}/api/voice?id=${encodeURIComponent(calloutId)}`;
}

/**
 * Generate a complete drive pack with route and callouts
 *
 * @param {Object} params - Drive pack parameters
 * @param {string} params.origin - Starting location
 * @param {string} params.destination - Ending location
 * @param {string} [params.aiProvider] - AI provider: 'openai' | 'gemini'
 * @param {Request} [request] - SvelteKit request object (for server-side calls)
 * @returns {Promise<Object>} Complete drive pack
 */
export async function generateDrivePack(params, request) {
	const baseUrl = getBaseUrl(request);
	const url = `${baseUrl}/api/drivepack`;

	return await jsonRequest(url, {
		method: 'POST',
		body: params,
		timeout: 120000 // Drive generation can take a long time (multiple AI calls)
	});
}
