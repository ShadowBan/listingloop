/**
 * Google Gemini API Adapter
 * Provides typed, reusable functions for Google's Gemini AI models
 * - Generate narration text with Gemini models
 * - Configurable temperature, tokens, and model selection
 */

import { GoogleGenAI } from '@google/genai';
import { ApiError } from './client.js';

/**
 * Gemini client for narration generation
 */
export class GeminiClient {
	constructor(apiKey) {
		if (!apiKey) {
			throw new Error('Google AI API key is required');
		}
		this.client = new GoogleGenAI({ apiKey });
	}

	/**
	 * Generate narration text using Google Gemini
	 * Note: Gemini doesn't have separate system/user roles, so prompts are combined
	 *
	 * @param {string} systemPrompt - System instructions for the AI
	 * @param {string} userPrompt - User's narration request
	 * @param {Object} [options] - Generation options
	 * @param {string} [options.model='gemini-2.0-flash-exp'] - Gemini model to use
	 * @param {number} [options.maxTokens=250] - Maximum tokens to generate
	 * @param {number} [options.temperature=0.8] - Creativity level (0-2)
	 * @param {number} [options.topP=1.0] - Nucleus sampling parameter
	 * @returns {Promise<string>} Generated narration text
	 */
	async generateNarration(systemPrompt, userPrompt, options = {}) {
		const {
			model = 'gemini-2.0-flash-exp',
			maxTokens = 250,
			temperature = 0.8,
			topP = 1.0
		} = options;

		try {
			// Gemini combines system and user prompts
			const combinedPrompt = `${systemPrompt}\n\n${userPrompt}`;

			const response = await this.client.models.generateContent({
				model,
				contents: combinedPrompt,
				config: {
					temperature,
					maxOutputTokens: maxTokens,
					topP
				}
			});

			const text = response.text?.trim();

			if (!text) {
				throw new ApiError(
					'Gemini returned empty response',
					'EMPTY_RESPONSE',
					500,
					{ model }
				);
			}

			return text;
		} catch (error) {
			// Handle Gemini-specific errors
			if (error.message?.includes('API key')) {
				throw new ApiError(
					'Google AI API key is invalid',
					'INVALID_API_KEY',
					401,
					{ provider: 'gemini' }
				);
			}

			if (error.message?.includes('quota') || error.message?.includes('rate limit')) {
				throw new ApiError(
					'Gemini rate limit exceeded',
					'RATE_LIMIT_EXCEEDED',
					429,
					{ provider: 'gemini' }
				);
			}

			if (error.message?.includes('unavailable') || error.message?.includes('service')) {
				throw new ApiError(
					'Gemini service unavailable',
					'SERVICE_UNAVAILABLE',
					503,
					{ provider: 'gemini' }
				);
			}

			// Re-throw ApiError instances
			if (error instanceof ApiError) {
				throw error;
			}

			// Generic error
			throw new ApiError(
				'Gemini generation failed',
				'GENERATION_ERROR',
				500,
				{ provider: 'gemini', message: error.message }
			);
		}
	}

	/**
	 * Generate narration with position-based token limits
	 * Helper method that adjusts maxTokens based on position in drive
	 *
	 * @param {string} systemPrompt - System instructions
	 * @param {string} userPrompt - User request
	 * @param {string} position - Position in drive ('intro', 'middle', 'outro')
	 * @param {Object} [options] - Additional options
	 * @returns {Promise<string>} Generated text
	 */
	async generateNarrationWithPosition(systemPrompt, userPrompt, position, options = {}) {
		// Intro and outro get more tokens for richer narration
		const maxTokens = position === 'intro' || position === 'outro' ? 300 : 250;

		return this.generateNarration(systemPrompt, userPrompt, {
			...options,
			maxTokens
		});
	}
}
