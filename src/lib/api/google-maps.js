/**
 * Google Maps Platform Adapter
 * Provides typed, reusable functions for Google Maps APIs
 * - Directions API
 * - Geocoding API
 */

import { buildUrl, fetchWithRetry, ApiError } from './client.js';

/**
 * Google Maps API client
 */
export class GoogleMapsClient {
	constructor(apiKey) {
		if (!apiKey) {
			throw new Error('Google Maps API key is required');
		}
		this.apiKey = apiKey;
	}

	/**
	 * Get driving directions between two locations
	 *
	 * @param {string} origin - Starting location (address or place name)
	 * @param {string} destination - Ending location (address or place name)
	 * @param {Object} [options] - Additional options
	 * @param {string} [options.mode='driving'] - Travel mode
	 * @param {string} [options.units='metric'] - Unit system
	 * @returns {Promise<Object>} Directions response with routes
	 * @throws {ApiError} If directions request fails
	 */
	async getDirections(origin, destination, options = {}) {
		const { mode = 'driving', units = 'metric' } = options;

		const url = buildUrl('https://maps.googleapis.com/maps/api/directions/json', {
			origin,
			destination,
			mode,
			units,
			key: this.apiKey
		});

		try {
			const response = await fetchWithRetry(url, {
				timeout: 15000
			});

			const data = await response.json();

			// Google Maps API returns 200 even for errors, check status field
			if (data.status !== 'OK') {
				// Handle specific error cases
				if (data.status === 'ZERO_RESULTS' || data.status === 'NOT_FOUND') {
					throw new ApiError(
						'No route found between these locations',
						'ROUTE_NOT_FOUND',
						404,
						{ googleStatus: data.status }
					);
				}

				if (data.status === 'REQUEST_DENIED') {
					throw new ApiError(
						'Google Maps API access denied. Check API key configuration.',
						'API_ACCESS_DENIED',
						403,
						{ googleStatus: data.status, message: data.error_message }
					);
				}

				if (data.status === 'OVER_QUERY_LIMIT') {
					throw new ApiError(
						'Google Maps API quota exceeded',
						'QUOTA_EXCEEDED',
						429,
						{ googleStatus: data.status }
					);
				}

				// Generic error
				throw new ApiError(
					data.error_message || 'Failed to retrieve route',
					'ROUTE_SERVICE_ERROR',
					500,
					{ googleStatus: data.status }
				);
			}

			return data;
		} catch (error) {
			if (error instanceof ApiError) {
				throw error;
			}
			throw new ApiError(
				'Failed to connect to Google Maps Directions API',
				'DIRECTIONS_REQUEST_FAILED',
				500,
				error.message
			);
		}
	}

	/**
	 * Forward geocode an address to get coordinates and location information
	 *
	 * @param {string} address - Address or place name to geocode
	 * @returns {Promise<Object>} Geocoding response with results
	 * @throws {ApiError} If geocoding request fails
	 */
	async geocode(address) {
		const url = buildUrl('https://maps.googleapis.com/maps/api/geocode/json', {
			address,
			key: this.apiKey
		});

		try {
			const response = await fetchWithRetry(url, {
				timeout: 10000
			});

			const data = await response.json();

			// Check for errors
			if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
				if (data.status === 'REQUEST_DENIED') {
					throw new ApiError(
						'Google Maps API access denied. Check API key configuration.',
						'API_ACCESS_DENIED',
						403,
						{ googleStatus: data.status, message: data.error_message }
					);
				}

				throw new ApiError(
					data.error_message || 'Failed to geocode address',
					'GEOCODING_ERROR',
					500,
					{ googleStatus: data.status }
				);
			}

			return data;
		} catch (error) {
			if (error instanceof ApiError) {
				throw error;
			}
			throw new ApiError(
				'Failed to connect to Google Maps Geocoding API',
				'GEOCODING_REQUEST_FAILED',
				500,
				error.message
			);
		}
	}

	/**
	 * Reverse geocode coordinates to get address information
	 *
	 * @param {number} lat - Latitude
	 * @param {number} lng - Longitude
	 * @returns {Promise<Object>} Geocoding response with results
	 * @throws {ApiError} If geocoding request fails
	 */
	async reverseGeocode(lat, lng) {
		const url = buildUrl('https://maps.googleapis.com/maps/api/geocode/json', {
			latlng: `${lat},${lng}`,
			key: this.apiKey
		});

		try {
			const response = await fetchWithRetry(url, {
				timeout: 10000
			});

			const data = await response.json();

			// Check for errors
			if (data.status !== 'OK' && data.status !== 'ZERO_RESULTS') {
				throw new ApiError(
					data.error_message || 'Failed to reverse geocode coordinates',
					'REVERSE_GEOCODING_ERROR',
					500,
					{ googleStatus: data.status }
				);
			}

			return data;
		} catch (error) {
			if (error instanceof ApiError) {
				throw error;
			}
			throw new ApiError(
				'Failed to connect to Google Maps Geocoding API',
				'GEOCODING_REQUEST_FAILED',
				500,
				error.message
			);
		}
	}

	/**
	 * Extract locality (city/town) name from geocoding result
	 *
	 * @param {Object} geocodeResult - Result from reverseGeocode()
	 * @returns {string|null} Locality name or null
	 */
	extractLocality(geocodeResult) {
		if (!geocodeResult || !geocodeResult.address_components) {
			return null;
		}

		for (const component of geocodeResult.address_components) {
			// Prefer locality (city/town)
			if (component.types.includes('locality')) {
				return component.long_name;
			}
		}

		// Fallback to sublocality (neighborhood)
		for (const component of geocodeResult.address_components) {
			if (
				component.types.includes('sublocality') ||
				component.types.includes('sublocality_level_1')
			) {
				return component.long_name;
			}
		}

		return null;
	}

	/**
	 * Get locality name for coordinates (convenience method)
	 *
	 * @param {number} lat - Latitude
	 * @param {number} lng - Longitude
	 * @returns {Promise<string|null>} Locality name or null
	 */
	async getLocalityForCoordinates(lat, lng) {
		try {
			const data = await this.reverseGeocode(lat, lng);
			if (!data || !data.results || data.results.length === 0) return null;
			return this.extractLocality(data.results[0]);
		} catch (error) {
			// Graceful degradation - log warning but don't fail
			console.warn('Failed to get locality for coordinates:', error.message);
			return null;
		}
	}
}
