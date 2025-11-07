/**
 * Base API client with standardized error handling, timeouts, and retry logic
 * Provides a foundation for all API adapters
 */

/**
 * Custom error class for API failures
 */
export class ApiError extends Error {
	constructor(message, code, status, details = null) {
		super(message);
		this.name = 'ApiError';
		this.code = code;
		this.status = status;
		this.details = details;
	}
}

/**
 * Retry configuration
 */
const DEFAULT_RETRY_CONFIG = {
	maxRetries: 2,
	retryDelay: 1000, // ms
	retryableStatuses: [408, 429, 500, 502, 503, 504]
};

/**
 * Sleep utility for retry delays
 */
function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Make an HTTP request with timeout, retry, and error handling
 *
 * @param {string} url - The URL to request
 * @param {Object} options - Fetch options
 * @param {number} [options.timeout=30000] - Request timeout in milliseconds
 * @param {boolean} [options.retry=true] - Whether to retry on failure
 * @param {Object} [options.retryConfig] - Retry configuration override
 * @returns {Promise<Response>} Fetch response
 * @throws {ApiError} On request failure
 */
export async function fetchWithRetry(url, options = {}) {
	const {
		timeout = 30000,
		retry = true,
		retryConfig = DEFAULT_RETRY_CONFIG,
		...fetchOptions
	} = options;

	const maxRetries = retry ? retryConfig.maxRetries : 0;
	let lastError;

	for (let attempt = 0; attempt <= maxRetries; attempt++) {
		try {
			// Create abort controller for timeout
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), timeout);

			const response = await fetch(url, {
				...fetchOptions,
				signal: controller.signal
			});

			clearTimeout(timeoutId);

			// If response is not ok, check if we should retry
			if (!response.ok) {
				const shouldRetry =
					attempt < maxRetries &&
					retryConfig.retryableStatuses.includes(response.status);

				if (shouldRetry) {
					await sleep(retryConfig.retryDelay * (attempt + 1)); // Exponential backoff
					continue;
				}

				// Not retrying, throw error
				let errorData;
				try {
					errorData = await response.json();
				} catch (parseError) {
					// Don't try to read the body again if json() already consumed it
					// Just use a generic error message
					errorData = {
						message: `Request failed with status ${response.status}`,
						parseError: parseError.message
					};
				}

				throw new ApiError(
					errorData.error?.message || errorData.message || 'Request failed',
					errorData.error?.code || 'REQUEST_FAILED',
					response.status,
					errorData.error?.details || errorData
				);
			}

			return response;
		} catch (error) {
			lastError = error;

			// Handle timeout
			if (error.name === 'AbortError') {
				const shouldRetry = attempt < maxRetries;
				if (shouldRetry) {
					await sleep(retryConfig.retryDelay * (attempt + 1));
					continue;
				}
				throw new ApiError('Request timeout', 'TIMEOUT', 408, { timeout });
			}

			// Handle network errors
			if (error.name === 'TypeError' && error.message.includes('fetch')) {
				const shouldRetry = attempt < maxRetries;
				if (shouldRetry) {
					await sleep(retryConfig.retryDelay * (attempt + 1));
					continue;
				}
				throw new ApiError('Network error', 'NETWORK_ERROR', 0, error.message);
			}

			// If it's already an ApiError, rethrow
			if (error instanceof ApiError) {
				throw error;
			}

			// Unknown error, check if we should retry
			const shouldRetry = attempt < maxRetries;
			if (!shouldRetry) {
				throw new ApiError(
					error.message || 'Unknown error',
					'UNKNOWN_ERROR',
					500,
					error
				);
			}

			await sleep(retryConfig.retryDelay * (attempt + 1));
		}
	}

	// Should never reach here, but just in case
	throw lastError;
}

/**
 * Make a JSON API request
 *
 * @param {string} url - The URL to request
 * @param {Object} options - Request options
 * @param {string} [options.method='GET'] - HTTP method
 * @param {Object} [options.body] - Request body (will be JSON.stringified)
 * @param {Object} [options.headers] - Additional headers
 * @param {number} [options.timeout] - Request timeout
 * @param {boolean} [options.retry] - Whether to retry
 * @returns {Promise<Object>} Parsed JSON response
 * @throws {ApiError} On request failure
 */
export async function jsonRequest(url, options = {}) {
	const { body, headers = {}, ...fetchOptions } = options;

	const requestOptions = {
		...fetchOptions,
		headers: {
			'Content-Type': 'application/json',
			...headers
		}
	};

	if (body) {
		requestOptions.body = JSON.stringify(body);
	}

	const response = await fetchWithRetry(url, requestOptions);
	return await response.json();
}

/**
 * Build a URL with query parameters
 *
 * @param {string} baseUrl - Base URL
 * @param {Object} params - Query parameters
 * @returns {string} URL with query string
 */
export function buildUrl(baseUrl, params = {}) {
	const url = new URL(baseUrl);

	Object.entries(params).forEach(([key, value]) => {
		if (value !== null && value !== undefined) {
			url.searchParams.set(key, String(value));
		}
	});

	return url.toString();
}

/**
 * Create a standardized error response for SvelteKit endpoints
 *
 * @param {string} code - Error code
 * @param {string} message - User-friendly error message
 * @param {*} details - Additional error details
 * @param {number} status - HTTP status code
 * @returns {Object} Error response object
 */
export function createErrorResponse(code, message, details = null, status = 500) {
	return {
		error: {
			code,
			message,
			...(details && { details })
		},
		status
	};
}
