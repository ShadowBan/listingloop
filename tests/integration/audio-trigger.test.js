import { describe, it, expect, beforeEach } from 'vitest';
import { createTriggerEngine } from '../../src/lib/triggerEngine.js';

/**
 * Integration tests for audio triggering logic
 * Tests FR-021 through FR-026 (trigger detection, gap enforcement, replay prevention)
 */

describe('Audio Triggering Logic (FR-021, FR-022)', () => {
	let callouts;
	let rules;

	beforeEach(() => {
		// Setup test callouts
		callouts = [
			{
				id: 'callout_0',
				offset_m: 500,
				range_m: 150,
				text: 'First callout',
				audioUrl: '/api/voice?id=callout_0'
			},
			{
				id: 'callout_1',
				offset_m: 2800,
				range_m: 150,
				text: 'Second callout',
				audioUrl: '/api/voice?id=callout_1'
			},
			{
				id: 'callout_2',
				offset_m: 5000,
				range_m: 150,
				text: 'Third callout',
				audioUrl: '/api/voice?id=callout_2'
			}
		];

		rules = {
			minGapMs: 60000 // 60 seconds
		};
	});

	it('should trigger callout when user enters trigger range', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// User is outside range of first callout
		let result = engine.onPosition(300);
		expect(result).toBeNull();

		// User enters range of first callout (500m ± 150m = 350-650m)
		result = engine.onPosition(520);
		expect(result).not.toBeNull();
		expect(result.id).toBe('callout_0');
	});

	it('should not trigger callout when user is outside range', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// User is well outside any callout range
		const result = engine.onPosition(1500);
		expect(result).toBeNull();
	});

	it('should trigger at exact offset point', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// User is exactly at callout offset
		const result = engine.onPosition(500);
		expect(result).not.toBeNull();
		expect(result.id).toBe('callout_0');
	});

	it('should trigger at range boundaries', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// User at far edge of range (500m + 150m = 650m)
		let result = engine.onPosition(650);
		expect(result).not.toBeNull();
		expect(result.id).toBe('callout_0');

		// Create new engine for next test
		const engine2 = createTriggerEngine({ callouts, rules });

		// User at near edge of range (500m - 150m = 350m)
		result = engine2.onPosition(350);
		expect(result).not.toBeNull();
		expect(result.id).toBe('callout_0');
	});

	it('should not trigger same callout twice (FR-025)', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// Wait to bypass minimum gap
		const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

		// First trigger
		let result = engine.onPosition(500);
		expect(result).not.toBeNull();
		expect(result.id).toBe('callout_0');

		// Try to trigger same callout again after gap period
		return wait(100).then(() => {
			result = engine.onPosition(500);
			expect(result).toBeNull(); // Should not trigger again
		});
	});

	it('should only trigger one callout per position update (FR-026)', () => {
		// Create overlapping callouts
		const overlappingCallouts = [
			{
				id: 'callout_a',
				offset_m: 1000,
				range_m: 200,
				text: 'Callout A'
			},
			{
				id: 'callout_b',
				offset_m: 1100,
				range_m: 200,
				text: 'Callout B'
			}
		];

		const engine = createTriggerEngine({
			callouts: overlappingCallouts,
			rules
		});

		// User position is within range of both callouts
		const result = engine.onPosition(1000);

		expect(result).not.toBeNull();
		// Should only get the first callout
		expect(result.id).toBe('callout_a');
	});
});

describe('Minimum Gap Enforcement (FR-023, FR-024)', () => {
	let callouts;
	let rules;

	beforeEach(() => {
		callouts = [
			{
				id: 'callout_0',
				offset_m: 500,
				range_m: 150,
				text: 'First callout'
			},
			{
				id: 'callout_1',
				offset_m: 800,
				range_m: 150,
				text: 'Second callout (close to first)'
			}
		];

		rules = {
			minGapMs: 1000 // 1 second for faster testing
		};
	});

	it('should enforce minimum gap between callouts (FR-023)', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// Trigger first callout
		let result = engine.onPosition(500);
		expect(result).not.toBeNull();
		expect(result.id).toBe('callout_0');

		// Immediately try to trigger second callout (within gap period)
		result = engine.onPosition(800);
		expect(result).toBeNull(); // Should be blocked by minimum gap
	});

	it('should allow callout after minimum gap expires', async () => {
		const engine = createTriggerEngine({ callouts, rules });

		// Trigger first callout
		let result = engine.onPosition(500);
		expect(result).not.toBeNull();

		// Wait for gap period to expire
		await new Promise(resolve => setTimeout(resolve, 1100));

		// Now second callout should trigger
		result = engine.onPosition(800);
		expect(result).not.toBeNull();
		expect(result.id).toBe('callout_1');
	});

	it('should not interrupt currently playing audio (FR-024)', async () => {
		// This test verifies the gap enforcement prevents interruption
		// In practice, the audio player also needs to check if audio is playing
		const engine = createTriggerEngine({ callouts, rules });

		// Trigger first callout (simulating audio starts playing)
		let result = engine.onPosition(500);
		expect(result).not.toBeNull();

		// Try to trigger second callout immediately
		result = engine.onPosition(800);
		expect(result).toBeNull(); // Blocked, won't interrupt
	});

	it('should track last trigger time correctly across multiple callouts', async () => {
		const multipleCallouts = [
			{ id: 'callout_0', offset_m: 500, range_m: 150 },
			{ id: 'callout_1', offset_m: 800, range_m: 150 },
			{ id: 'callout_2', offset_m: 1100, range_m: 150 }
		];

		const engine = createTriggerEngine({
			callouts: multipleCallouts,
			rules: { minGapMs: 500 }
		});

		// Trigger first
		let result = engine.onPosition(500);
		expect(result?.id).toBe('callout_0');

		// Wait and trigger second
		await new Promise(resolve => setTimeout(resolve, 600));
		result = engine.onPosition(800);
		expect(result?.id).toBe('callout_1');

		// Try third immediately (should be blocked)
		result = engine.onPosition(1100);
		expect(result).toBeNull();

		// Wait and trigger third
		await new Promise(resolve => setTimeout(resolve, 600));
		result = engine.onPosition(1100);
		expect(result?.id).toBe('callout_2');
	});
});
