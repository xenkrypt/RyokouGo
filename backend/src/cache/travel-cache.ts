import { LruCache } from './lru-cache.js';
import type { RedisLike } from './redis.js';

const THIRTY_DAYS_IN_SECONDS = 30 * 24 * 60 * 60;

// Two layers: a small in-memory cache in front of Redis. If Redis fails, it is
// logged once and left out for the rest of the run.
export class TravelCache {
  private redisFailed = false;

  constructor(
    private memory: LruCache<number>,
    private redis: RedisLike | null,
  ) {}

  async getMany(keys: string[]): Promise<Map<string, number>> {
    const found = new Map<string, number>();
    const missing: string[] = [];

    for (const key of keys) {
      const minutes = this.memory.get(key);
      if (minutes === undefined) missing.push(key);
      else found.set(key, minutes);
    }

    const redis = this.usableRedis();
    if (missing.length > 0 && redis) {
      try {
        const values = await redis.mget(missing);
        values.forEach((value, index) => {
          if (value === null) return;
          const minutes = Number(value);
          this.memory.set(missing[index], minutes);
          found.set(missing[index], minutes);
        });
      } catch (error) {
        this.handleRedisError(error);
      }
    }
    return found;
  }

  async setMany(entries: Map<string, number>): Promise<void> {
    for (const [key, minutes] of entries) {
      this.memory.set(key, minutes);
    }

    const redis = this.usableRedis();
    if (!redis) return;
    try {
      await Promise.all(
        [...entries].map(([key, minutes]) =>
          redis.set(key, String(minutes), 'EX', THIRTY_DAYS_IN_SECONDS),
        ),
      );
    } catch (error) {
      this.handleRedisError(error);
    }
  }

  private usableRedis(): RedisLike | null {
    return this.redisFailed ? null : this.redis;
  }

  private handleRedisError(error: unknown): void {
    this.redisFailed = true;
    console.warn(
      `Redis failed (${String(error)}). Using the in-memory cache only.`,
    );
  }
}
