import { describe, expect, it } from 'vitest';
import { getServiceName } from './index.js';

describe('backend', () => {
  it('builds its name from the shared app name', () => {
    expect(getServiceName()).toBe('RyokouGo backend');
  });
});
