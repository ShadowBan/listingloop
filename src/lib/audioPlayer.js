/**
 * Audio Player with queue management
 * Implements FR-027, FR-028, FR-031 (audio playback control)
 */

/**
 * Create an audio player that manages playback state
 * Ensures only one audio plays at a time
 *
 * @returns {Object} Audio player interface
 */
export function createAudioPlayer() {
	let currentAudio = null;
	let currentCallout = null;
	let isPlaying = false;
	let isUnlocked = false; // Track if audio context is unlocked (iOS requirement)

	// Event listeners for state changes
	const listeners = {
		started: [],
		ended: [],
		paused: [],
		resumed: []
	};

	/**
	 * Unlock audio playback (required for iOS)
	 * FR-027: Must begin after explicit user interaction
	 *
	 * This should be called from a user gesture (button click)
	 */
	function unlock() {
		if (!isUnlocked) {
			// Play and immediately pause a silent audio to unlock
			const silentAudio = new Audio();
			silentAudio.src = 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAADhAC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAA4S+R+6XAAAAAAAAAAAAAAAAAAAA//sQZAAP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAETEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//sQZDwAAADSAAAAAAAAANIAAAAAVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==';
			silentAudio.play().then(() => {
				silentAudio.pause();
				isUnlocked = true;
			}).catch(() => {
				// Unlock failed, will try again on next user interaction
			});
		}
	}

	/**
	 * Play a callout's audio
	 * FR-027: Only after user interaction (unlock must be called first)
	 * FR-028: Supports pause/resume
	 *
	 * @param {Object} callout - {id, text, audioUrl}
	 * @returns {Promise} Resolves when audio finishes or is stopped
	 */
	function play(callout) {
		// Don't interrupt current audio
		if (isPlaying && currentAudio && !currentAudio.paused) {
			return Promise.resolve();
		}

		// Stop any existing audio
		stop();

		currentCallout = callout;
		currentAudio = new Audio(callout.audioUrl);

		// Set up event listeners
		currentAudio.onended = () => {
			isPlaying = false;
			notifyListeners('ended', callout);
		};

		currentAudio.onerror = () => {
			console.error('Audio playback error:', callout.id);
			isPlaying = false;
			notifyListeners('ended', callout);
		};

		// FR-031: Play through device's standard audio output
		isPlaying = true;
		notifyListeners('started', callout);

		return currentAudio.play().catch(error => {
			console.error('Audio play failed:', error);
			isPlaying = false;
			throw error;
		});
	}

	/**
	 * Pause current audio playback
	 * FR-028: Users must be able to pause playback
	 */
	function pause() {
		if (currentAudio && isPlaying) {
			currentAudio.pause();
			isPlaying = false;
			notifyListeners('paused', currentCallout);
		}
	}

	/**
	 * Resume paused audio playback
	 * FR-028: Users must be able to resume playback
	 */
	function resume() {
		if (currentAudio && !isPlaying && currentAudio.paused) {
			currentAudio.play();
			isPlaying = true;
			notifyListeners('resumed', currentCallout);
		}
	}

	/**
	 * Stop current audio and clear state
	 */
	function stop() {
		if (currentAudio) {
			currentAudio.pause();
			currentAudio.currentTime = 0;
			currentAudio = null;
		}
		currentCallout = null;
		isPlaying = false;
	}

	/**
	 * Get current playback state
	 * FR-029, FR-030: Display playback state
	 *
	 * @returns {Object} {isPlaying, currentCallout}
	 */
	function getState() {
		return {
			isPlaying,
			currentCallout,
			isUnlocked
		};
	}

	/**
	 * Add event listener
	 * @param {string} event - 'started', 'ended', 'paused', 'resumed'
	 * @param {Function} callback
	 */
	function on(event, callback) {
		if (listeners[event]) {
			listeners[event].push(callback);
		}
	}

	/**
	 * Notify all listeners of an event
	 */
	function notifyListeners(event, data) {
		if (listeners[event]) {
			listeners[event].forEach(callback => callback(data));
		}
	}

	return {
		unlock,
		play,
		pause,
		resume,
		stop,
		getState,
		on
	};
}
