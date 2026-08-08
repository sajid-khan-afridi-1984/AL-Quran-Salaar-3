/* =========================================================
   bookmarks.js — Bookmark CRUD via localStorage
   Stores {id, surahId, surahName, ayahId, ayahNumber,
           arabicText, translationText, timestamp, note?}
   ========================================================= */

const BookmarksManager = (() => {
  const STORAGE_KEY = 'quran-bookmarks';

  /** @returns {Array} */
  function getAll() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      console.error('[Bookmarks] Failed to read:', e);
      return [];
    }
  }

  function saveAll(bookmarks) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bookmarks));
    } catch (e) {
      console.error('[Bookmarks] Failed to write:', e);
    }
  }

  /**
   * Add a bookmark. Returns the created bookmark or null if already exists.
   * @param {{surahId: number, surahName: string, ayahId: number,
   *          ayahNumber: number, arabicText: string,
   *          translationText: string}} data
   * @returns {object|null}
   */
  function add(data) {
    const bookmarks = getAll();

    // Don't duplicate
    const exists = bookmarks.find(
      b => b.surahId === data.surahId && b.ayahId === data.ayahId
    );
    if (exists) return null;

    const bookmark = {
      id: `${data.surahId}:${data.ayahId}`,
      surahId: data.surahId,
      surahName: data.surahName,
      ayahId: data.ayahId,
      ayahNumber: data.ayahNumber,
      arabicText: data.arabicText || '',
      translationText: data.translationText || '',
      timestamp: Date.now(),
      note: data.note || '',
    };

    bookmarks.push(bookmark);
    saveAll(bookmarks);
    return bookmark;
  }

  /**
   * Remove a bookmark by surah and ayah.
   * @returns {boolean} — true if removed
   */
  function remove(surahId, ayahId) {
    const bookmarks = getAll();
    const idx = bookmarks.findIndex(
      b => b.surahId === surahId && b.ayahId === ayahId
    );
    if (idx === -1) return false;

    bookmarks.splice(idx, 1);
    saveAll(bookmarks);
    return true;
  }

  /**
   * Check if an ayah is bookmarked.
   */
  function isBookmarked(surahId, ayahId) {
    const bookmarks = getAll();
    return bookmarks.some(
      b => b.surahId === surahId && b.ayahId === ayahId
    );
  }

  /**
   * Toggle bookmark on an ayah.
   * @returns {{action: 'added'|'removed', bookmark?: object}}
   */
  function toggle(data) {
    if (isBookmarked(data.surahId, data.ayahId)) {
      remove(data.surahId, data.ayahId);
      return { action: 'removed' };
    } else {
      const bookmark = add(data);
      return { action: 'added', bookmark };
    }
  }

  /**
   * Get bookmarks for a specific surah.
   */
  function getBySurah(surahId) {
    return getAll().filter(b => b.surahId === surahId);
  }

  /**
   * Get total count.
   */
  function count() {
    return getAll().length;
  }

  /**
   * Clear all bookmarks.
   */
  function clearAll() {
    localStorage.removeItem(STORAGE_KEY);
  }

  /**
   * Export bookmarks as JSON string.
   */
  function exportJSON() {
    return JSON.stringify(getAll(), null, 2);
  }

  /**
   * Import bookmarks from a JSON string.
   * Merges with existing — skips duplicates.
   * @returns {number} count of newly imported
   */
  function importJSON(jsonString) {
    try {
      const incoming = JSON.parse(jsonString);
      if (!Array.isArray(incoming)) return 0;

      const existing = getAll();
      const existingIds = new Set(existing.map(b => b.id));
      let added = 0;

      for (const b of incoming) {
        if (!b.id || existingIds.has(b.id)) continue;
        existing.push(b);
        existingIds.add(b.id);
        added++;
      }

      saveAll(existing);
      return added;
    } catch (e) {
      console.error('[Bookmarks] Import failed:', e);
      throw new Error('Invalid bookmark file');
    }
  }

  return {
    getAll,
    add,
    remove,
    isBookmarked,
    toggle,
    getBySurah,
    count,
    clearAll,
    exportJSON,
    importJSON,
  };
})();
