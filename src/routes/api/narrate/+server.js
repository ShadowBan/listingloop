/**
 * POST /api/narrate
 * Generate natural-sounding narration text for a location using OpenAI
 * Implements FR-007 (narration text generation)
 *
 * Enhanced to provide podcast-style narration with rich geographic context,
 * weather information, and adaptive scope (location → area → region → state)
 */

import { json } from '@sveltejs/kit';
import OpenAI from 'openai';
import { OPENAI_API_KEY, OPENWEATHER_API_KEY } from '$env/static/private';

const openai = new OpenAI({
	apiKey: OPENAI_API_KEY
});

/**
 * Fetch current weather for a location
 */
async function fetchWeather(lat, lng) {
	if (!OPENWEATHER_API_KEY) {
		return null; // Weather is optional
	}

	try {
		const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lng}&appid=${OPENWEATHER_API_KEY}&units=imperial`;
		const response = await fetch(url);
		if (!response.ok) return null;

		const data = await response.json();
		return {
			temp: Math.round(data.main.temp),
			description: data.weather[0].description,
			conditions: data.weather[0].main // Clear, Clouds, Rain, etc.
		};
	} catch (error) {
		console.warn('Weather API error:', error.message);
		return null;
	}
}

/**
 * Get reverse geocode information for better location context
 */
async function fetchLocationDetails(lat, lng) {
	if (!OPENWEATHER_API_KEY) {
		return null;
	}

	try {
		const url = `https://api.openweathermap.org/geo/1.0/reverse?lat=${lat}&lon=${lng}&limit=1&appid=${OPENWEATHER_API_KEY}`;
		const response = await fetch(url);
		if (!response.ok) return null;

		const data = await response.json();
		if (data.length === 0) return null;

		const location = data[0];
		return {
			city: location.name,
			state: location.state,
			country: location.country
		};
	} catch (error) {
		console.warn('Geocoding API error:', error.message);
		return null;
	}
}

/**
 * Generate narration text for a location
 * @type {import('./$types').RequestHandler}
 */
export async function POST({ request }) {
	try {
		const body = await request.json();
		const {
			kind,
			name,
			context = {},
			location = {},
			enrichment = null, // Wikipedia and Google Places data
			driveInfo = {},
			position = 'middle' // 'intro', 'middle', or 'outro'
		} = body;

		// Validate required fields
		if (!kind || !name) {
			return json(
				{
					error: {
						code: 'INVALID_INPUT',
						message: 'kind and name are required'
					}
				},
				{ status: 400 }
			);
		}

		// Validate kind is one of the allowed values
		const validKinds = ['city-entry', 'poi', 'destination', 'landmark'];
		if (!validKinds.includes(kind)) {
			return json(
				{
					error: {
						code: 'INVALID_INPUT',
						message: `kind must be one of: ${validKinds.join(', ')}`
					}
				},
				{ status: 400 }
			);
		}

		// Fetch weather and location details if coordinates provided
		let weather = null;
		let locationDetails = null;
		if (location.lat && location.lng) {
			[weather, locationDetails] = await Promise.all([
				fetchWeather(location.lat, location.lng),
				fetchLocationDetails(location.lat, location.lng)
			]);
		}

		// Build comprehensive location context
		const locationContext = [];
		if (locationDetails) {
			if (locationDetails.city) locationContext.push(`City: ${locationDetails.city}`);
			if (locationDetails.state) locationContext.push(`State: ${locationDetails.state}`);
			if (locationDetails.country) locationContext.push(`Country: ${locationDetails.country}`);
		}
		if (location.lat && location.lng) {
			locationContext.push(`Coordinates: ${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`);
		}
		if (context.fullAddress) {
			locationContext.push(`Full Address: ${context.fullAddress}`);
		}

		// Build weather context
		let weatherContext = '';
		if (weather) {
			weatherContext = `Current Weather: ${weather.temp}°F, ${weather.description} (${weather.conditions})`;
		}

		// Build drive context
		let driveContext = '';
		if (driveInfo.origin && driveInfo.destination) {
			driveContext = `Trip: ${driveInfo.origin} → ${driveInfo.destination}`;
			if (driveInfo.totalDistance) {
				driveContext += ` (${Math.round(driveInfo.totalDistance / 1609)} miles)`;
			}
		}


	// Add time context
	let timeContext = '';
	if (driveInfo.currentTime) {
		const currentTime = new Date(driveInfo.currentTime);
		const hour = currentTime.getHours();

		// Determine time of day
		let timeOfDay = 'daytime';
		if (hour >= 5 && hour < 12) timeOfDay = 'morning';
		else if (hour >= 12 && hour < 17) timeOfDay = 'afternoon';
		else if (hour >= 17 && hour < 21) timeOfDay = 'evening';
		else timeOfDay = 'night';

		timeContext = `Current Time: ${currentTime.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })} (${timeOfDay})`;

		// For intro: use total trip time
		// For middle/outro: use remaining time from this point
		if (position === 'intro' && driveInfo.estimatedDuration && driveInfo.estimatedArrivalTime) {
			const arrivalTime = new Date(driveInfo.estimatedArrivalTime);
			const durationMinutes = Math.round(driveInfo.estimatedDuration / 60);
			timeContext += `\nEstimated Arrival: ${arrivalTime.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })} (~${durationMinutes} min drive)`;
		} else if ((position === 'middle' || position === 'outro') && driveInfo.remainingTime) {
			const remainingMinutes = Math.round(driveInfo.remainingTime / 60);
			if (driveInfo.finalArrivalTime) {
				const finalArrival = new Date(driveInfo.finalArrivalTime);
				timeContext += `\nTime to Destination: ~${remainingMinutes} minutes (arriving ${finalArrival.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })})`;
			} else {
				timeContext += `\nTime to Destination: ~${remainingMinutes} minutes`;
			}
		}
	}

	// Build enrichment context from Wikipedia and Google Places
	let enrichmentContext = '';
	if (enrichment && enrichment.enriched) {
		enrichmentContext += '\n## REAL FACTS AND DATA:\n';

		if (enrichment.wikipedia) {
			enrichmentContext += '\nWikipedia Summary:\n';
			enrichmentContext += 'Title: ' + enrichment.wikipedia.title + '\n';
			if (enrichment.wikipedia.description) {
				enrichmentContext += 'Description: ' + enrichment.wikipedia.description + '\n';
			}
			if (enrichment.wikipedia.extract) {
				enrichmentContext += 'Extract: ' + enrichment.wikipedia.extract + '\n';
			}
		}

		if (enrichment.nearbyPlaces && enrichment.nearbyPlaces.length > 0) {
			enrichmentContext += '\nNearby Landmarks and Attractions:\n';
			enrichment.nearbyPlaces.forEach((place, i) => {
				enrichmentContext += (i + 1) + '. ' + place.name;
				if (place.rating) enrichmentContext += ' (Rating: ' + place.rating + '⭐)';
				enrichmentContext += '\n';
				if (place.vicinity) enrichmentContext += '   Location: ' + place.vicinity + '\n';
			});
		}
	}
		// Construct podcast-style prompt based on position
		let systemPrompt = '';
		let userPrompt = '';

		if (position === 'intro') {
			// Intro narration - welcome and trip overview
			systemPrompt = `You are a friendly, knowledgeable travel podcast host creating the opening segment for a personalized road trip audio experience.

Your narration should:
- Welcome the listener and set an excited, adventurous tone
- Mention current weather, time of day (morning/afternoon/evening/night), and driving conditions if available
- Give a brief overview of the journey ahead
- Share 1-2 interesting facts about the starting location
- Keep it conversational and engaging (like NPR's 'This American Life' or travel podcasts)
- Length: 20-30 seconds spoken (70-120 words)
- Use present tense, second person ("you're starting...")`;

			userPrompt = `Create an intro narration for a road trip starting in ${name}.

LOCATION CONTEXT:
${locationContext.join('\n')}

${weatherContext}

${timeContext}

${driveContext}

GUIDELINES:
- Disambiguate location (e.g., "Broadway in Everett, Washington" not just "Broadway")
- Mention weather if significant (great driving weather, rain ahead, etc.)
- Set excitement for the journey
- If ${name} itself isn't interesting, talk about the broader area (neighborhood, city, or region)`;

		} else if (position === 'outro') {
			// Outro narration - destination preview
			systemPrompt = `You are a friendly travel podcast host creating the closing segment as listeners approach their destination.

Your narration should:
- Build anticipation for arrival at THE SPECIFIC DESTINATION
- Share interesting facts about the destination city/location
- Mention what makes this place special or worth visiting
- Provide helpful context (weather, time of arrival, local tips if relevant)
- End on a warm, welcoming note
- Length: 20-30 seconds spoken (70-120 words)
- Use present tense, second person ("you're approaching...")`;

			const destinationName = context.destinationName || name;
			userPrompt = `Create an outro narration for arrival at: ${destinationName}

You are now approaching the final destination (check the "Time to Destination" above for remaining time). Focus on THIS SPECIFIC DESTINATION, not any towns along the way.

LOCATION CONTEXT:
${locationContext.join('\n')}

${weatherContext}

${timeContext}

${driveContext}

GUIDELINES:
- CRITICAL: Focus on the actual destination (${destinationName}), not intermediate locations
- CRITICAL: Use the "Time to Destination" shown above - you are approaching NOW (in minutes), not starting the trip
- Build excitement about imminent arrival at THIS specific place
- Share what makes the destination interesting
- Mention weather if it affects the visit
- Make it clear you're arriving at the final destination VERY SOON (in the next few minutes)`;

		} else {
			// Middle narration - points of interest along the route
			systemPrompt = `You are a knowledgeable travel podcast host narrating points of interest during a road trip.

Your narration should:
- Share fascinating historical, cultural, or geographical facts about where the listener CURRENTLY IS
- Base your narration on the COORDINATES provided, not just the name
- Adapt scope based on what's interesting: if the specific location isn't notable, expand to the neighborhood, city, region, or even state
- For highways: provide broader regional context or interesting facts about the area
- For local roads: focus on specific landmarks or local history
- Be conversational and engaging
- Length: 15-25 seconds spoken (50-100 words)
- Use present tense, second person ("you're passing...")`;

			userPrompt = `Create narration for the current location along this route.

LOCATION CONTEXT (USE THESE COORDINATES):
${locationContext.join('\n')}

${weatherContext}

${timeContext}

${driveContext}

${enrichmentContext}

REFERENCE INFO:
Location name from navigation: ${name}
${Object.entries(context)
				.map(([key, value]) => `${key}: ${value}`)
				.join('\n')}

GUIDELINES:
- CRITICAL: Use ONLY the facts provided in the REAL FACTS AND DATA section above
- Do NOT make up or hallucinate any information
- If Wikipedia data is provided, use specific facts from the extract
- If nearby landmarks are listed, mention 1-2 of the most interesting ones
- Focus on what makes this location unique and interesting
- Make it feel like a curated podcast segment with real information
- Mention weather only if it's relevant to the location or experience
- Keep it factual but engaging - like a knowledgeable tour guide`;
		}

		// Call OpenAI API with appropriate token limits
		const maxTokens = position === 'intro' || position === 'outro' ? 200 : 150;

		const completion = await openai.chat.completions.create({
			model: 'gpt-4o-mini',
			messages: [
				{ role: 'system', content: systemPrompt },
				{ role: 'user', content: userPrompt }
			],
			max_tokens: maxTokens,
			temperature: 0.8, // Slightly more creative for engaging narration
			top_p: 1.0
		});

		const text = completion.choices[0]?.message?.content?.trim();

		if (!text) {
			throw new Error('No text generated by OpenAI');
		}

		return json({ text });
	} catch (error) {
		console.error('OpenAI API error:', error);

		// Check if it's an OpenAI API error
		if (error.status) {
			return json(
				{
					error: {
						code: 'AI_SERVICE_ERROR',
						message: 'Failed to generate narration text',
						details: error.message
					}
				},
				{ status: 500 }
			);
		}

		// Generic error
		return json(
			{
				error: {
					code: 'AI_SERVICE_ERROR',
					message: 'Failed to generate narration text',
					details: error.message
				}
			},
			{ status: 500 }
		);
	}
}
