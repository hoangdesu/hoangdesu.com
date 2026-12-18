// Every sound in the jungle is synthesised with Web Audio: no files to
// download. The audio starts on the first tap (browsers insist), sounds
// from other visitors fade with distance, and the mute choice is remembered.

const STORAGE = 'jungle-sound';
// sounds further away than this are silent
const HEARING = 45;

export type Sound =
  | 'move'
  | 'step'
  | 'wade'
  | 'ping'
  | 'emote'
  | 'open'
  | 'discover'
  | 'complete'
  | 'join'
  | 'nope'
  | 'recall'
  | 'arrive'
  | 'flash'
  | 'dash'
  | 'shadow'
  | 'swap'
  | 'haste'
  | 'compass'
  | 'teleport'
  | 'gong'
  | 'drum'
  | 'buy'
  | 'sell'
  | 'coffee'
  | 'firework'
  | 'mastery';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = false;
const listener = { x: 0, z: 0 };
const watchers = new Set<(muted: boolean) => void>();

try {
  muted = typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE) === 'off';
} catch {}

export const isMuted = () => muted;

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(STORAGE, value ? 'off' : 'on');
  } catch {}
  if (ctx && master) master.gain.setTargetAtTime(value ? 0 : 0.7, ctx.currentTime, 0.05);
  watchers.forEach((watch) => watch(value));
}

export function onMuted(watch: (muted: boolean) => void) {
  watchers.add(watch);
  return () => void watchers.delete(watch);
}

// where you are, so sounds from elsewhere can fade with distance
export function hear(x: number, z: number) {
  listener.x = x;
  listener.z = z;
}

// call from a tap or click handler
export function unlock() {
  if (typeof window === 'undefined') return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    ambience(ctx, master);
    // iOS suspends the audio for a call, Siri or a trip to another app,
    // and only a tap may start it again
    const wake = () => {
      if (ctx && ctx.state !== 'running' && document.visibilityState === 'visible')
        void ctx.resume().catch(() => {});
    };
    document.addEventListener('visibilitychange', wake);
    // WebKit only lets the end of a touch (or a click) start audio
    for (const event of ['pointerdown', 'touchend', 'click', 'keydown'])
      window.addEventListener(event, wake, true);
  }
  void ctx.resume().catch(() => {});
}

type Tone = {
  freq: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
};

function tone(out: AudioNode, { freq, to, dur, type = 'sine', gain = 0.2, delay = 0 }: Tone) {
  const c = ctx!;
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const env = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(gain, t + Math.min(0.02, dur / 4));
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(env).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.05);
  return osc;
}

type Noise = {
  dur: number;
  filter?: BiquadFilterType;
  freq: number;
  to?: number;
  q?: number;
  gain?: number;
  delay?: number;
  // seconds to fade in, for swells rather than hits
  attack?: number;
};

function noise(out: AudioNode, { dur, filter = 'bandpass', freq, to, q = 1, gain = 0.2, delay = 0, attack = 0.01 }: Noise) {
  const c = ctx!;
  const t = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const env = c.createGain();
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(gain, t + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(env).connect(out);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
  return src;
}

const notes = (out: AudioNode, freqs: number[], gap: number, dur: number, gain: number, type: OscillatorType = 'triangle') =>
  freqs.forEach((freq, k) => tone(out, { freq, dur, gain, type, delay: k * gap }));

const SOUNDS: Record<Sound, (out: AudioNode) => (AudioScheduledSourceNode | void)[] | void> = {
  move: (o) => void tone(o, { freq: 520, to: 420, dur: 0.06, gain: 0.05 }),
  step: (o) =>
    void noise(o, { dur: 0.08, filter: 'lowpass', freq: 700 + Math.random() * 300, to: 300, gain: 0.09 }),
  wade: (o) =>
    void noise(o, { dur: 0.18, freq: 1400 + Math.random() * 400, to: 500, q: 2, gain: 0.12 }),
  ping: (o) => {
    tone(o, { freq: 880, dur: 0.3, type: 'triangle', gain: 0.18 });
    tone(o, { freq: 1320, dur: 0.4, type: 'triangle', gain: 0.14, delay: 0.09 });
  },
  emote: (o) => void tone(o, { freq: 600, to: 950, dur: 0.14, gain: 0.12 }),
  open: (o) => notes(o, [660, 990], 0.06, 0.22, 0.1),
  discover: (o) => notes(o, [523, 659, 784, 1047], 0.08, 0.35, 0.12),
  complete: (o) => notes(o, [523, 659, 784, 1047, 1319, 1568], 0.1, 0.6, 0.12),
  join: (o) => notes(o, [440, 660], 0.12, 0.3, 0.08, 'sine'),
  nope: (o) => void tone(o, { freq: 150, to: 120, dur: 0.14, type: 'square', gain: 0.05 }),
  // channels: returned so a cancel can cut them short
  recall: (o) => [
    tone(o, { freq: 220, to: 440, dur: 3.5, gain: 0.06 }),
    noise(o, { dur: 3.5, freq: 800, to: 2400, q: 4, gain: 0.05, attack: 1.5 }),
  ],
  teleport: (o) => [
    tone(o, { freq: 160, to: 640, dur: 3, type: 'triangle', gain: 0.06 }),
    tone(o, { freq: 163, to: 650, dur: 3, type: 'triangle', gain: 0.05 }),
    noise(o, { dur: 3, freq: 300, to: 3000, q: 6, gain: 0.06, attack: 1.2 }),
  ],
  arrive: (o) => {
    noise(o, { dur: 0.45, freq: 3000, to: 400, gain: 0.2 });
    tone(o, { freq: 784, to: 1568, dur: 0.35, gain: 0.1 });
  },
  flash: (o) => {
    noise(o, { dur: 0.18, filter: 'highpass', freq: 2500, to: 7000, gain: 0.25 });
    tone(o, { freq: 1400, to: 2800, dur: 0.12, type: 'square', gain: 0.04 });
  },
  dash: (o) => void noise(o, { dur: 0.28, freq: 300, to: 1800, q: 1.5, gain: 0.3 }),
  // a dark whoosh flying off, and a low hum as it settles
  shadow: (o) => {
    noise(o, { dur: 0.35, freq: 1600, to: 250, q: 2, gain: 0.3, attack: 0.02 });
    tone(o, { freq: 330, to: 110, dur: 0.4, type: 'triangle', gain: 0.07 });
    tone(o, { freq: 82, dur: 0.9, gain: 0.08, delay: 0.15 });
  },
  // the same whoosh both ways at once
  swap: (o) => {
    noise(o, { dur: 0.2, freq: 300, to: 2600, q: 3, gain: 0.25 });
    noise(o, { dur: 0.2, freq: 2600, to: 300, q: 3, gain: 0.2 });
    tone(o, { freq: 220, to: 660, dur: 0.16, type: 'square', gain: 0.03 });
  },
  haste: (o) => {
    noise(o, { dur: 0.55, freq: 700, to: 3200, q: 2, gain: 0.18, attack: 0.1 });
    tone(o, { freq: 400, to: 820, dur: 0.4, gain: 0.06 });
  },
  compass: (o) => notes(o, [1047, 1319, 1568], 0.12, 0.7, 0.07, 'sine'),
  // a temple gong: inharmonic partials ringing out
  gong: (o) => {
    for (const [ratio, gain] of [[1, 0.2], [1.48, 0.1], [2.1, 0.07], [2.9, 0.05], [4.1, 0.03]])
      tone(o, { freq: 110 * ratio, to: 108 * ratio, dur: 4, gain });
    noise(o, { dur: 1.2, freq: 1800, to: 600, q: 3, gain: 0.06 });
    notes(o, [1568, 2093, 2637], 0.15, 1.2, 0.03, 'sine');
  },
  // the bronze drum: a deep thump, its ring, and an echo
  drum: (o) => {
    for (const delay of [0, 0.45, 0.9]) {
      const k = delay ? 0.35 / (delay * 2) : 1;
      tone(o, { freq: 90, to: 42, dur: 1.4, gain: 0.5 * k, delay });
      tone(o, { freq: 233, to: 220, dur: 1.8, type: 'triangle', gain: 0.07 * k, delay });
      noise(o, { dur: 0.25, filter: 'lowpass', freq: 900, to: 120, gain: 0.25 * k, delay });
    }
  },
  // coins on the counter
  buy: (o) => {
    for (const [k, freq] of [2637, 3136, 2794].entries())
      tone(o, { freq, dur: 0.18, type: 'square', gain: 0.03, delay: k * 0.06 });
    noise(o, { dur: 0.08, filter: 'highpass', freq: 5000, gain: 0.06 });
  },
  sell: (o) => notes(o, [1568, 1175], 0.07, 0.18, 0.05, 'square'),
  coffee: (o) => {
    // ice in a glass, then the kick
    for (let k = 0; k < 3; k++) tone(o, { freq: 3800 + k * 500, dur: 0.06, gain: 0.05, delay: k * 0.07 });
    tone(o, { freq: 300, to: 900, dur: 0.35, type: 'triangle', gain: 0.08, delay: 0.22 });
  },
  // a whistle going up, the bang, the crackle
  firework: (o) => {
    tone(o, { freq: 900, to: 2600, dur: 0.6, gain: 0.05 });
    noise(o, { dur: 0.9, filter: 'lowpass', freq: 1800, to: 90, gain: 0.45, delay: 0.62 });
    for (let k = 0; k < 10; k++)
      noise(o, { dur: 0.03, filter: 'highpass', freq: 4000, gain: 0.12, delay: 0.75 + Math.random() * 0.9 });
  },
  mastery: (o) => {
    notes(o, [392, 523, 659, 784], 0.09, 0.5, 0.09);
    noise(o, { dur: 0.6, freq: 6000, to: 9000, q: 2, gain: 0.04, delay: 0.3 });
  },
};

// returns a function that stops it early (for channels that get cancelled)
export function play(sound: Sound, at?: { x: number; z: number }) {
  if (!ctx || !master || muted || ctx.state !== 'running') return () => {};
  let out: AudioNode = master;
  if (at) {
    const d = Math.hypot(at.x - listener.x, at.z - listener.z);
    if (d > HEARING) return () => {};
    const g = ctx.createGain();
    g.gain.value = (1 - d / HEARING) ** 2;
    g.connect(master);
    out = g;
  }
  const sources = SOUNDS[sound](out) ?? [];
  return () => {
    for (const source of sources) if (source) try { source.stop(); } catch {}
  };
}

// wind in the leaves and the odd bird, very quietly, forever
function ambience(c: AudioContext, out: AudioNode) {
  const wind = c.createBufferSource();
  wind.buffer = noiseBuffer;
  wind.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 450;
  const g = c.createGain();
  g.gain.value = 0.035;
  const lfo = c.createOscillator();
  const depth = c.createGain();
  lfo.frequency.value = 0.08;
  depth.gain.value = 0.02;
  lfo.connect(depth).connect(g.gain);
  wind.connect(f).connect(g).connect(out);
  wind.start();
  lfo.start();

  const bird = () => {
    if (!muted && c.state === 'running') {
      const base = 1800 + Math.random() * 1600;
      const chirps = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < chirps; k++)
        tone(out, { freq: base, to: base * (1.2 + Math.random() * 0.4), dur: 0.07, gain: 0.025, delay: k * 0.11 });
    }
    setTimeout(bird, 2500 + Math.random() * 6000);
  };
  setTimeout(bird, 1500);
}
