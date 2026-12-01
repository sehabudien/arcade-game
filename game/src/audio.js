// Synthesised sound effects, made with the Web Audio API and nothing else: no audio
// files, no network. The context is created on the first user gesture (a browser will
// not let a page make sound before one), every call is guarded, and M mutes it all.

let context = null;
let master = null;
let muted = false;
let noiseBuffer = null;

function ensureContext() {
  if (context !== null) return context;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.22;
    master.connect(context.destination);
    const length = Math.floor(context.sampleRate * 0.4);
    noiseBuffer = context.createBuffer(1, length, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  } catch {
    context = null;
  }
  return context;
}

function tone(freq, endFreq, duration, type, volume, when = 0) {
  const ctx = ensureContext();
  if (ctx === null || muted) return;
  try {
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + duration);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  } catch {
    // Sound is garnish: a failure here never stops the game.
  }
}

function noise(duration, volume, filterFreq, when = 0) {
  const ctx = ensureContext();
  if (ctx === null || muted || noiseBuffer === null) return;
  try {
    const t0 = ctx.currentTime + when;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + duration + 0.02);
  } catch {
    // Sound is garnish: a failure here never stops the game.
  }
}

export function createAudio() {
  return {
    /** Call from any user gesture so the browser unlocks sound. */
    unlock() {
      const ctx = ensureContext();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    shoot() {
      tone(880, 220, 0.09, 'square', 0.12);
    },
    explosion(big) {
      noise(big ? 0.5 : 0.25, big ? 0.5 : 0.3, big ? 900 : 1400);
      tone(big ? 160 : 220, 40, big ? 0.4 : 0.22, 'sawtooth', 0.25);
    },
    pickup(combo) {
      const base = 520 * Math.pow(1.059, Math.min(combo, 8));
      tone(base, base * 1.5, 0.12, 'sine', 0.2);
      tone(base * 2, base * 2, 0.08, 'sine', 0.08, 0.05);
    },
    nearMiss() {
      tone(1400, 1900, 0.07, 'sine', 0.1);
    },
    hit() {
      noise(0.35, 0.5, 700);
      tone(110, 35, 0.35, 'sawtooth', 0.4);
    },
    powerup() {
      tone(440, 440, 0.1, 'sine', 0.2);
      tone(660, 660, 0.1, 'sine', 0.2, 0.09);
      tone(880, 880, 0.14, 'sine', 0.2, 0.18);
    },
    waveClear() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => tone(freq, freq, 0.16, 'triangle', 0.22, i * 0.09));
    },
    gameOver() {
      const notes = [392, 330, 262, 196];
      notes.forEach((freq, i) => tone(freq, freq * 0.94, 0.3, 'triangle', 0.25, i * 0.16));
    },
  };
}
