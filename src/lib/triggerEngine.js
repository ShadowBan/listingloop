/**
 * Trigger Engine for location-based audio playback
 * Implements FR-021 through FR-026 (audio narration triggering)
 */

/**
 * Create a trigger engine that manages when callouts should play
 * based on user position, timing rules, and playback state
 *
 * @param {Object} config - Configuration object
 * @param {Array} config.callouts - Array of callout objects with {id, offset_m, range_m, text, audioUrl}
 * @param {Object} config.rules - Playback rules {minGapMs: number}
 * @returns {Object} Engine with onPosition(offset_m) method
 */
export function createTriggerEngine({ callouts, rules }) {
	// State management
	const playedCallouts = new Set(); // Track which callouts have been played (FR-025)
	let lastTriggerTime = null; // Track when last callout was triggered (FR-023)

	/**
	 * Check if a callout should trigger based on current position
	 *
	 * @param {number} currentOffset - User's current distance along route in meters
	 * @returns {Object|null} Callout to play, or null if none should trigger
	 */
	function onPosition(currentOffset) {
		if (!callouts || callouts.length === 0) {
			return null;
		}

		const now = Date.now();

		// FR-023: Enforce minimum gap between callouts
		if (lastTriggerTime !== null) {
			const timeSinceLastTrigger = now - lastTriggerTime;
			if (timeSinceLastTrigger < rules.minGapMs) {
				// Debug: Log gap enforcement
				const remaining = Math.ceil((rules.minGapMs - timeSinceLastTrigger) / 1000);
				console.log(`⏸️ Gap enforcement: ${remaining}s remaining before next callout`);
				return null; // Still in cooldown period
			}
		}

		// FR-026: Only one callout per position update
		// Find all callouts in range, take the first one
		for (const callout of callouts) {
			// FR-025: Skip if already played
			if (playedCallouts.has(callout.id)) {
				continue;
			}

			// FR-021, FR-022: Check if user is within trigger range
			const distance = Math.abs(callout.offset_m - currentOffset);
			if (distance <= callout.range_m) {
				// Mark as played and update trigger time
				playedCallouts.add(callout.id);
				lastTriggerTime = now;

				console.log(`✅ Callout ${callout.id} triggered at offset ${currentOffset}m (target: ${callout.offset_m}m, distance: ${distance}m)`);
				return callout;
			}
		}

		return null; // No callout in range
	}

	return {
		onPosition
	};
}
