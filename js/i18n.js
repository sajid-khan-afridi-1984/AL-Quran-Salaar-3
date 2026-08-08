/* =========================================================
   i18n.js — UI string translations
   English base, extensible to other languages
   ========================================================= */

const I18N = {
  locale: 'en',

  strings: {
    en: {
      appTitle: 'Quran',
      surahs: 'Surahs',
      search: 'Search',
      bookmarks: 'Bookmarks',
      settings: 'Settings',
      loading: 'Loading...',
      offline: 'You are offline. Showing cached content.',
      installPrompt: 'Install this app for offline use',
      install: 'Install',
      noResults: 'No results found',
      noBookmarks: 'No bookmarks yet',
      noBookmarksHint: 'Tap the star icon on any ayah to bookmark it.',
      searchPlaceholder: 'Search Quran text...',
      searchMinChars: 'Type at least 3 characters to search',
      searchResults: '{count} result(s) found',
      surahList: 'Surah List',
      meccan: 'Meccan',
      medinan: 'Medinan',
      ayahs: '{count} ayahs',
      bismillah: '﷽',
      playSurah: 'Play Surah',
      previousSurah: 'Previous Surah',
      nextSurah: 'Next Surah',
      backToSurahs: 'Back to Surahs',
      verse: 'Verse',
      bookmarked: 'Bookmarked!',
      removed: 'Removed',
      bookmarkAdded: 'Bookmark added',
      bookmarkRemoved: 'Bookmark removed',
      exportBookmarks: 'Export',
      importBookmarks: 'Import',
      clearAllBookmarks: 'Clear All',
      confirmClear: 'Delete all bookmarks?',
      fontSize: 'Font Size',
      theme: 'Theme',
      themeLight: 'Light',
      themeDark: 'Dark',
      themeAuto: 'Auto',
      translation: 'Translation',
      reciter: 'Reciter',
      about: 'About',
      aboutText: 'Quran App — Read, listen, search, and bookmark the Holy Quran. All data from AlQuran Cloud API. Works offline.',
      cachedData: 'Cached Data',
      clearCache: 'Clear Cache',
      cacheCleared: 'Cache cleared. Data will reload from API.',
    }
  },

  /** Get a translated string. Falls back to English if locale missing. */
  t(key, replacements) {
    const str = (this.strings[this.locale] && this.strings[this.locale][key])
      || this.strings.en[key]
      || key;

    if (replacements) {
      return str.replace(/\{(\w+)\}/g, (_, k) => replacements[k] ?? `{${k}}`);
    }
    return str;
  },

  /** Set current locale */
  setLocale(locale) {
    if (this.strings[locale]) {
      this.locale = locale;
    }
  }
};

// Shorthand for use in other modules
function t(key, replacements) {
  return I18N.t(key, replacements);
}
