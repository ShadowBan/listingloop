import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createTriggerEngine } from '../../src/lib/triggerEngine.js';

describe('Trigger Range Detection (FR-021, FR-022)', () => {
	let callouts;
	let rules;

	beforeEach(() => {
		callouts = [
			{ id: 'callout_1', offset_m: 500, range_m: 150, text: 'First callout', audioUrl: '/api/voice?id=callout_1' },
			{ id: 'callout_2', offset_m: 1200, range_m: 150, text: 'Second callout', audioUrl: '/api/voice?id=callout_2' },
			{ id: 'callout_3', offset_m: 2500, range_m: 150, text: 'Third callout', audioUrl: '/api/voice?id=callout_3' }
		];
		rules = { minGapMs: 60000 }; // 60 seconds minimum gap
	});

	it('should trigger callout when user enters trigger range', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// User is outside range
		let result = engine.onPosition(300);
		expect(result).toBeNull();

		// User enters range (500m ± 150m means 350-650m)
		result = engine.onPosition(520);
		expect(result).not.toBeNull();
		expect(result.id).toBe('callout_1');
	});

	it('should not trigger when user is outside trigger range', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// User is at 200m, callout at 500m with 150m range (350-650m)
		const result = engine.onPosition(200);
		expect(result).toBeNull();
	});

	it('should trigger at the edge of trigger range', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// Callout at 500m with 150m range: triggers from 350m to 650m
		let result = engine.onPosition(350); // Lower bound
		expect(result).not.toBeNull();

		// Reset engine for upper bound test
		const engine2 = createTriggerEngine({ callouts, rules });
		result = engine2.onPosition(650); // Upper bound
		expect(result).not.toBeNull();
	});

	it('should only trigger one callout per position update (FR-026)', () => {
		const closeCallouts = [
			{ id: 'callout_1', offset_m: 500, range_m: 150, text: 'First', audioUrl: '/api/voice?id=callout_1' },
			{ id: 'callout_2', offset_m: 550, range_m: 150, text: 'Second', audioUrl: '/api/voice?id=callout_2' }
		];
		const engine = createTriggerEngine({ callouts: closeCallouts, rules });

		// Both callouts overlap at position 520m
		const result = engine.onPosition(520);
		expect(result).not.toBeNull();
		// Should only get one callout (the first one encountered)
		expect(result.id).toBe('callout_1');
	});
});

describe('Minimum Gap Enforcement (FR-023, FR-024)', () => {
	let callouts;
	let rules;

	beforeEach(() => {
		callouts = [
			{ id: 'callout_1', offset_m: 500, range_m: 150, text: 'First', audioUrl: '/api/voice?id=callout_1' },
			{ id: 'callout_2', offset_m: 1200, range_m: 150, text: 'Second', audioUrl: '/api/voice?id=callout_2' }
		];
		rules = { minGapMs: 60000 }; // 60 seconds
	});

	it('should enforce minimum gap between callouts', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// First callout triggers
		const result1 = engine.onPosition(520);
		expect(result1).not.toBeNull();
		expect(result1.id).toBe('callout_1');

		// Second callout in range but minimum gap not elapsed
		// (in real implementation, time passes; here we test immediately)
		const result2 = engine.onPosition(1220);
		expect(result2).toBeNull(); // Should be blocked by minimum gap
	});

	it('should allow callout after minimum gap has elapsed', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// Mock time passage
		const now = Date.now();
		vi.spyOn(Date, 'now').mockReturnValue(now);

		// First callout triggers
		const result1 = engine.onPosition(520);
		expect(result1).not.toBeNull();

		// Advance time by 60 seconds
		vi.spyOn(Date, 'now').mockReturnValue(now + 60000);

		// Second callout should now trigger
		const result2 = engine.onPosition(1220);
		expect(result2).not.toBeNull();
		expect(result2.id).toBe('callout_2');

		vi.restoreAllMocks();
	});

	it('should not trigger if gap is less than minimum', () => {
		const engine = createTriggerEngine({ callouts, rules });

		const now = Date.now();
		vi.spyOn(Date, 'now').mockReturnValue(now);

		// First callout
		engine.onPosition(520);

		// Advance time by only 30 seconds (less than 60s minimum)
		vi.spyOn(Date, 'now').mockReturnValue(now + 30000);

		// Second callout should be blocked
		const result = engine.onPosition(1220);
		expect(result).toBeNull();

		vi.restoreAllMocks();
	});
});

describe('Played Callout Tracking (FR-025, FR-026)', () => {
	let callouts;
	let rules;

	beforeEach(() => {
		callouts = [
			{ id: 'callout_1', offset_m: 500, range_m: 150, text: 'First', audioUrl: '/api/voice?id=callout_1' },
			{ id: 'callout_2', offset_m: 1200, range_m: 150, text: 'Second', audioUrl: '/api/voice?id=callout_2' }
		];
		rules = { minGapMs: 60000 };
	});

	it('should not replay a callout that has already been triggered', () => {
		const engine = createTriggerEngine({ callouts, rules });

		// First pass through callout_1 range
		const result1 = engine.onPosition(520);
		expect(result1).not.toBeNull();
		expect(result1.id).toBe('callout_1');

		// User moves away and comes back to same callout
		engine.onPosition(300); // Outside range
		const result2 = engine.onPosition(520); // Back in range
		expect(result2).toBeNull(); // Should not trigger again
	});

	it('should track multiple played callouts', () => {
		const engine = createTriggerEngine({ callouts, rules });

		const now = Date.now();
		vi.spyOn(Date, 'now').mockReturnValue(now);

		// Play first callout
		engine.onPosition(520);

		// Advance time and play second callout
		vi.spyOn(Date, 'now').mockReturnValue(now + 60000);
		const result2 = engine.onPosition(1220);
		expect(result2).not.toBeNull();

		// Go back to first callout - should not replay
		vi.spyOn(Date, 'now').mockReturnValue(now + 120000);
		const result3 = engine.onPosition(520);
		expect(result3).toBeNull();

		vi.restoreAllMocks();
	});

	it('should allow different callouts to play (only blocks repeats)', () => {
		const engine = createTriggerEngine({ callouts, rules });

		const now = Date.now();
		vi.spyOn(Date, 'now').mockReturnValue(now);

		// Play first callout
		const result1 = engine.onPosition(520);
		expect(result1.id).toBe('callout_1');

		// After minimum gap, second callout can play (different callout)
		vi.spyOn(Date, 'now').mockReturnValue(now + 60000);
		const result2 = engine.onPosition(1220);
		expect(result2).not.toBeNull();
		expect(result2.id).toBe('callout_2');

		vi.restoreAllMocks();
	});
});

describe('Edge Cases', () => {
	it('should handle empty callouts array', () => {
		const engine = createTriggerEngine({ callouts: [], rules: { minGapMs: 60000 } });
		const result = engine.onPosition(500);
		expect(result).toBeNull();
	});

	it('should handle position before any callouts', () => {
		const callouts = [
			{ id: 'callout_1', offset_m: 1000, range_m: 150, text: 'First', audioUrl: '/api/voice?id=callout_1' }
		];
		const engine = createTriggerEngine({ callouts, rules: { minGapMs: 60000 } });
		const result = engine.onPosition(100);
		expect(result).toBeNull();
	});

	it('should handle position after all callouts', () => {
		const callouts = [
			{ id: 'callout_1', offset_m: 500, range_m: 150, text: 'First', audioUrl: '/api/voice?id=callout_1' }
		];
		const engine = createTriggerEngine({ callouts, rules: { minGapMs: 60000 } });
		const result = engine.onPosition(5000);
		expect(result).toBeNull();
	});
});
