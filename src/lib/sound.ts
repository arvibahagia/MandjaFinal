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
  { freq: 523.25, startSec: 0.0, durationSec: 0.65, amp: 0.42 }, // C5 — warm civic bell
  { freq: 659.25, startSec: 0.14, durationSec: 0.72, amp: 0.44 }, // E5
  { freq: 783.99, startSec: 0.28, durationSec: 0.95, amp: 0.48 }, // G5 — dignified resolve
];

const EMERGENCY_CHIME_NOTES: ChimeNote[] = [
  { freq: 587.33, startSec: 0.0, durationSec: 0.48, amp: 0.62 }, // D5
  { freq: 880.0, startSec: 0.18, durationSec: 0.56, amp: 0.66 }, // A5
  { freq: 587.33, startSec: 0.48, durationSec: 0.48, amp: 0.62 }, // D5
  { freq: 880.0, startSec: 0.66, durationSec: 0.76, amp: 0.68 }, // A5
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
    const sampleRate = 44100;
    const numSamples = Math.ceil(sampleRate * totalSec);
    const pcm = new Float32Array(numSamples);

    for (const note of notes) {
      const startSample = Math.floor(note.startSec * sampleRate);
      const lenSamples = Math.floor(note.durationSec * sampleRate);
      const attackSamples = Math.max(1, Math.floor(0.018 * sampleRate));
      for (let i = 0; i < lenSamples; i += 1) {
        const idx = startSample + i;
        if (idx >= numSamples) break;
        const t = i / sampleRate;
        const attack = i < attackSamples ? Math.sin((i / attackSamples) * (Math.PI / 2)) : 1;
        const decay = Math.exp((-3.6 * i) / lenSamples);
        const harmonicDecay = Math.exp((-6.4 * i) / lenSamples);
        // Warm formal glass-bell overtone blend (fundamental + soft octave + subtle 3rd)
        const wave =
          0.74 * Math.sin(2 * Math.PI * note.freq * t) * decay +
          0.19 * Math.sin(2 * Math.PI * note.freq * 2 * t) * harmonicDecay +
          0.07 * Math.sin(2 * Math.PI * note.freq * 3 * t) * (harmonicDecay * decay);
        pcm[idx] += wave * note.amp * attack;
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
      const clamped = Math.max(-0.96, Math.min(0.96, pcm[i]));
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
    const now = ctx.currentTime + 0.015;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.Q.setValueAtTime(0.6, now);
    filter.connect(ctx.destination);

    for (const note of notes) {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      const harmonicGain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(note.freq, now + note.startSec);
      osc2.frequency.setValueAtTime(note.freq * 2, now + note.startSec);

      const peak = Math.min(0.48, note.amp * 0.76);
      gain.gain.setValueAtTime(0.0001, now + note.startSec);
      gain.gain.linearRampToValueAtTime(peak, now + note.startSec + 0.022);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + note.startSec + note.durationSec);

      harmonicGain.gain.setValueAtTime(0.18, now + note.startSec);

      osc1.connect(gain);
      osc2.connect(harmonicGain);
      harmonicGain.connect(gain);
      gain.connect(filter);

      osc1.start(now + note.startSec);
      osc2.start(now + note.startSec);
      osc1.stop(now + note.startSec + note.durationSec + 0.04);
      osc2.stop(now + note.startSec + note.durationSec + 0.04);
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
