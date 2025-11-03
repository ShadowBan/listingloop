/**
 * Test script to generate example narrations and see the output
 */

import OpenAI from 'openai';

const openai = new OpenAI({
	apiKey: process.env.OPENAI_API_KEY
});

// Mock data for Bothell → Everett drive
const mockDriveContext = {
	origin: 'Bothell, WA',
	destination: 'Everett, WA',
	totalDistance: 23000, // 23km = ~14 miles
	totalDuration: 1200, // 20 minutes
	currentTime: new Date('2025-01-02T14:30:00'),
	estimatedArrival: new Date('2025-01-02T14:50:00')
};

const mockCallouts = [
	{
		position: 'intro',
		name: 'Bothell',
		offsetMeters: 0,
		remainingDistance: 23000,
		remainingDuration: 1200
	},
	{
		position: 'middle',
		name: 'Lynnwood',
		offsetMeters: 8000,
		remainingDistance: 15000,
		remainingDuration: 720,
		enrichment: {
			wikipedia: {
				title: 'Lynnwood, Washington',
				description: 'City in Snohomish County, Washington',
				extract: 'Lynnwood is a city in Snohomish County, Washington. The city is part of the Seattle metropolitan area and is located 16 miles north of Seattle. The population was 38,568 at the 2020 census. It was named after Mrs. Lynn Sutton, wife of a local realtor.'
			},
			nearbyPlaces: [
				{ name: 'Lynnwood Recreation Center', rating: 4.3 },
				{ name: 'Scriber Lake Park', rating: 4.5 }
			]
		}
	},
	{
		position: 'middle',
		name: 'Everett',
		offsetMeters: 18000,
		remainingDistance: 5000,
		remainingDuration: 300,
		enrichment: {
			wikipedia: {
				title: 'Everett, Washington',
				description: 'City in Washington, United States',
				extract: 'Everett is the county seat of and the largest city in Snohomish County, Washington. It is located 25 miles north of Seattle and is one of the main cities in the Seattle metropolitan area. Everett is known for being the home of Boeing widebody aircraft assembly plant.'
			},
			nearbyPlaces: [
				{ name: 'Boeing Future of Flight', rating: 4.6 },
				{ name: 'Jetty Island', rating: 4.4 }
			]
		}
	},
	{
		position: 'outro',
		name: 'Everett',
		offsetMeters: 19782, // 2 miles before end
		remainingDistance: 3218,
		remainingDuration: 240 // 4 minutes remaining
	}
];

async function generateNarration(callout, driveContext) {
	const { position, name, enrichment, remainingDuration } = callout;

	let enrichmentContext = '';
	if (enrichment) {
		enrichmentContext += '\n## REAL FACTS:\n';
		if (enrichment.wikipedia) {
			enrichmentContext += `Wikipedia: ${enrichment.wikipedia.extract}\n`;
		}
		if (enrichment.nearbyPlaces) {
			enrichmentContext += `Nearby: ${enrichment.nearbyPlaces.map(p => p.name).join(', ')}\n`;
		}
	}

	const timeOfDay = 'afternoon';
	const remainingMinutes = Math.round(remainingDuration / 60);

	let prompt = '';

	if (position === 'intro') {
		prompt = `Create a 25-second intro narration for starting a road trip in ${name}.

TIME: ${driveContext.currentTime.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} (${timeOfDay})
TRIP: ${driveContext.origin} → ${driveContext.destination} (~${Math.round(driveContext.totalDuration / 60)} minute drive)

Make it welcoming and exciting. Mention the time of day and journey ahead.`;
	} else if (position === 'outro') {
		prompt = `Create a 25-second outro narration approaching ${driveContext.destination}.

You are now 2 miles away (about ${remainingMinutes} minutes remaining).
ARRIVAL TIME: ${driveContext.estimatedArrival.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}

Build anticipation for arrival at ${driveContext.destination}. Focus on the destination.`;
	} else {
		prompt = `Create a 20-second narration about ${name}.
${enrichmentContext}
You're passing through this area now.

Use the facts provided. Be engaging but factual.`;
	}

	const completion = await openai.chat.completions.create({
		model: 'gpt-4o-mini',
		messages: [
			{
				role: 'system',
				content: 'You are a friendly travel podcast host creating road trip narrations.'
			},
			{ role: 'user', content: prompt }
		],
		max_tokens: 150,
		temperature: 0.8
	});

	return completion.choices[0].message.content.trim();
}

// Generate all narrations
console.log('🎬 Generating example narrations for Bothell → Everett drive...\n');
console.log('=' .repeat(80));

for (const callout of mockCallouts) {
	const narration = await generateNarration(callout, mockDriveContext);
	console.log(`\n[${callout.position.toUpperCase()}] ${callout.name} (${Math.round(callout.offsetMeters / 1000)}km into trip)`);
	console.log('-'.repeat(80));
	console.log(narration);
	console.log('');
}

console.log('=' .repeat(80));
console.log('\n📊 Analysis:');
console.log('- Does the intro properly set up the journey?');
console.log('- Do the middle segments flow together?');
console.log('- Does the outro feel like you\'re actually arriving?');
console.log('- Is the overall narrative cohesive?');
