/**
 * POST /api/auth/logout
 * Clear authentication and log out
 */

import { json } from '@sveltejs/kit';

export async function POST({ cookies }) {
	// Clear the authentication cookie
	cookies.delete('authenticated', { path: '/' });

	return json({ success: true });
}
