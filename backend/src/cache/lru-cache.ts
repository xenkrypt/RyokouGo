// Keeps the most recently used entries. A Map remembers insertion order, so
// deleting and re-adding a key moves it to the end, and the first key is
// always the least recently used one.
export class LruCache<Value> {
  private entries = new Map<string, Value>();

  constructor(private maxSize: number) {}

  get(key: string): Value | undefined {
    const value = this.entries.get(key);
    if (value === undefined) return undefined;

    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }

  set(key: string, value: Value): void {
    this.entries.delete(key);
    this.entries.set(key, value);

    if (this.entries.size > this.maxSize) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) this.entries.delete(oldestKey);
    }
  }
}
