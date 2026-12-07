let audioContext = null;
const SOUND_STORAGE_KEY = 'mazeprog-game-sound-enabled';
let soundEnabled = readSoundPreference();
const activeSoundOscillators = new Set();
let backgroundTrack = null;
let selectedTheme = 'cyberpunk';
let themeAudioUnlocked = false;
let themeMusicStopped = false;

const themeTracks = {
  cyberpunk: new URL('../assets/audio/cyberpunk.mp3', import.meta.url).href,
  dungeon: new URL('../assets/audio/dungeon.mp3', import.meta.url).href,
  space: new URL('../assets/audio/space.mp3', import.meta.url).href,
  forest: new URL('../assets/audio/forest.mp3', import.meta.url).href
};

const soundPatterns = {
  select: { notes: [440], duration: 0.08, volume: 0.035 },
  catch: { notes: [780, 1040], duration: 0.09, volume: 0.055 },
  miss: { notes: [300, 220], duration: 0.12, volume: 0.045 },
  correct: { notes: [523, 659, 784], duration: 0.12, volume: 0.06 },
  incorrect: { notes: [260, 196], duration: 0.14, volume: 0.05 },
  countdown: { notes: [520], duration: 0.08, volume: 0.035 },
  timeout: { notes: [392, 330, 262], duration: 0.18, volume: 0.055 },
  streak: { notes: [659, 784, 988], duration: 0.11, volume: 0.055 },
  badge: { notes: [784, 988, 1175, 1568], duration: 0.14, volume: 0.06 },
  complete: { notes: [523, 659, 784, 1047], duration: 0.16, volume: 0.06 }
};

function readSoundPreference() {
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) !== 'false';
  } catch (error) {
    console.error('Unable to read game sound preference:', error);
    return true;
  }
}

function getAudioContext() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return null;
  try {
    audioContext = audioContext || new AudioContextConstructor();
    if (audioContext.state === 'suspended') {
      audioContext.resume().catch((error) => console.error('Unable to resume game audio:', error));
    }
    return audioContext;
  } catch (error) {
    console.error('Unable to initialize game audio:', error);
    return null;
  }
}

function stopOscillators(oscillators) {
  oscillators.forEach((oscillator) => {
    oscillator.stop();
  });
  oscillators.clear();
}

function normalizeTheme(theme) {
  const normalizedTheme = String(theme || '').toLowerCase();
  const compatibleTheme = normalizedTheme === 'galaxy' ? 'space' : normalizedTheme;
  return Object.prototype.hasOwnProperty.call(themeTracks, compatibleTheme)
    ? compatibleTheme
    : 'cyberpunk';
}

function getBackgroundTrack() {
  try {
    backgroundTrack = backgroundTrack || new Audio();
    backgroundTrack.loop = true;
    backgroundTrack.volume = 0.20;
    backgroundTrack.preload = 'auto';
    backgroundTrack.muted = !soundEnabled;
    const source = themeTracks[selectedTheme];
    if (backgroundTrack.src !== source) {
      backgroundTrack.pause();
      backgroundTrack.src = source;
      backgroundTrack.load();
    }
    return backgroundTrack;
  } catch (error) {
    console.error('Unable to initialize theme background music:', error);
    return null;
  }
}

function playBackgroundMusic() {
  if (!soundEnabled || themeMusicStopped || !themeAudioUnlocked) return;
  const track = getBackgroundTrack();
  if (!track) return;
  track.muted = false;
  const playPromise = track.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch((error) => {
      if (error?.name !== 'AbortError') {
        console.error('Unable to play theme background music:', error);
      }
    });
  }
}

export function isGameSoundEnabled() {
  return soundEnabled;
}

export function setGameSoundEnabled(enabled) {
  soundEnabled = Boolean(enabled);
  if (backgroundTrack) {
    backgroundTrack.muted = !soundEnabled;
  }
  if (!soundEnabled) {
    backgroundTrack?.pause();
    stopOscillators(activeSoundOscillators);
  }
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, String(soundEnabled));
  } catch (error) {
    console.error('Unable to save game sound preference:', error);
  }
  if (soundEnabled && themeAudioUnlocked && !themeMusicStopped) playBackgroundMusic();
}

export function setGameTheme(theme) {
  const validTheme = normalizeTheme(theme);
  if (selectedTheme === validTheme) return;
  selectedTheme = validTheme;
  if (backgroundTrack) {
    backgroundTrack.pause();
    backgroundTrack.src = themeTracks[selectedTheme];
    backgroundTrack.load();
  }
  if (themeAudioUnlocked && soundEnabled && !themeMusicStopped) playBackgroundMusic();
}

export function startThemeMusic(theme = selectedTheme) {
  selectedTheme = normalizeTheme(theme);
  themeAudioUnlocked = true;
  themeMusicStopped = false;
  playBackgroundMusic();
}

export function stopThemeMusic() {
  themeMusicStopped = true;
  if (!backgroundTrack) return;
  backgroundTrack.pause();
  if (Number.isFinite(backgroundTrack.duration)) backgroundTrack.currentTime = 0;
}

export function playGameSound(type) {
  if (!soundEnabled) return;

  const pattern = soundPatterns[type];
  if (!pattern) return;

  const context = getAudioContext();
  if (!context) return;

  try {
    pattern.notes.forEach((frequency, index) => {
      const startAt = context.currentTime + index * (pattern.duration + 0.035);
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(pattern.volume, startAt + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + pattern.duration);

      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => {
        activeSoundOscillators.delete(oscillator);
        oscillator.disconnect();
        gain.disconnect();
      };
      activeSoundOscillators.add(oscillator);
      oscillator.start(startAt);
      oscillator.stop(startAt + pattern.duration + 0.01);
    });
  } catch (error) {
    console.error('Unable to play game audio:', error);
  }
}
