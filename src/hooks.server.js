/**
 * SvelteKit Server Hooks
 * Handles authentication middleware
 */

import { redirect } from '@sveltejs/kit';

/**
 * Handle function runs on every server request
 */
export async function handle({ event, resolve }) {
	// Get authentication cookie
	const authenticated = event.cookies.get('authenticated');

	// Allow all API routes to pass through without authentication
	// API routes are only called internally by the server or by authenticated users
	const isApiRoute = event.url.pathname.startsWith('/api/');

	// If it's an API route, let it through
	if (isApiRoute) {
		return resolve(event);
	}

	// Handle login page
	const isLoginPage = event.url.pathname === '/login';
	if (isLoginPage) {
		// If already authenticated, redirect to home
		if (authenticated) {
			throw redirect(302, '/');
		}
		// Otherwise, allow access to login page
		return resolve(event);
	}

	// For all other routes (pages), require authentication
	if (!authenticated) {
		throw redirect(302, '/login');
	}

	// Continue with the request
	return resolve(event);
}
