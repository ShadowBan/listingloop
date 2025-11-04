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
 * Create callout markers on map
 * Shows where audio narrations will play along the route
 *
 * @param {google.maps.Map} map - Map instance
 * @param {Array} callouts - Array of callout objects with location and type
 * @returns {Array<google.maps.Marker>} Array of marker instances
 */
export function createCalloutMarkers(map, callouts) {
	const markers = [];

	// All callouts are blue - they're just audio narration points
	const calloutColor = '#3B82F6'; // Blue for all callouts

	callouts.forEach((callout, index) => {
		// Skip callouts without location data
		if (!callout.location?.lat || !callout.location?.lng) {
			console.warn(`Callout ${index} missing location data:`, callout);
			return;
		}

		const position = {
			lat: callout.location.lat,
			lng: callout.location.lng
		};

		// Create marker with custom icon (all blue)
		const marker = new google.maps.Marker({
			position: position,
			map: map,
			icon: {
				path: google.maps.SymbolPath.CIRCLE,
				scale: 6,
				fillColor: calloutColor,
				fillOpacity: 0.9,
				strokeColor: '#FFFFFF',
				strokeWeight: 2
			},
			title: callout.text?.substring(0, 100) || 'Callout', // Tooltip on hover
			zIndex: 100 // Below position marker but above route
		});

		// Add info window for click
		const infoWindow = new google.maps.InfoWindow({
			content: `
				<div style="max-width: 250px; padding: 8px;">
					<div style="font-weight: 600; margin-bottom: 4px; color: ${calloutColor};">
						${callout.type === 'city-entry' ? '🎬 Intro' :
						  callout.type === 'destination' ? '🎯 Outro' :
						  '📍 Callout'}
					</div>
					<div style="font-size: 14px; color: #374151;">
						${callout.text?.substring(0, 150) || 'Audio callout'}${callout.text?.length > 150 ? '...' : ''}
					</div>
				</div>
			`
		});

		// Open info window on click
		marker.addListener('click', () => {
			infoWindow.open(map, marker);
		});

		markers.push(marker);
	});

	return markers;
}

/**
 * Create start and end markers for the route
 * Shows the actual origin and destination points
 *
 * @param {google.maps.Map} map - Map instance
 * @param {string} encodedPolyline - Google-encoded polyline string
 * @returns {Object} Object with start and end marker instances
 */
export function createRouteEndpointMarkers(map, encodedPolyline) {
	const path = google.maps.geometry.encoding.decodePath(encodedPolyline);

	if (!path || path.length === 0) {
		return { start: null, end: null };
	}

	const startPosition = path[0];
	const endPosition = path[path.length - 1];

	// Create start marker (green)
	const startMarker = new google.maps.Marker({
		position: startPosition,
		map: map,
		icon: {
			path: google.maps.SymbolPath.CIRCLE,
			scale: 8,
			fillColor: '#10B981', // Green
			fillOpacity: 1,
			strokeColor: '#FFFFFF',
			strokeWeight: 2
		},
		title: 'Start',
		zIndex: 200
	});

	// Create end marker (red)
	const endMarker = new google.maps.Marker({
		position: endPosition,
		map: map,
		icon: {
			path: google.maps.SymbolPath.CIRCLE,
			scale: 8,
			fillColor: '#EF4444', // Red
			fillOpacity: 1,
			strokeColor: '#FFFFFF',
			strokeWeight: 2
		},
		title: 'Destination',
		zIndex: 200
	});

	return { start: startMarker, end: endMarker };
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
