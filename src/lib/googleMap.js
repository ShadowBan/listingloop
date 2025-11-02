/**
 * Google Maps integration utilities
 * Implements FR-012 through FR-015 (map display and visualization)
 */

/**
 * Initialize Google Maps instance
 * FR-012: Display interactive map with route polyline
 *
 * @param {HTMLElement} mapElement - DOM element to render map into
 * @param {Object} options - Map configuration options
 * @returns {google.maps.Map} Initialized map instance
 */
export function initializeMap(mapElement, options = {}) {
	const defaultOptions = {
		zoom: 12,
		center: { lat: 47.6062, lng: -122.3321 }, // Default: Seattle
		mapTypeControl: false,
		streetViewControl: false,
		fullscreenControl: false,
		zoomControl: true,
		styles: [
			{
				featureType: 'poi',
				stylers: [{ visibility: 'off' }] // Hide points of interest for cleaner map
			}
		],
		...options
	};

	const map = new google.maps.Map(mapElement, defaultOptions);
	return map;
}

/**
 * Render route polyline on map
 * FR-012: Display complete route polyline
 *
 * @param {google.maps.Map} map - Map instance
 * @param {string} encodedPolyline - Google-encoded polyline string
 * @returns {google.maps.Polyline} Polyline instance
 */
export function renderPolyline(map, encodedPolyline) {
	const path = google.maps.geometry.encoding.decodePath(encodedPolyline);

	const polyline = new google.maps.Polyline({
		path: path,
		geodesic: true,
		strokeColor: '#4285F4', // Google blue
		strokeOpacity: 1.0,
		strokeWeight: 4,
		map: map
	});

	// Fit map bounds to show entire route
	const bounds = new google.maps.LatLngBounds();
	path.forEach(point => bounds.extend(point));
	map.fitBounds(bounds);

	return polyline;
}

/**
 * Manage user position marker on map
 * FR-013: Display marker for current position
 * FR-015: Update marker in real-time
 *
 * @param {google.maps.Map} map - Map instance
 * @returns {Object} Marker manager with update() method
 */
export function createPositionMarker(map) {
	let marker = null;

	return {
		/**
		 * Update marker position (creates marker if it doesn't exist)
		 * @param {Object} position - {lat, lng}
		 */
		update(position) {
			if (!marker) {
				// Create marker on first update
				marker = new google.maps.Marker({
					position: position,
					map: map,
					icon: {
						path: google.maps.SymbolPath.CIRCLE,
						scale: 8,
						fillColor: '#4285F4',
						fillOpacity: 1,
						strokeColor: '#FFFFFF',
						strokeWeight: 2
					},
					zIndex: 1000 // Ensure marker is above route
				});
			} else {
				// Update existing marker position
				marker.setPosition(position);
			}
		},

		/**
		 * Remove marker from map
		 */
		remove() {
			if (marker) {
				marker.setMap(null);
				marker = null;
			}
		},

		/**
		 * Get marker instance
		 */
		getMarker() {
			return marker;
		}
	};
}
