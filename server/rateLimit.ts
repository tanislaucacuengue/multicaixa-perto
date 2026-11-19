type RateLimitBucket = { count: number; resetAt: number };

const buckets = new Map<string, RateLimitBucket>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_SUBMISSIONS = 5;

export function consumeIncidentSubmission(key: string, now = Date.now()) {
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, remaining: MAX_SUBMISSIONS - 1, resetAt: now + WINDOW_MS };
  }
  if (current.count >= MAX_SUBMISSIONS) {
    return { allowed: false, remaining: 0, resetAt: current.resetAt };
  }
  current.count += 1;
  return { allowed: true, remaining: MAX_SUBMISSIONS - current.count, resetAt: current.resetAt };
}

export function resetIncidentSubmissionBuckets() {
  buckets.clear();
}
