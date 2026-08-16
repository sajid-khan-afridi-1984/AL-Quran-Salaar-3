/* =========================================================
   api.js — API layer with IndexedDB cache
   Fetches from AlQuran Cloud API, caches in IndexedDB,
   serves from cache when offline.
   ========================================================= */

const QuranAPI = (() => {
  const DB_NAME = 'quran-db';
  const DB_VERSION = 1;
  const API_BASE = 'https://api.alquran.cloud/v1';

  /** @type {IDBDatabase | null} */
  let db = null;

  // --- IndexedDB Setup ---

  function openDB() {
    return new Promise((resolve, reject) => {
      if (db) return resolve(db);

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const database = event.target.result;

        // Store for surah lists / metadata
        if (!database.objectStoreNames.contains('surahs')) {
          database.createObjectStore('surahs', { keyPath: 'number' });
        }

        // Store for full surah data (ayahs + translation)
        if (!database.objectStoreNames.contains('ayahs')) {
          database.createObjectStore('ayahs', { keyPath: 'key' }); // key: "surahId:edition"
        }

        // Store for audio URLs
        if (!database.objectStoreNames.contains('audio')) {
          database.createObjectStore('audio', { keyPath: 'key' }); // key: "surahId:reciter"
        }

        // Store for audio blobs
        if (!database.objectStoreNames.contains('audioBlobs')) {
          database.createObjectStore('audioBlobs'); // key: full URL
        }
      };

      request.onsuccess = (event) => {
        db = event.target.result;
        resolve(db);
      };

      request.onerror = (event) => {
        console.error('[API] IndexedDB error:', event.target.error);
        reject(event.target.error);
      };
    });
  }

  // --- Generic cache helpers ---

  async function getFromCache(storeName, key) {
    const database = await openDB();
    return new Promise((resolve) => {
      const tx = database.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => resolve(null);
    });
  }

  async function putInCache(storeName, data) {
    const database = await openDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const request = store.put(data);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async function getAllFromCache(storeName) {
    const database = await openDB();
    return new Promise((resolve) => {
      const tx = database.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => resolve([]);
    });
  }

  async function clearStore(storeName) {
    const database = await openDB();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const request = store.clear();
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  // --- Fetch with network-first strategy ---

  /**
   * Fetch from API, cache response, fall back to cache if offline.
   * @param {string} url
   * @param {string} cacheStore
   * @param {string} cacheKey
   * @returns {Promise<any>}
   */
  async function fetchWithCache(url, cacheStore, cacheKey) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = await response.json();
      // Cache it
      if (data && data.code === 200) {
        try {
          await putInCache(cacheStore, { key: cacheKey, data, timestamp: Date.now() });
        } catch (e) {
          // Cache write failures are non-fatal
          console.warn('[API] Cache write failed:', e);
        }
      }
      return data;
    } catch (fetchError) {
      // Network failed — try cache
      console.warn('[API] Fetch failed, trying cache:', fetchError.message);
      const cached = await getFromCache(cacheStore, cacheKey);
      if (cached && cached.data) {
        return cached.data;
      }
      throw fetchError;
    }
  }

  // --- Public API Methods ---

  /**
   * Get list of all 114 surahs (metadata only).
   * Endpoint: /v1/surah
   */
  async function getAllSurahs() {
    const url = `${API_BASE}/surah`;
    return fetchWithCache(url, 'surahs', 'all');
  }

  /**
   * Get a single surah with Arabic text.
   * Endpoint: /v1/surah/:id
   * @param {number} surahId
   * @param {string} edition - e.g. 'ar.uthmani'
   */
  async function getSurahArabic(surahId, edition = 'ar.uthmani') {
    const cacheKey = `${surahId}:${edition}`;
    const url = `${API_BASE}/surah/${surahId}/${edition}`;

    // Check cache first for this specific surah
    const cached = await getFromCache('ayahs', cacheKey);
    if (cached && cached.data) {
      return cached.data;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data && data.code === 200) {
        await putInCache('ayahs', { key: cacheKey, data, timestamp: Date.now() });
      }
      return data;
    } catch (e) {
      if (cached && cached.data) return cached.data;
      throw e;
    }
  }

  /**
   * Get a single surah with English translation.
   * Endpoint: /v1/surah/:id/en.asad
   * @param {number} surahId
   * @param {string} edition - e.g. 'en.asad'
   */
  async function getSurahTranslation(surahId, edition = 'en.asad') {
    const cacheKey = `${surahId}:${edition}`;
    const url = `${API_BASE}/surah/${surahId}/${edition}`;

    const cached = await getFromCache('ayahs', cacheKey);
    if (cached && cached.data) {
      return cached.data;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data && data.code === 200) {
        await putInCache('ayahs', { key: cacheKey, data, timestamp: Date.now() });
      }
      return data;
    } catch (e) {
      if (cached && cached.data) return cached.data;
      throw e;
    }
  }

  /**
   * Get a single surah with English transliteration.
   * Endpoint: /v1/surah/:id/en.transliteration
   * @param {number} surahId
   * @param {string} edition - e.g. 'en.transliteration'
   */
  async function getSurahTransliteration(surahId, edition = 'en.transliteration') {
    const cacheKey = `${surahId}:${edition}`;
    const url = `${API_BASE}/surah/${surahId}/${edition}`;

    const cached = await getFromCache('ayahs', cacheKey);
    if (cached && cached.data) {
      return cached.data;
    }

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data && data.code === 200) {
        await putInCache('ayahs', { key: cacheKey, data, timestamp: Date.now() });
      }
      return data;
    } catch (e) {
      if (cached && cached.data) return cached.data;
      throw e;
    }
  }

  /**
   * Get Arabic, translation, and transliteration for a surah in parallel.
   * @param {number} surahId
   * @param {string} arabicEdition
   * @param {string} translationEdition
   * @param {string} transliterationEdition
   */
  async function getSurahWithTranslation(
    surahId,
    arabicEdition = 'ar.uthmani',
    translationEdition = 'en.asad',
    transliterationEdition = 'en.transliteration'
  ) {
    const promises = [
      getSurahArabic(surahId, arabicEdition),
      getSurahTranslation(surahId, translationEdition)
    ];

    // Transliteration is optional — don't block on failure
    const transliterationPromise = getSurahTransliteration(surahId, transliterationEdition)
      .catch((e) => {
        console.warn('[API] Transliteration fetch failed:', e.message);
        return null;
      });

    const [arabic, translation, transliteration] = await Promise.all([
      ...promises,
      transliterationPromise
    ]);

    return { arabic, translation, transliteration };
  }

  /**
   * Get audio URLs for a surah.
   * Endpoint: /v1/surah/:id/:reciter
   * @param {number} surahId
   * @param {string} reciter - e.g. 'ar.abdurrahmaansudais'
   */
  async function getAudio(surahId, reciter = 'ar.abdurrahmaansudais') {
    const cacheKey = `${surahId}:${reciter}`;
    const url = `${API_BASE}/surah/${surahId}/${reciter}`;
    return fetchWithCache(url, 'audio', cacheKey);
  }

  /**
   * Get available reciters/editions.
   * Endpoint: /v1/edition
   */
  async function getEditions() {
    const url = `${API_BASE}/edition`;
    return fetchWithCache(url, 'surahs', 'editions');
  }

  /**
   * Get available audio reciters.
   * Endpoint: /v1/edition?format=audio
   */
  async function getAudioEditions() {
    const url = `${API_BASE}/edition?format=audio`;
    return fetchWithCache(url, 'surahs', 'audioEditions');
  }

  /**
   * Preload the full Quran (all surahs with Arabic + translation) into cache.
   * This can be called after first load to ensure full offline access.
   * @param {function} onProgress - callback(percent, current, total)
   */
  async function preloadFullQuran(onProgress) {
    const surahsData = await getAllSurahs();
    const surahs = surahsData.data || [];
    const total = surahs.length;

    for (let i = 0; i < total; i++) {
      const surah = surahs[i];
      try {
        await getSurahWithTranslation(surah.number);
      } catch (e) {
        console.warn(`[API] Failed to preload surah ${surah.number}:`, e.message);
      }
      if (onProgress) {
        onProgress(Math.round(((i + 1) / total) * 100), i + 1, total);
      }
    }
  }

  /**
   * Clear all cached data (not app shell).
   */
  async function clearAllCache() {
    await clearStore('surahs');
    await clearStore('ayahs');
    await clearStore('audio');
    await clearStore('audioBlobs');
  }

  // --- Public API ---
  return {
    openDB,
    getAllSurahs,
    getSurahArabic,
    getSurahTranslation,
    getSurahTransliteration,
    getSurahWithTranslation,
    getAudio,
    getEditions,
    getAudioEditions,
    preloadFullQuran,
    clearAllCache,
    getFromCache,
    putInCache,
    getAllFromCache,
    clearStore,
  };
})();
