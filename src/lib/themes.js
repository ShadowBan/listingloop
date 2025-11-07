/**
 * Modular Theme System
 * Each theme is a composable component with its own prompt segment and enrichment logic
 */

import { WikipediaClient } from './api/index.js';

/**
 * Theme Configuration
 * Each theme defines:
 * - promptSegment: Instructions to inject into AI prompts
 * - enrichQueries: Function to generate Wikipedia search queries for this location
 * - placeTypes: Google Places types to search for (optional)
 */
export const THEME_CONFIGS = {
	nature: {
		label: 'Nature',
		icon: '🌲',
		promptSegment: `
## NATURE THEME FOCUS:
Your narration should focus EXCLUSIVELY on natural features and environmental aspects:
- Ecosystems and biomes (temperate rainforest, high desert, coastal wetlands)
- Native plant species (trees, wildflowers, unique vegetation)
- Geographic features (mountains, rivers, valleys, geological formations)
- Climate patterns and weather phenomena
- Natural habitats and conservation areas
- Seasonal changes and natural cycles
- DO NOT discuss: human history, architecture, population, culture, or urban development`,

		enrichQueries: (locationName) => [
			`${locationName} climate`,
			`${locationName} ecosystem`,
			`${locationName} geography`,
			`${locationName} nature`,
			`${locationName} plants trees`
		],

		placeTypes: ['park', 'natural_feature', 'campground']
	},

	history: {
		label: 'History',
		icon: '🏛️',
		promptSegment: `
## HISTORY THEME FOCUS:
Your narration should focus EXCLUSIVELY on historical aspects:
- Founding dates and founding figures
- Historical events and milestones
- Indigenous peoples and early settlers
- Wars, conflicts, and treaties
- Historical industries and economic development
- Notable historical figures who lived or visited here
- Historical landmarks and what happened there
- DO NOT discuss: current population, modern culture, natural features, or contemporary issues`,

		enrichQueries: (locationName) => [
			`${locationName} history`,
			`${locationName} founding`,
			`history of ${locationName}`,
			`${locationName} historical events`
		],

		placeTypes: ['museum', 'historical_landmark', 'landmark']
	},

	culture: {
		label: 'Culture',
		icon: '🎭',
		promptSegment: `
## CULTURE THEME FOCUS:
Your narration should focus EXCLUSIVELY on cultural aspects:
- Arts scene (theaters, galleries, public art)
- Music and performance traditions
- Cultural festivals and events
- Literary heritage and famous authors
- Museums and cultural institutions
- Ethnic diversity and immigrant communities
- Local traditions and customs
- DO NOT discuss: natural features, basic history, or business/economy`,

		enrichQueries: (locationName) => [
			`${locationName} culture`,
			`${locationName} arts`,
			`${locationName} museums`,
			`${locationName} cultural heritage`
		],

		placeTypes: ['museum', 'art_gallery', 'library', 'performing_arts_theater']
	},

	food: {
		label: 'Food & Dining',
		icon: '🍽️',
		promptSegment: `
## FOOD THEME FOCUS:
Your narration should focus EXCLUSIVELY on food and culinary aspects:
- MENTION SPECIFIC RESTAURANTS by name from the LOCAL ESTABLISHMENTS list
- Regional cuisine and signature dishes the area is known for
- Famous local ingredients and agricultural products
- Notable food establishments, bakeries, cafes, breweries
- Culinary traditions and what locals eat
- Food festivals and farmers markets
- Celebrity chefs or food personalities from the area
- What the area is "famous for" food-wise (signature dishes, local specialties)
- DO NOT discuss: general history, architecture, population, or non-food topics

CRITICAL: If you see restaurants or food establishments listed in LOCAL ESTABLISHMENTS,
mention them by name! Say things like "you'll find [Restaurant Name]" or "the area is
home to [Bakery Name], known for..."`,

		enrichQueries: (locationName) => [
			`${locationName} cuisine`,
			`${locationName} food`,
			`${locationName} restaurants`,
			`${locationName} culinary`,
			`${locationName} famous food`
		],

		placeTypes: ['restaurant', 'cafe', 'bakery', 'meal_takeaway', 'bar']
	},

	wildlife: {
		label: 'Wildlife',
		icon: '🦌',
		promptSegment: `
## WILDLIFE THEME FOCUS:
Your narration should focus EXCLUSIVELY on animals and wildlife:
- Native animal species (mammals, birds, fish, insects)
- Migration patterns and seasonal wildlife
- Endangered or protected species
- Wildlife viewing opportunities
- Marine life (if coastal)
- Wildlife rehabilitation and conservation efforts
- Animal behaviors and habitats
- DO NOT discuss: plants, geology, human history, or urban development`,

		enrichQueries: (locationName) => [
			`${locationName} wildlife`,
			`${locationName} animals`,
			`${locationName} birds`,
			`${locationName} fauna`
		],

		placeTypes: ['zoo', 'aquarium', 'park']
	},

	architecture: {
		label: 'Architecture',
		icon: '🏗️',
		promptSegment: `
## ARCHITECTURE THEME FOCUS:
Your narration should focus EXCLUSIVELY on buildings and architectural design:
- Architectural styles and periods
- Famous buildings and their architects
- Historic structures and preservation
- Modern landmarks and skyscrapers
- Religious buildings (churches, temples, mosques)
- Architectural innovations unique to the area
- Urban planning and city design
- DO NOT discuss: natural features, food, or general history unrelated to buildings`,

		enrichQueries: (locationName) => [
			`${locationName} architecture`,
			`${locationName} buildings`,
			`${locationName} landmarks`,
			`${locationName} architectural heritage`
		],

		placeTypes: ['landmark', 'church', 'synagogue', 'mosque', 'hindu_temple']
	},

	music: {
		label: 'Music & Arts',
		icon: '🎵',
		promptSegment: `
## MUSIC & ARTS THEME FOCUS:
Your narration should focus EXCLUSIVELY on music and performing arts:
- Music scenes and genres born here
- Famous musicians and bands from the area
- Music venues and performance halls
- Music festivals and concerts
- Recording studios and music history
- Performing arts theaters
- Street performers and busking culture
- DO NOT discuss: visual arts, food, nature, or general history`,

		enrichQueries: (locationName) => [
			`${locationName} music`,
			`${locationName} musicians`,
			`${locationName} music scene`,
			`${locationName} concerts`
		],

		placeTypes: ['night_club', 'performing_arts_theater']
	},

	sports: {
		label: 'Sports',
		icon: '⚽',
		promptSegment: `
## SPORTS THEME FOCUS:
Your narration should focus EXCLUSIVELY on sports:
- Professional sports teams and their history
- College and amateur sports programs
- Famous athletes from the area
- Sports venues and stadiums
- Championship wins and sports achievements
- Sports culture and fan traditions
- Outdoor recreation and adventure sports
- DO NOT discuss: general history, culture, or non-sports topics`,

		enrichQueries: (locationName) => [
			`${locationName} sports`,
			`${locationName} sports teams`,
			`${locationName} athletes`,
			`${locationName} stadium`
		],

		placeTypes: ['stadium', 'gym']
	}
};

/**
 * Get theme-specific enrichment data for a location
 * Executes Wikipedia searches for all selected themes
 *
 * @param {Array} themeIds - Selected theme IDs (e.g., ['nature', 'history'])
 * @param {string} locationName - Name of location to research
 * @param {string} apiKey - Wikipedia API key (not needed for Wikipedia)
 * @returns {Promise<Object>} Enrichment data organized by theme
 */
export async function getThemeEnrichment(themeIds, locationName) {
	if (!themeIds || themeIds.length === 0) {
		return null;
	}

	const wikiClient = new WikipediaClient();
	const enrichment = {
		themes: {},
		queries: []
	};

	// Collect all search queries from all themes
	const allQueries = [];
	for (const themeId of themeIds) {
		const theme = THEME_CONFIGS[themeId];
		if (theme && theme.enrichQueries) {
			const queries = theme.enrichQueries(locationName);
			allQueries.push(...queries);
			enrichment.queries.push(...queries);
		}
	}

	// Execute searches (limit to avoid API spam)
	const searchPromises = allQueries.slice(0, 5).map(query =>
		wikiClient.search(query).catch(err => {
			console.error(`Wikipedia search failed for "${query}":`, err);
			return null;
		})
	);

	const results = await Promise.all(searchPromises);

	// Store results
	enrichment.articles = results.filter(r => r !== null);

	return enrichment;
}

/**
 * Build composable prompt segments for selected themes
 *
 * @param {Array} themeIds - Selected theme IDs
 * @returns {string} Combined prompt segments
 */
export function buildThemePromptSegments(themeIds) {
	if (!themeIds || themeIds.length === 0) {
		return '';
	}

	const segments = themeIds
		.map(id => THEME_CONFIGS[id])
		.filter(theme => theme && theme.promptSegment)
		.map(theme => theme.promptSegment);

	if (segments.length === 0) {
		return '';
	}

	// If multiple themes, combine them
	if (segments.length > 1) {
		const themeLabels = themeIds
			.map(id => THEME_CONFIGS[id]?.label)
			.filter(Boolean)
			.join(' & ');

		return `
## MULTI-THEME FOCUS (${themeLabels}):
You are narrating with a focus on multiple themes. Weave together content from:
${segments.join('\n')}

Balance coverage across all selected themes. Make smooth transitions between theme topics.`;
	}

	return segments[0];
}

/**
 * Get Google Places types for selected themes
 *
 * @param {Array} themeIds - Selected theme IDs
 * @returns {Array} Google Places types
 */
export function getThemePlaceTypes(themeIds) {
	if (!themeIds || themeIds.length === 0) {
		return [];
	}

	const types = themeIds
		.map(id => THEME_CONFIGS[id])
		.filter(theme => theme && theme.placeTypes)
		.flatMap(theme => theme.placeTypes);

	// Remove duplicates
	return [...new Set(types)];
}
