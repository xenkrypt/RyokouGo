import type { GetParametersByPathCommand } from '@aws-sdk/client-ssm';
import { describe, expect, it, vi } from 'vitest';
import { loadSecretsFromSsm, type SsmClientLike } from './ssm.js';

// Labelled fake SSM client. It returns prepared pages and records the
// commands, so nothing is sent to AWS.
function fakeSsm(pages: Awaited<ReturnType<SsmClientLike['send']>>[]) {
  const commands: GetParametersByPathCommand[] = [];
  const client: SsmClientLike = {
    send: vi.fn(async (command) => {
      commands.push(command);
      return pages[commands.length - 1];
    }),
  };
  return { client, commands };
}

describe('loadSecretsFromSsm', () => {
  it('does nothing and makes no call when SSM_PREFIX is not set', async () => {
    const env: NodeJS.ProcessEnv = {};
    const { client } = fakeSsm([]);

    await loadSecretsFromSsm(env, client);

    expect(client.send).not.toHaveBeenCalled();
    expect(env).toEqual({});
  });

  it('copies the parameters under the prefix into the environment by their last name part', async () => {
    const env: NodeJS.ProcessEnv = { SSM_PREFIX: '/app/prod' };
    const { client, commands } = fakeSsm([
      {
        Parameters: [
          { Name: '/app/prod/DATABASE_URL', Value: 'postgres://fake' },
          { Name: '/app/prod/GEMINI_API_KEY', Value: 'fake-key' },
        ],
      },
    ]);

    await loadSecretsFromSsm(env, client);

    expect(env.DATABASE_URL).toBe('postgres://fake');
    expect(env.GEMINI_API_KEY).toBe('fake-key');
    expect(commands[0].input.Path).toBe('/app/prod');
    expect(commands[0].input.WithDecryption).toBe(true);
  });

  it('removes a trailing slash from the prefix', async () => {
    const env: NodeJS.ProcessEnv = { SSM_PREFIX: '/app/prod/' };
    const { client, commands } = fakeSsm([{ Parameters: [] }]);

    await loadSecretsFromSsm(env, client);

    expect(commands[0].input.Path).toBe('/app/prod');
  });

  it('reads every page', async () => {
    const env: NodeJS.ProcessEnv = { SSM_PREFIX: '/app' };
    const { client, commands } = fakeSsm([
      { Parameters: [{ Name: '/app/A', Value: '1' }], NextToken: 'next' },
      { Parameters: [{ Name: '/app/B', Value: '2' }] },
    ]);

    await loadSecretsFromSsm(env, client);

    expect(env.A).toBe('1');
    expect(env.B).toBe('2');
    expect(commands[1].input.NextToken).toBe('next');
  });

  it('keeps a variable that is already set', async () => {
    const env: NodeJS.ProcessEnv = { SSM_PREFIX: '/app', PORT: '4000' };
    const { client } = fakeSsm([
      { Parameters: [{ Name: '/app/PORT', Value: '9999' }] },
    ]);

    await loadSecretsFromSsm(env, client);

    expect(env.PORT).toBe('4000');
  });

  it('lets an SSM failure through, so the start fails and shows in the logs', async () => {
    const env: NodeJS.ProcessEnv = { SSM_PREFIX: '/app' };
    const client: SsmClientLike = {
      send: async () => {
        throw new Error('AccessDeniedException');
      },
    };

    await expect(loadSecretsFromSsm(env, client)).rejects.toThrow(
      'AccessDeniedException',
    );
  });
});
