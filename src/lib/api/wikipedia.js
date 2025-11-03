/**
 * Wikipedia API Adapter
 * Provides typed, reusable functions for Wikipedia API
 * - Search for articles
 * - Get article summaries and extracts
 */

import { buildUrl, fetchWithRetry } from './client.js';

/**
 * Wikipedia API client
 */
export class WikipediaClient {
	constructor() {
		this.baseUrl = 'https://en.wikipedia.org/w/api.php';
	}

	/**
	 * Search Wikipedia for articles matching a query
	 *
	 * @param {string} query - Search query (e.g., "Seattle")
	 * @param {Object} [options] - Search options
	 * @param {number} [options.limit=5] - Max number of results
	 * @returns {Promise<Array<Object>|null>} Search results or null if not found
	 */
	async search(query, options = {}) {
		const { limit = 5 } = options;

		const url = buildUrl(this.baseUrl, {
			action: 'opensearch',
			search: query,
			limit,
			format: 'json',
			origin: '*' // Required for CORS
		});

		try {
			const response = await fetchWithRetry(url, {
				timeout: 10000,
				retry: false // Don't retry searches
			});

			const data = await response.json();

			// OpenSearch API returns: [query, [titles], [descriptions], [urls]]
			if (!data || !data[1] || data[1].length === 0) {
				return null; // No results found
			}

			const [, titles, descriptions, urls] = data;

			return titles.map((title, i) => ({
				title,
				description: descriptions[i] || null,
				url: urls[i] || null
			}));
		} catch (error) {
			console.warn('Wikipedia search error:', error.message);
			return null; // Graceful degradation
		}
	}

	/**
	 * Get article summary and extract for a specific title
	 *
	 * @param {string} title - Article title (e.g., "Seattle")
	 * @param {Object} [options] - Options
	 * @param {number} [options.sentences=3] - Number of sentences in extract
	 * @returns {Promise<Object|null>} Article data or null if not found
	 */
	async getArticleSummary(title, options = {}) {
		const { sentences = 3 } = options;

		const url = buildUrl(this.baseUrl, {
			action: 'query',
			titles: title,
			prop: 'extracts|pageimages',
			exsentences: sentences,
			explaintext: true, // Plain text, not HTML
			piprop: 'thumbnail',
			pithumbsize: 300,
			format: 'json',
			origin: '*'
		});

		try {
			const response = await fetchWithRetry(url, {
				timeout: 10000,
				retry: false
			});

			const data = await response.json();

			if (!data.query || !data.query.pages) {
				return null;
			}

			// Wikipedia returns pages as an object with page IDs as keys
			const pages = Object.values(data.query.pages);
			const page = pages[0];

			// Check if page exists (missing pages have pageid -1)
			if (!page || page.pageid === -1 || page.missing) {
				return null;
			}

			return {
				title: page.title,
				extract: page.extract || null,
				thumbnail: page.thumbnail?.source || null,
				url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`
			};
		} catch (error) {
			console.warn('Wikipedia article fetch error:', error.message);
			return null;
		}
	}

	/**
	 * Search and get summary in one call (convenience method)
	 *
	 * @param {string} query - Search query
	 * @param {Object} [options] - Options
	 * @param {number} [options.sentences=3] - Number of sentences in extract
	 * @returns {Promise<Object|null>} Article summary or null
	 */
	async searchAndGetSummary(query, options = {}) {
		// First search for the article
		const searchResults = await this.search(query, { limit: 1 });

		if (!searchResults || searchResults.length === 0) {
			return null;
		}

		// Get the summary for the first result
		const firstResult = searchResults[0];
		const summary = await this.getArticleSummary(firstResult.title, options);

		if (!summary) {
			return null;
		}

		// Merge search result description with summary
		return {
			...summary,
			description: firstResult.description || summary.extract?.substring(0, 150) || null
		};
	}

	/**
	 * Get enrichment data for a location
	 * This is the main method used for narration enrichment
	 *
	 * @param {string} locationName - Location name (e.g., "Seattle, Washington")
	 * @returns {Promise<Object|null>} Enrichment data or null
	 */
	async getLocationEnrichment(locationName) {
		try {
			// Try to get article summary
			const data = await this.searchAndGetSummary(locationName, { sentences: 4 });

			if (!data) {
				return null;
			}

			return {
				title: data.title,
				description: data.description,
				extract: data.extract,
				thumbnail: data.thumbnail,
				url: data.url
			};
		} catch (error) {
			console.warn('Wikipedia enrichment error:', error.message);
			return null;
		}
	}
}
