<script>
	/**
	 * Home page: Drive generation with origin/destination inputs
	 * Implements FR-001 through FR-004, FR-010, FR-035, FR-037
	 */

	import { goto } from '$app/navigation';
	import { writable } from 'svelte/store';

	// Form state
	let origin = '';
	let destination = '';

	// UI state
	let isLoading = false;
	let error = null;

	// Drive Pack store (ephemeral session storage)
	const drivePackStore = writable(null);

	/**
	 * FR-003: Validate form inputs
	 */
	function validateForm() {
		if (!origin || !destination) {
			error = {
				message: 'Please enter both origin and destination'
			};
			return false;
		}

		// Clear any previous error
		error = null;
		return true;
	}

	/**
	 * Handle form submission
	 * FR-004: Show loading state
	 * FR-010: Navigate to drive screen on success
	 * FR-035, FR-037: Display errors with retry
	 */
	async function handleSubmit(event) {
		event.preventDefault();

		// FR-003: Validate inputs
		if (!validateForm()) {
			return;
		}

		// FR-004: Display loading state
		isLoading = true;
		error = null;

		try {
			// Call /api/drivepack to generate the drive
			const response = await fetch('/api/drivepack', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					origin: origin.trim(),
					destination: destination.trim()
				})
			});

			const data = await response.json();

			if (!response.ok) {
				// FR-035: Display clear error messages
				throw new Error(data.error?.message || 'Failed to generate drive');
			}

			// Store the Drive Pack (FR-011: ephemeral storage)
			drivePackStore.set(data);

			// FR-010: Navigate to drive screen
			goto(`/drive/${data.id}`, {
				state: { drivePack: data }
			});
		} catch (err) {
			// FR-035, FR-037: Display error with retry option
			isLoading = false;
			error = {
				message: err.message || 'Failed to generate drive',
				canRetry: true
			};
		}
	}

	/**
	 * FR-037: Retry after error
	 */
	function retry() {
		error = null;
		handleSubmit(new Event('submit'));
	}
</script>

<svelte:head>
	<title>Roadtripping - Audio-Narrated Drives</title>
</svelte:head>

<!-- FR-014: Mobile-first responsive layout -->
<div class="min-h-screen bg-gradient-to-b from-blue-50 to-white">
	<div class="container mx-auto px-4 py-8 max-w-md">
		<!-- Header -->
		<header class="text-center mb-8">
			<h1 class="text-4xl font-bold text-gray-900 mb-2">
				Roadtripping
			</h1>
			<p class="text-gray-600">
				Turn your drive into an audio-narrated journey
			</p>
		</header>

		<!-- Main Form -->
		<main>
			<form on:submit={handleSubmit} class="bg-white rounded-lg shadow-lg p-6 space-y-6">
				<!-- FR-001: Origin input -->
				<div>
					<label for="origin" class="block text-sm font-medium text-gray-700 mb-2">
						Starting Point
					</label>
					<input
						type="text"
						id="origin"
						bind:value={origin}
						disabled={isLoading}
						placeholder="Enter your origin (e.g., Bothell, WA)"
						class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
						required
					/>
				</div>

				<!-- FR-002: Destination input -->
				<div>
					<label for="destination" class="block text-sm font-medium text-gray-700 mb-2">
						Destination
					</label>
					<input
						type="text"
						id="destination"
						bind:value={destination}
						disabled={isLoading}
						placeholder="Enter your destination (e.g., Lake Forest Park, WA)"
						class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
						required
					/>
				</div>

				<!-- FR-035: Error display with retry -->
				{#if error}
					<div class="bg-red-50 border border-red-200 rounded-lg p-4" role="alert">
						<div class="flex items-start">
							<svg class="w-5 h-5 text-red-600 mt-0.5 mr-3" fill="currentColor" viewBox="0 0 20 20">
								<path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/>
							</svg>
							<div class="flex-1">
								<p class="text-sm text-red-800">{error.message}</p>
								{#if error.canRetry}
									<button
										type="button"
										on:click={retry}
										class="mt-2 text-sm font-medium text-red-600 hover:text-red-800"
									>
										Try again
									</button>
								{/if}
							</div>
						</div>
					</div>
				{/if}

				<!-- FR-004: Loading state or Submit button -->
				<button
					type="submit"
					disabled={isLoading}
					class="w-full bg-blue-600 text-white py-3 px-6 rounded-lg font-medium hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:bg-blue-400 disabled:cursor-not-allowed transition-colors"
				>
					{#if isLoading}
						<!-- FR-004: Loading state -->
						<span class="flex items-center justify-center">
							<svg class="animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
								<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
								<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
							</svg>
							Building your drive...
						</span>
					{:else}
						Generate Drive
					{/if}
				</button>
			</form>

			<!-- Help text -->
			<div class="mt-6 text-center text-sm text-gray-600">
				<p>Enter any two locations to get started.</p>
				<p class="mt-1">We'll plan your route with audio narration along the way.</p>
			</div>
		</main>
	</div>
</div>

<style>
	/* Ensure inputs are touch-friendly on mobile */
	input {
		min-height: 44px; /* iOS recommended minimum */
	}
</style>
