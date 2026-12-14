import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const { fetchPrayerTimes } = await import('../dist/prayer-times.js');
const { CACHE_TTL_MS, readCachedTimings, writeCachedTimings } = await import('../dist/cache.js');

const mockTimings = {
  Fajr: '05:30',
  Sunrise: '06:45',
  Dhuhr: '12:30',
  Asr: '15:45',
  Maghrib: '18:15',
  Isha: '19:45',
};

const config = { city: 'Dubai', country: 'UAE', method: 4, enabled: true };
const configKey = 'Dubai:UAE:4';

describe('Prayer timings cache', () => {
  const originalFetch = globalThis.fetch;
  let cacheDir: string;
  let cachePath: string;
  let fetchCalls: number;

  function mockFetch(body: unknown, ok: boolean = true): void {
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return { ok, text: async () => JSON.stringify(body) };
    }) as unknown as typeof fetch;
  }

  async function writeCacheFile(entry: unknown): Promise<void> {
    await mkdir(dirname(cachePath), { recursive: true });
    await writeFile(cachePath, JSON.stringify(entry), 'utf8');
  }

  beforeEach(async () => {
    cacheDir = await mkdtemp(join(tmpdir(), 'claude-pray-test-'));
    cachePath = join(cacheDir, 'nested', 'cache.json');
    fetchCalls = 0;
    mockFetch({ code: 200, data: { timings: mockTimings } });
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    await rm(cacheDir, { recursive: true, force: true });
  });

  describe('fetchPrayerTimes', () => {
    it('should call the API when the cache is empty', async () => {
      const timings = await fetchPrayerTimes(config, cachePath);

      assert.deepEqual(timings, mockTimings);
      assert.equal(fetchCalls, 1);
    });

    it('should write the cache file after a successful API call', async () => {
      const before = Date.now();
      await fetchPrayerTimes(config, cachePath);

      const cache = JSON.parse(await readFile(cachePath, 'utf8'));

      assert.equal(cache.key, configKey);
      assert.deepEqual(cache.timings, mockTimings);
      assert.ok(cache.fetchedAt >= before && cache.fetchedAt <= Date.now());
    });

    it('should store only known timings with valid times', async () => {
      mockFetch({
        code: 200,
        data: { timings: { ...mockTimings, Sunrise: 'x'.repeat(5000), Imsak: '05:20', extra: 'value' } },
      });

      const timings = await fetchPrayerTimes(config, cachePath);
      const cache = JSON.parse(await readFile(cachePath, 'utf8'));
      const { Sunrise, ...expected } = mockTimings;

      assert.deepEqual(timings, expected);
      assert.deepEqual(cache.timings, expected);
    });

    it('should create the cache file readable by the owner only', { skip: process.platform === 'win32' }, async () => {
      await fetchPrayerTimes(config, cachePath);

      assert.equal((await stat(cachePath)).mode & 0o777, 0o600);
    });

    it('should not leave temp files behind', async () => {
      await fetchPrayerTimes(config, cachePath);

      assert.deepEqual(await readdir(join(cacheDir, 'nested')), ['cache.json']);
    });

    it('should not call the API again while the cache is fresh', async () => {
      await fetchPrayerTimes(config, cachePath);
      await fetchPrayerTimes(config, cachePath);
      const timings = await fetchPrayerTimes(config, cachePath);

      assert.deepEqual(timings, mockTimings);
      assert.equal(fetchCalls, 1);
    });

    it('should call the API again when the cache is older than the TTL', async () => {
      await writeCacheFile({
        key: configKey,
        fetchedAt: Date.now() - CACHE_TTL_MS - 1000,
        timings: { ...mockTimings, Fajr: '04:00' },
      });

      const timings = await fetchPrayerTimes(config, cachePath);

      assert.equal(fetchCalls, 1);
      assert.equal(timings?.Fajr, '05:30');
    });

    it('should call the API again when the location or method changes', async () => {
      await fetchPrayerTimes(config, cachePath);
      await fetchPrayerTimes({ ...config, method: 2 }, cachePath);

      assert.equal(fetchCalls, 2);
    });

    it('should call the API when the cache file is corrupt', async () => {
      await writeCachedTimings(configKey, mockTimings, cachePath);
      await writeFile(cachePath, '{not json', 'utf8');

      const timings = await fetchPrayerTimes(config, cachePath);

      assert.deepEqual(timings, mockTimings);
      assert.equal(fetchCalls, 1);
    });

    it('should return timings when the cache cannot be written', async () => {
      await writeFile(join(cacheDir, 'nested'), 'not a folder', 'utf8');

      assert.deepEqual(await fetchPrayerTimes(config, cachePath), mockTimings);
      assert.equal(fetchCalls, 1);
    });

    it('should return null when fetch rejects', async () => {
      globalThis.fetch = (async () => {
        throw new Error('network down');
      }) as unknown as typeof fetch;

      assert.equal(await fetchPrayerTimes(config, cachePath), null);
      assert.equal(await readCachedTimings(configKey, cachePath), null);
    });

    it('should not cache a failed API call', async () => {
      mockFetch({}, false);

      assert.equal(await fetchPrayerTimes(config, cachePath), null);
      assert.equal(await readCachedTimings(configKey, cachePath), null);
    });
  });

  describe('readCachedTimings', () => {
    it('should return timings just inside the TTL', async () => {
      await writeCacheFile({
        key: configKey,
        fetchedAt: Date.now() - CACHE_TTL_MS + 60 * 1000,
        timings: mockTimings,
      });

      assert.deepEqual(await readCachedTimings(configKey, cachePath), mockTimings);
    });

    it('should ignore an entry exactly at the TTL', async () => {
      const now = Date.now();
      const originalNow = Date.now;
      await writeCacheFile({ key: configKey, fetchedAt: now - CACHE_TTL_MS, timings: mockTimings });

      Date.now = () => now;
      try {
        assert.equal(await readCachedTimings(configKey, cachePath), null);
      } finally {
        Date.now = originalNow;
      }
    });

    it('should return timings one millisecond before the TTL', async () => {
      const now = Date.now();
      const originalNow = Date.now;
      await writeCacheFile({ key: configKey, fetchedAt: now - CACHE_TTL_MS + 1, timings: mockTimings });

      Date.now = () => now;
      try {
        assert.deepEqual(await readCachedTimings(configKey, cachePath), mockTimings);
      } finally {
        Date.now = originalNow;
      }
    });

    it('should ignore an entry for another key', async () => {
      await writeCachedTimings(configKey, mockTimings, cachePath);

      assert.equal(await readCachedTimings('Dubai:UAE:2', cachePath), null);
    });

    it('should ignore an entry with a timestamp in the future', async () => {
      await writeCacheFile({
        key: configKey,
        fetchedAt: Date.now() + 60 * 60 * 1000,
        timings: mockTimings,
      });

      assert.equal(await readCachedTimings(configKey, cachePath), null);
    });

    it('should ignore an entry with invalid timings', async () => {
      await writeCacheFile({
        key: configKey,
        fetchedAt: Date.now(),
        timings: { ...mockTimings, Asr: '25:99' },
      });

      assert.equal(await readCachedTimings(configKey, cachePath), null);
    });
  });

  describe('writeCachedTimings', () => {
    it('should not throw and should remove the temp file when the rename fails', async () => {
      await mkdir(cachePath, { recursive: true });

      await assert.doesNotReject(writeCachedTimings(configKey, mockTimings, cachePath));
      assert.deepEqual(await readdir(join(cacheDir, 'nested')), ['cache.json']);
      assert.ok((await stat(cachePath)).isDirectory());
    });

    it('should not throw when the cache folder cannot be created', async () => {
      await writeFile(join(cacheDir, 'nested'), 'not a folder', 'utf8');

      await assert.doesNotReject(writeCachedTimings(configKey, mockTimings, cachePath));
    });

    it('should replace an older entry', async () => {
      await writeCachedTimings('Dubai:UAE:2', { ...mockTimings, Fajr: '04:00' }, cachePath);
      await writeCachedTimings(configKey, mockTimings, cachePath);

      assert.equal(await readCachedTimings('Dubai:UAE:2', cachePath), null);
      assert.deepEqual(await readCachedTimings(configKey, cachePath), mockTimings);
    });
  });

  it('should use a 30 minute TTL', () => {
    assert.equal(CACHE_TTL_MS, 30 * 60 * 1000);
  });
});
