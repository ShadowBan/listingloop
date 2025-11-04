/**
 * API Adapters Index
 * Re-exports all API adapters for convenient importing
 */

export { ApiError, fetchWithRetry, jsonRequest, buildUrl, createErrorResponse } from './client.js';
export {
	generateNarration,
	generateAudio,
	getAudioStreamUrl,
	generateDrivePack
} from './internal.js';
export { GoogleMapsClient } from './google-maps.js';
export { OpenWeatherClient } from './openweather.js';
export { WikipediaClient } from './wikipedia.js';
export { GooglePlacesClient } from './google-places.js';
export { EnrichmentService, createEnrichmentService } from './enrichment.js';
export { OpenAIClient } from './openai.js';
export { GeminiClient } from './gemini.js';
