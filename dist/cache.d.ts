import type { PrayerTimings } from './types.js';
export declare const CACHE_TTL_MS: number;
export declare const DEFAULT_CACHE_PATH: string;
export declare function readCachedTimings(key: string, cachePath: string): Promise<PrayerTimings | null>;
export declare function writeCachedTimings(key: string, timings: PrayerTimings, cachePath: string): Promise<void>;
