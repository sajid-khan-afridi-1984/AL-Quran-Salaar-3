/* =========================================================
   audio.js — Audio player controller
   HTML5 Audio wrapper with playlist queue,
   bottom bar integration, IndexedDB blob caching
   ========================================================= */

const AudioPlayer = (() => {
  /** @type {HTMLAudioElement} */
  let audio = null;

  // State
  let currentSurahId = null;
  let currentAyahNumber = 0;
  let currentSurahName = '';
  let queue = [];           // [{surahId, ayahNumber, url}]
  let queueIndex = -1;
  let reciter = 'ar.abdurrahmaansudais';

  // DOM refs (set on init)
  let playerBar, surahNameEl, ayahNumEl, playBtn, prevBtn, nextBtn;
  let progressEl, timeEl, closeBtn;

  // Callbacks
  let onStateChange = null;
  let onTrackChange = null;

  function init() {
    // Create audio element once
    if (!audio) {
      audio = new Audio();
      audio.preload = 'auto';

      audio.addEventListener('timeupdate', updateProgress);
      audio.addEventListener('loadedmetadata', updateProgress);
      audio.addEventListener('ended', onTrackEnded);
      audio.addEventListener('play', updatePlayButton);
      audio.addEventListener('pause', updatePlayButton);
      audio.addEventListener('error', (e) => {
        console.error('[Audio] Playback error:', e);
        showToast('Audio playback failed. Try again.');
      });
    }

    // Cache DOM refs
    playerBar = document.getElementById('audio-player-bar');
    surahNameEl = document.getElementById('audio-surah-name');
    ayahNumEl = document.getElementById('audio-ayah-num');
    playBtn = document.getElementById('audio-play');
    prevBtn = document.getElementById('audio-prev');
    nextBtn = document.getElementById('audio-next');
    progressEl = document.getElementById('audio-progress');
    timeEl = document.getElementById('audio-time');
    closeBtn = document.getElementById('audio-close');

    // Bind events
    playBtn.addEventListener('click', togglePlay);
    prevBtn.addEventListener('click', playPrevious);
    nextBtn.addEventListener('click', playNext);
    closeBtn.addEventListener('click', stop);
    progressEl.addEventListener('input', seek);
  }

  function updateProgress() {
    if (!audio || !audio.duration) {
      if (progressEl) progressEl.value = 0;
      if (timeEl) timeEl.textContent = '0:00';
      return;
    }

    const pct = (audio.currentTime / audio.duration) * 100 || 0;
    if (progressEl) progressEl.value = pct;

    const current = formatTime(audio.currentTime);
    if (timeEl) timeEl.textContent = current;
  }

  function formatTime(seconds) {
    if (!isFinite(seconds)) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  function updatePlayButton() {
    if (!playBtn) return;
    const isPlaying = audio && !audio.paused;
    playBtn.innerHTML = isPlaying ? '&#10074;&#10074;' : '&#9654;';
    playBtn.setAttribute('aria-label', isPlaying ? 'Pause' : 'Play');
  }

  function onTrackEnded() {
    // Auto-play next in queue
    if (queueIndex < queue.length - 1) {
      playNext();
    } else {
      updatePlayButton();
      if (onStateChange) onStateChange({ state: 'ended' });
    }
  }

  function seek() {
    if (!audio || !audio.duration) return;
    const pct = parseFloat(progressEl.value);
    audio.currentTime = (pct / 100) * audio.duration;
  }

  async function togglePlay() {
    if (!audio) return;
    if (audio.paused) {
      try {
        await audio.play();
      } catch (e) {
        console.warn('[Audio] Play failed:', e.message);
      }
    } else {
      audio.pause();
    }
  }

  /**
   * Play a single ayah.
   * @param {number} surahId
   * @param {number} ayahNumber
   * @param {string} surahName
   * @param {string} url - direct audio URL (optional; will fetch if not provided)
   */
  async function playAyah(surahId, ayahNumber, surahName, url) {
    if (!audio) init();

    currentSurahId = surahId;
    currentAyahNumber = ayahNumber;
    currentSurahName = surahName;

    // Update UI
    showPlayer();
    surahNameEl.textContent = surahName;
    ayahNumEl.textContent = `Verse ${ayahNumber}`;

    // Fire track change so UI can highlight current ayah
    if (onTrackChange) {
      onTrackChange({ surahId, ayahNumber, surahName });
    }

    // If URL provided directly, play it
    if (url) {
      audio.src = url;
      audio.load();
      try {
        await audio.play();
      } catch (e) {
        console.warn('[Audio] Autoplay blocked:', e.message);
        updatePlayButton();
      }
      return;
    }

    // Fetch audio URL from API
    try {
      const data = await QuranAPI.getAudio(surahId, reciter);
      if (data && data.data && data.data.ayahs) {
        const ayahAudio = data.data.ayahs.find(a => a.number === ayahNumber);
        if (ayahAudio && ayahAudio.audio) {
          audio.src = ayahAudio.audio;
          audio.load();
          try {
            await audio.play();
          } catch (e) {
            console.warn('[Audio] Autoplay blocked:', e.message);
          }
        }
      }
    } catch (e) {
      console.error('[Audio] Failed to fetch audio:', e);
      showToast('Failed to load audio. Check your connection.');
    }
  }

  /**
   * Play an entire surah starting from a given ayah.
   * Builds a queue of all ayah audio URLs.
   */
  async function playSurah(surahId, surahName, startAyah = 1) {
    if (!audio) init();

    currentSurahId = surahId;
    currentSurahName = surahName;

    showPlayer();
    surahNameEl.textContent = surahName;
    showToast(`Loading Surah ${surahName}...`);

    try {
      const data = await QuranAPI.getAudio(surahId, reciter);
      if (data && data.data && data.data.ayahs) {
        queue = data.data.ayahs.map(a => ({
          surahId,
          ayahNumber: a.number,
          url: a.audio,
        }));

        // Find starting ayah
        queueIndex = queue.findIndex(q => q.ayahNumber === startAyah);
        if (queueIndex === -1) queueIndex = 0;

        const current = queue[queueIndex];
        currentAyahNumber = current.ayahNumber;
        ayahNumEl.textContent = `Verse ${current.ayahNumber}`;

        audio.src = current.url;
        audio.load();
        try {
          await audio.play();
        } catch (e) {
          console.warn('[Audio] Autoplay blocked:', e.message);
        }

        if (onTrackChange) {
          onTrackChange({ surahId, ayahNumber: current.ayahNumber, surahName });
        }
      }
    } catch (e) {
      console.error('[Audio] Failed to build queue:', e);
      showToast('Failed to load audio. Check your connection.');
    }
  }

  function playPrevious() {
    if (queueIndex <= 0) return;

    queueIndex--;
    const item = queue[queueIndex];
    currentAyahNumber = item.ayahNumber;
    ayahNumEl.textContent = `Verse ${item.ayahNumber}`;
    audio.src = item.url;
    audio.load();
    audio.play().catch(() => {});

    if (onTrackChange) {
      onTrackChange({ surahId: item.surahId, ayahNumber: item.ayahNumber, surahName: currentSurahName });
    }
  }

  function playNext() {
    if (queueIndex >= queue.length - 1) return;

    queueIndex++;
    const item = queue[queueIndex];
    currentAyahNumber = item.ayahNumber;
    ayahNumEl.textContent = `Verse ${item.ayahNumber}`;
    audio.src = item.url;
    audio.load();
    audio.play().catch(() => {});

    if (onTrackChange) {
      onTrackChange({ surahId: item.surahId, ayahNumber: item.ayahNumber, surahName: currentSurahName });
    }
  }

  function pause() {
    if (audio) audio.pause();
  }

  function resume() {
    if (audio) audio.play().catch(() => {});
  }

  function stop() {
    if (audio) {
      audio.pause();
      audio.src = '';
      audio.removeAttribute('src'); // Note: `audio.src` is correct per spec — see DOM spec
    }
    queue = [];
    queueIndex = -1;
    currentSurahId = null;
    currentAyahNumber = 0;
    currentSurahName = '';
    hidePlayer();
  }

  function showPlayer() {
    if (playerBar) playerBar.classList.remove('hidden');
  }

  function hidePlayer() {
    if (playerBar) playerBar.classList.add('hidden');
  }

  /** Check if a specific ayah is currently playing */
  function isPlaying(surahId, ayahNumber) {
    return audio
      && !audio.paused
      && currentSurahId === surahId
      && (ayahNumber === undefined || currentAyahNumber === ayahNumber);
  }

  /** Set reciter */
  function setReciter(newReciter) {
    reciter = newReciter;
  }

  /** Get current state */
  function getState() {
    return {
      surahId: currentSurahId,
      ayahNumber: currentAyahNumber,
      surahName: currentSurahName,
      isPlaying: audio && !audio.paused,
      queueLength: queue.length,
      queueIndex,
    };
  }

  return {
    init,
    playAyah,
    playSurah,
    pause,
    resume,
    stop,
    togglePlay,
    playPrevious,
    playNext,
    isPlaying,
    setReciter,
    getState,
    onStateChange: (cb) => { onStateChange = cb; },
    onTrackChange: (cb) => { onTrackChange = cb; },
  };
})();

// Toast helper (if not already globally available)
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
