/**
 * Location Enrichment Service
 * Combines Wikipedia and Google Places data to enrich location information
 * for better, more contextual narrations
 */

import { WikipediaClient } from './wikipedia.js';
import { GooglePlacesClient } from './google-places.js';

/**
 * Enrichment service that combines multiple data sources
 */
export class EnrichmentService {
	constructor(googleMapsApiKey) {
		this.wikipediaClient = new WikipediaClient();
		this.placesClient = googleMapsApiKey ? new GooglePlacesClient(googleMapsApiKey) : null;
	}

	/**
	 * Get enriched data for a location
	 * Combines Wikipedia article data and nearby Google Places attractions
	 *
	 * @param {string} locationName - Name of the location (e.g., "Seattle, Washington")
	 * @param {Object} [coordinates] - Optional coordinates {lat, lng}
	 * @param {Object} [options] - Enrichment options
	 * @param {boolean} [options.includeWikipedia=true] - Fetch Wikipedia data
	 * @param {boolean} [options.includePlaces=true] - Fetch Google Places data
	 * @param {number} [options.placesRadius=8000] - Radius for places search (meters)
	 * @param {number} [options.placesLimit=5] - Max number of places
	 * @param {Array<string>} [options.placeTypes] - Specific place types to search for (theme-based)
	 * @returns {Promise<Object>} Enrichment data
	 */
	async enrichLocation(locationName, coordinates = null, options = {}) {
		const {
			includeWikipedia = true,
			includePlaces = true,
			placesRadius = 8000,
			placesLimit = 5,
			placeTypes = []
		} = options;

		const enrichmentData = {
			enriched: false,
			wikipedia: null,
			nearbyPlaces: []
		};

		try {
			// Fetch Wikipedia and Places data in parallel (if coordinates available)
			const promises = [];

			if (includeWikipedia) {
				promises.push(
					this.wikipediaClient
						.getLocationEnrichment(locationName)
						.catch((error) => {
							console.warn('Wikipedia enrichment failed:', error.message);
							return null;
						})
				);
			} else {
				promises.push(Promise.resolve(null));
			}

			if (includePlaces && coordinates && this.placesClient) {
				promises.push(
					this.placesClient
						.getLocationEnrichment(coordinates.lat, coordinates.lng, {
							radius: placesRadius,
							limit: placesLimit,
							types: placeTypes.length > 0 ? placeTypes : undefined
						})
						.catch((error) => {
							console.warn('Places enrichment failed:', error.message);
							return { nearbyPlaces: [] };
						})
				);
			} else {
				promises.push(Promise.resolve({ nearbyPlaces: [] }));
			}

			const [wikipediaData, placesData] = await Promise.all(promises);

			// Merge results
			enrichmentData.wikipedia = wikipediaData;
			enrichmentData.nearbyPlaces = placesData?.nearbyPlaces || [];
			enrichmentData.enriched = !!(wikipediaData || enrichmentData.nearbyPlaces.length > 0);

			return enrichmentData;
		} catch (error) {
			console.error('Enrichment service error:', error);
			return enrichmentData; // Return empty enrichment on error
		}
	}

	/**
	 * Enrich multiple locations in batch
	 * Useful for enriching all callout locations at once
	 *
	 * @param {Array<{name: string, coordinates?: {lat: number, lng: number}}>} locations
	 * @param {Object} [options] - Enrichment options
	 * @returns {Promise<Array<Object>>} Array of enrichment data
	 */
	async enrichBatch(locations, options = {}) {
		// Enrich all locations in parallel
		const enrichmentPromises = locations.map((location) =>
			this.enrichLocation(location.name, location.coordinates, options)
		);

		try {
			return await Promise.all(enrichmentPromises);
		} catch (error) {
			console.error('Batch enrichment error:', error);
			// Return empty enrichments for all locations on error
			return locations.map(() => ({
				enriched: false,
				wikipedia: null,
				nearbyPlaces: []
			}));
		}
	}

	/**
	 * Smart enrichment: only enrich if location seems significant enough
	 * Checks if location name is likely a city/town or if coordinates are provided
	 *
	 * @param {string} locationName - Location name
	 * @param {Object} [coordinates] - Coordinates {lat, lng}
	 * @param {Object} [options] - Options
	 * @returns {Promise<Object>} Enrichment data
	 */
	async smartEnrich(locationName, coordinates = null, options = {}) {
		// Skip enrichment for generic/small locations
		if (!locationName || locationName.length < 3) {
			return {
				enriched: false,
				wikipedia: null,
				nearbyPlaces: []
			};
		}

		// Skip enrichment for street addresses (contains numbers at start)
		if (/^\d+\s/.test(locationName)) {
			return {
				enriched: false,
				wikipedia: null,
				nearbyPlaces: []
			};
		}

		// Proceed with normal enrichment
		return this.enrichLocation(locationName, coordinates, options);
	}
}

/**
 * Create an enrichment service instance
 *
 * @param {string} [googleMapsApiKey] - Google Maps API key (optional, for Places API)
 * @returns {EnrichmentService} Enrichment service
 */
export function createEnrichmentService(googleMapsApiKey) {
	return new EnrichmentService(googleMapsApiKey);
}
