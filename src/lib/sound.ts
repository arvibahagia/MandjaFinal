const SOUND_MUTED_KEY = 'simandja_notif_sound_muted';

let sharedAudioCtx: AudioContext | null = null;
let audioUnlockBound = false;
let chimeWavUrl: string | null = null;
let emergencyWavUrl: string | null = null;
let chimeAudioEl: HTMLAudioElement | null = null;
let emergencyAudioEl: HTMLAudioElement | null = null;
let htmlAudioPrimed = false;
let lastChimePlayedAt = 0;

interface ChimeNote {
  freq: number;
  startSec: number;
  durationSec: number;
  amp: number;
}

const STANDARD_CHIME_NOTES: ChimeNote[] = [
  { freq: 659.25, startSec: 0.0, durationSec: 0.22, amp: 0.55 }, // E5
  { freq: 880.0, startSec: 0.13, durationSec: 0.26, amp: 0.62 }, // A5
  { freq: 1174.66, startSec: 0.27, durationSec: 0.36, amp: 0.52 }, // D6
];

const EMERGENCY_CHIME_NOTES: ChimeNote[] = [
  { freq: 880.0, startSec: 0.0, durationSec: 0.2, amp: 0.72 },
  { freq: 1174.66, startSec: 0.17, durationSec: 0.22, amp: 0.78 },
  { freq: 880.0, startSec: 0.4, durationSec: 0.2, amp: 0.72 },
  { freq: 1174.66, startSec: 0.57, durationSec: 0.34, amp: 0.8 },
];

export function isNotificationSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SOUND_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setNotificationSoundMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (muted) {
      window.localStorage.setItem(SOUND_MUTED_KEY, '1');
    } else {
      window.localStorage.removeItem(SOUND_MUTED_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
}

function synthesizeWavBlobUrl(notes: ChimeNote[], totalSec: number): string | null {
  if (typeof window === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return null;
  }
  try {
    const sampleRate = 22050;
    const numSamples = Math.ceil(sampleRate * totalSec);
    const pcm = new Float32Array(numSamples);

    for (const note of notes) {
      const startSample = Math.floor(note.startSec * sampleRate);
      const lenSamples = Math.floor(note.durationSec * sampleRate);
      const attackSamples = Math.max(1, Math.floor(0.012 * sampleRate));
      for (let i = 0; i < lenSamples; i += 1) {
        const idx = startSample + i;
        if (idx >= numSamples) break;
        const t = i / sampleRate;
        const attack = i < attackSamples ? i / attackSamples : 1;
        const decay = Math.exp((-4.2 * i) / lenSamples);
        const env = attack * decay;
        // Fundamental + gentle 2nd harmonic so chime cuts clearly through phone speakers
        const wave =
          0.78 * Math.sin(2 * Math.PI * note.freq * t) +
          0.22 * Math.sin(2 * Math.PI * note.freq * 2 * t);
        pcm[idx] += wave * note.amp * env;
      }
    }

    // Write 16-bit mono PCM WAV header + samples
    const byteLength = 44 + numSamples * 2;
    const buffer = new ArrayBuffer(byteLength);
    const view = new DataView(buffer);
    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i += 1) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    for (let i = 0; i < numSamples; i += 1) {
      const clamped = Math.max(-0.98, Math.min(0.98, pcm[i]));
      view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
    }

    const blob = new Blob([buffer], { type: 'audio/wav' });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

function getHtmlAudioElement(kind: 'standard' | 'emergency'): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (kind === 'emergency') {
    if (!emergencyWavUrl) {
      emergencyWavUrl = synthesizeWavBlobUrl(EMERGENCY_CHIME_NOTES, 1.0);
    }
    if (!emergencyWavUrl) return null;
    if (!emergencyAudioEl) {
      emergencyAudioEl = new Audio(emergencyWavUrl);
      emergencyAudioEl.preload = 'auto';
      emergencyAudioEl.volume = 1.0;
    }
    return emergencyAudioEl;
  }
  if (!chimeWavUrl) {
    chimeWavUrl = synthesizeWavBlobUrl(STANDARD_CHIME_NOTES, 0.7);
  }
  if (!chimeWavUrl) return null;
  if (!chimeAudioEl) {
    chimeAudioEl = new Audio(chimeWavUrl);
    chimeAudioEl.preload = 'auto';
    chimeAudioEl.volume = 0.95;
  }
  return chimeAudioEl;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function playSilentUnlockPulse(ctx: AudioContext) {
  try {
    const silentBuffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = silentBuffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // ignore
  }
}

function primeHtmlAudioInGesture() {
  if (htmlAudioPrimed) return;
  const std = getHtmlAudioElement('standard');
  const emg = getHtmlAudioElement('emergency');
  for (const el of [std, emg]) {
    if (!el) continue;
    try {
      const prevMuted = el.muted;
      el.muted = true;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          el.pause();
          el.currentTime = 0;
          el.muted = prevMuted;
          htmlAudioPrimed = true;
        }).catch(() => {
          el.muted = prevMuted;
        });
      } else {
        el.pause();
        el.currentTime = 0;
        el.muted = prevMuted;
        htmlAudioPrimed = true;
      }
    } catch {
      // ignore autoplay guard
    }
  }
}

export function initNotificationAudioUnlock() {
  if (typeof window === 'undefined' || audioUnlockBound) return;
  audioUnlockBound = true;

  const unlock = () => {
    try {
      const ctx = getAudioContext();
      if (ctx) {
        if (ctx.state === 'suspended') {
          void ctx.resume().then(() => playSilentUnlockPulse(ctx)).catch(() => null);
        } else if (ctx.state === 'running') {
          playSilentUnlockPulse(ctx);
        }
      }
      primeHtmlAudioInGesture();
    } catch {
      // Ignore browser autoplay guards
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('click', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

export async function unlockAudioNow(): Promise<boolean> {
  let unlocked = false;
  try {
    primeHtmlAudioInGesture();
    const ctx = getAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        playSilentUnlockPulse(ctx);
        unlocked = true;
      }
    }
  } catch {
    // fallback handled by HTML5 Audio
  }
  return unlocked || htmlAudioPrimed;
}

function playViaHtmlAudio(kind: 'standard' | 'emergency'): boolean {
  try {
    const baseEl = getHtmlAudioElement(kind);
    if (!baseEl) return false;
    baseEl.muted = false;
    baseEl.volume = kind === 'emergency' ? 1.0 : 0.95;
    baseEl.currentTime = 0;
    const p = baseEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Fallback: try fresh Audio instance from Blob URL
        const url = kind === 'emergency' ? emergencyWavUrl : chimeWavUrl;
        if (!url) return;
        const fresh = new Audio(url);
        fresh.volume = kind === 'emergency' ? 1.0 : 0.95;
        void fresh.play().catch(() => null);
      });
    }
    return true;
  } catch {
    return false;
  }
}

function playViaWebAudio(notes: ChimeNote[]): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== 'running') return false;
    const now = ctx.currentTime + 0.01;
    for (const note of notes) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(note.freq, now + note.startSec);
      osc2.frequency.setValueAtTime(note.freq * 2, now + note.startSec);

      const peak = Math.min(0.62, note.amp * 0.78);
      gain.gain.setValueAtTime(0.001, now + note.startSec);
      gain.gain.linearRampToValueAtTime(peak, now + note.startSec + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.startSec + note.durationSec);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.24, now + note.startSec);

      osc1.connect(gain);
      osc2.connect(harmonicGain);
      harmonicGain.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now + note.startSec);
      osc2.start(now + note.startSec);
      osc1.stop(now + note.startSec + note.durationSec + 0.03);
      osc2.stop(now + note.startSec + note.durationSec + 0.03);
    }
    return true;
  } catch {
    return false;
  }
}

function triggerChime(kind: 'standard' | 'emergency', force = false) {
  if (!force && isNotificationSoundMuted()) return;
  const now = Date.now();
  if (!force && now - lastChimePlayedAt < 500) return;
  lastChimePlayedAt = now;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'emergency' ? [260, 100, 260, 100, 260] : [160, 80, 160]);
    }
  } catch {
    // vibration not supported or blocked
  }

  const notes = kind === 'emergency' ? EMERGENCY_CHIME_NOTES : STANDARD_CHIME_NOTES;

  // Prefer unlocked Web Audio for zero-latency playback; fall back immediately to synthesized WAV HTML5 Audio
  if (playViaWebAudio(notes)) {
    return;
  }

  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        if (!playViaWebAudio(notes)) {
          playViaHtmlAudio(kind);
        }
      })
      .catch(() => {
        playViaHtmlAudio(kind);
      });
    // Also trigger HTML5 Audio fallback right away if already primed (crucial on mobile/background tabs)
    if (htmlAudioPrimed) {
      playViaHtmlAudio(kind);
    }
    return;
  }

  playViaHtmlAudio(kind);
}

export function playNotificationChime(force = false) {
  triggerChime('standard', force);
}

export function playEmergencyChime(force = false) {
  triggerChime('emergency', force);
}
