export type SoundscapeId = 'OFF' | 'BROWN_NOISE' | 'RAIN_VELVET' | 'GAMMA_40HZ' | 'ALPHA_CALM';

const SOUNDSCAPE_TARGET_GAIN = 0.06;
const CROSSFADE_SEC = 0.65;
const FADEOUT_SEC = 0.45;

interface ActiveSoundscapeNodes {
  id: Exclude<SoundscapeId, 'OFF'>;
  masterGain: GainNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

let soundEnabled = true;
let audioCtx: AudioContext | null = null;
let activeSoundscape: SoundscapeId = 'OFF';
let activeInstance: ActiveSoundscapeNodes | null = null;
let cachedBrownBuffer: AudioBuffer | null = null;
let cachedRainBuffer: AudioBuffer | null = null;

export function setSoundEffectsEnabled(enabled: boolean): void {
  soundEnabled = enabled;
}

export function isSoundEffectsEnabled(): boolean {
  return soundEnabled;
}

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function getCtx(): AudioContext | null {
  if (!soundEnabled) return null;
  return ensureAudioContext();
}

export function playHitChime(combo = 1): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const semitoneBoost = Math.min(10, Math.max(0, combo - 1));
    const baseFreq = 523.25 * Math.pow(2, semitoneBoost / 12);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.085);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  } catch {
    // Ignore audio context errors
  }
}

export function playMissTone(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  } catch {
    // Ignore audio context errors
  }
}

export function playVictoryChord(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  } catch {
    // Ignore
  }
}

/**
 * Generates a deterministic pseudo-random sample in [-1, 1] using xorshift32
 * so synthesized buffers have consistent, silky acoustic character.
 */
function createPrng(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 2147483648) - 1;
  };
}

/**
 * Applies an equal-power loop crossfade by generating `length + xfade` samples
 * and blending the tail `xfade` samples smoothly into the head `xfade` samples.
 */
function buildSeamlessLoopChannel(
  length: number,
  xfade: number,
  generator: (index: number) => number,
): Float32Array {
  const total = length + xfade;
  const raw = new Float32Array(total);
  let peak = 1e-6;
  for (let i = 0; i < total; i++) {
    const v = generator(i);
    raw[i] = v;
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
  }

  const out = new Float32Array(length);
  const norm = 0.85 / peak;
  for (let i = 0; i < length; i++) {
    if (i < xfade) {
      const t = i / xfade;
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      out[i] = (raw[i] * fadeIn + raw[length + i] * fadeOut) * norm;
    } else {
      out[i] = raw[i] * norm;
    }
  }
  return out;
}

function getBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedBrownBuffer && cachedBrownBuffer.sampleRate === ctx.sampleRate) {
    return cachedBrownBuffer;
  }
  const durationSec = 6;
  const length = Math.floor(ctx.sampleRate * durationSec);
  const xfade = Math.floor(ctx.sampleRate * 0.35);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const rand = createPrng(104729 + ch * 7919);
    let brown = 0;
    const channelData = buildSeamlessLoopChannel(length, xfade, () => {
      const white = rand();
      brown = (brown + 0.022 * white) / 1.022;
      return brown;
    });
    buffer.getChannelData(ch).set(channelData);
  }

  cachedBrownBuffer = buffer;
  return buffer;
}

function getRainVelvetBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedRainBuffer && cachedRainBuffer.sampleRate === ctx.sampleRate) {
    return cachedRainBuffer;
  }
  const durationSec = 6;
  const length = Math.floor(ctx.sampleRate * durationSec);
  const xfade = Math.floor(ctx.sampleRate * 0.35);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const rand = createPrng(224737 + ch * 12953);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let brown = 0;

    // Blended Paul Kellet 6-pole Pink Noise + Warm Brown Noise for velvet rain texture
    const channelData = buildSeamlessLoopChannel(length, xfade, () => {
      const white = rand();
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;

      brown = (brown + 0.025 * white) / 1.025;
      return pink * 0.68 + brown * 1.15;
    });
    buffer.getChannelData(ch).set(channelData);
  }

  cachedRainBuffer = buffer;
  return buffer;
}

function connectPanned(
  ctx: AudioContext,
  source: AudioNode,
  destination: AudioNode,
  pan: number,
  nodesOut: AudioNode[],
): void {
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, ctx.currentTime);
    source.connect(panner);
    panner.connect(destination);
    nodesOut.push(panner);
  } else {
    source.connect(destination);
  }
}

function fadeOutAndDispose(instance: ActiveSoundscapeNodes, ctx: AudioContext | null, fadeSec: number): void {
  if (instance.cleanupTimer !== null) {
    clearTimeout(instance.cleanupTimer);
    instance.cleanupTimer = null;
  }

  const disposeNow = () => {
    for (const src of instance.sources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
      try {
        src.disconnect();
      } catch {
        // Ignore
      }
    }
    for (const node of instance.nodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    try {
      instance.masterGain.disconnect();
    } catch {
      // Ignore
    }
  };

  if (!ctx || fadeSec <= 0) {
    disposeNow();
    return;
  }

  try {
    const now = ctx.currentTime;
    const currentVal = Math.max(0.0001, instance.masterGain.gain.value || SOUNDSCAPE_TARGET_GAIN);
    instance.masterGain.gain.cancelScheduledValues(now);
    instance.masterGain.gain.setValueAtTime(currentVal, now);
    instance.masterGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    instance.cleanupTimer = setTimeout(disposeNow, Math.ceil(fadeSec * 1000) + 80);
  } catch {
    disposeNow();
  }
}

function buildSoundscapeGraph(
  ctx: AudioContext,
  id: Exclude<SoundscapeId, 'OFF'>,
): ActiveSoundscapeNodes {
  const now = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.linearRampToValueAtTime(SOUNDSCAPE_TARGET_GAIN, now + CROSSFADE_SEC);
  masterGain.connect(ctx.destination);

  const sources: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [];

  if (id === 'BROWN_NOISE') {
    const src = ctx.createBufferSource();
    src.buffer = getBrownNoiseBuffer(ctx);
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(38, now);
    hp.Q.setValueAtTime(0.6, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, now);
    lp.Q.setValueAtTime(0.7, now);

    // Subtle organic breathing modulation on filter warmth
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.09, now);
    lfoGain.gain.setValueAtTime(55, now);
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(masterGain);

    src.start(now);
    lfo.start(now);
    sources.push(src, lfo);
    nodes.push(hp, lp, lfoGain);
  } else if (id === 'RAIN_VELVET') {
    const src = ctx.createBufferSource();
    src.buffer = getRainVelvetBuffer(ctx);
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(145, now);
    hp.Q.setValueAtTime(0.55, now);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2200, now);
    lp.Q.setValueAtTime(0.65, now);

    const velvetGain = ctx.createGain();
    velvetGain.gain.setValueAtTime(0.92, now);

    // Dual slow irrational-ratio LFOs for natural gentle rainfall cadence
    const lfoFilter = ctx.createOscillator();
    const lfoFilterGain = ctx.createGain();
    lfoFilter.type = 'sine';
    lfoFilter.frequency.setValueAtTime(0.13, now);
    lfoFilterGain.gain.setValueAtTime(260, now);
    lfoFilter.connect(lfoFilterGain);
    lfoFilterGain.connect(lp.frequency);

    const lfoAmp = ctx.createOscillator();
    const lfoAmpGain = ctx.createGain();
    lfoAmp.type = 'sine';
    lfoAmp.frequency.setValueAtTime(0.29, now);
    lfoAmpGain.gain.setValueAtTime(0.07, now);
    lfoAmp.connect(lfoAmpGain);
    lfoAmpGain.connect(velvetGain.gain);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(velvetGain);
    velvetGain.connect(masterGain);

    src.start(now);
    lfoFilter.start(now);
    lfoAmp.start(now);
    sources.push(src, lfoFilter, lfoAmp);
    nodes.push(hp, lp, velvetGain, lfoFilterGain, lfoAmpGain);
  } else if (id === 'GAMMA_40HZ') {
    // 200Hz Left + 240Hz Right stereo binaural + subtle 40Hz AM Gamma focus wave
    const carrierBus = ctx.createGain();
    carrierBus.gain.setValueAtTime(0.84, now);

    const oscLeft = ctx.createOscillator();
    const leftGain = ctx.createGain();
    oscLeft.type = 'sine';
    oscLeft.frequency.setValueAtTime(200, now);
    leftGain.gain.setValueAtTime(0.5, now);
    oscLeft.connect(leftGain);
    connectPanned(ctx, leftGain, carrierBus, -0.65, nodes);

    const oscRight = ctx.createOscillator();
    const rightGain = ctx.createGain();
    oscRight.type = 'sine';
    oscRight.frequency.setValueAtTime(240, now);
    rightGain.gain.setValueAtTime(0.5, now);
    oscRight.connect(rightGain);
    connectPanned(ctx, rightGain, carrierBus, 0.65, nodes);

    // Subtle 40Hz AM envelope so speakers also convey gentle 40Hz Gamma entrainment
    const amOsc = ctx.createOscillator();
    const amDepth = ctx.createGain();
    amOsc.type = 'sine';
    amOsc.frequency.setValueAtTime(40, now);
    amDepth.gain.setValueAtTime(0.16, now);
    amOsc.connect(amDepth);
    amDepth.connect(carrierBus.gain);

    carrierBus.connect(masterGain);

    oscLeft.start(now);
    oscRight.start(now);
    amOsc.start(now);
    sources.push(oscLeft, oscRight, amOsc);
    nodes.push(carrierBus, leftGain, rightGain, amDepth);
  } else {
    // ALPHA_CALM: 180Hz Left + 190Hz Right (10Hz Alpha calm wave) + gentle breathing swell
    const carrierBus = ctx.createGain();
    carrierBus.gain.setValueAtTime(0.86, now);

    const oscLeft = ctx.createOscillator();
    const leftGain = ctx.createGain();
    oscLeft.type = 'sine';
    oscLeft.frequency.setValueAtTime(180, now);
    leftGain.gain.setValueAtTime(0.5, now);
    oscLeft.connect(leftGain);
    connectPanned(ctx, leftGain, carrierBus, -0.65, nodes);

    const oscRight = ctx.createOscillator();
    const rightGain = ctx.createGain();
    oscRight.type = 'sine';
    oscRight.frequency.setValueAtTime(190, now);
    rightGain.gain.setValueAtTime(0.5, now);
    oscRight.connect(rightGain);
    connectPanned(ctx, rightGain, carrierBus, 0.65, nodes);

    const breathOsc = ctx.createOscillator();
    const breathDepth = ctx.createGain();
    breathOsc.type = 'sine';
    breathOsc.frequency.setValueAtTime(0.1, now);
    breathDepth.gain.setValueAtTime(0.1, now);
    breathOsc.connect(breathDepth);
    breathDepth.connect(carrierBus.gain);

    carrierBus.connect(masterGain);

    oscLeft.start(now);
    oscRight.start(now);
    breathOsc.start(now);
    sources.push(oscLeft, oscRight, breathOsc);
    nodes.push(carrierBus, leftGain, rightGain, breathDepth);
  }

  return {
    id,
    masterGain,
    sources,
    nodes,
    cleanupTimer: null,
  };
}

export function startFocusSoundscape(id: SoundscapeId): void {
  if (id === 'OFF') {
    stopFocusSoundscape();
    return;
  }

  if (activeSoundscape === id && activeInstance?.id === id) {
    ensureAudioContext();
    return;
  }

  const prevInstance = activeInstance;
  activeInstance = null;
  activeSoundscape = id;

  const ctx = ensureAudioContext();
  if (prevInstance) {
    fadeOutAndDispose(prevInstance, ctx, CROSSFADE_SEC);
  }

  if (!ctx) return;

  try {
    activeInstance = buildSoundscapeGraph(ctx, id);
  } catch {
    activeInstance = null;
  }
}

export function stopFocusSoundscape(): void {
  activeSoundscape = 'OFF';
  if (!activeInstance) return;
  const prev = activeInstance;
  activeInstance = null;
  fadeOutAndDispose(prev, audioCtx, FADEOUT_SEC);
}

export function getActiveSoundscape(): SoundscapeId {
  return activeSoundscape;
}
