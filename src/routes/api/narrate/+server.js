/**
 * POST /api/narrate
 * Generate natural-sounding narration text for a location using AI (OpenAI or Gemini)
 * Implements FR-007 (narration text generation)
 *
 * Enhanced to provide podcast-style narration with rich geographic context,
 * weather information, and adaptive scope (location → area → region → state)
 */

import { json } from '@sveltejs/kit';
import { OPENAI_API_KEY, OPENWEATHER_API_KEY, GOOGLE_AI_API_KEY, AI_PROVIDER } from '$env/static/private';
import { OpenWeatherClient, OpenAIClient, GeminiClient, createErrorResponse } from '$lib/api/index.js';
import { buildThemePromptSegments } from '$lib/themes.js';

// Initialize API clients
const weatherClient = new OpenWeatherClient(OPENWEATHER_API_KEY);
const openaiClient = OPENAI_API_KEY ? new OpenAIClient(OPENAI_API_KEY) : null;
const geminiClient = GOOGLE_AI_API_KEY ? new GeminiClient(GOOGLE_AI_API_KEY) : null;

/**
 * Fetch current weather for a location
 * Now uses OpenWeather adapter
 */
async function fetchWeather(lat, lng) {
	return await weatherClient.getCurrentWeather(lat, lng);
}

/**
 * Get reverse geocode information for better location context
 * Now uses OpenWeather adapter
 */
async function fetchLocationDetails(lat, lng) {
	return await weatherClient.reverseGeocode(lat, lng);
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
			position = 'middle', // 'intro', 'middle', or 'outro'
			themes = [] // User-selected themes
		} = body;

		// Validate required fields
		if (!kind || !name) {
			const errorResponse = createErrorResponse(
				'INVALID_INPUT',
				'kind and name are required',
				null,
				400
			);
			return json(errorResponse.error, { status: errorResponse.status });
		}

		// Validate kind is one of the allowed values
		const validKinds = ['city-entry', 'poi', 'destination', 'landmark'];
		if (!validKinds.includes(kind)) {
			const errorResponse = createErrorResponse(
				'INVALID_INPUT',
				`kind must be one of: ${validKinds.join(', ')}`,
				null,
				400
			);
			return json(errorResponse.error, { status: errorResponse.status });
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

	// Build enrichment context from Google Places and Wikipedia
	let enrichmentContext = '';
	if (enrichment && enrichment.enriched) {
		enrichmentContext += '\n## REAL FACTS AND DATA:\n';

		// PRIORITIZE: Theme-relevant places (restaurants, attractions, etc.)
		if (enrichment.nearbyPlaces && enrichment.nearbyPlaces.length > 0) {
			enrichmentContext += '\n=== LOCAL ESTABLISHMENTS & ATTRACTIONS ===\n';
			enrichmentContext += 'These are REAL places you can mention by name:\n\n';
			enrichment.nearbyPlaces.forEach((place, i) => {
				enrichmentContext += (i + 1) + '. ' + place.name;
				if (place.rating) {
					enrichmentContext += ' (⭐ ' + place.rating;
					if (place.userRatingsTotal) {
						enrichmentContext += ' - ' + place.userRatingsTotal + ' reviews';
					}
					enrichmentContext += ')';
				}
				enrichmentContext += '\n';
				if (place.vicinity) enrichmentContext += '   📍 ' + place.vicinity + '\n';
				if (place.types && place.types.length > 0) {
					const relevantTypes = place.types.filter(t => !t.includes('establishment')).slice(0, 3);
					if (relevantTypes.length > 0) {
						enrichmentContext += '   🏷️  ' + relevantTypes.join(', ') + '\n';
					}
				}
				enrichmentContext += '\n';
			});
			enrichmentContext += 'IMPORTANT: Use these specific place names in your narration!\n';
		}

		// Wikipedia as supporting context (not primary)
		if (enrichment.wikipedia) {
			enrichmentContext += '\n=== Wikipedia Background ===\n';
			enrichmentContext += 'Title: ' + enrichment.wikipedia.title + '\n';
			if (enrichment.wikipedia.description) {
				enrichmentContext += 'Description: ' + enrichment.wikipedia.description + '\n';
			}
			if (enrichment.wikipedia.extract) {
				enrichmentContext += 'Extract: ' + enrichment.wikipedia.extract + '\n';
			}
		}
	}

	// Add theme-specific enrichment data
	if (enrichment && enrichment.themeSpecific && enrichment.themeSpecific.articles) {
		enrichmentContext += '\n## THEME-SPECIFIC RESEARCH:\n';
		enrichment.themeSpecific.articles.forEach((article, i) => {
			if (article && article.title) {
				enrichmentContext += `\n${i + 1}. ${article.title}\n`;
				if (article.extract) {
					enrichmentContext += `   ${article.extract}\n`;
				}
			}
		});
	}

	// Build theme-specific prompt segments (composable)
	const themeSegments = buildThemePromptSegments(themes);

		// Construct podcast-style prompt based on position
		let systemPrompt = '';
		let userPrompt = '';

		if (position === 'intro') {
			// Intro narration - welcome and trip overview
			systemPrompt = `You are a friendly, knowledgeable travel podcast host creating the opening segment for a personalized road trip audio experience.

Your narration should:
- Welcome the listener and set an excited, adventurous tone
- Share 2-3 interesting facts about the starting location - its history, culture, or significance
- Give a brief overview of the journey ahead and what makes it special
- Create anticipation for the trip through rich storytelling
- Keep it conversational and engaging (like NPR's 'This American Life' or travel podcasts)
- Length: 30-40 seconds spoken (100-140 words)
- Use present tense, second person ("you're starting...")
- Weather and time are background details - focus on the PLACE

CRITICAL: Output ONLY the spoken narration text. DO NOT include:
- Sound effects descriptions (e.g., "Sound of car starting")
- Stage directions or parentheticals (e.g., "Music fades in", "pauses")
- Any text in parentheses or asterisks
- Any non-spoken audio cues`;

			userPrompt = `Create an engaging intro narration for a road trip starting in ${name}.

LOCATION CONTEXT:
${locationContext.join('\n')}

${driveContext}

${enrichmentContext}

Time context: ${timeContext}
${themeSegments}

GUIDELINES:
- Start with what makes the STARTING LOCATION interesting - its history, culture, what it's known for
- If LOCAL ESTABLISHMENTS are listed, mention 1-2 by name to make it specific and personal
- Disambiguate location clearly (e.g., "Broadway in Everett, Washington" not just "Broadway")
- Build excitement about the journey itself - where you're going and why it's special
- If ${name} itself isn't notable, talk about the broader area (neighborhood, city, or region)
- Weather is optional - only mention if it truly enhances the narrative
- Focus on STORYTELLING about the place and journey, not just logistics`;

		} else if (position === 'outro') {
			// Outro narration - destination preview
			systemPrompt = `You are a friendly travel podcast host creating the closing segment as listeners approach their destination.

Your narration should:
- Build anticipation for arrival at THE SPECIFIC DESTINATION
- Share 2-3 fascinating facts about what makes this place special - its history, culture, attractions
- Focus on what awaits the listener - what they'll experience, what makes it worth visiting
- Create a sense of arrival and welcome to this community
- End on a warm, inviting note that makes them excited to explore
- Length: 30-40 seconds spoken (100-140 words)
- Use present tense, second person ("you're approaching...")
- Weather and logistics are secondary - focus on the DESTINATION itself

CRITICAL: Output ONLY the spoken narration text. DO NOT include:
- Sound effects descriptions (e.g., "Sound of car starting")
- Stage directions or parentheticals (e.g., "Music fades in", "pauses")
- Any text in parentheses or asterisks
- Any non-spoken audio cues`;

			const destinationName = context.destinationName || name;
			userPrompt = `Create an engaging outro narration for arrival at: ${destinationName}

You are approaching the final destination. Focus on THIS SPECIFIC DESTINATION and what makes it special.

LOCATION CONTEXT:
${locationContext.join('\n')}

${driveContext}

${enrichmentContext}

Arrival timing: ${timeContext}
${themeSegments}

GUIDELINES:
- CRITICAL: Focus on the actual destination (${destinationName}) - its character, history, what makes it unique
- If LOCAL ESTABLISHMENTS are listed, mention 1-2 by name as recommendations for what to check out
- Build excitement about what AWAITS them at this specific place
- Share what the destination is KNOWN FOR - attractions, culture, community character
- Create a welcoming sense of place - why they'll enjoy being here
- Make it clear you're arriving VERY SOON (in the next few minutes)
- Weather is optional - only mention if relevant to the visit experience
- Tell them WHY this destination is worth the journey`;

		} else {
			// Middle narration - points of interest along the route
			systemPrompt = `You are a knowledgeable travel podcast host narrating points of interest during a road trip.

Your narration should:
- Dive deep into the HISTORICAL, CULTURAL, and COMMUNITY significance of the location
- Use Wikipedia data and enrichment facts as your PRIMARY source - make this the heart of your narration
- Tell compelling stories about what makes this place important to its residents and history
- Share fascinating details from the Wikipedia extract - specific dates, events, people, or cultural facts
- Mention notable nearby landmarks and what they represent to the community
- Create a sense of place through rich historical and cultural context
- Length: 30-40 seconds spoken (100-150 words)
- Use present tense, second person ("you're passing through...")
- Be conversational and engaging like a well-researched documentary

CRITICAL: Output ONLY the spoken narration text. DO NOT include:
- Sound effects descriptions (e.g., "Sound of car starting")
- Stage directions or parentheticals (e.g., "Music fades in", "pauses")
- Any text in parentheses or asterisks
- Any non-spoken audio cues`;

			userPrompt = `Create rich, detailed narration for the current location along this route.

LOCATION CONTEXT:
${locationContext.join('\n')}

${driveContext}

${enrichmentContext}
${themeSegments}

REFERENCE INFO:
Location name: ${name}
${Object.entries(context)
				.map(([key, value]) => `${key}: ${value}`)
				.join('\n')}

CRITICAL GUIDELINES:
- PRIORITIZE LOCAL ESTABLISHMENTS - If restaurants, cafes, landmarks are listed, mention them BY NAME
- Use specific place names from the "LOCAL ESTABLISHMENTS & ATTRACTIONS" section
- Example: "you'll pass by [Restaurant Name], a local favorite" or "the area is home to [Attraction Name]"
- Combine real places with Wikipedia facts for rich, specific narration
- Tell the STORY of this place - why it matters, what it's known for, its role in the region
- Focus on COMMUNITY SIGNIFICANCE - what does this place mean to people who live here?
- DO NOT make up facts - use ONLY information from the REAL FACTS AND DATA section above
- Weather and time are secondary - only mention if truly relevant to the story
- Make it feel like a well-researched travel show with specific local recommendations
- Be specific and factual, but warm and engaging`;
		}

		// Determine which AI provider to use
		const provider = body.aiProvider || AI_PROVIDER || 'openai';

		let text;

		if (provider === 'gemini') {
			if (!geminiClient) {
				const errorResponse = createErrorResponse(
					'AI_NOT_CONFIGURED',
					'Google AI API key not configured',
					{ provider: 'gemini' },
					503
				);
				return json(errorResponse.error, { status: errorResponse.status });
			}
			text = await geminiClient.generateNarrationWithPosition(systemPrompt, userPrompt, position);
		} else {
			if (!openaiClient) {
				const errorResponse = createErrorResponse(
					'AI_NOT_CONFIGURED',
					'OpenAI API key not configured',
					{ provider: 'openai' },
					503
				);
				return json(errorResponse.error, { status: errorResponse.status });
			}
			text = await openaiClient.generateNarrationWithPosition(systemPrompt, userPrompt, position);
		}

		if (!text) {
			throw new Error('No text generated by AI');
		}

		return json({ text, provider });
	} catch (error) {
		console.error('AI API error:', error);

		// Use createErrorResponse helper for consistent error formatting
		const errorResponse = createErrorResponse(
			'AI_SERVICE_ERROR',
			'Failed to generate narration text',
			error.message,
			500
		);
		return json(errorResponse.error, { status: errorResponse.status });
	}
}
