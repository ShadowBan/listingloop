<script>
	import { goto } from '$app/navigation';

	// Form state
	let origin = '';
	let destination = '';
	let aiProvider = 'gemini'; // Default to Gemini
	let selectedThemes = [];

	// Available themes for narration
	const availableThemes = [
		{ id: 'history', label: 'History', icon: '🏛️', description: 'Historical events and landmarks' },
		{ id: 'culture', label: 'Culture', icon: '🎭', description: 'Local culture and traditions' },
		{ id: 'wildlife', label: 'Wildlife', icon: '🦌', description: 'Animals and natural habitats' },
		{ id: 'food', label: 'Food & Dining', icon: '🍽️', description: 'Local cuisine and restaurants' },
		{ id: 'nature', label: 'Nature', icon: '🌲', description: 'Landscapes and natural features' },
		{ id: 'architecture', label: 'Architecture', icon: '🏗️', description: 'Buildings and design' },
		{ id: 'music', label: 'Music & Arts', icon: '🎵', description: 'Music, arts, and entertainment' },
		{ id: 'sports', label: 'Sports', icon: '⚽', description: 'Sports teams and venues' }
	];

	// UI state
	let isLoading = false;
	let error = null;
	let carJackLoading = false;

	async function handleLogout() {
		try {
			await fetch('/api/auth/logout', {
				method: 'POST'
			});
			window.location.href = '/login';
		} catch (err) {
			console.error('Logout error:', err);
		}
	}

	async function handleCarJack() {
		if (!origin) {
			error = { message: 'Please enter a starting point first' };
			return;
		}

		carJackLoading = true;
		error = null;

		try {
			const response = await fetch('/api/carjack', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ origin: origin.trim() })
			});

			if (!response.ok) {
				throw new Error('Failed to find random destination');
			}

			const data = await response.json();
			destination = data.destination;
		} catch (err) {
			error = { message: 'Could not find random destination. Try again!' };
		} finally {
			carJackLoading = false;
		}
	}

	async function handleSubmit(event) {
		event.preventDefault();

		if (!origin || !destination) {
			error = { message: 'Please enter both origin and destination' };
			return;
		}

		isLoading = true;
		error = null;

		try {
			const response = await fetch('/api/drivepack', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					origin: origin.trim(),
					destination: destination.trim(),
					aiProvider: aiProvider,
					themes: selectedThemes
				})
			});

			const data = await response.json();

			if (!response.ok) {
				throw new Error(data.error?.message || 'Failed to generate drive');
			}

			goto(`/drive/${data.id}`, { state: { drivePack: data } });
		} catch (err) {
			isLoading = false;
			error = {
				message: err.message || 'Failed to generate drive',
				canRetry: true
			};
		}
	}

	function retry() {
		error = null;
		handleSubmit(new Event('submit'));
	}

	async function handleFileUpload(event) {
		const file = event.target.files?.[0];
		if (!file) return;

		try {
			isLoading = true;
			error = null;

			const text = await file.text();
			const drivepack = JSON.parse(text);

			// Validate it's a drivepack export
			if (!drivepack.metadata || !drivepack.callouts || !drivepack.route) {
				throw new Error('Invalid drivepack file format');
			}

			// Navigate to drive page with the loaded drivepack
			goto(`/drive/${drivepack.metadata.driveId}`, {
				state: {
					drivePack: {
						id: drivepack.metadata.driveId,
						origin: drivepack.metadata.origin,
						destination: drivepack.metadata.destination,
						polyline: drivepack.route.polyline,
						steps: drivepack.route.steps,
						callouts: drivepack.callouts.map(c => ({
							id: c.id,
							offset_m: c.offset_m,
							range_m: c.range_m,
							text: c.script,
							audioUrl: c.audioUrl,
							type: c.type,
							location: c.location
						})),
						rules: { minGapMs: 60000 },
						createdAt: drivepack.metadata.createdAt
					}
				}
			});
		} catch (err) {
			isLoading = false;
			error = {
				message: err.message || 'Failed to load drivepack file',
				canRetry: false
			};
			// Reset file input
			event.target.value = '';
		}
	}
</script>

<svelte:head>
	<title>roadtripper - Turn Your Drive Into an Audio Journey</title>
</svelte:head>

<div class="min-h-screen flex flex-col">
	<!-- Navigation Header -->
	<nav class="bg-white border-b border-gray-200">
		<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
			<div class="flex justify-between items-center h-16">
				<div class="flex items-center space-x-3">
					<svg class="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
					</svg>
					<span class="text-2xl font-bold text-gray-900">roadtripper</span>
				</div>
				<div class="flex items-center space-x-4">
					<div class="hidden md:flex items-center space-x-4 text-sm text-gray-600">
						<span class="flex items-center space-x-2">
							<svg class="w-5 h-5 text-red-500" fill="currentColor" viewBox="0 0 20 20">
								<path d="M18 3a1 1 0 00-1.196-.98l-10 2A1 1 0 006 5v9.114A4.369 4.369 0 005 14c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V7.82l8-1.6v5.894A4.37 4.37 0 0015 12c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V3z"/>
							</svg>
							<span>Audio Narration</span>
						</span>
						<span class="flex items-center space-x-2">
							<svg class="w-5 h-5 text-red-500" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"/>
							</svg>
							<span>Live Tracking</span>
						</span>
					</div>
					<button
						on:click={handleLogout}
						class="text-sm text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md hover:bg-gray-100 transition-colors"
						title="Logout"
					>
						Logout
					</button>
				</div>
			</div>
		</div>
	</nav>

	<!-- Hero Section -->
	<main class="flex-1">
		<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
			<div class="grid lg:grid-cols-2 gap-12 items-center">

				<!-- Left Column: Hero Text -->
				<div class="text-center lg:text-left">
					<h1 class="text-4xl md:text-5xl lg:text-6xl font-extrabold text-gray-900 leading-tight mb-6">
						Turn Your Drive Into an
						<span class="text-transparent bg-clip-text bg-gradient-to-r from-red-500 to-orange-500">
							Audio Journey
						</span>
					</h1>
					<p class="text-xl text-gray-600 mb-8 leading-relaxed">
						Experience your route like never before. Get AI-generated audio narration that brings your drive to life with interesting facts and stories about places along the way.
					</p>

					<!-- Features -->
					<div class="grid sm:grid-cols-2 gap-4 mb-8">
						<div class="flex items-start space-x-3">
							<svg class="w-6 h-6 text-green-500 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
							</svg>
							<div class="text-left">
								<p class="font-semibold text-gray-900">Auto-Triggered Audio</p>
								<p class="text-sm text-gray-600">Plays automatically at the right moments</p>
							</div>
						</div>
						<div class="flex items-start space-x-3">
							<svg class="w-6 h-6 text-green-500 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
							</svg>
							<div class="text-left">
								<p class="font-semibold text-gray-900">Turn-by-Turn Nav</p>
								<p class="text-sm text-gray-600">Clear directions every step of the way</p>
							</div>
						</div>
						<div class="flex items-start space-x-3">
							<svg class="w-6 h-6 text-green-500 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
							</svg>
							<div class="text-left">
								<p class="font-semibold text-gray-900">AI-Generated Stories</p>
								<p class="text-sm text-gray-600">Unique content for every trip</p>
							</div>
						</div>
						<div class="flex items-start space-x-3">
							<svg class="w-6 h-6 text-green-500 flex-shrink-0 mt-0.5" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/>
							</svg>
							<div class="text-left">
								<p class="font-semibold text-gray-900">Live Map View</p>
								<p class="text-sm text-gray-600">See your route and position in real-time</p>
							</div>
						</div>
					</div>
				</div>

				<!-- Right Column: Form -->
				<div>
					<div class="card max-w-md mx-auto lg:mx-0">
						<div class="mb-6">
							<h2 class="text-2xl font-bold text-gray-900 mb-2">Plan Your Drive</h2>
							<p class="text-gray-600">Enter your route to get started</p>
						</div>

						<form on:submit={handleSubmit} class="space-y-5">
							<!-- Origin -->
							<div>
								<label for="origin" class="block text-sm font-semibold text-gray-700 mb-2">
									Starting Point
								</label>
								<div class="relative">
									<div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
										<svg class="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
											<path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"/>
										</svg>
									</div>
									<input
										type="text"
										id="origin"
										bind:value={origin}
										disabled={isLoading}
										placeholder="e.g., Seattle, WA"
										class="input-field pl-11"
										required
									/>
								</div>
							</div>

							<!-- Destination -->
							<div>
								<label for="destination" class="block text-sm font-semibold text-gray-700 mb-2">
									Destination
									<span class="text-xs text-gray-500 font-normal ml-2">or try Car Jack mode 🎲</span>
								</label>
								<div class="flex space-x-2">
									<div class="relative flex-1">
										<div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
											<svg class="w-5 h-5 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
												<path fill-rule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clip-rule="evenodd"/>
											</svg>
										</div>
										<input
											type="text"
											id="destination"
											bind:value={destination}
											disabled={isLoading || carJackLoading}
											placeholder="e.g., Portland, OR"
											class="input-field pl-11"
											required
										/>
									</div>
									<button
										type="button"
										on:click={handleCarJack}
										disabled={isLoading || carJackLoading || !origin}
										class="px-4 py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:from-gray-300 disabled:to-gray-400 text-white font-semibold rounded-xl transition-all disabled:cursor-not-allowed flex items-center space-x-2 shadow-md hover:shadow-lg"
										title="Car Jack Mode - Random destination within 30 miles"
									>
										<span class="text-xl">{carJackLoading ? '🔄' : '🎲'}</span>
									</button>
								</div>
								<p class="text-xs text-gray-500 mt-1">Click 🎲 to pick a random destination within 30 miles</p>
							</div>

							<!-- AI Provider Selection -->
							<div>
								<label for="aiProvider" class="block text-sm font-semibold text-gray-700 mb-2">
									AI Narration Engine
								</label>
								<select
									id="aiProvider"
									bind:value={aiProvider}
									disabled={isLoading}
									class="input-field"
								>
									<option value="gemini">Google Gemini (Recommended)</option>
									<option value="openai">OpenAI GPT-4</option>
								</select>
								<p class="mt-1 text-xs text-gray-500">Choose which AI generates your trip narration</p>
							</div>

							<!-- Theme Selection -->
							<div>
								<div class="block text-sm font-semibold text-gray-700 mb-3">
									Narration Themes (Optional)
								</div>
								<div class="grid grid-cols-2 gap-2">
									{#each availableThemes as theme}
										<label
											class="flex items-center space-x-2 p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
											class:bg-blue-50={selectedThemes.includes(theme.id)}
											class:border-blue-500={selectedThemes.includes(theme.id)}
										>
											<input
												type="checkbox"
												value={theme.id}
												bind:group={selectedThemes}
												disabled={isLoading}
												class="rounded text-blue-600"
											/>
											<span class="text-lg">{theme.icon}</span>
											<div class="flex-1 text-sm">
												<div class="font-medium text-gray-900">{theme.label}</div>
											</div>
										</label>
									{/each}
								</div>
								<p class="mt-2 text-xs text-gray-500">Select themes to personalize your narration</p>
							</div>

							<!-- Error Display -->
							{#if error}
								<div class="bg-red-50 border-l-4 border-red-500 p-4 rounded-lg" role="alert">
									<div class="flex items-start">
										<svg class="w-5 h-5 text-red-600 mt-0.5 mr-3 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
											<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
										</svg>
										<div class="flex-1">
											<p class="text-sm font-medium text-red-800">{error.message}</p>
											{#if error.canRetry}
												<button
													type="button"
													on:click={retry}
													class="mt-2 text-sm font-semibold text-red-700 hover:text-red-800"
												>
													Try again →
												</button>
											{/if}
										</div>
									</div>
								</div>
							{/if}

							<!-- Submit Button -->
							<button
								type="submit"
								disabled={isLoading}
								class="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
							>
								{#if isLoading}
									<span class="flex items-center justify-center">
										<svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
											<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
											<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
										</svg>
										Building your drive...
									</span>
								{:else}
									<span class="flex items-center justify-center">
										Generate My Drive
										<svg class="ml-2 w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
											<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7l5 5m0 0l-5 5m5-5H6"/>
										</svg>
									</span>
								{/if}
							</button>
						</form>

						<!-- Demo Suggestion -->
						<div class="mt-6 pt-6 border-t border-gray-200">
							<p class="text-xs text-gray-500 text-center">
								<span class="font-semibold">Try it:</span> Bothell, WA → Lake Forest Park, WA
							</p>
						</div>

						<!-- Upload Previous Drivepack -->
						<div class="mt-6 pt-6 border-t border-gray-200">
							<div class="text-center">
								<p class="text-sm font-semibold text-gray-700 mb-3">Or Load Previous Drive</p>
								<label class="inline-flex items-center justify-center space-x-2 bg-gray-100 text-gray-700 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors cursor-pointer">
									<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
										<path fill-rule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clip-rule="evenodd"/>
									</svg>
									<span>Upload Drivepack</span>
									<input
										type="file"
										accept=".json"
										on:change={handleFileUpload}
										class="hidden"
										disabled={isLoading}
									/>
								</label>
								<p class="text-xs text-gray-500 mt-2">Upload a previously exported drivepack JSON file</p>
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	</main>

	<!-- Footer -->
	<footer class="bg-white border-t border-gray-200 mt-auto">
		<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
			<div class="flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0">
				<p class="text-sm text-gray-500">
					Powered by Google Maps, OpenAI, and ElevenLabs
				</p>
				<div class="flex items-center space-x-4 text-sm text-gray-500">
					<span>© 2025 roadtripper</span>
				</div>
			</div>
		</div>
	</footer>
</div>
