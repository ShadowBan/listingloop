<script>
	import { onMount, onDestroy } from 'svelte';
	import { page } from '$app/stores';
	import { initializeMap, renderPolyline, createPositionMarker, createCalloutMarkers, createRouteEndpointMarkers } from '$lib/googleMap.js';
	import { createAudioPlayer } from '$lib/audioPlayer.js';
	import { createTriggerEngine } from '$lib/triggerEngine.js';
	import { projectToRoute, buildDistanceTable, decodePolyline } from '$lib/geo.js';
	import { PUBLIC_GOOGLE_MAPS_API_KEY } from '$env/static/public';

	let drivePack = $page.state?.drivePack || null;

	// Map and tracking state
	let mapElement;
	let map;
	let positionMarker;
	let calloutMarkers = [];
	let watchId;

	// Audio system
	let audioPlayer;
	let triggerEngine;

	// User state
	let isDriveStarted = false;
	let currentPosition = null;
	let currentStep = null;
	let currentStepIndex = 0;
	let distanceToNextStep = '';

	// Audio playback state
	let isPlaying = false;
	let currentCallout = null;

	// Location permission state
	let locationError = null;

	// Processed route data
	let distanceTable = [];
	let totalDistance = 0;

	// UI state
	let showStepsList = false;

	// Simulation state
	let isSimulating = false;
	let simulationInterval = null;
	let simulationIndex = 0;
	let simulationSpeed = 1; // 1x, 2x, 4x
	let simulationPausedForAudio = false;

	onMount(async () => {
		if (!drivePack) {
			window.location.href = '/';
			return;
		}

		await loadGoogleMaps();

		audioPlayer = createAudioPlayer();
		triggerEngine = createTriggerEngine({
			callouts: drivePack.callouts,
			rules: drivePack.rules
		});

		audioPlayer.on('started', handleAudioStarted);
		audioPlayer.on('ended', handleAudioEnded);
		audioPlayer.on('paused', handleAudioPaused);
		audioPlayer.on('resumed', handleAudioResumed);

		const points = decodePolyline(drivePack.polyline);
		distanceTable = buildDistanceTable(points);
		totalDistance = distanceTable[distanceTable.length - 1]?.distFromStartM || 0;

		// Debug: Log all callouts and route info
		console.log('📍 Callouts configured:', drivePack.callouts.map(c => ({
			id: c.id,
			offset_m: c.offset_m,
			range_m: c.range_m,
			trigger_zone: `${c.offset_m - c.range_m}m - ${c.offset_m + c.range_m}m`,
			type: c.type,
			text_preview: c.text.substring(0, 40) + '...'
		})));
		console.log('📏 Route info:', {
			totalPoints: distanceTable.length,
			totalDistance: Math.round(totalDistance) + 'm',
			avgPointSpacing: Math.round(totalDistance / distanceTable.length) + 'm'
		});
		console.log('⏱️ Gap rule:', drivePack.rules.minGapMs, 'ms');

		initializeMapView();
	});

	onDestroy(() => {
		if (watchId) {
			navigator.geolocation.clearWatch(watchId);
		}
		if (audioPlayer) {
			audioPlayer.stop();
		}
		if (simulationInterval) {
			clearInterval(simulationInterval);
		}
	});

	async function loadGoogleMaps() {
		if (window.google?.maps) return;
		return new Promise((resolve, reject) => {
			const script = document.createElement('script');
			script.src = `https://maps.googleapis.com/maps/api/js?key=${PUBLIC_GOOGLE_MAPS_API_KEY}&libraries=geometry&loading=async`;
			script.async = true;
			script.defer = true;
			script.onload = resolve;
			script.onerror = reject;
			document.head.appendChild(script);
		});
	}

	function initializeMapView() {
		map = initializeMap(mapElement, { zoom: 13 });
		renderPolyline(map, drivePack.polyline);
		positionMarker = createPositionMarker(map);

		// Create start (green) and end (red) markers for the route
		createRouteEndpointMarkers(map, drivePack.polyline);

		// Create markers for all callout locations (all blue)
		calloutMarkers = createCalloutMarkers(map, drivePack.callouts);
		console.log(`🎯 Created ${calloutMarkers.length} callout markers on map`);

		if (drivePack.steps && drivePack.steps.length > 0) {
			currentStep = drivePack.steps[0];
			currentStepIndex = 0;
		}
	}

	async function startDrive() {
		audioPlayer.unlock();

		// Use normal gap enforcement for real driving (60s minimum)
		triggerEngine = createTriggerEngine({
			callouts: drivePack.callouts,
			rules: drivePack.rules
		});

		if ('geolocation' in navigator) {
			try {
				const position = await new Promise((resolve, reject) => {
					navigator.geolocation.getCurrentPosition(resolve, reject, {
						enableHighAccuracy: true,
						timeout: 10000,
						maximumAge: 0
					});
				});

				isDriveStarted = true;
				handlePositionUpdate(position);

				watchId = navigator.geolocation.watchPosition(
					handlePositionUpdate,
					handleLocationError,
					{
						enableHighAccuracy: true,
						timeout: 5000,
						maximumAge: 0
					}
				);
			} catch (error) {
				handleLocationError(error);
			}
		} else {
			locationError = 'Geolocation is not supported by your browser';
		}
	}

	function handlePositionUpdate(position) {
		const userPos = {
			lat: position.coords.latitude,
			lng: position.coords.longitude
		};

		currentPosition = userPos;

		if (positionMarker && map) {
			positionMarker.update(userPos);
		}

		const projection = projectToRoute(userPos, distanceTable);
		if (projection) {
			const { offset_m } = projection;
			updateCurrentStep(offset_m);

			const triggeredCallout = triggerEngine.onPosition(offset_m);
			if (triggeredCallout && audioPlayer) {
				console.log(`🎵 Triggered callout at ${offset_m}m:`, triggeredCallout.id, triggeredCallout.text.substring(0, 50) + '...');
				audioPlayer.play(triggeredCallout).catch(error => {
					console.error('Failed to play callout:', error);
				});
			}
		}
	}

	function handleLocationError(error) {
		switch (error.code) {
			case error.PERMISSION_DENIED:
				locationError = 'Location permission denied. Please enable location access.';
				break;
			case error.POSITION_UNAVAILABLE:
				locationError = 'Location information unavailable.';
				break;
			case error.TIMEOUT:
				locationError = 'Location request timed out.';
				break;
			default:
				locationError = 'An error occurred while getting your location.';
		}
	}

	function updateCurrentStep(offset_m) {
		if (!drivePack.steps) return;

		for (let i = 0; i < drivePack.steps.length; i++) {
			const step = drivePack.steps[i];
			if (offset_m >= step.start_m && offset_m < step.end_m) {
				currentStep = step;
				currentStepIndex = i;

				const distanceRemaining = step.end_m - offset_m;
				distanceToNextStep = formatDistance(distanceRemaining);
				break;
			}
		}
	}

	function formatDistance(meters) {
		if (meters < 1000) {
			return `${Math.round(meters)} m`;
		} else {
			const miles = meters * 0.000621371;
			return `${miles.toFixed(1)} mi`;
		}
	}

	function handleAudioStarted(callout) {
		isPlaying = true;
		currentCallout = callout;

		// Pause simulation while audio plays
		if (isSimulating && simulationInterval) {
			clearInterval(simulationInterval);
			simulationInterval = null;
			simulationPausedForAudio = true;
		}
	}

	function handleAudioEnded(callout) {
		isPlaying = false;
		currentCallout = null;

		// Resume simulation after audio finishes
		if (isSimulating && simulationPausedForAudio) {
			simulationPausedForAudio = false;
			resumeSimulation();
		}
	}

	function handleAudioPaused(callout) {
		isPlaying = false;
		// Simulation remains paused while user has manually paused audio
	}

	function handleAudioResumed(callout) {
		isPlaying = true;
		// Simulation remains paused while audio is still playing
	}

	function togglePlayback() {
		if (!audioPlayer) return;
		if (isPlaying) {
			audioPlayer.pause();
		} else {
			audioPlayer.resume();
		}
	}

	/**
	 * Start drive simulation - moves through route automatically
	 */
	function startSimulation() {
		if (!distanceTable || distanceTable.length === 0) return;

		// Unlock audio
		audioPlayer.unlock();

		// Recreate trigger engine with NO gap enforcement for simulation
		// This allows all narrations to play back-to-back during demo
		triggerEngine = createTriggerEngine({
			callouts: drivePack.callouts,
			rules: { minGapMs: 0 } // No gap during simulation!
		});
		console.log('🎬 Simulation mode: Gap enforcement DISABLED');

		isDriveStarted = true;
		isSimulating = true;
		simulationIndex = 0;

		// Explicitly trigger intro callout at position 0
		const introCallout = triggerEngine.onPosition(0);
		if (introCallout && audioPlayer) {
			console.log('🎬 Starting with intro callout:', introCallout.id);
			// Mark that simulation should be paused for this intro
			simulationPausedForAudio = true;
			audioPlayer.play(introCallout).catch(error => {
				console.error('Failed to play intro callout:', error);
			});
		}

		// Use a consistent update interval for smooth animation
		// Update every 150ms regardless of speed
		const intervalMs = 150;

		// Skip very few points to ensure we don't miss trigger zones
		// At 1x: skip 1 point (very smooth, catches all callouts)
		// At 2x: skip 2 points (faster but still reliable)
		// At 4x: skip 3 points (fast demo mode)
		const skipPoints = Math.max(1, simulationSpeed);

		// Only start the interval if intro isn't playing
		// If intro is playing, resumeSimulation() will be called when it ends
		if (!simulationPausedForAudio) {
			simulationInterval = setInterval(() => {
				if (simulationIndex >= distanceTable.length) {
					stopSimulation();
					return;
				}

				const point = distanceTable[simulationIndex];
				const currentOffset = point.distFromStartM;

				// Log progress every ~1000m
				if (Math.floor(currentOffset / 1000) !== Math.floor((distanceTable[simulationIndex - skipPoints]?.distFromStartM || 0) / 1000)) {
					console.log(`🚗 Simulation progress: ${Math.round(currentOffset)}m / ${Math.round(totalDistance)}m`);
				}

				// Simulate a GPS position
				const simulatedPosition = {
					coords: {
						latitude: point.lat,
						longitude: point.lng,
						accuracy: 10,
						altitude: null,
						altitudeAccuracy: null,
						heading: null,
						speed: null
					},
					timestamp: Date.now()
				};

				handlePositionUpdate(simulatedPosition);

				simulationIndex += skipPoints;
			}, intervalMs);
		} else {
			console.log('⏸️ Simulation start delayed - waiting for intro to finish');
		}
	}

	/**
	 * Stop simulation
	 */
	function stopSimulation() {
		isSimulating = false;
		simulationPausedForAudio = false;
		if (simulationInterval) {
			clearInterval(simulationInterval);
			simulationInterval = null;
		}

		// Reset trigger engine back to normal gap enforcement
		triggerEngine = createTriggerEngine({
			callouts: drivePack.callouts,
			rules: drivePack.rules
		});
		console.log('⏹️ Simulation stopped: Gap enforcement RESTORED');
	}

	/**
	 * Replay simulation - restart from beginning
	 */
	function replaySimulation() {
		// Stop current simulation if running
		if (isSimulating) {
			stopSimulation();
		}

		// Reset audio player
		if (audioPlayer) {
			audioPlayer.stop();
		}

		// Small delay to ensure clean state
		setTimeout(() => {
			startSimulation();
		}, 100);
	}

	/**
	 * Export drivepack with all audio and scripts
	 */
	async function exportDrivepack() {
		if (!drivePack) return;

		// Create export data with all information
		const exportData = {
			metadata: {
				exportDate: new Date().toISOString(),
				driveId: drivePack.id,
				origin: drivePack.origin,
				destination: drivePack.destination,
				createdAt: drivePack.createdAt
			},
			route: {
				polyline: drivePack.polyline,
				steps: drivePack.steps
			},
			callouts: drivePack.callouts.map((callout, index) => ({
				index,
				id: callout.id,
				position: index === 0 ? 'intro' : (index === drivePack.callouts.length - 1 ? 'outro' : 'middle'),
				offset_m: callout.offset_m,
				range_m: callout.range_m,
				type: callout.type,
				script: callout.text,
				audioUrl: callout.audioUrl,
				location: callout.location
			})),
			audioFiles: drivePack.callouts.map(c => c.audioUrl)
		};

		// Create downloadable JSON file
		const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `drivepack_${drivePack.origin}_to_${drivePack.destination}_${Date.now()}.json`;
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);

		console.log('📦 Drivepack exported:', exportData);
		alert(`Exported drivepack with ${drivePack.callouts.length} callouts!\n\nAudio files are accessible at the URLs in the JSON file.`);
	}

	/**
	 * Resume simulation after audio pause
	 */
	function resumeSimulation() {
		if (!isSimulating || simulationInterval) return;

		// Use same timing as startSimulation
		const intervalMs = 150;
		const skipPoints = Math.max(1, simulationSpeed);

		simulationInterval = setInterval(() => {
			if (simulationIndex >= distanceTable.length) {
				stopSimulation();
				return;
			}

			const point = distanceTable[simulationIndex];
			const currentOffset = point.distFromStartM;

			// Log progress every ~1000m
			if (Math.floor(currentOffset / 1000) !== Math.floor((distanceTable[simulationIndex - skipPoints]?.distFromStartM || 0) / 1000)) {
				console.log(`🚗 Simulation progress: ${Math.round(currentOffset)}m / ${Math.round(totalDistance)}m`);
			}

			const simulatedPosition = {
				coords: {
					latitude: point.lat,
					longitude: point.lng,
					accuracy: 10,
					altitude: null,
					altitudeAccuracy: null,
					heading: null,
					speed: null
				},
				timestamp: Date.now()
			};

			handlePositionUpdate(simulatedPosition);

			simulationIndex += skipPoints;
		}, intervalMs);
	}

	/**
	 * Change simulation speed
	 */
	function changeSimulationSpeed() {
		if (simulationSpeed === 1) {
			simulationSpeed = 2;
		} else if (simulationSpeed === 2) {
			simulationSpeed = 4;
		} else {
			simulationSpeed = 1;
		}

		// Restart simulation with new speed if currently running
		if (isSimulating) {
			stopSimulation();
			startSimulation();
		}
	}
</script>

<svelte:head>
	<title>{drivePack?.origin} to {drivePack?.destination} - roadtripper</title>
</svelte:head>

<div class="h-screen w-screen flex flex-col overflow-hidden bg-gray-50">
	<!-- Top Navigation Bar -->
	<nav class="bg-white border-b border-gray-200 shadow-sm z-20">
		<div class="px-4 sm:px-6">
			<div class="flex justify-between items-center h-16">
				<div class="flex items-center space-x-4">
					<a href="/" class="flex items-center space-x-2 text-gray-700 hover:text-red-500 transition-colors">
						<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"/>
						</svg>
						<span class="font-semibold hidden sm:inline">Back</span>
					</a>
					<div class="h-8 w-px bg-gray-300"></div>
					<div class="flex items-center space-x-2">
						<svg class="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
						</svg>
						<span class="font-bold text-gray-900">roadtripper</span>
					</div>
				</div>

				<div class="flex items-center space-x-2">
					{#if isDriveStarted && currentPosition}
						<div class="flex items-center space-x-2 bg-green-100 text-green-800 px-3 py-1.5 rounded-full text-sm font-medium">
							<div class="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
							<span>{isSimulating ? 'Simulating' : 'Live'}</span>
						</div>
					{/if}

					{#if isSimulating}
						<button
							on:click={changeSimulationSpeed}
							class="hidden sm:flex items-center space-x-1 bg-blue-100 text-blue-800 px-3 py-1.5 rounded-full text-sm font-medium hover:bg-blue-200 transition-colors"
						>
							<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd"/>
							</svg>
							<span>{simulationSpeed}x</span>
						</button>
					<button
						on:click={replaySimulation}
						class="hidden sm:flex items-center space-x-1 bg-green-100 text-green-800 px-3 py-1.5 rounded-full text-sm font-medium hover:bg-green-200 transition-colors"
					>
						<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
							<path fill-rule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clip-rule="evenodd"/>
						</svg>
						<span>Replay</span>
					</button>
						<button
							on:click={stopSimulation}
							class="hidden sm:flex items-center space-x-1 bg-red-100 text-red-800 px-3 py-1.5 rounded-full text-sm font-medium hover:bg-red-200 transition-colors"
						>
							<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8 7a1 1 0 00-1 1v4a1 1 0 001 1h4a1 1 0 001-1V8a1 1 0 00-1-1H8z" clip-rule="evenodd"/>
							</svg>
							<span>Stop</span>
						</button>
					{/if}
					<button
						on:click={exportDrivepack}
						class="hidden sm:flex items-center space-x-1 bg-purple-100 text-purple-800 px-3 py-1.5 rounded-full text-sm font-medium hover:bg-purple-200 transition-colors"
						title="Export drivepack (scripts & audio)"
					>
						<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
							<path fill-rule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clip-rule="evenodd"/>
						</svg>
						<span>Export</span>
					</button>

					<button
						on:click={() => showStepsList = !showStepsList}
						class="flex items-center space-x-2 text-gray-700 hover:text-red-500 transition-colors md:hidden"
					>
						<svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
							<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/>
						</svg>
					</button>
				</div>
			</div>
		</div>
	</nav>

	<!-- Main Content Area -->
	<div class="flex-1 flex overflow-hidden">
		<!-- Left Sidebar: Navigation Steps (Desktop) -->
		<aside class="hidden md:flex md:w-96 bg-white border-r border-gray-200 flex-col overflow-hidden shadow-lg">
			<!-- Route Info Header -->
			<div class="bg-gradient-to-r from-red-500 to-orange-500 text-white p-6">
				<h2 class="text-lg font-bold mb-3">Your Route</h2>
			{#if drivePack}
				<div class="space-y-2">
					<div class="flex items-start space-x-3">
						<svg class="w-5 h-5 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
							<path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"/>
						</svg>
						<p class="text-sm font-medium opacity-90">{drivePack.origin}</p>
					</div>
					<div class="flex items-center space-x-3 pl-8">
						<div class="h-6 w-px bg-white opacity-50"></div>
					</div>
					<div class="flex items-start space-x-3">
						<svg class="w-5 h-5 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
							<path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"/>
						</svg>
						<p class="text-sm font-medium opacity-90">{drivePack.destination}</p>
					</div>
				</div>

				{#if drivePack.callouts && drivePack.callouts.length > 0}
					<div class="mt-4 pt-4 border-t border-white border-opacity-30">
						<div class="flex items-center space-x-2 text-sm">
							<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
								<path d="M18 3a1 1 0 00-1.196-.98l-10 2A1 1 0 006 5v9.114A4.369 4.369 0 005 14c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V7.82l8-1.6v5.894A4.37 4.37 0 0015 12c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V3z"/>
							</svg>
							<span class="opacity-90">{drivePack.callouts.length} audio narration{drivePack.callouts.length !== 1 ? 's' : ''}</span>
						</div>
					</div>
				{/if}
			{/if}
			</div>

			<!-- Current Step Highlight -->
			{#if currentStep}
				<div class="bg-yellow-50 border-b-2 border-yellow-400 p-5">
					<p class="text-xs font-bold text-yellow-800 uppercase tracking-wide mb-2">Next Turn</p>
					<p class="text-base font-semibold text-gray-900 mb-2">{@html currentStep.instruction}</p>
					{#if distanceToNextStep}
						<p class="text-sm text-gray-600">in {distanceToNextStep}</p>
					{/if}
				</div>
			{/if}

			<!-- All Steps List -->
			<div class="flex-1 overflow-y-auto p-4">
				<h3 class="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">
					All Steps ({drivePack?.steps?.length || 0})
				</h3>

				{#if drivePack?.steps}
					<div class="space-y-2">
						{#each drivePack.steps as step, index}
							<div
								class="p-3 rounded-xl border transition-all {
									step === currentStep
										? 'bg-red-50 border-red-300 shadow-md'
										: 'bg-gray-50 border-gray-200 hover:border-gray-300 hover:shadow-sm'
								}"
							>
								<div class="flex items-start space-x-3">
									<div class="flex-shrink-0">
										<div class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold {
											step === currentStep
												? 'bg-red-500 text-white'
												: 'bg-gray-300 text-gray-700'
										}">
											{index + 1}
										</div>
									</div>
									<div class="flex-1 min-w-0">
										<p class="text-sm {step === currentStep ? 'font-semibold text-gray-900' : 'text-gray-700'}">
											{@html step.instruction}
										</p>
										<p class="text-xs text-gray-500 mt-1">
											{formatDistance(step.end_m - step.start_m)}
										</p>
									</div>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<!-- Start Drive / Simulate Buttons -->
			{#if !isDriveStarted}
				<div class="p-4 border-t bg-gray-50 space-y-3">
					<button
						on:click={startSimulation}
						class="btn-primary w-full"
					>
						<span class="flex items-center justify-center">
							<svg class="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd"/>
							</svg>
							Simulate Drive
						</span>
					</button>
					<button
						on:click={startDrive}
						class="btn-secondary w-full text-sm"
					>
						<span class="flex items-center justify-center">
							<svg class="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
								<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
								<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/>
							</svg>
							Real GPS Drive
						</span>
					</button>
					<p class="text-xs text-gray-500 text-center">
						<span class="font-semibold">Simulate:</span> Test without moving
						<br />
						<span class="font-semibold">Real GPS:</span> Use actual location
					</p>
				</div>
			{/if}
		</aside>

		<!-- Main Map Area -->
		<main class="flex-1 flex flex-col relative">
			<!-- Map -->
			<div class="flex-1 relative bg-gray-200">
				<div bind:this={mapElement} class="w-full h-full"></div>

				<!-- Location Error -->
				{#if locationError}
					<div class="absolute top-4 left-4 right-4 max-w-md mx-auto card border-l-4 border-red-500 z-20">
						<div class="flex items-start">
							<svg class="w-5 h-5 text-red-600 mr-3 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
							</svg>
							<div class="flex-1">
								<p class="text-sm font-semibold text-red-900">Location Access Required</p>
								<p class="text-sm text-red-700 mt-1">{locationError}</p>
							</div>
						</div>
					</div>
				{/if}

				<!-- Start Drive Overlay (Mobile) -->
				{#if !isDriveStarted}
					<div class="md:hidden absolute inset-0 flex items-center justify-center bg-black bg-opacity-40 z-10">
						<div class="flex flex-col space-y-3 px-6 max-w-sm w-full">
							<button
								on:click={startSimulation}
								class="btn-primary text-lg px-8 py-4"
							>
								<span class="flex items-center justify-center">
									<svg class="w-6 h-6 mr-2" fill="currentColor" viewBox="0 0 20 20">
										<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd"/>
									</svg>
									Simulate Drive
								</span>
							</button>
							<button
								on:click={startDrive}
								class="btn-secondary px-8 py-3"
							>
								<span class="flex items-center justify-center">
									<svg class="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
										<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/>
										<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/>
									</svg>
									Real GPS Drive
								</span>
							</button>
						</div>
					</div>
				{/if}
			</div>

			<!-- Now Playing Panel -->
			{#if currentCallout}
				<div class="bg-gradient-to-r from-red-500 to-orange-500 text-white shadow-2xl z-30">
					<div class="px-4 py-4 sm:px-6">
						<div class="flex items-center justify-between space-x-4">
							<div class="flex items-start space-x-3 flex-1 min-w-0">
								<svg class="w-6 h-6 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
									<path d="M18 3a1 1 0 00-1.196-.98l-10 2A1 1 0 006 5v9.114A4.369 4.369 0 005 14c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V7.82l8-1.6v5.894A4.37 4.37 0 0015 12c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V3z"/>
								</svg>
								<div class="flex-1 min-w-0">
									<p class="text-xs font-bold opacity-90 uppercase tracking-wide mb-1">Now Playing</p>
									<p class="text-sm leading-relaxed line-clamp-2">{currentCallout.text}</p>
								</div>
							</div>

							<button
								on:click={togglePlayback}
								class="flex-shrink-0 w-12 h-12 flex items-center justify-center bg-white bg-opacity-20 rounded-full hover:bg-opacity-30 focus:outline-none focus:ring-2 focus:ring-white transition-all hover:scale-110"
								aria-label={isPlaying ? 'Pause' : 'Resume'}
							>
								{#if isPlaying}
									<svg class="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
										<path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clip-rule="evenodd"/>
									</svg>
								{:else}
									<svg class="w-6 h-6" fill="currentColor" viewBox="0 0 20 20">
										<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd"/>
									</svg>
								{/if}
							</button>
						</div>
					</div>
				</div>
			{/if}
		</main>
	</div>
</div>

<style>
	:global(.gm-style) {
		font-family: inherit;
	}

	.line-clamp-2 {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
</style>
