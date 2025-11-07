/**
 * POST /api/auth/login
 * Simple shared password authentication
 */

import { json } from '@sveltejs/kit';
import { SITE_PASSWORD } from '$env/static/private';

export async function POST({ request, cookies }) {
	try {
		const { password } = await request.json();

		// Check if password is provided
		if (!password) {
			return json(
				{
					error: {
						message: 'Password is required'
					}
				},
				{ status: 400 }
			);
		}

		// Verify password
		if (password === SITE_PASSWORD) {
			// Set authentication cookie (expires in 7 days)
			cookies.set('authenticated', 'true', {
				path: '/',
				httpOnly: true,
				secure: true,
				sameSite: 'lax',
				maxAge: 60 * 60 * 24 * 7 // 7 days
			});

			return json({ success: true });
		} else {
			return json(
				{
					error: {
						message: 'Invalid password'
					}
				},
				{ status: 401 }
			);
		}
	} catch (error) {
		console.error('Login error:', error);
		return json(
			{
				error: {
					message: 'An error occurred during login'
				}
			},
			{ status: 500 }
		);
	}
}
