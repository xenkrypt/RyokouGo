import { GetParametersByPathCommand, SSMClient } from '@aws-sdk/client-ssm';

// The one SSM call this file makes. Tests pass a fake with this shape.
export type SsmClientLike = {
  send(command: GetParametersByPathCommand): Promise<{
    Parameters?: { Name?: string; Value?: string }[];
    NextToken?: string;
  }>;
};

// Copies every parameter under SSM_PREFIX into the environment, so a secret
// named /ryokougo/prod/DATABASE_URL becomes DATABASE_URL. Does nothing when
// SSM_PREFIX is not set. A variable that is already set is not replaced, so a
// value set directly on the function wins.
export async function loadSecretsFromSsm(
  env: NodeJS.ProcessEnv = process.env,
  client?: SsmClientLike,
): Promise<void> {
  if (!env.SSM_PREFIX) return;

  const ssm = client ?? new SSMClient({});
  // SSM rejects a path that ends in a slash.
  const path = env.SSM_PREFIX.replace(/\/+$/, '');

  let nextToken: string | undefined;
  do {
    const page = await ssm.send(
      new GetParametersByPathCommand({
        Path: path,
        WithDecryption: true,
        NextToken: nextToken,
      }),
    );
    for (const parameter of page.Parameters ?? []) {
      const name = parameter.Name?.split('/').pop();
      if (name && parameter.Value !== undefined) env[name] ??= parameter.Value;
    }
    nextToken = page.NextToken;
  } while (nextToken);
}
