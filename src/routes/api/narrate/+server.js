/**
 * POST /api/narrate
 * Generate natural-sounding narration text for a location using AI (OpenAI or Gemini)
 * Implements FR-007 (narration text generation)
 *
 * Enhanced to provide podcast-style narration with rich geographic context,
 * weather information, and adaptive scope (location → area → region → state)
 */

import { json } from '@sveltejs/kit';
import OpenAI from 'openai';
import { GoogleGenAI } from '@google/genai';
import { OPENAI_API_KEY, OPENWEATHER_API_KEY, GOOGLE_AI_API_KEY, AI_PROVIDER } from '$env/static/private';

const openai = new OpenAI({
	apiKey: OPENAI_API_KEY
});

const genAI = GOOGLE_AI_API_KEY ? new GoogleGenAI({ apiKey: GOOGLE_AI_API_KEY }) : null;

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
 * Generate narration using OpenAI
 */
async function generateWithOpenAI(systemPrompt, userPrompt, position) {
	// Increase token limits for longer, more detailed narrations
	const maxTokens = position === 'intro' || position === 'outro' ? 300 : 250;

	const completion = await openai.chat.completions.create({
		model: 'gpt-4o-mini',
		messages: [
			{ role: 'system', content: systemPrompt },
			{ role: 'user', content: userPrompt }
		],
		max_tokens: maxTokens,
		temperature: 0.8,
		top_p: 1.0
	});

	return completion.choices[0]?.message?.content?.trim();
}

/**
 * Generate narration using Google Gemini
 */
async function generateWithGemini(systemPrompt, userPrompt, position) {
	if (!genAI) {
		throw new Error('Google AI API key not configured');
	}

	// Combine system and user prompts for Gemini
	const combinedPrompt = `${systemPrompt}\n\n${userPrompt}`;
	// Increase token limits for longer, more detailed narrations
	const maxTokens = position === 'intro' || position === 'outro' ? 300 : 250;

	// Use Gemini 2.0 Flash - doesn't have thinking tokens that eat up the output budget
	const response = await genAI.models.generateContent({
		model: 'gemini-2.0-flash-exp',
		contents: combinedPrompt,
		config: {
			temperature: 0.8,
			maxOutputTokens: maxTokens,
			topP: 1.0
		}
	});

	// The @google/genai package should provide response.text directly
	return response.text?.trim();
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
- Share 2-3 interesting facts about the starting location - its history, culture, or significance
- Give a brief overview of the journey ahead and what makes it special
- Create anticipation for the trip through rich storytelling
- Keep it conversational and engaging (like NPR's 'This American Life' or travel podcasts)
- Length: 30-40 seconds spoken (100-140 words)
- Use present tense, second person ("you're starting...")
- Weather and time are background details - focus on the PLACE`;

			userPrompt = `Create an engaging intro narration for a road trip starting in ${name}.

LOCATION CONTEXT:
${locationContext.join('\n')}

${driveContext}

Time context: ${timeContext}

GUIDELINES:
- Start with what makes the STARTING LOCATION interesting - its history, culture, what it's known for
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
- Weather and logistics are secondary - focus on the DESTINATION itself`;

			const destinationName = context.destinationName || name;
			userPrompt = `Create an engaging outro narration for arrival at: ${destinationName}

You are approaching the final destination. Focus on THIS SPECIFIC DESTINATION and what makes it special.

LOCATION CONTEXT:
${locationContext.join('\n')}

${driveContext}

Arrival timing: ${timeContext}

GUIDELINES:
- CRITICAL: Focus on the actual destination (${destinationName}) - its character, history, what makes it unique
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
- Be conversational and engaging like a well-researched documentary`;

			userPrompt = `Create rich, detailed narration for the current location along this route.

LOCATION CONTEXT:
${locationContext.join('\n')}

${driveContext}

${enrichmentContext}

REFERENCE INFO:
Location name: ${name}
${Object.entries(context)
				.map(([key, value]) => `${key}: ${value}`)
				.join('\n')}

CRITICAL GUIDELINES:
- PRIORITIZE Wikipedia content - use specific facts, dates, historical events from the extract
- Tell the STORY of this place - why it matters, what it's known for, its role in the region
- Focus on COMMUNITY SIGNIFICANCE - what does this place mean to people who live here?
- If nearby landmarks are listed, weave 1-2 into your narrative with their significance
- DO NOT make up facts - use ONLY information from the REAL FACTS AND DATA section above
- Weather and time are secondary - only mention if truly relevant to the story
- Make it feel like a Ken Burns documentary or well-researched travel show
- Be specific and factual, but warm and engaging`;
		}

		// Determine which AI provider to use
		const provider = body.aiProvider || AI_PROVIDER || 'openai';

		let text;

		if (provider === 'gemini') {
			text = await generateWithGemini(systemPrompt, userPrompt, position);
		} else {
			text = await generateWithOpenAI(systemPrompt, userPrompt, position);
		}

		if (!text) {
			throw new Error('No text generated by AI');
		}

		return json({ text, provider });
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
