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

	// Define public routes that don't require authentication
	const publicRoutes = ['/login', '/api/auth/login'];

	// Check if the current route is public
	const isPublicRoute = publicRoutes.some((route) => event.url.pathname.startsWith(route));

	// If not authenticated and trying to access a protected route
	if (!authenticated && !isPublicRoute) {
		// Redirect to login page
		throw redirect(302, '/login');
	}

	// If authenticated and trying to access login page, redirect to home
	if (authenticated && event.url.pathname === '/login') {
		throw redirect(302, '/');
	}

	// Continue with the request
	return resolve(event);
}
