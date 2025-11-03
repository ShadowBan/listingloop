/**
 * OpenWeather API Adapter
 * Provides typed, reusable functions for OpenWeather APIs
 * - Current Weather API
 * - Geocoding API
 */

import { buildUrl, fetchWithRetry } from './client.js';

/**
 * OpenWeather API client
 */
export class OpenWeatherClient {
	constructor(apiKey) {
		this.apiKey = apiKey; // Can be null - weather is optional
	}

	/**
	 * Check if the client is configured
	 */
	isConfigured() {
		return !!this.apiKey;
	}

	/**
	 * Get current weather for coordinates
	 *
	 * @param {number} lat - Latitude
	 * @param {number} lng - Longitude
	 * @param {Object} [options] - Additional options
	 * @param {string} [options.units='imperial'] - Units system
	 * @returns {Promise<Object|null>} Weather data or null if unavailable
	 */
	async getCurrentWeather(lat, lng, options = {}) {
		if (!this.isConfigured()) {
			return null; // Graceful degradation
		}

		const { units = 'imperial' } = options;

		const url = buildUrl('https://api.openweathermap.org/data/2.5/weather', {
			lat,
			lon: lng, // Note: OpenWeather uses 'lon' not 'lng'
			appid: this.apiKey,
			units
		});

		try {
			const response = await fetchWithRetry(url, {
				timeout: 10000,
				retry: false // Don't retry weather failures
			});

			const data = await response.json();

			// Extract relevant weather info
			return {
				temp: Math.round(data.main.temp),
				description: data.weather[0].description,
				conditions: data.weather[0].main // Clear, Clouds, Rain, etc.
			};
		} catch (error) {
			// Graceful degradation - weather is optional
			console.warn('OpenWeather API error:', error.message);
			return null;
		}
	}

	/**
	 * Reverse geocode coordinates to get location details
	 *
	 * @param {number} lat - Latitude
	 * @param {number} lng - Longitude
	 * @returns {Promise<Object|null>} Location details or null if unavailable
	 */
	async reverseGeocode(lat, lng) {
		if (!this.isConfigured()) {
			return null; // Graceful degradation
		}

		const url = buildUrl('https://api.openweathermap.org/geo/1.0/reverse', {
			lat,
			lon: lng, // Note: OpenWeather uses 'lon' not 'lng'
			limit: 1,
			appid: this.apiKey
		});

		try {
			const response = await fetchWithRetry(url, {
				timeout: 10000,
				retry: false // Don't retry geocoding failures
			});

			const data = await response.json();

			if (data.length === 0) {
				return null;
			}

			const location = data[0];
			return {
				city: location.name,
				state: location.state,
				country: location.country
			};
		} catch (error) {
			// Graceful degradation - location details are optional
			console.warn('OpenWeather Geocoding API error:', error.message);
			return null;
		}
	}

	/**
	 * Get both weather and location details for coordinates (convenience method)
	 *
	 * @param {number} lat - Latitude
	 * @param {number} lng - Longitude
	 * @param {Object} [options] - Options for weather request
	 * @returns {Promise<{weather: Object|null, location: Object|null}>} Combined data
	 */
	async getWeatherAndLocation(lat, lng, options = {}) {
		// Fetch both in parallel if API is configured
		if (!this.isConfigured()) {
			return { weather: null, location: null };
		}

		const [weather, location] = await Promise.all([
			this.getCurrentWeather(lat, lng, options),
			this.reverseGeocode(lat, lng)
		]);

		return { weather, location };
	}
}
