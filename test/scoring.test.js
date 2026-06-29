import test from 'node:test';
import assert from 'node:assert/strict';
import { answersMatch, calculateScore, normalizeAnswers } from '../server/scoring.js';

test('normalizes duplicate and unordered answers', () => {
  assert.deepEqual(normalizeAnswers([2, 0, 2, 1]), [0, 1, 2]);
});

test('matches multiple answers regardless of order', () => {
  assert.equal(answersMatch([2, 0, 1], [0, 1, 2]), true);
  assert.equal(answersMatch([0, 1], [0, 1, 2]), false);
});

test('awards more points for a faster correct answer', () => {
  const fast = calculateScore({ submitted: [1], correct: [1], points: 1000, elapsedMs: 1000, timeLimitSeconds: 10 });
  const slow = calculateScore({ submitted: [1], correct: [1], points: 1000, elapsedMs: 9000, timeLimitSeconds: 10 });
  assert.equal(fast.correct, true);
  assert.ok(fast.score > slow.score);
  assert.deepEqual(calculateScore({ submitted: [0], correct: [1], points: 1000, elapsedMs: 1000, timeLimitSeconds: 10 }), { correct: false, score: 0 });
});
