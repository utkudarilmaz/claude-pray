import { mkdir, readFile, rename, unlink, writeFile } from 'fs/promises';
import { homedir } from 'os';
import { dirname, join } from 'path';
import type { PrayerTimings, PrayerTimingsCache } from './types.js';
import { safeJsonParse, isValidPrayerTimingsCache } from './validation.js';

export const CACHE_TTL_MS = 30 * 60 * 1000;

export const DEFAULT_CACHE_PATH = join(homedir(), '.claude', 'claude-pray-cache.json');

export async function readCachedTimings(
  key: string,
  cachePath: string
): Promise<PrayerTimings | null> {
  try {
    const content = await readFile(cachePath, 'utf8');
    const cache = safeJsonParse(content, isValidPrayerTimingsCache);

    if (!cache || cache.key !== key) {
      return null;
    }

    const age = Date.now() - cache.fetchedAt;

    if (age < 0 || age >= CACHE_TTL_MS) {
      return null;
    }

    return cache.timings;
  } catch {
    return null;
  }
}

export async function writeCachedTimings(
  key: string,
  timings: PrayerTimings,
  cachePath: string
): Promise<void> {
  const cache: PrayerTimingsCache = { key, fetchedAt: Date.now(), timings };
  const tempPath = `${cachePath}.${process.pid}.tmp`;

  try {
    await mkdir(dirname(cachePath), { recursive: true });
    await writeFile(tempPath, JSON.stringify(cache), { encoding: 'utf8', mode: 0o600 });
    await rename(tempPath, cachePath);
  } catch {
    await unlink(tempPath).catch(() => {});
  }
}
