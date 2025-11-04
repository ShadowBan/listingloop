/**
 * OpenAI API Adapter
 * Provides typed, reusable functions for OpenAI's chat completion API
 * - Generate narration text with GPT models
 * - Configurable temperature, tokens, and model selection
 */

import OpenAI from 'openai';
import { ApiError } from './client.js';

/**
 * OpenAI client for narration generation
 */
export class OpenAIClient {
	constructor(apiKey) {
		if (!apiKey) {
			throw new Error('OpenAI API key is required');
		}
		this.client = new OpenAI({ apiKey });
	}

	/**
	 * Generate narration text using OpenAI chat completion
	 *
	 * @param {string} systemPrompt - System instructions for the AI
	 * @param {string} userPrompt - User's narration request
	 * @param {Object} [options] - Generation options
	 * @param {string} [options.model='gpt-4o-mini'] - OpenAI model to use
	 * @param {number} [options.maxTokens=250] - Maximum tokens to generate
	 * @param {number} [options.temperature=0.8] - Creativity level (0-2)
	 * @param {number} [options.topP=1.0] - Nucleus sampling parameter
	 * @returns {Promise<string>} Generated narration text
	 */
	async generateNarration(systemPrompt, userPrompt, options = {}) {
		const {
			model = 'gpt-4o-mini',
			maxTokens = 250,
			temperature = 0.8,
			topP = 1.0
		} = options;

		try {
			const completion = await this.client.chat.completions.create({
				model,
				messages: [
					{ role: 'system', content: systemPrompt },
					{ role: 'user', content: userPrompt }
				],
				max_tokens: maxTokens,
				temperature,
				top_p: topP
			});

			const text = completion.choices[0]?.message?.content?.trim();

			if (!text) {
				throw new ApiError(
					'OpenAI returned empty response',
					'EMPTY_RESPONSE',
					500,
					{ model }
				);
			}

			return text;
		} catch (error) {
			// Handle OpenAI-specific errors
			if (error.status === 401) {
				throw new ApiError(
					'OpenAI API key is invalid',
					'INVALID_API_KEY',
					401,
					{ provider: 'openai' }
				);
			}

			if (error.status === 429) {
				throw new ApiError(
					'OpenAI rate limit exceeded',
					'RATE_LIMIT_EXCEEDED',
					429,
					{ provider: 'openai' }
				);
			}

			if (error.status === 500 || error.status === 503) {
				throw new ApiError(
					'OpenAI service unavailable',
					'SERVICE_UNAVAILABLE',
					503,
					{ provider: 'openai' }
				);
			}

			// Re-throw ApiError instances
			if (error instanceof ApiError) {
				throw error;
			}

			// Generic error
			throw new ApiError(
				'OpenAI generation failed',
				'GENERATION_ERROR',
				500,
				{ provider: 'openai', message: error.message }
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
