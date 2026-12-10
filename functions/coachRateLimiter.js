/**
 * Shared Rate Limiters for Luma AI Coach
 * - FirestoreRateLimiter: Persistent, cross-instance atomic sliding-window limiter using Firestore transactions.
 *   Documents live in server-only `_rateLimits/coach_{uid}` (blocked from all client access in firestore.rules).
 * - CoachRateLimiter: In-memory implementation retained for lightweight unit tests and local injection.
 */

export class CoachRateLimiter {
  constructor({ maxRequests = 15, windowMs = 10 * 60 * 1000 } = {}) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.buckets = new Map();
  }

  checkAndConsume(uid, nowMs = Date.now()) {
    if (!uid) {
      return { allowed: false, retryAfterSeconds: 60 };
    }
    const cutoff = nowMs - this.windowMs;
    const timestamps = (this.buckets.get(uid) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.buckets.set(uid, timestamps);
      return { allowed: false, retryAfterSeconds };
    }

    timestamps.push(nowMs);
    this.buckets.set(uid, timestamps);
    return { allowed: true, remaining: this.maxRequests - timestamps.length };
  }

  reset(uid) {
    if (uid) this.buckets.delete(uid);
    else this.buckets.clear();
  }
}

export class FirestoreRateLimiter {
  constructor(db, { maxRequests = 15, windowMs = 10 * 60 * 1000, collectionName = '_rateLimits' } = {}) {
    this.db = db;
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.collectionName = collectionName;
  }

  async checkAndConsume(uid, nowMs = Date.now()) {
    if (!uid || typeof uid !== 'string') {
      return { allowed: false, retryAfterSeconds: 60 };
    }
    if (!this.db || typeof this.db.runTransaction !== 'function') {
      throw new Error('RATE_LIMITER_DB_UNAVAILABLE');
    }

    const docRef = this.db.collection(this.collectionName).doc(`coach_${uid}`);
    const cutoff = nowMs - this.windowMs;

    return this.db.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const existingData = snap?.exists ? snap.data() : null;
      const rawTimestamps = Array.isArray(existingData?.timestamps) ? existingData.timestamps : [];
      const validTimestamps = rawTimestamps
        .map(Number)
        .filter((ts) => Number.isFinite(ts) && ts > cutoff);

      if (validTimestamps.length >= this.maxRequests) {
        const oldest = Math.min(...validTimestamps);
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
        return {
          allowed: false,
          retryAfterSeconds,
          remaining: 0
        };
      }

      const nextTimestamps = [...validTimestamps, nowMs];
      tx.set(
        docRef,
        {
          uid,
          timestamps: nextTimestamps,
          updatedAt: nowMs
        },
        { merge: true }
      );

      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - nextTimestamps.length)
      };
    });
  }
}
