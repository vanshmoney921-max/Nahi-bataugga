/**
 * Smooth Musical Web Audio Engine + Custom Uploaded Song Player.
 * - Replaces irritating high-frequency static/noise with genuinely warm, mellow musical loops:
 *   Warm Lo-Fi Rhodes, Felt Piano, Calm Harp, Deep Warm Pad, and Ultra-Muffled Window Rain.
 * - Supports seamless looping playback of user-uploaded songs (.mp3, .wav, .m4a, .ogg, .aac).
 * - Smooth fade-in / fade-out transitions and 4 gentle acoustic Pomodoro bells.
 */

import { getCustomSongUrl, listCustomSongs } from './customAudioLibrary';

export type BuiltinAmbientKind = 'off' | 'lofi' | 'piano' | 'harp' | 'pad' | 'rain';
export type AmbientKind = BuiltinAmbientKind | `custom:${string}`;
export type ChimeKind = 'piano' | 'crystal' | 'marimba' | 'bowl';

export const AMBIENT_OPTIONS: Array<{ id: BuiltinAmbientKind; label: string; short: string; emoji: string; desc: string }> = [
  { id: 'off', label: 'Off', short: 'Off', emoji: '🔇', desc: 'Silence' },
  { id: 'lofi', label: 'Warm Rhodes', short: 'Rhodes', emoji: '🎹', desc: 'Soft Fmaj7 Lo-Fi chords' },
  { id: 'piano', label: 'Felt Piano', short: 'Piano', emoji: '🎼', desc: 'Slow velvety notes' },
  { id: 'harp', label: 'Calm Harp', short: 'Harp', emoji: '✨', desc: 'Gentle pentatonic drift' },
  { id: 'pad', label: 'Warm Pad', short: 'Pad', emoji: '🌙', desc: 'Deep dark harmonic hum' },
  { id: 'rain', label: 'Soft Rain', short: 'Rain', emoji: '🌧', desc: 'Muffled distant rain' },
];

export const BUILTIN_AMBIENT_IDS: string[] = AMBIENT_OPTIONS.map((o) => o.id);

export const CHIME_OPTIONS: Array<{ id: ChimeKind; label: string }> = [
  { id: 'piano', label: 'Soft Piano' },
  { id: 'crystal', label: 'Crystal Bell' },
  { id: 'marimba', label: 'Warm Marimba' },
  { id: 'bowl', label: 'Zen Bowl' },
];

const CHIME_PREF_KEY = 'folio_chime_kind_v1';

export function getSavedChimeKind(): ChimeKind {
  try {
    const v = localStorage.getItem(CHIME_PREF_KEY) as ChimeKind | null;
    if (v && ['crystal', 'piano', 'marimba', 'bowl'].includes(v)) return v;
  } catch {
    // ignore
  }
  return 'piano';
}

export function setSavedChimeKind(kind: ChimeKind): void {
  try {
    localStorage.setItem(CHIME_PREF_KEY, kind);
  } catch {
    // ignore
  }
}

export function isCustomAmbient(kind: AmbientKind): kind is `custom:${string}` {
  return typeof kind === 'string' && kind.startsWith('custom:');
}

export function getAmbientLabel(kind: AmbientKind): string {
  if (isCustomAmbient(kind)) {
    const id = kind.slice(7);
    const match = listCustomSongs().find((s) => s.id === id);
    return match ? match.name : 'Uploaded Song';
  }
  return AMBIENT_OPTIONS.find((o) => o.id === kind)?.label || 'Off';
}

let sharedCtx: AudioContext | null = null;
let sharedReverb: ConvolverNode | null = null;

interface ActiveNodes {
  master: GainNode;
  cleanup: () => void;
}
let activeNodes: ActiveNodes | null = null;
let activeKind: AmbientKind = 'off';
let activeVolume = 0.35;

// Dedicated looping HTMLAudioElement for user-uploaded songs
let customAudioEl: HTMLAudioElement | null = null;
let customObjectUrl: string | null = null;
let customFadeTimer: number | null = null;

function getCtx(): AudioContext | null {
  try {
    if (!sharedCtx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      sharedCtx = new AC();
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

/** Silky dark hall impulse response (2.8s velvety decay, zero metallic sheen) */
function getReverb(ctx: AudioContext): ConvolverNode {
  if (sharedReverb && sharedReverb.context === ctx) return sharedReverb;
  const duration = 2.8;
  const length = Math.floor(ctx.sampleRate * duration);
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 3.1);
      const raw = (Math.random() * 2 - 1) * env;
      // Heavy damping for warm studio-room softness
      smooth = smooth * 0.82 + raw * 0.18;
      data[i] = smooth * 0.45;
    }
  }
  const conv = ctx.createConvolver();
  conv.buffer = impulse;
  sharedReverb = conv;
  return conv;
}

/** Ultra-soft muffled rain buffer (zero sharp white static) */
function createMuffledRainBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const loopSec = 10;
  const fadeSec = 2;
  const length = Math.floor(sampleRate * loopSec);
  const fadeLen = Math.floor(sampleRate * fadeSec);
  const totalGen = length + fadeLen;
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const temp = new Float32Array(totalGen);
    let last = 0;
    let last2 = 0;
    for (let i = 0; i < totalGen; i++) {
      const white = Math.random() * 2 - 1;
      // Double-integrated velvet brown noise
      last = (last + 0.018 * white) / 1.018;
      last2 = (last2 + 0.04 * last) / 1.04;
      temp[i] = last2 * 3.2;
    }
    const out = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      if (i < fadeLen) {
        const angle = (i / fadeLen) * (Math.PI / 2);
        out[i] = temp[i] * Math.sin(angle) + temp[length + i] * Math.cos(angle);
      } else {
        out[i] = temp[i];
      }
    }
  }
  return buffer;
}

function stopCustomSong(): void {
  if (customFadeTimer !== null) {
    window.clearInterval(customFadeTimer);
    customFadeTimer = null;
  }
  if (customAudioEl) {
    const el = customAudioEl;
    try {
      el.pause();
      el.currentTime = 0;
      el.src = '';
    } catch {
      // ignore
    }
    customAudioEl = null;
  }
  if (customObjectUrl) {
    try {
      URL.revokeObjectURL(customObjectUrl);
    } catch {
      // ignore
    }
    customObjectUrl = null;
  }
}

export function stopAmbientSound(): void {
  stopCustomSong();
  const ctx = sharedCtx;
  const prev = activeNodes;
  activeNodes = null;
  activeKind = 'off';
  if (!ctx || !prev) return;
  try {
    const now = ctx.currentTime;
    prev.master.gain.cancelScheduledValues(now);
    prev.master.gain.setValueAtTime(Math.max(0.0001, prev.master.gain.value), now);
    prev.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    window.setTimeout(() => {
      try {
        prev.cleanup();
        prev.master.disconnect();
      } catch {
        // ignore
      }
    }, 560);
  } catch {
    // ignore
  }
}

export function setAmbientVolume(vol: number): void {
  activeVolume = Math.max(0, Math.min(1, vol));
  if (customAudioEl) {
    try {
      customAudioEl.volume = activeVolume;
    } catch {
      // ignore
    }
  }
  const ctx = sharedCtx;
  if (!ctx || !activeNodes) return;
  try {
    const now = ctx.currentTime;
    activeNodes.master.gain.cancelScheduledValues(now);
    activeNodes.master.gain.setTargetAtTime(Math.max(0.0001, activeVolume * 0.55), now, 0.14);
  } catch {
    // ignore
  }
}

/** Play a soft musical tone through a warm low-pass filter */
function playSoftTone(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  volume: number,
  cutoffHz: number,
  wave: OscillatorType = 'sine',
  detune = 0
): void {
  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const env = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, startTime);
  osc.detune.value = detune;

  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(cutoffHz, startTime);
  lp.frequency.exponentialRampToValueAtTime(Math.max(180, cutoffHz * 0.45), startTime + duration);

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(volume, startTime + 0.045);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(lp);
  lp.connect(env);
  env.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.1);
}

async function startCustomSong(songId: string, volume: number): Promise<void> {
  const songs = listCustomSongs();
  const song = songs.find((s) => s.id === songId);
  if (!song) {
    activeKind = 'off';
    return;
  }
  const url = await getCustomSongUrl(song);
  if (!url) {
    activeKind = 'off';
    return;
  }
  // If user already switched away while reading from IndexedDB, clean up
  if (activeKind !== `custom:${songId}`) {
    URL.revokeObjectURL(url);
    return;
  }
  const audio = new Audio(url);
  audio.loop = true;
  audio.volume = 0.01;
  customAudioEl = audio;
  customObjectUrl = url;
  try {
    await audio.play();
    // Smooth 600ms fade-in
    const target = Math.max(0.01, Math.min(1, volume));
    let step = 0;
    const steps = 12;
    customFadeTimer = window.setInterval(() => {
      step++;
      if (!customAudioEl || customAudioEl !== audio) {
        if (customFadeTimer !== null) window.clearInterval(customFadeTimer);
        return;
      }
      audio.volume = Math.min(target, (step / steps) * target);
      if (step >= steps && customFadeTimer !== null) {
        window.clearInterval(customFadeTimer);
        customFadeTimer = null;
      }
    }, 50);
  } catch {
    // Autoplay blocked until user clicks
  }
}

export function startAmbientSound(kind: AmbientKind, volume = activeVolume): void {
  if (kind === 'off') {
    stopAmbientSound();
    return;
  }
  activeVolume = Math.max(0, Math.min(1, volume));
  if (kind === activeKind && (activeNodes || customAudioEl)) {
    setAmbientVolume(activeVolume);
    return;
  }

  stopAmbientSound();
  activeKind = kind;

  if (isCustomAmbient(kind)) {
    const songId = kind.slice(7);
    startCustomSong(songId, activeVolume).catch(() => {});
    return;
  }

  const ctx = getCtx();
  if (!ctx) return;

  try {
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.connect(ctx.destination);

    const reverb = getReverb(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.58;
    const dry = ctx.createGain();
    dry.gain.value = 0.62;
    dry.connect(master);
    reverb.connect(wet);
    wet.connect(master);

    const musicBus = ctx.createGain();
    musicBus.gain.value = 1;
    musicBus.connect(dry);
    musicBus.connect(reverb);

    const stopFns: Array<() => void> = [];

    if (kind === 'lofi') {
      // Mellow Rhodes-style chord progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7 (ultra soothing)
      const chords = [
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [164.81, 196.0, 246.94, 293.66], // Em7
        [146.83, 174.61, 220.0, 261.63], // Dm7
        [130.81, 196.0, 246.94, 329.63], // Cmaj7
      ];
      let step = 0;
      const playChord = () => {
        const chord = chords[step % chords.length];
        const t0 = ctx.currentTime;
        chord.forEach((f, idx) => {
          playSoftTone(ctx, musicBus, f, t0 + idx * 0.08, 4.6, 0.055, 760, 'triangle', idx % 2 ? 3 : -3);
          playSoftTone(ctx, musicBus, f * 2, t0 + idx * 0.08, 2.2, 0.012, 680, 'sine');
        });
        step++;
      };
      playChord();
      const iv = window.setInterval(playChord, 4400);
      stopFns.push(() => window.clearInterval(iv));
    } else if (kind === 'piano') {
      // Slow contemplative Felt Piano notes in C major / A minor
      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
      const bass = [130.81, 110.0, 174.61, 196.0];
      let tick = 0;
      const playPhrase = () => {
        const t0 = ctx.currentTime;
        if (tick % 2 === 0) {
          const b = bass[(tick / 2) % bass.length];
          playSoftTone(ctx, musicBus, b, t0, 5.2, 0.055, 520, 'sine');
        }
        const n1 = scale[(tick * 2) % scale.length];
        const n2 = scale[(tick * 2 + 3) % scale.length];
        playSoftTone(ctx, musicBus, n1, t0 + 0.15, 3.8, 0.055, 680, 'triangle');
        if (tick % 3 !== 1) {
          playSoftTone(ctx, musicBus, n2, t0 + 1.35, 3.4, 0.04, 620, 'sine');
        }
        tick++;
      };
      playPhrase();
      const iv = window.setInterval(playPhrase, 3000);
      stopFns.push(() => window.clearInterval(iv));
    } else if (kind === 'harp') {
      // Gentle pentatonic harp drift
      const notes = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
      let idx = 0;
      const pattern = [0, 2, 4, 3, 5, 4, 2, 1];
      const playPluck = () => {
        const t0 = ctx.currentTime;
        const f = notes[pattern[idx % pattern.length]];
        playSoftTone(ctx, musicBus, f, t0, 3.1, 0.048, 860, 'sine');
        if (idx % 4 === 0) {
          playSoftTone(ctx, musicBus, f / 2, t0, 4.4, 0.04, 480, 'sine');
        }
        idx++;
      };
      playPluck();
      const iv = window.setInterval(playPluck, 1150);
      stopFns.push(() => window.clearInterval(iv));
    } else if (kind === 'pad') {
      // Deep, silky warm ambient cushion (low-passed dark chords, zero ear fatigue)
      const notes = [130.81, 174.61, 220.0, 261.63];
      const padLp = ctx.createBiquadFilter();
      padLp.type = 'lowpass';
      padLp.frequency.value = 380;
      padLp.Q.value = 0.6;
      padLp.connect(musicBus);

      const breathe = ctx.createOscillator();
      const amt = ctx.createGain();
      breathe.frequency.value = 0.06;
      amt.gain.value = 95;
      breathe.connect(amt);
      amt.connect(padLp.frequency);
      breathe.start();

      const oscs: OscillatorNode[] = [];
      notes.forEach((freq) => {
        [-2.5, 2.5].forEach((det) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          osc.detune.value = det;
          g.gain.value = 0.05;
          osc.connect(g);
          g.connect(padLp);
          osc.start();
          oscs.push(osc);
        });
      });

      stopFns.push(() => {
        breathe.stop();
        oscs.forEach((o) => o.stop());
      });
    } else {
      // Ultra-muffled distant rain on a window (strictly low-passed, zero harsh static)
      const src = ctx.createBufferSource();
      src.buffer = createMuffledRainBuffer(ctx);
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 440;
      lp.Q.value = 0.4;

      const lfo = ctx.createOscillator();
      const lfoAmt = ctx.createGain();
      lfo.frequency.value = 0.08;
      lfoAmt.gain.value = 85;
      lfo.connect(lfoAmt);
      lfoAmt.connect(lp.frequency);

      src.connect(lp);
      lp.connect(master);
      src.start();
      lfo.start();
      stopFns.push(() => {
        src.stop();
        lfo.stop();
      });
    }

    master.gain.exponentialRampToValueAtTime(Math.max(0.001, activeVolume * 0.55), ctx.currentTime + 0.9);
    activeNodes = {
      master,
      cleanup: () => {
        stopFns.forEach((fn) => {
          try {
            fn();
          } catch {
            // ignore
          }
        });
      },
    };
  } catch {
    activeKind = 'off';
  }
}

export function getActiveAmbient(): AmbientKind {
  return activeKind;
}

/** Play a soft, velvety acoustic chime (never harsh beeps) */
function playAcousticNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  volume: number,
  timbre: ChimeKind
): void {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  const envGain = ctx.createGain();
  lp.connect(envGain);
  envGain.connect(dest);

  const partials =
    timbre === 'crystal'
      ? [
          { mult: 1, amp: 0.72, type: 'sine' as OscillatorType },
          { mult: 2, amp: 0.2, type: 'sine' as OscillatorType },
        ]
      : timbre === 'marimba'
      ? [
          { mult: 1, amp: 0.88, type: 'sine' as OscillatorType },
          { mult: 4, amp: 0.1, type: 'sine' as OscillatorType },
        ]
      : timbre === 'bowl'
      ? [
          { mult: 1, amp: 0.75, type: 'sine' as OscillatorType },
          { mult: 2.71, amp: 0.14, type: 'sine' as OscillatorType },
        ]
      : [
          { mult: 1, amp: 0.76, type: 'sine' as OscillatorType },
          { mult: 2, amp: 0.18, type: 'triangle' as OscillatorType },
        ];

  const attack = timbre === 'bowl' ? 0.16 : timbre === 'marimba' ? 0.012 : 0.03;
  lp.frequency.setValueAtTime(timbre === 'crystal' ? 2000 : 1150, startTime);
  lp.frequency.exponentialRampToValueAtTime(340, startTime + duration);

  envGain.gain.setValueAtTime(0.0001, startTime);
  envGain.gain.linearRampToValueAtTime(volume, startTime + attack);
  envGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  partials.forEach((p) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = p.type;
    osc.frequency.setValueAtTime(freq * p.mult, startTime);
    g.gain.value = p.amp;
    osc.connect(g);
    g.connect(lp);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.08);
  });
}

export function playSmoothChime(
  variant: 'start' | 'complete' | 'zen' = 'complete',
  chimeKind: ChimeKind = getSavedChimeKind()
): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.value = 0.8;
    bus.connect(ctx.destination);

    const reverb = getReverb(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    bus.connect(reverb);
    reverb.connect(wet);
    wet.connect(ctx.destination);

    if (variant === 'start') {
      [261.63, 392.0].forEach((f, idx) => {
        playAcousticNote(ctx, bus, f, now + idx * 0.16, 1.5, 0.11, chimeKind);
      });
    } else if (variant === 'zen') {
      [261.63, 329.63, 392.0].forEach((f, idx) => {
        playAcousticNote(ctx, bus, f, now + idx * 0.1, 2.4, 0.08, 'bowl');
      });
    } else {
      const seq =
        chimeKind === 'bowl' ? [261.63, 392.0, 523.25] : [261.63, 329.63, 392.0, 523.25];
      seq.forEach((f, idx) => {
        playAcousticNote(ctx, bus, f, now + idx * 0.2, chimeKind === 'bowl' ? 3.2 : 2.3, 0.12, chimeKind);
      });
    }
  } catch {
    // ignore autoplay restriction
  }
}
