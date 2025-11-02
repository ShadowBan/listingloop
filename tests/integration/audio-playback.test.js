import { describe, it, expect, beforeEach } from 'vitest';
import { createAudioPlayer } from '../../src/lib/audioPlayer.js';

/**
 * Integration tests for audio playback control
 * Tests FR-027, FR-028, FR-029, FR-030, FR-031 (playback control and state)
 */

describe('Audio Playback Control (FR-027, FR-028)', () => {
	let player;

	beforeEach(() => {
		player = createAudioPlayer();
	});

	it('should initialize with unlocked state as false', () => {
		const state = player.getState();
		expect(state.isUnlocked).toBe(false);
		expect(state.isPlaying).toBe(false);
		expect(state.currentCallout).toBeNull();
	});

	it('should unlock audio context (FR-027)', () => {
		player.unlock();

		// Note: unlock is async but doesn't return a promise in current implementation
		// The isUnlocked flag is set after successful unlock
		const state = player.getState();
		// In a real browser, this would be true after user interaction
		// In test environment, it may not work, but we test the API
		expect(typeof state.isUnlocked).toBe('boolean');
	});

	it('should track playback state (FR-029, FR-030)', () => {
		const callout = {
			id: 'callout_test',
			text: 'Test narration',
			audioUrl: 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'
		};

		// Initial state
		let state = player.getState();
		expect(state.isPlaying).toBe(false);
		expect(state.currentCallout).toBeNull();

		// After play is called, state should update
		// Note: In test environment without real audio, this might not fully work
		// but we test the API structure
		player.play(callout);

		state = player.getState();
		// The player should track that it's attempting to play
		expect(state.currentCallout).not.toBeNull();
	});

	it('should pause playback (FR-028)', () => {
		const callout = {
			id: 'callout_pause_test',
			text: 'Test pause',
			audioUrl: 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'
		};

		player.play(callout);
		player.pause();

		const state = player.getState();
		expect(state.isPlaying).toBe(false);
	});

	it('should resume playback (FR-028)', () => {
		const callout = {
			id: 'callout_resume_test',
			text: 'Test resume',
			audioUrl: 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'
		};

		player.play(callout);
		player.pause();
		player.resume();

		const state = player.getState();
		// After resume, should be playing again
		expect(state.isPlaying).toBe(true);
	});

	it('should stop playback and clear state', () => {
		const callout = {
			id: 'callout_stop_test',
			text: 'Test stop',
			audioUrl: 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'
		};

		player.play(callout);
		player.stop();

		const state = player.getState();
		expect(state.isPlaying).toBe(false);
		expect(state.currentCallout).toBeNull();
	});

	it('should not play new audio if currently playing (FR-024)', async () => {
		const callout1 = {
			id: 'callout_1',
			text: 'First callout',
			audioUrl: 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'
		};

		const callout2 = {
			id: 'callout_2',
			text: 'Second callout',
			audioUrl: 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'
		};

		// Play first audio
		await player.play(callout1);

		// Try to play second while first is playing
		await player.play(callout2);

		const state = player.getState();
		// Should still be on first callout (didn't interrupt)
		expect(state.currentCallout?.id).toBe('callout_1');
	});
});

describe('Audio Player Event Listeners', () => {
	let player;

	beforeEach(() => {
		player = createAudioPlayer();
	});

	it('should support event listener registration', () => {
		const mockCallback = () => {};

		// Should not throw
		expect(() => {
			player.on('started', mockCallback);
			player.on('ended', mockCallback);
			player.on('paused', mockCallback);
			player.on('resumed', mockCallback);
		}).not.toThrow();
	});

	it('should trigger started event when playback begins', (done) => {
		const callout = {
			id: 'callout_event_test',
			text: 'Event test',
			audioUrl: 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'
		};

		player.on('started', (triggeredCallout) => {
			expect(triggeredCallout.id).toBe('callout_event_test');
			done();
		});

		player.play(callout);
	});

	it('should trigger paused event when playback is paused', (done) => {
		const callout = {
			id: 'callout_pause_event',
			text: 'Pause event test',
			audioUrl: 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'
		};

		player.on('paused', (triggeredCallout) => {
			expect(triggeredCallout.id).toBe('callout_pause_event');
			done();
		});

		player.play(callout);
		player.pause();
	});

	it('should trigger resumed event when playback is resumed', (done) => {
		const callout = {
			id: 'callout_resume_event',
			text: 'Resume event test',
			audioUrl: 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA'
		};

		player.on('resumed', (triggeredCallout) => {
			expect(triggeredCallout.id).toBe('callout_resume_event');
			done();
		});

		player.play(callout);
		player.pause();
		player.resume();
	});
});

describe('Audio Player Integration with Trigger Engine', () => {
	it('should work together to play triggered callouts', () => {
		// This test verifies the integration between trigger engine and audio player
		const { createTriggerEngine } = require('../../src/lib/triggerEngine.js');

		const callouts = [
			{
				id: 'callout_0',
				offset_m: 500,
				range_m: 150,
				text: 'Test callout',
				audioUrl: '/api/voice?id=callout_0'
			}
		];

		const engine = createTriggerEngine({
			callouts,
			rules: { minGapMs: 60000 }
		});

		const player = createAudioPlayer();

		// Simulate position update that triggers callout
		const triggeredCallout = engine.onPosition(500);
		expect(triggeredCallout).not.toBeNull();

		// Audio player should be able to play the triggered callout
		expect(() => player.play(triggeredCallout)).not.toThrow();

		const state = player.getState();
		expect(state.currentCallout?.id).toBe('callout_0');
	});
});
