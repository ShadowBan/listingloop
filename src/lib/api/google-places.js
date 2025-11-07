/**
 * Google Places API Adapter
 * Provides typed, reusable functions for Google Places API
 * - Search for nearby places
 * - Get place details
 * - Find points of interest
 */

import { buildUrl, fetchWithRetry, ApiError } from './client.js';

/**
 * Google Places API client
 */
export class GooglePlacesClient {
	constructor(apiKey) {
		if (!apiKey) {
			throw new Error('Google Places API key is required');
		}
		this.apiKey = apiKey;
	}

	/**
	 * Search for nearby places around a location
	 *
	 * @param {number} lat - Latitude
	 * @param {number} lng - Longitude
	 * @param {Object} [options] - Search options
	 * @param {number} [options.radius=5000] - Search radius in meters (max 50000)
	 * @param {string} [options.type] - Place type filter (e.g., 'tourist_attraction', 'museum')
	 * @param {string} [options.keyword] - Keyword to search for
	 * @param {number} [options.minRating=3.5] - Minimum rating filter
	 * @param {number} [options.limit=10] - Maximum number of results
	 * @returns {Promise<Array<Object>>} Array of places
	 */
	async searchNearby(lat, lng, options = {}) {
		const {
			radius = 5000,
			type = 'tourist_attraction',
			keyword,
			minRating = 3.5,
			limit = 10
		} = options;

		const url = buildUrl('https://maps.googleapis.com/maps/api/place/nearbysearch/json', {
			location: `${lat},${lng}`,
			radius,
			type,
			...(keyword && { keyword }),
			key: this.apiKey
		});

		try {
			const response = await fetchWithRetry(url, {
				timeout: 15000,
				retry: false // Don't retry Places API calls
			});

			const data = await response.json();

			// Check API status
			if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
				if (data.status === 'REQUEST_DENIED') {
					throw new ApiError(
						'Google Places API access denied. Check API key and enabled APIs.',
						'API_ACCESS_DENIED',
						403,
						{ googleStatus: data.status, message: data.error_message }
					);
				}

				if (data.status === 'OVER_QUERY_LIMIT') {
					throw new ApiError(
						'Google Places API quota exceeded',
						'QUOTA_EXCEEDED',
						429,
						{ googleStatus: data.status }
					);
				}

				console.warn('Places API returned status:', data.status);
			}

			if (data.status === 'ZERO_RESULTS' || !data.results) {
				return []; // No places found
			}

			// Filter by rating and limit results
			const places = data.results
				.filter((place) => !minRating || (place.rating && place.rating >= minRating))
				.slice(0, limit)
				.map((place) => ({
					name: place.name,
					rating: place.rating || null,
					userRatingsTotal: place.user_ratings_total || 0,
					vicinity: place.vicinity || null,
					types: place.types || [],
					location: place.geometry?.location || null,
					placeId: place.place_id,
					photos: place.photos?.length > 0 ? place.photos : null
				}));

			return places;
		} catch (error) {
			if (error instanceof ApiError) {
				throw error;
			}
			console.warn('Google Places API error:', error.message);
			return []; // Graceful degradation
		}
	}

	/**
	 * Get notable nearby places for narration enrichment
	 * Focuses on tourist attractions, landmarks, museums, parks
	 *
	 * @param {number} lat - Latitude
	 * @param {number} lng - Longitude
	 * @param {Object} [options] - Options
	 * @param {number} [options.radius=8000] - Search radius in meters
	 * @param {number} [options.limit=5] - Max number of places
	 * @returns {Promise<Array<Object>>} Notable places
	 */
	async getNearbyAttractions(lat, lng, options = {}) {
		const { radius = 8000, limit = 5 } = options;

		// Search for multiple types in parallel
		const [attractions, landmarks, museums, parks] = await Promise.all([
			this.searchNearby(lat, lng, {
				radius,
				type: 'tourist_attraction',
				minRating: 4.0,
				limit: 3
			}),
			this.searchNearby(lat, lng, {
				radius,
				type: 'point_of_interest',
				minRating: 4.0,
				limit: 3
			}),
			this.searchNearby(lat, lng, {
				radius,
				type: 'museum',
				minRating: 4.0,
				limit: 2
			}),
			this.searchNearby(lat, lng, {
				radius,
				type: 'park',
				minRating: 4.0,
				limit: 2
			})
		]);

		// Combine and deduplicate by place_id
		const allPlaces = [...attractions, ...landmarks, ...museums, ...parks];
		const uniquePlaces = new Map();

		allPlaces.forEach((place) => {
			if (!uniquePlaces.has(place.placeId)) {
				uniquePlaces.set(place.placeId, place);
			}
		});

		// Sort by rating and user count, take top N
		return Array.from(uniquePlaces.values())
			.sort((a, b) => {
				// Sort by rating first, then by number of ratings
				const ratingDiff = (b.rating || 0) - (a.rating || 0);
				if (Math.abs(ratingDiff) > 0.1) return ratingDiff;
				return (b.userRatingsTotal || 0) - (a.userRatingsTotal || 0);
			})
			.slice(0, limit);
	}

	/**
	 * Get place details by place ID
	 *
	 * @param {string} placeId - Google Place ID
	 * @param {Object} [options] - Options
	 * @param {string[]} [options.fields] - Fields to retrieve
	 * @returns {Promise<Object|null>} Place details
	 */
	async getPlaceDetails(placeId, options = {}) {
		const {
			fields = [
				'name',
				'rating',
				'formatted_address',
				'geometry',
				'types',
				'website',
				'opening_hours',
				'editorial_summary'
			]
		} = options;

		const url = buildUrl('https://maps.googleapis.com/maps/api/place/details/json', {
			place_id: placeId,
			fields: fields.join(','),
			key: this.apiKey
		});

		try {
			const response = await fetchWithRetry(url, {
				timeout: 10000,
				retry: false
			});

			const data = await response.json();

			if (data.status !== 'OK' || !data.result) {
				return null;
			}

			return data.result;
		} catch (error) {
			console.warn('Place details error:', error.message);
			return null;
		}
	}

	/**
	 * Get enrichment data for a location including nearby attractions
	 * This is the main method used for narration enrichment
	 *
	 * @param {number} lat - Latitude
	 * @param {number} lng - Longitude
	 * @param {Object} [options] - Options
	 * @param {number} [options.radius=8000] - Search radius
	 * @param {number} [options.limit=5] - Max attractions
	 * @param {Array<string>} [options.types] - Specific place types to search for (theme-based)
	 * @returns {Promise<Object>} Enrichment data
	 */
	async getLocationEnrichment(lat, lng, options = {}) {
		try {
			const { types } = options;

			let nearbyPlaces;

			// If specific types are provided (theme-based), search for those
			if (types && types.length > 0) {
				// Search for each type in parallel
				const searchPromises = types.map(type =>
					this.searchNearby(lat, lng, {
						radius: options.radius || 8000,
						type,
						minRating: 3.5,
						limit: 3
					})
				);

				const results = await Promise.all(searchPromises);
				const allPlaces = results.flat();

				// Deduplicate by place_id
				const uniquePlaces = new Map();
				allPlaces.forEach((place) => {
					if (!uniquePlaces.has(place.placeId)) {
						uniquePlaces.set(place.placeId, place);
					}
				});

				// Sort by rating and take top N
				nearbyPlaces = Array.from(uniquePlaces.values())
					.sort((a, b) => {
						const ratingDiff = (b.rating || 0) - (a.rating || 0);
						if (Math.abs(ratingDiff) > 0.1) return ratingDiff;
						return (b.userRatingsTotal || 0) - (a.userRatingsTotal || 0);
					})
					.slice(0, options.limit || 5);
			} else {
				// Default: search for general attractions
				nearbyPlaces = await this.getNearbyAttractions(lat, lng, options);
			}

			return {
				nearbyPlaces: nearbyPlaces.map((place) => ({
					name: place.name,
					rating: place.rating,
					userRatingsTotal: place.userRatingsTotal,
					vicinity: place.vicinity,
					types: place.types
				}))
			};
		} catch (error) {
			console.warn('Places enrichment error:', error.message);
			return { nearbyPlaces: [] };
		}
	}
}
