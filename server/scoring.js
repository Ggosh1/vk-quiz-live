export function normalizeAnswers(value) {
  return [...new Set((Array.isArray(value) ? value : []).map(Number))].sort((a, b) => a - b);
}

export function answersMatch(submitted, correct) {
  const left = normalizeAnswers(submitted);
  const right = normalizeAnswers(correct);
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

export function calculateScore({ submitted, correct, points = 1000, elapsedMs, timeLimitSeconds }) {
  if (!answersMatch(submitted, correct)) return { correct: false, score: 0 };
  const limitMs = Math.max(1000, Number(timeLimitSeconds) * 1000);
  const remainingRatio = Math.max(0, Math.min(1, 1 - Number(elapsedMs) / limitMs));
  return { correct: true, score: Math.round(Number(points) * (0.6 + remainingRatio * 0.4)) };
}
