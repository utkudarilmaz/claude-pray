import type {
  AladhanResponse,
  ClaudePrayConfig,
  NextPrayer,
  PrayerTimings,
  PRAYER_NAMES,
} from './types.js';
import { DEFAULT_CACHE_PATH, readCachedTimings, writeCachedTimings } from './cache.js';
import { safeJsonParse, isValidAladhanResponse, isValidTimeFormat } from './validation.js';

const API_BASE = 'https://api.aladhan.com/v1/timingsByCity';

const CACHED_TIMINGS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

function pickCachedTimings(timings: PrayerTimings): PrayerTimings {
  return Object.fromEntries(
    CACHED_TIMINGS.filter(name => isValidTimeFormat(timings[name])).map(name => [name, timings[name]])
  ) as PrayerTimings;
}

function getCacheKey(config: ClaudePrayConfig): string {
  return `${config.city}:${config.country}:${config.method}`;
}

export async function fetchPrayerTimes(
  config: ClaudePrayConfig,
  cachePath: string = DEFAULT_CACHE_PATH
): Promise<PrayerTimings | null> {
  const key = getCacheKey(config);
  const cached = await readCachedTimings(key, cachePath);

  if (cached) {
    return cached;
  }

  try {
    const params = new URLSearchParams({
      city: config.city,
      country: config.country,
      method: config.method.toString(),
    });

    const response = await fetch(`${API_BASE}?${params}`, {
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      return null;
    }

    const text = await response.text();
    const data = safeJsonParse(text, isValidAladhanResponse);

    if (!data) {
      return null;
    }

    const timings = pickCachedTimings(data.data.timings);

    await writeCachedTimings(key, timings, cachePath);

    return timings;
  } catch {
    return null;
  }
}

function parseTimeToDate(timeStr: string): Date | null {
  if (!isValidTimeFormat(timeStr)) {
    return null;
  }

  const [hours, minutes] = timeStr.split(':').map(Number);
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0);
  return date;
}

function formatTimeRemaining(ms: number): string {
  const totalMinutes = Math.floor(ms / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes}m`;
  }

  if (minutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${minutes}m`;
}

const MAIN_PRAYERS: (typeof PRAYER_NAMES)[number][] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export function calculateNextPrayer(timings: PrayerTimings): NextPrayer | null {
  const now = new Date();
  const nowMs = now.getTime();

  // Check each prayer in order
  for (const prayer of MAIN_PRAYERS) {
    const prayerTime = parseTimeToDate(timings[prayer]);

    if (!prayerTime) {
      continue; // Skip invalid time
    }

    const prayerMs = prayerTime.getTime();
    const diffMs = prayerMs - nowMs;

    // If prayer is in the future
    if (diffMs > 0) {
      const isNow = diffMs <= 15 * 60 * 1000; // Within 15 minutes
      return {
        name: prayer,
        time: prayerTime,
        remaining: formatTimeRemaining(diffMs),
        isNow,
      };
    }
  }

  // All prayers passed today, show tomorrow's Fajr
  const tomorrowFajr = parseTimeToDate(timings.Fajr);

  if (!tomorrowFajr) {
    return null; // Invalid Fajr time
  }

  tomorrowFajr.setDate(tomorrowFajr.getDate() + 1);

  const diffMs = tomorrowFajr.getTime() - nowMs;

  return {
    name: 'Fajr',
    time: tomorrowFajr,
    remaining: formatTimeRemaining(diffMs),
    isNow: false,
  };
}

export async function getNextPrayer(
  config: ClaudePrayConfig
): Promise<NextPrayer | null> {
  const timings = await fetchPrayerTimes(config);

  if (!timings) {
    return null;
  }

  return calculateNextPrayer(timings);
}
