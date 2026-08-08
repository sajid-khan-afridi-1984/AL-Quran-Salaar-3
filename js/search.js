/* =========================================================
   search.js — Client-side full-text search
   Loads all ayahs from cache, performs substring/regex
   search with highlighting, debounced input
   ========================================================= */

const SearchEngine = (() => {
  // In-memory search index
  let searchIndex = [];
  let isIndexed = false;
  let indexingPromise = null;

  /**
   * Build the search index from cached Quran data.
   * Indexes Arabic text, translation, surah names.
   */
  async function buildIndex(onProgress) {
    if (isIndexed) return searchIndex;
    if (indexingPromise) return indexingPromise;

    indexingPromise = (async () => {
      try {
        // Get all surahs metadata
        const surahsData = await QuranAPI.getAllSurahs();
        const surahs = surahsData.data || [];

        searchIndex = [];

        for (let i = 0; i < surahs.length; i++) {
          const surah = surahs[i];

          try {
            // Try to get Arabic + translation from cache or API
            const arabicData = await QuranAPI.getSurahArabic(surah.number);
            const transData = await QuranAPI.getSurahTranslation(surah.number);

            const arabicAyahs = (arabicData && arabicData.data && arabicData.data.ayahs) ? arabicData.data.ayahs : [];
            const transAyahs = (transData && transData.data && transData.data.ayahs) ? transData.data.ayahs : [];

            const maxAyahs = Math.max(arabicAyahs.length, transAyahs.length);

            for (let j = 0; j < maxAyahs; j++) {
              const arabicText = arabicAyahs[j] ? arabicAyahs[j].text : '';
              const translationText = transAyahs[j] ? transAyahs[j].text : '';
              const ayahNumber = j + 1;

              searchIndex.push({
                surahId: surah.number,
                surahName: surah.englishName,
                surahArabicName: surah.name,
                ayahNumber,
                arabicText,
                translationText,
                // Combined text for searching
                searchText: `${surah.englishName} ${surah.name} ${arabicText} ${translationText}`.toLowerCase(),
              });
            }
          } catch (e) {
            console.warn(`[Search] Failed to index surah ${surah.number}:`, e.message);
          }

          if (onProgress) {
            onProgress(Math.round(((i + 1) / surahs.length) * 100), i + 1, surahs.length);
          }
        }

        isIndexed = true;
        console.log(`[Search] Index built: ${searchIndex.length} ayahs`);
        return searchIndex;
      } catch (e) {
        console.error('[Search] Index build failed:', e);
        indexingPromise = null;
        throw e;
      }
    })();

    return indexingPromise;
  }

  /**
   * Search the index.
   * @param {string} query
   * @param {object} options
   * @param {boolean} options.searchArabic - include Arabic text
   * @param {boolean} options.searchTranslation - include translation
   * @param {number} options.limit - max results
   * @returns {Array}
   */
  function search(query, options = {}) {
    const {
      searchArabic = true,
      searchTranslation = true,
      limit = 100,
    } = options;

    if (!query || query.length < 2) return [];

    const q = query.toLowerCase().trim();
    const results = [];

    for (const entry of searchIndex) {
      let matched = false;
      let matchField = '';

      if (searchTranslation && entry.translationText.toLowerCase().includes(q)) {
        matched = true;
        matchField = 'translation';
      }

      if (!matched && searchArabic && entry.arabicText.includes(q)) {
        matched = true;
        matchField = 'arabic';
      }

      if (!matched && entry.searchText.includes(q)) {
        matched = true;
        matchField = 'combined';
      }

      if (matched) {
        results.push({
          ...entry,
          matchField,
          // Create highlighted snippets
          arabicSnippet: highlightText(entry.arabicText, q),
          translationSnippet: highlightText(entry.translationText, q),
        });

        if (results.length >= limit) break;
      }
    }

    // Sort: prioritize translation matches, then by surah/ayah order
    results.sort((a, b) => {
      if (a.matchField === 'translation' && b.matchField !== 'translation') return -1;
      if (a.matchField !== 'translation' && b.matchField === 'translation') return 1;
      if (a.surahId !== b.surahId) return a.surahId - b.surahId;
      return a.ayahNumber - b.ayahNumber;
    });

    return results;
  }

  /**
   * Wrap matching text in <mark> tags for highlighting.
   */
  function highlightText(text, query) {
    if (!text || !query) return text;
    const q = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${q})`, 'gi');
    return text.replace(regex, '<mark>$1</mark>');
  }

  /**
   * Check if the search index is ready.
   */
  function isReady() {
    return isIndexed;
  }

  /**
   * Reset the index (e.g., after cache clear).
   */
  function reset() {
    searchIndex = [];
    isIndexed = false;
    indexingPromise = null;
  }

  return {
    buildIndex,
    search,
    isReady,
    reset,
  };
})();
