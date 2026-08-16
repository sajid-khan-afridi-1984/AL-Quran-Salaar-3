/* =========================================================
   app.js — Application init, hash router, global state
   ========================================================= */

const AppState = (() => {
  const STATE_KEY = 'quran-app-state';
  const defaults = {
    theme: 'auto',
    fontSize: 'medium',
    translationEdition: 'en.asad',
    reciter: 'ar.abdurrahmaansudais',
    currentSurah: null,
    currentRoute: '/surahs',
    // New appearance settings
    arabicFontSize: 'medium',
    arabicFontColor: '#1a1a1a',
    translationFontColor: '#5a5a5a',
    translationOn: true,
    translationAudioOn: false,
    transliterationOn: false,
    transliterationFontSize: 'medium',
    transliterationFontColor: '#8a8a8a',
  };

  let state = { ...defaults };

  function load() {
    try {
      const saved = localStorage.getItem(STATE_KEY);
      if (saved) {
        state = { ...defaults, ...JSON.parse(saved) };
      }
    } catch (e) {
      console.warn('[AppState] Failed to load state:', e);
      state = { ...defaults };
    }
    return state;
  }

  function save() {
    try {
      // Don't persist transient state
      const toSave = {
        theme: state.theme,
        fontSize: state.fontSize,
        translationEdition: state.translationEdition,
        reciter: state.reciter,
        arabicFontSize: state.arabicFontSize,
        arabicFontColor: state.arabicFontColor,
        translationFontColor: state.translationFontColor,
        translationOn: state.translationOn,
        translationAudioOn: state.translationAudioOn,
        transliterationOn: state.transliterationOn,
        transliterationFontSize: state.transliterationFontSize,
        transliterationFontColor: state.transliterationFontColor,
      };
      localStorage.setItem(STATE_KEY, JSON.stringify(toSave));
    } catch (e) {
      console.warn('[AppState] Failed to save:', e);
    }
  }

  function get(key) {
    return state[key];
  }

  function set(key, value) {
    state[key] = value;
    save();
  }

  function getAll() {
    return { ...state };
  }

  return { load, save, get, set, getAll };
})();

// --- Router ---

const Router = (() => {
  const routes = [];

  function register(pattern, handler) {
    routes.push({ pattern, handler });
  }

  function resolve(hash) {
    // Remove leading # and query strings
    const path = (hash || '').replace(/^#/, '').split('?')[0] || '/';

    for (const { pattern, handler } of routes) {
      const match = matchRoute(pattern, path);
      if (match) {
        handler(match.params);
        return;
      }
    }

    // Fallback: redirect to surahs
    window.location.hash = '#/surahs';
  }

  function matchRoute(pattern, path) {
    const patternParts = pattern.split('/').filter(Boolean);
    const pathParts = path.split('/').filter(Boolean);

    if (patternParts.length !== pathParts.length) return null;

    const params = {};
    for (let i = 0; i < patternParts.length; i++) {
      if (patternParts[i].startsWith(':')) {
        params[patternParts[i].slice(1)] = pathParts[i];
      } else if (patternParts[i].toLowerCase() !== pathParts[i].toLowerCase()) {
        return null;
      }
    }

    return { params };
  }

  function start() {
    window.addEventListener('hashchange', () => {
      resolve(window.location.hash);
    });

    // Initial route
    if (window.location.hash) {
      resolve(window.location.hash);
    } else {
      window.location.hash = '#/surahs';
    }
  }

  return { register, resolve, start };
})();

// --- Service Worker Registration ---

function registerSW() {
  if (!('serviceWorker' in navigator)) {
    console.log('[App] Service Worker not supported');
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then((registration) => {
        console.log('[App] SW registered:', registration.scope);

        // Handle SW updates
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              // New SW available — could show update prompt
              console.log('[App] New SW available — refresh to update');
            }
          });
        });
      })
      .catch((err) => {
        console.error('[App] SW registration failed:', err);
      });
  });
}

// --- Install Prompt ---

let deferredPrompt = null;

function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Prevent automatic prompt
    e.preventDefault();
    deferredPrompt = e;

    // Show custom install banner
    UI.showInstallBanner(
      // On install
      async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const result = await deferredPrompt.userChoice;
        console.log('[App] Install prompt result:', result.outcome);
        deferredPrompt = null;
      },
      // On dismiss
      () => {
        // Will show again on next beforeinstallprompt
      }
    );
  });

  // Hide banner if app is already installed
  if (window.matchMedia('(display-mode: standalone)').matches) {
    console.log('[App] Already running as PWA');
  }
}

// --- Online / Offline Detection ---

function setupNetworkDetection() {
  window.addEventListener('online', () => {
    UI.hideOfflineBanner();
    UI.showToast('Back online!');
  });

  window.addEventListener('offline', () => {
    UI.showOfflineBanner();
    UI.showToast('You are offline');
  });

  // Initial check
  if (!navigator.onLine) {
    UI.showOfflineBanner();
  }
}

// --- App Init ---

async function initApp() {
  console.log('[App] Initializing Quran App...');

  // Load persisted state
  AppState.load();

  // Apply saved preferences
  UI.applyTheme(AppState.get('theme'));
  UI.applyFontSize(AppState.get('fontSize'));
  UI.applyAppearanceSettings();

  // Init audio player
  AudioPlayer.init();
  AudioPlayer.setReciter(AppState.get('reciter'));

  // Highlight currently reciting ayah when track changes
  AudioPlayer.onTrackChange((info) => {
    if (info && info.ayahNumber) {
      UI.highlightRecitingAyah(info.ayahNumber);
    }
  });

  // Clear highlight when audio stops
  AudioPlayer.onStateChange((info) => {
    if (info && info.state === 'ended') {
      UI.clearRecitingHighlight();
    }
  });

  // Setup scroll-to-top button
  UI.initScrollTopButton();

  // Setup network detection
  setupNetworkDetection();

  // Setup install prompt
  setupInstallPrompt();

  // Register routes
  Router.register('/surahs', () => {
    AppState.set('currentSurah', null);
    UI.renderSurahList();
  });

  Router.register('/', () => {
    AppState.set('currentSurah', null);
    UI.renderSurahList();
  });

  Router.register('/surah/:id', (params) => {
    const surahId = parseInt(params.id, 10);
    if (isNaN(surahId) || surahId < 1 || surahId > 114) {
      window.location.hash = '#/surahs';
      return;
    }
    AppState.set('currentSurah', surahId);
    UI.renderAyahView(surahId);
  });

  Router.register('/search', () => {
    AppState.set('currentSurah', null);
    UI.renderSearch();
  });

  Router.register('/bookmarks', () => {
    AppState.set('currentSurah', null);
    UI.renderBookmarks();
  });

  Router.register('/settings', () => {
    AppState.set('currentSurah', null);
    UI.renderSettings();
  });

  // Register SW
  registerSW();

  // Start router
  Router.start();

  // Update bottom nav active state on hash changes
  window.addEventListener('hashchange', () => {
    const path = (window.location.hash || '#/').replace(/^#/, '').split('?')[0];
    UI.setActiveNav(path);
  });

  console.log('[App] Initialized');
}

// --- Boot ---
document.addEventListener('DOMContentLoaded', initApp);
