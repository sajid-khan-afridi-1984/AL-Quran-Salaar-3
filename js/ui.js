/* =========================================================
   ui.js — DOM rendering
   Surah list, ayah view, search results, bookmarks,
   settings, navigation, toasts, loading overlay
   ========================================================= */

const UI = (() => {
  const mainContent = document.getElementById('main-content');
  const loadingOverlay = document.getElementById('loading-overlay');
  const offlineBanner = document.getElementById('offline-banner');
  const installBanner = document.getElementById('install-banner');

  // Scroll position memory for surah view
  let scrollPositions = {};
  let currentHighlightedAyah = null;

  // --- Loading ---

  function showLoading() {
    if (loadingOverlay) loadingOverlay.classList.remove('hidden');
  }

  function hideLoading() {
    if (loadingOverlay) loadingOverlay.classList.add('hidden');
  }

  // --- Toast ---

  function showToast(message) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 3000);
  }

  // --- Offline / Online ---

  function showOfflineBanner() {
    if (offlineBanner) offlineBanner.classList.remove('hidden');
  }

  function hideOfflineBanner() {
    if (offlineBanner) offlineBanner.classList.add('hidden');
  }

  // --- Install ---

  function showInstallBanner(onInstall, onDismiss) {
    if (!installBanner) return;
    installBanner.classList.remove('hidden');

    const installBtn = document.getElementById('install-btn');
    const dismissBtn = document.getElementById('install-dismiss');

    installBtn.onclick = () => {
      if (onInstall) onInstall();
      installBanner.classList.add('hidden');
    };

    dismissBtn.onclick = () => {
      installBanner.classList.add('hidden');
      if (onDismiss) onDismiss();
    };
  }

  // --- Active Nav ---

  function setActiveNav(route) {
    // Desktop nav
    document.querySelectorAll('.nav-link').forEach(link => {
      const href = link.getAttribute('href') || '';
      link.classList.toggle('active', href === route || (route === '/surahs' && href === '#/surahs'));
    });

    // Bottom nav
    document.querySelectorAll('.bottom-nav-link').forEach(link => {
      const href = link.getAttribute('href') || '';
      const dataRoute = link.getAttribute('data-route') || '';
      const isSurahs = route === '/surahs' || route === '/' || route === '';
      const matches = href === route || (isSurahs && dataRoute === 'surahs');
      link.classList.toggle('active', matches);
    });
  }

  // --- Page Headers ---

  function renderPageHeader(title, subtitle) {
    return `
      <div class="page-header text-center mb-lg">
        <h2>${escapeHTML(title)}</h2>
        ${subtitle ? `<p class="text-muted" style="color:var(--color-text-muted);font-size:var(--fs-sm)">${escapeHTML(subtitle)}</p>` : ''}
      </div>
    `;
  }

  // === SURAH LIST ===

  async function renderSurahList() {
    showLoading();
    setActiveNav('/surahs');

    try {
      const data = await QuranAPI.getAllSurahs();
      const surahs = (data && data.data) ? data.data : [];

      let html = renderPageHeader(t('surahList'), `${surahs.length} ${t('surahs')}`);

      html += '<div class="surah-grid">';
      for (const surah of surahs) {
        const revelationLabel = surah.revelationType === 'Meccan' ? t('meccan') : t('medinan');
        html += `
          <div class="surah-card" data-surah="${surah.number}" onclick="UI.navigateToSurah(${surah.number})" role="button" tabindex="0" aria-label="${escapeHTML(surah.englishName)}">
            <div class="surah-number">${surah.number}</div>
            <div class="surah-info">
              <div class="surah-english-name">${escapeHTML(surah.englishName)}</div>
              ${surah.englishNameTranslation ? `<div class="surah-meaning">${escapeHTML(surah.englishNameTranslation)}</div>` : ''}
              <div class="surah-details">${revelationLabel} &middot; ${surah.numberOfAyahs} ${t('ayahs', { count: surah.numberOfAyahs })}</div>
            </div>
            <div class="surah-arabic-name">${escapeHTML(surah.name)}</div>
          </div>`;
      }
      html += '</div>';

      mainContent.innerHTML = html;
      window.scrollTo({ top: 0, behavior: 'smooth' });

    } catch (e) {
      console.error('[UI] Failed to load surah list:', e);
      mainContent.innerHTML = renderErrorState('Failed to load Surahs. Check your connection.');
    } finally {
      hideLoading();
    }
  }

  // === AYAH VIEW ===

  async function renderAyahView(surahId) {
    showLoading();
    setActiveNav('/surahs');

    try {
      const showTranslation = AppState.get('translationOn') !== false;
      const showTransliteration = AppState.get('transliterationOn') === true;

      const data = await QuranAPI.getSurahWithTranslation(surahId);
      const arabic = data.arabic;
      const translation = data.translation;
      const transliteration = data.transliteration;

      const surahName = (arabic && arabic.data) ? arabic.data.name : '';
      const englishName = (arabic && arabic.data) ? arabic.data.englishName : '';
      const englishNameTranslation = (arabic && arabic.data) ? arabic.data.englishNameTranslation : '';
      const revelationType = (arabic && arabic.data) ? arabic.data.revelationType : '';
      const ayahCount = (arabic && arabic.data) ? arabic.data.numberOfAyahs : 0;
      const revelationLabel = revelationType === 'Meccan' ? t('meccan') : t('medinan');

      const arabicAyahs = (arabic && arabic.data && arabic.data.ayahs) ? arabic.data.ayahs : [];
      const transAyahs = (translation && translation.data && translation.data.ayahs) ? translation.data.ayahs : [];
      const translitAyahs = (transliteration && transliteration.data && transliteration.data.ayahs) ? transliteration.data.ayahs : [];

      let html = '';

      // Navigation
      html += '<div class="surah-nav">';
      html += `<button class="btn" onclick="UI.navigateToSurah(${surahId - 1})" ${surahId <= 1 ? 'disabled' : ''}>&larr; ${t('previousSurah')}</button>`;
      html += `<button class="btn" onclick="UI.navigateTo('#/surahs')">${t('backToSurahs')}</button>`;
      html += `<button class="btn" onclick="UI.navigateToSurah(${surahId + 1})" ${surahId >= 114 ? 'disabled' : ''}>${t('nextSurah')} &rarr;</button>`;
      html += '</div>';

      // Surah header
      html += '<div class="surah-header">';
      html += `<div class="surah-header-arabic">${escapeHTML(surahName)}</div>`;
      html += `<div class="surah-header-english">${surahId}. ${escapeHTML(englishName)}</div>`;
      if (englishNameTranslation) {
        html += `<div class="surah-header-meaning">"${escapeHTML(englishNameTranslation)}"</div>`;
      }
      html += `<div class="surah-header-meta">${revelationLabel} &middot; ${ayahCount} ${t('ayahs', { count: ayahCount })}</div>`;
      // Play entire surah button
      html += `<button class="btn btn--primary mt-md" onclick="AudioPlayer.playSurah(${surahId}, '${escapeHTML(englishName).replace(/'/g, "\\'")}')">&#9654; ${t('playSurah')}</button>`;
      html += '</div>';

      // Go-to-ayah widget
      html += '<div class="goto-ayah">';
      html += `<span class="goto-ayah-label">Go to verse:</span>`;
      html += `<input type="number" id="goto-ayah-input" min="1" max="${ayahCount}" value="1" aria-label="Go to verse number">`;
      html += `<span class="goto-ayah-label">/ ${ayahCount}</span>`;
      html += `<button class="btn btn--small btn--primary" onclick="UI.scrollToAyah()">Go</button>`;
      html += '</div>';

      // Bismillah (skip for surah 1 and 9 per convention)
      if (surahId !== 1 && surahId !== 9) {
        html += `<div class="bismillah">${t('bismillah')}</div>`;
      }

      // Ayah list
      html += '<div class="ayah-list">';
      const maxCount = Math.max(arabicAyahs.length, transAyahs.length, translitAyahs.length);

      for (let i = 0; i < maxCount; i++) {
        const ayahNum = i + 1;
        const arabicText = arabicAyahs[i] ? arabicAyahs[i].text : '';
        const transText = transAyahs[i] ? transAyahs[i].text : '';
        const translitText = translitAyahs[i] ? translitAyahs[i].text : '';
        const isBookmarked = BookmarksManager.isBookmarked(surahId, ayahNum);

        html += `<div class="ayah-card" id="ayah-${ayahNum}">`;
        html += `<div class="ayah-number">${ayahNum}</div>`;
        html += `<div class="ayah-arabic">${escapeHTML(arabicText)}</div>`;
        if (showTransliteration && translitText) {
          html += `<div class="ayah-transliteration">${escapeHTML(translitText)}</div>`;
        }
        if (showTranslation) {
          html += `<div class="ayah-translation">${escapeHTML(transText)}</div>`;
        }
        html += '<div class="ayah-actions">';
        // Play button
        html += `<button class="ayah-action-btn" onclick="event.stopPropagation();AudioPlayer.playAyah(${surahId},${ayahNum},'${escapeHTML(englishName).replace(/'/g, "\\'")}')" aria-label="Play verse ${ayahNum}" title="Play">&#9654;</button>`;
        // Bookmark button
        html += `<button class="ayah-action-btn ${isBookmarked ? 'bookmarked' : ''}" onclick="event.stopPropagation();UI.toggleBookmark(${surahId},${ayahNum},'${escapeHTML(englishName).replace(/'/g, "\\'")}',this)" aria-label="${isBookmarked ? 'Remove bookmark' : 'Bookmark'}" title="${isBookmarked ? 'Bookmarked' : 'Bookmark'}">&#9733;</button>`;
        html += '</div>';
        html += '</div>';
      }
      html += '</div>';

      // Bottom nav (same as top)
      html += '<div class="surah-nav mt-lg">';
      html += `<button class="btn" onclick="UI.navigateToSurah(${surahId - 1})" ${surahId <= 1 ? 'disabled' : ''}>&larr; ${t('previousSurah')}</button>`;
      html += `<button class="btn" onclick="UI.navigateTo('#/surahs')">${t('backToSurahs')}</button>`;
      html += `<button class="btn" onclick="UI.navigateToSurah(${surahId + 1})" ${surahId >= 114 ? 'disabled' : ''}>${t('nextSurah')} &rarr;</button>`;
      html += '</div>';

      mainContent.innerHTML = html;

      // Reset highlight
      currentHighlightedAyah = null;

      // Restore any currently playing ayah highlight
      const state = AudioPlayer.getState();
      if (state.surahId === surahId && state.isPlaying) {
        highlightRecitingAyah(state.ayahNumber);
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });

    } catch (e) {
      console.error('[UI] Failed to load surah:', e);
      mainContent.innerHTML = renderErrorState('Failed to load this Surah. Check your connection.');
    } finally {
      hideLoading();
    }
  }

  // --- Scroll to a specific ayah ---

  function scrollToAyah(ayahNum) {
    if (!ayahNum) {
      const input = document.getElementById('goto-ayah-input');
      if (!input) return;
      ayahNum = parseInt(input.value, 10);
    }
    if (isNaN(ayahNum) || ayahNum < 1) return;

    const el = document.getElementById(`ayah-${ayahNum}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // Brief highlight pulse
      el.style.transition = 'none';
      el.classList.add('reciting');
      setTimeout(() => {
        el.classList.remove('reciting');
        el.style.transition = '';
      }, 2000);

      // Update input
      const input = document.getElementById('goto-ayah-input');
      if (input) input.value = ayahNum;
    }
  }

  // --- Highlight the currently reciting ayah ---

  function highlightRecitingAyah(ayahNumber) {
    // Remove previous highlight
    if (currentHighlightedAyah) {
      const prevEl = document.getElementById(`ayah-${currentHighlightedAyah}`);
      if (prevEl) prevEl.classList.remove('reciting');
    }

    // Add new highlight
    const el = document.getElementById(`ayah-${ayahNumber}`);
    if (el) {
      el.classList.add('reciting');
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      currentHighlightedAyah = ayahNumber;
    }
  }

  function clearRecitingHighlight() {
    if (currentHighlightedAyah) {
      const el = document.getElementById(`ayah-${currentHighlightedAyah}`);
      if (el) el.classList.remove('reciting');
      currentHighlightedAyah = null;
    }
  }

  // === TOGGLE BOOKMARK (called from ayah view) ===

  function toggleBookmark(surahId, ayahNumber, surahName, btnElement) {
    // Get text from the DOM
    const ayahCard = btnElement.closest('.ayah-card');
    const arabicEl = ayahCard ? ayahCard.querySelector('.ayah-arabic') : null;
    const transEl = ayahCard ? ayahCard.querySelector('.ayah-translation') : null;

    const arabicText = arabicEl ? arabicEl.textContent : '';
    const transText = transEl ? transEl.textContent : '';

    const result = BookmarksManager.toggle({
      surahId,
      ayahId: ayahNumber,
      ayahNumber,
      surahName,
      arabicText,
      translationText: transText,
    });

    if (result.action === 'added') {
      btnElement.classList.add('bookmarked');
      btnElement.setAttribute('aria-label', 'Remove bookmark');
      btnElement.title = 'Bookmarked';
      showToast(t('bookmarkAdded'));
    } else {
      btnElement.classList.remove('bookmarked');
      btnElement.setAttribute('aria-label', 'Bookmark');
      btnElement.title = 'Bookmark';
      showToast(t('bookmarkRemoved'));
    }
  }

  // === SEARCH ===

  async function renderSearch() {
    setActiveNav('/search');
    showLoading();

    let html = renderPageHeader(t('search'));
    html += '<div class="search-container">';
    html += '<div class="search-input-wrapper">';
    html += '<span class="search-icon">&#128269;</span>';
    html += `<input type="text" id="search-input" class="search-input" placeholder="${t('searchPlaceholder')}" autocomplete="off" autofocus>`;
    html += '</div>';
    html += '<div id="search-results-area">';
    html += `<div class="search-empty"><div class="search-empty-icon">&#128269;</div><p>${t('searchMinChars')}</p></div>`;
    html += '</div>';
    html += '</div>';

    mainContent.innerHTML = html;
    hideLoading();

    // Set up search input with debounce
    const searchInput = document.getElementById('search-input');
    if (searchInput) {
      let debounceTimer;
      searchInput.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        const query = searchInput.value.trim();

        if (query.length < 3) {
          document.getElementById('search-results-area').innerHTML =
            `<div class="search-empty"><div class="search-empty-icon">&#128269;</div><p>${t('searchMinChars')}</p></div>`;
          return;
        }

        debounceTimer = setTimeout(async () => {
          await performSearch(query);
        }, 300);
      });
    }
  }

  async function performSearch(query) {
    const resultsArea = document.getElementById('search-results-area');
    if (!resultsArea) return;

    // Ensure index is built
    if (!SearchEngine.isReady()) {
      resultsArea.innerHTML = '<div class="search-empty"><div class="spinner" style="margin:0 auto"></div><p style="margin-top:1rem">Indexing Quran text for search...</p></div>';
      try {
        await SearchEngine.buildIndex((pct) => {
          resultsArea.innerHTML = `<div class="search-empty"><p>Indexing... ${pct}%</p></div>`;
        });
      } catch (e) {
        resultsArea.innerHTML = renderErrorState('Failed to build search index. Check your connection.');
        return;
      }
    }

    const results = SearchEngine.search(query, { limit: 100 });

    if (results.length === 0) {
      resultsArea.innerHTML = `<div class="search-empty"><div class="search-empty-icon">&#128269;</div><p>${t('noResults')} for "<strong>${escapeHTML(query)}</strong>"</p></div>`;
      return;
    }

    let html = `<div class="search-results-count">${t('searchResults', { count: results.length })}</div>`;

    for (const r of results) {
      html += `
        <div class="search-result-card" onclick="UI.navigateToSurah(${r.surahId})" role="button" tabindex="0">
          <div class="search-result-header">
            <span class="search-result-surah">${escapeHTML(r.surahName)} (${r.surahId}:${r.ayahNumber})</span>
          </div>
          <div class="search-result-arabic">${r.arabicSnippet}</div>
          <div class="search-result-translation">${r.translationSnippet}</div>
        </div>`;
    }

    resultsArea.innerHTML = html;
  }

  // === BOOKMARKS PAGE ===

  function renderBookmarks() {
    setActiveNav('/bookmarks');

    const bookmarks = BookmarksManager.getAll();

    let html = '<div class="bookmarks-header">';
    html += `<h2>${t('bookmarks')}</h2>`;
    html += '<div style="display:flex;gap:0.5rem;flex-wrap:wrap">';
    html += `<button class="btn btn--small" onclick="UI.exportBookmarks()">&#128229; ${t('exportBookmarks')}</button>`;
    html += `<button class="btn btn--small" onclick="UI.importBookmarks()">&#128228; ${t('importBookmarks')}</button>`;
    html += `<button class="btn btn--small btn--danger" onclick="UI.clearAllBookmarks()">${t('clearAllBookmarks')}</button>`;
    html += '</div></div>';

    if (bookmarks.length === 0) {
      html += `<div class="empty-state"><div class="empty-state-icon">&#9733;</div><p>${t('noBookmarks')}</p><p style="font-size:var(--fs-sm);color:var(--color-text-muted)">${t('noBookmarksHint')}</p></div>`;
    } else {
      // Sort newest first
      const sorted = [...bookmarks].sort((a, b) => b.timestamp - a.timestamp);

      for (const b of sorted) {
        const dateStr = new Date(b.timestamp).toLocaleDateString(undefined, {
          year: 'numeric', month: 'short', day: 'numeric'
        });

        html += `
          <div class="bookmark-card" onclick="UI.navigateToSurah(${b.surahId})" role="button" tabindex="0">
            <button class="bookmark-remove" onclick="event.stopPropagation();UI.removeBookmark(${b.surahId},${b.ayahId})" aria-label="Remove bookmark">&#10005;</button>
            <div class="bookmark-meta">${escapeHTML(b.surahName)} &mdash; ${t('verse')} ${b.ayahNumber}</div>
            <div class="bookmark-arabic">${escapeHTML(b.arabicText)}</div>
            <div class="bookmark-translation">${escapeHTML(b.translationText)}</div>
            <div class="bookmark-date">${dateStr}</div>
          </div>`;
      }
    }

    mainContent.innerHTML = html;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function removeBookmark(surahId, ayahId) {
    BookmarksManager.remove(surahId, ayahId);
    showToast(t('bookmarkRemoved'));
    renderBookmarks();
  }

  function exportBookmarks() {
    const json = BookmarksManager.exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quran-bookmarks-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Bookmarks exported!');
  }

  function importBookmarks() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const count = BookmarksManager.importJSON(text);
        showToast(`Imported ${count} bookmark(s)!`);
        renderBookmarks();
      } catch (e) {
        showToast('Invalid bookmark file.');
      }
    };
    input.click();
  }

  function clearAllBookmarks() {
    if (!confirm(t('confirmClear'))) return;
    BookmarksManager.clearAll();
    showToast('All bookmarks cleared.');
    renderBookmarks();
  }

  // === SETTINGS ===

  function renderSettings() {
    setActiveNav('/settings');

    const currentTheme = AppState.get('theme') || 'auto';
    const currentFontSize = AppState.get('fontSize') || 'medium';
    const currentTranslation = AppState.get('translationEdition') || 'en.asad';
    const currentReciter = AppState.get('reciter') || 'ar.abdurrahmaansudais';
    const currentArabicFontSize = AppState.get('arabicFontSize') || 'medium';
    const currentArabicFontColor = AppState.get('arabicFontColor') || '#1a1a1a';
    const currentTranslationFontColor = AppState.get('translationFontColor') || '#5a5a5a';
    const currentTranslationOn = AppState.get('translationOn') !== false;
    const currentTranslationAudioOn = AppState.get('translationAudioOn') === true;
    const currentTransliterationOn = AppState.get('transliterationOn') === true;
    const currentTransliterationFontSize = AppState.get('transliterationFontSize') || 'medium';
    const currentTransliterationFontColor = AppState.get('transliterationFontColor') || '#8a8a8a';

    let html = renderPageHeader(t('settings'));

    // --- General: Font size ---
    html += '<div class="settings-section">';
    html += `<h2>${t('fontSize')} (UI)</h2>`;
    html += '<div class="settings-row">';
    html += `<span class="settings-label">${t('fontSize')}</span>`;
    html += `<select class="settings-select" onchange="UI.updateSetting('fontSize', this.value)">`;
    html += `<option value="small" ${currentFontSize === 'small' ? 'selected' : ''}>Small</option>`;
    html += `<option value="medium" ${currentFontSize === 'medium' ? 'selected' : ''}>Medium</option>`;
    html += `<option value="large" ${currentFontSize === 'large' ? 'selected' : ''}>Large</option>`;
    html += `<option value="xlarge" ${currentFontSize === 'xlarge' ? 'selected' : ''}>Extra Large</option>`;
    html += '</select></div></div>';

    // --- Theme ---
    html += '<div class="settings-section">';
    html += `<h2>${t('theme')}</h2>`;
    html += '<div class="settings-row">';
    html += `<span class="settings-label">${t('theme')}<div class="settings-hint">${t('themeAuto')}</div></span>`;
    html += `<select class="settings-select" onchange="UI.updateSetting('theme', this.value)">`;
    html += `<option value="auto" ${currentTheme === 'auto' ? 'selected' : ''}>${t('themeAuto')}</option>`;
    html += `<option value="light" ${currentTheme === 'light' ? 'selected' : ''}>${t('themeLight')}</option>`;
    html += `<option value="dark" ${currentTheme === 'dark' ? 'selected' : ''}>${t('themeDark')}</option>`;
    html += '</select></div></div>';

    // --- Translation ---
    html += '<div class="settings-section">';
    html += `<h2>${t('translation')}</h2>`;
    html += '<div class="settings-row">';
    html += `<span class="settings-label">${t('translation')}</span>`;
    html += `<select class="settings-select" onchange="UI.updateSetting('translationEdition', this.value)">`;
    html += `<option value="en.asad" ${currentTranslation === 'en.asad' ? 'selected' : ''}>Muhammad Asad</option>`;
    html += `<option value="en.sahih" ${currentTranslation === 'en.sahih' ? 'selected' : ''}>Sahih International</option>`;
    html += `<option value="en.yusufali" ${currentTranslation === 'en.yusufali' ? 'selected' : ''}>Yusuf Ali</option>`;
    html += `<option value="en.pickthall" ${currentTranslation === 'en.pickthall' ? 'selected' : ''}>Pickthall</option>`;
    html += '</select></div>';
    // Translation on/off
    html += '<div class="settings-row">';
    html += '<span class="settings-label">Show Translation</span>';
    html += `<label class="toggle"><input type="checkbox" ${currentTranslationOn ? 'checked' : ''} onchange="UI.updateSetting('translationOn', this.checked)"><span class="toggle-slider"></span></label>`;
    html += '</div>';
    // Translation font color
    html += '<div class="settings-row">';
    html += '<span class="settings-label">Translation Font Color</span>';
    html += `<input type="color" class="settings-color-input" value="${currentTranslationFontColor}" onchange="UI.updateSetting('translationFontColor', this.value)">`;
    html += '</div>';
    // Translation audio
    html += '<div class="settings-row">';
    html += '<span class="settings-label">Translation Audio<span class="settings-hint">Play translation audio after Arabic</span></span>';
    html += `<label class="toggle"><input type="checkbox" ${currentTranslationAudioOn ? 'checked' : ''} onchange="UI.updateSetting('translationAudioOn', this.checked)"><span class="toggle-slider"></span></label>`;
    html += '</div>';
    html += '</div>';

    // --- Arabic ---
    html += '<div class="settings-section">';
    html += '<h2>Arabic Text</h2>';
    // Arabic font size
    html += '<div class="settings-row">';
    html += '<span class="settings-label">Arabic Font Size</span>';
    html += `<select class="settings-select" onchange="UI.updateSetting('arabicFontSize', this.value)">`;
    html += `<option value="small" ${currentArabicFontSize === 'small' ? 'selected' : ''}>Small</option>`;
    html += `<option value="medium" ${currentArabicFontSize === 'medium' ? 'selected' : ''}>Medium</option>`;
    html += `<option value="large" ${currentArabicFontSize === 'large' ? 'selected' : ''}>Large</option>`;
    html += `<option value="xlarge" ${currentArabicFontSize === 'xlarge' ? 'selected' : ''}>Extra Large</option>`;
    html += '</select></div>';
    // Arabic font color
    html += '<div class="settings-row">';
    html += '<span class="settings-label">Arabic Font Color</span>';
    html += `<input type="color" class="settings-color-input" value="${currentArabicFontColor}" onchange="UI.updateSetting('arabicFontColor', this.value)">`;
    html += '</div>';
    html += '</div>';

    // --- Transliteration ---
    html += '<div class="settings-section">';
    html += '<h2>Transliteration</h2>';
    // Transliteration on/off
    html += '<div class="settings-row">';
    html += '<span class="settings-label">Show Transliteration<span class="settings-hint">Latin script pronunciation</span></span>';
    html += `<label class="toggle"><input type="checkbox" ${currentTransliterationOn ? 'checked' : ''} onchange="UI.updateSetting('transliterationOn', this.checked)"><span class="toggle-slider"></span></label>`;
    html += '</div>';
    // Transliteration font size
    html += '<div class="settings-row">';
    html += '<span class="settings-label">Transliteration Font Size</span>';
    html += `<select class="settings-select" onchange="UI.updateSetting('transliterationFontSize', this.value)">`;
    html += `<option value="small" ${currentTransliterationFontSize === 'small' ? 'selected' : ''}>Small</option>`;
    html += `<option value="medium" ${currentTransliterationFontSize === 'medium' ? 'selected' : ''}>Medium</option>`;
    html += `<option value="large" ${currentTransliterationFontSize === 'large' ? 'selected' : ''}>Large</option>`;
    html += `<option value="xlarge" ${currentTransliterationFontSize === 'xlarge' ? 'selected' : ''}>Extra Large</option>`;
    html += '</select></div>';
    // Transliteration font color
    html += '<div class="settings-row">';
    html += '<span class="settings-label">Transliteration Font Color</span>';
    html += `<input type="color" class="settings-color-input" value="${currentTransliterationFontColor}" onchange="UI.updateSetting('transliterationFontColor', this.value)">`;
    html += '</div>';
    html += '</div>';

    // --- Reciter ---
    html += '<div class="settings-section">';
    html += `<h2>${t('reciter')}</h2>`;
    html += '<div class="settings-row">';
    html += `<span class="settings-label">${t('reciter')}</span>`;
    html += `<select class="settings-select" onchange="UI.updateSetting('reciter', this.value); AudioPlayer.setReciter(this.value);">`;
    html += `<option value="ar.abdurrahmaansudais" ${currentReciter === 'ar.abdurrahmaansudais' ? 'selected' : ''}>Abdurrahman as-Sudais</option>`;
    html += `<option value="ar.abdulsamad" ${currentReciter === 'ar.abdulsamad' ? 'selected' : ''}>Abdul Basit</option>`;
    html += `<option value="ar.minshawi" ${currentReciter === 'ar.minshawi' ? 'selected' : ''}>Mohamed Siddiq al-Minshawi</option>`;
    html += `<option value="ar.husary" ${currentReciter === 'ar.husary' ? 'selected' : ''}>Mahmoud Khalil al-Husary</option>`;
    html += `<option value="ar.ahmedajamy" ${currentReciter === 'ar.ahmedajamy' ? 'selected' : ''}>Ahmed al-Ajamy</option>`;
    html += `<option value="ar.alafasy" ${currentReciter === 'ar.alafasy' ? 'selected' : ''}>Mishary Rashid al-Afasy</option>`;
    html += '</select></div></div>';

    // Cache
    html += '<div class="settings-section">';
    html += `<h2>${t('cachedData')}</h2>`;
    html += `<button class="btn btn--danger" onclick="UI.clearCache()">${t('clearCache')}</button>`;
    html += '</div>';

    // About
    html += '<div class="settings-section">';
    html += `<h2>${t('about')}</h2>`;
    html += `<p style="font-size:var(--fs-sm);color:var(--color-text-secondary)">${t('aboutText')}</p>`;
    html += '</div>';

    mainContent.innerHTML = html;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function clearCache() {
    if (!confirm('Clear all cached Quran data? This will not affect bookmarks.')) return;
    try {
      await QuranAPI.clearAllCache();
      SearchEngine.reset();
      showToast(t('cacheCleared'));
    } catch (e) {
      showToast('Failed to clear cache.');
    }
  }

  function updateSetting(key, value) {
    AppState.set(key, value);

    if (key === 'theme') {
      applyTheme(value);
      return;
    }

    if (key === 'fontSize') {
      applyFontSize(value);
      return;
    }

    if (key === 'arabicFontSize') {
      applyArabicFontSize(value);
      return;
    }

    if (key === 'arabicFontColor') {
      document.documentElement.style.setProperty('--color-arabic', value);
      return;
    }

    if (key === 'translationFontColor') {
      document.documentElement.style.setProperty('--color-translation', value);
      return;
    }

    if (key === 'transliterationFontColor') {
      document.documentElement.style.setProperty('--color-transliteration', value);
      return;
    }

    if (key === 'transliterationFontSize') {
      applyTransliterationFontSize(value);
      return;
    }

    if (key === 'translationEdition') {
      showToast('Translation updated. Reload a surah to see changes.');
      return;
    }

    // For on/off toggles — reload current surah to apply
    if (key === 'translationOn' || key === 'transliterationOn') {
      const currentSurah = AppState.get('currentSurah');
      if (currentSurah) {
        renderAyahView(currentSurah);
      }
      return;
    }

    if (key === 'reciter') {
      return;
    }

    if (key === 'translationAudioOn') {
      showToast('Translation audio ' + (value ? 'enabled' : 'disabled'));
      return;
    }
  }

  function applyTheme(theme) {
    const html = document.documentElement;
    html.removeAttribute('data-theme');

    if (theme === 'dark') {
      html.setAttribute('data-theme', 'dark');
    } else if (theme === 'light') {
      html.setAttribute('data-theme', 'light');
    }
    // 'auto' removes the attribute → uses prefers-color-scheme
  }

  function applyFontSize(size) {
    const html = document.documentElement;
    const sizes = {
      small: { base: '0.875rem' },
      medium: { base: '1rem' },
      large: { base: '1.125rem' },
      xlarge: { base: '1.25rem' },
    };
    const s = sizes[size] || sizes.medium;
    html.style.setProperty('--fs-base', s.base);
  }

  function applyArabicFontSize(size) {
    const html = document.documentElement;
    const sizes = {
      small: '1.25rem',
      medium: '1.75rem',
      large: '2.25rem',
      xlarge: '3rem',
    };
    html.style.setProperty('--fs-arabic-custom', sizes[size] || sizes.medium);
    html.style.setProperty('--fs-arabic', sizes[size] || sizes.medium);
    html.style.setProperty('--fs-arabic-lg', sizes.xlarge);
  }

  function applyTransliterationFontSize(size) {
    const html = document.documentElement;
    const sizes = {
      small: '0.75rem',
      medium: '0.938rem',
      large: '1.125rem',
      xlarge: '1.375rem',
    };
    html.style.setProperty('--fs-transliteration', sizes[size] || sizes.medium);
  }

  /** Apply all appearance settings at once (called on init) */
  function applyAppearanceSettings() {
    applyFontSize(AppState.get('fontSize'));
    applyArabicFontSize(AppState.get('arabicFontSize'));
    applyTransliterationFontSize(AppState.get('transliterationFontSize'));

    document.documentElement.style.setProperty(
      '--color-arabic', AppState.get('arabicFontColor') || '#1a1a1a'
    );
    document.documentElement.style.setProperty(
      '--color-translation', AppState.get('translationFontColor') || '#5a5a5a'
    );
    document.documentElement.style.setProperty(
      '--color-transliteration', AppState.get('transliterationFontColor') || '#8a8a8a'
    );
  }

  // === ERROR STATE ===

  function renderErrorState(message) {
    return `
      <div class="empty-state">
        <div class="empty-state-icon">&#9888;</div>
        <p>${escapeHTML(message)}</p>
        <button class="btn btn--primary mt-md" onclick="location.reload()">Retry</button>
      </div>`;
  }

  // === NAVIGATION HELPERS ===

  function navigateTo(hash) {
    window.location.hash = hash;
  }

  function navigateToSurah(surahId) {
    if (surahId < 1 || surahId > 114) return;
    // Save scroll position of current view (if any)
    if (AppState.get('currentSurah')) {
      scrollPositions[AppState.get('currentSurah')] = window.scrollY;
    }
    window.location.hash = `#/surah/${surahId}`;
  }

  // Restore scroll position after rendering
  function restoreScroll(surahId) {
    if (scrollPositions[surahId]) {
      setTimeout(() => window.scrollTo({ top: scrollPositions[surahId] }), 100);
    }
  }

  // === SCROLL TO TOP BUTTON ===

  function initScrollTopButton() {
    const btn = document.createElement('button');
    btn.className = 'scroll-top-btn';
    btn.innerHTML = '&#8593;';
    btn.setAttribute('aria-label', 'Scroll to top');
    btn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    document.body.appendChild(btn);

    let scrollTimer;
    window.addEventListener('scroll', () => {
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        if (window.scrollY > 400) {
          btn.classList.add('visible');
        } else {
          btn.classList.remove('visible');
        }
      }, 100);
    });
  }

  // --- Utility ---

  function escapeHTML(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // --- Public API ---
  return {
    showLoading,
    hideLoading,
    showToast,
    showOfflineBanner,
    hideOfflineBanner,
    showInstallBanner,
    setActiveNav,
    renderSurahList,
    renderAyahView,
    renderSearch,
    renderBookmarks,
    renderSettings,
    toggleBookmark,
    removeBookmark,
    exportBookmarks,
    importBookmarks,
    clearAllBookmarks,
    updateSetting,
    clearCache,
    applyTheme,
    applyFontSize,
    applyAppearanceSettings,
    scrollToAyah,
    highlightRecitingAyah,
    clearRecitingHighlight,
    navigateTo,
    navigateToSurah,
    restoreScroll,
    initScrollTopButton,
  };
})();

// Toast helper exposed globally for non-UI modules
function showToast(message) {
  UI.showToast(message);
}
