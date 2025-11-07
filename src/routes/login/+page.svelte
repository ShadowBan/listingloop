<script>
	import { goto } from '$app/navigation';

	let password = '';
	let error = '';
	let loading = false;

	async function handleLogin(e) {
		e.preventDefault();
		error = '';
		loading = true;

		try {
			const response = await fetch('/api/auth/login', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ password })
			});

			if (response.ok) {
				// Redirect to home page
				goto('/');
			} else {
				const data = await response.json();
				error = data.error?.message || 'Invalid password';
				password = '';
			}
		} catch (err) {
			error = 'An error occurred. Please try again.';
		} finally {
			loading = false;
		}
	}
</script>

<div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 px-4">
	<div class="max-w-md w-full">
		<div class="bg-white rounded-2xl shadow-xl p-8">
			<div class="text-center mb-8">
				<h1 class="text-3xl font-bold text-gray-900 mb-2">Road Tripper</h1>
				<p class="text-gray-600">Enter password to continue</p>
			</div>

			<form on:submit={handleLogin} class="space-y-6">
				<div>
					<label for="password" class="block text-sm font-medium text-gray-700 mb-2">
						Password
					</label>
					<input
						type="password"
						id="password"
						bind:value={password}
						disabled={loading}
						class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
						placeholder="Enter password"
						required
					/>
				</div>

				{#if error}
					<div class="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
						{error}
					</div>
				{/if}

				<button
					type="submit"
					disabled={loading}
					class="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold py-3 px-4 rounded-lg transition-colors disabled:cursor-not-allowed"
				>
					{loading ? 'Verifying...' : 'Login'}
				</button>
			</form>
		</div>

		<p class="text-center text-gray-600 text-sm mt-6">
			This is a private beta. Contact the administrator for access.
		</p>
	</div>
</div>
