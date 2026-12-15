import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Destination } from '@ryokougo/shared';
import type { OsmElement } from './osm-element.js';
import { sleep } from './sleep.js';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const USER_AGENT = 'RyokouGo/0.1 (portfolio project, one-off place ingest)';
const REQUEST_TIMEOUT_MS = 240_000;
const RETRY_DELAYS_SECONDS = [15, 45, 90];
const CACHE_FOLDER = path.join(import.meta.dirname, '../../.cache/overpass');

class RetryableError extends Error {}

export function buildQuery(box: Destination['boundingBox']): string {
  const area = `(${box.south},${box.west},${box.north},${box.east})`;
  return `
[out:json][timeout:180];
(
  nwr["amenity"="place_of_worship"]["religion"~"^(buddhist|shinto)$"]${area};
  nwr["building"~"^(temple|shrine)$"]${area};
  nwr["tourism"~"^(museum|gallery)$"]${area};
  nwr["leisure"~"^(park|garden)$"]${area};
  nwr["amenity"~"^(restaurant|cafe)$"]["wikidata"]${area};
  nwr["amenity"~"^(restaurant|cafe)$"]["wikipedia"]${area};
  nwr["shop"~"^(mall|department_store)$"]${area};
  nwr["amenity"="marketplace"]${area};
  nwr["tourism"~"^(attraction|viewpoint)$"]${area};
  nwr["historic"~"^(castle|monument)$"]${area};
);
out center tags;
`;
}

// One query per destination. The raw response is cached on disk so repeated
// development runs do not hit the public Overpass server again.
export async function fetchElements(
  slug: string,
  query: string,
): Promise<{ elements: OsmElement[]; fromCache: boolean }> {
  const queryHash = createHash('sha1').update(query).digest('hex').slice(0, 8);
  const cacheFile = path.join(CACHE_FOLDER, `${slug}-${queryHash}.json`);

  const cached = await readCache(cacheFile);
  if (cached) {
    return { elements: parseElements(cached), fromCache: true };
  }

  const text = await requestWithRetries(query);
  const elements = parseElements(text);

  await mkdir(CACHE_FOLDER, { recursive: true });
  await writeFile(cacheFile, text);
  return { elements, fromCache: false };
}

async function readCache(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch {
    return null;
  }
}

function parseElements(text: string): OsmElement[] {
  const data = JSON.parse(text) as { elements?: OsmElement[] };
  if (!data.elements || data.elements.length === 0) {
    throw new Error('Overpass returned no elements');
  }
  return data.elements;
}

async function requestWithRetries(query: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await requestOnce(query);
    } catch (error) {
      const delay = RETRY_DELAYS_SECONDS[attempt];
      if (!(error instanceof RetryableError) || delay === undefined) {
        throw error;
      }
      console.log(
        `Overpass request failed (${error.message}). Retrying in ${delay}s.`,
      );
      await sleep(delay * 1000);
    }
  }
}

async function requestOnce(query: string): Promise<string> {
  let status: number;
  let text: string;
  try {
    const response = await fetch(OVERPASS_URL, {
      method: 'POST',
      headers: { 'User-Agent': USER_AGENT },
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    status = response.status;
    text = await response.text();
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    throw new RetryableError(
      `network error or timeout: ${String(error)} (cause: ${String(cause)})`,
    );
  }

  if ([429, 502, 503, 504].includes(status)) {
    throw new RetryableError(`HTTP ${status}`);
  }
  if (status !== 200) {
    throw new Error(`Overpass returned HTTP ${status}: ${text.slice(0, 300)}`);
  }

  // Overpass can answer 200 with a partial result and a "remark" about a timeout.
  const remark = (JSON.parse(text) as { remark?: string }).remark;
  if (remark && remark.includes('runtime error')) {
    throw new RetryableError(remark);
  }
  return text;
}
