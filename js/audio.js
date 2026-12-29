const RATE = 32000;
const recordings = {
  growl: [3, 1.25],
  zombieDeath: [2, 1.55],
  zombieHurt: [2, 0.4],
  hurt: [2, 0.4],
  death: [1, 1.25],
  jump: [2, 0.45],
  tree: [1, 1.5],
};
const TAU = Math.PI * 2;

function synth(seconds, build) {
  const data = new Float32Array(Math.ceil(seconds * RATE));
  function layer(at, duration, volume, decay, sample, attack = 0.002) {
    const offset = Math.round(at * RATE);
    const n = Math.min(data.length - offset, Math.round(duration * RATE));
    for (let i = 0; i < n; i++) {
      const t = i / RATE, u = i / n;
      const fade = Math.min(1, t / attack, (n - i) / (0.012 * RATE));
      data[i + offset] += sample(t, u) * volume * fade * (1 - u) ** decay;
    }
  }
  function tone(at, duration, volume, from, to, decay = 2, attack) {
    let phase = 0;
    layer(at, duration, volume, decay, (t, u) => {
      phase += TAU * (to + (from - to) * (1 - u) ** 4) / RATE;
      return Math.sin(phase);
    }, attack);
  }
  function noise(at, duration, volume, low, high, decay = 2, attack) {
    const a = 1 - Math.exp(-TAU * low / RATE);
    const b = 1 - Math.exp(-TAU * high / RATE);
    let bottom = 0, top = 0;
    layer(at, duration, volume * Math.sqrt(2 / b), decay, () => {
      const v = Math.random() * 2 - 1;
      top += (v - top) * b;
      bottom += (v - bottom) * a;
      return top - bottom;
    }, attack);
  }
  build({ tone, noise });
  for (let i = 0; i < data.length; i++) data[i] = Math.tanh(data[i]);
  return data;
}

function report(tail, pitch, bass, snap, echoes) {
  return synth(tail + 0.22, ({ tone, noise }) => {
    noise(0, 0.036, snap, 1700, 11500, 3, 0.0004);
    noise(0, tail * 0.45, 0.84, 100, 2750, 4);
    tone(0, tail * 0.5, bass, pitch * 3, pitch, 3);
    noise(0.012, tail, 0.41, 48, 580, 2.5);
    noise(0.042, 0.036, 0.24, 2400, 6800);
    tone(0.043, 0.06, 0.1, 940, 710);
    for (let i = 1; i <= echoes; i++) {
      noise(0.088 * i, tail * 0.82, 0.2 / i, 155, 1750, 3, 0.012);
    }
  });
}

function ambience(kind) {
  const length = 1.4;
  return synth(length, ({ tone, noise }) => {
    if (kind === "weapon9") {
      noise(0, length, 0.38, 55, 430, 0);
      noise(0, length, 0.13, 1250, 4700, 0);
    } else {
      noise(0, length, 0.1, 2900, 8800, 0);
      for (let i = 0; i < 32; i++) {
        const f = 450 + Math.random() * 1800;
        tone(Math.random() * 1.32, 0.06, 0.1, f, f * 1.8);
      }
    }
  });
}

const recipes = {
  weapon1: () => report(0.28, 130, 0.56, 0.93, 1),
  weapon2: () => report(0.69, 68, 0.92, 1.1, 2),
  weapon3: () => report(0.13, 146, 0.45, 0.6, 0),
  weapon4: () => report(0.36, 100, 0.7, 0.83, 1),
  weapon5: () => report(1.1, 80, 1, 1.35, 3),
  weapon6: () => synth(0.75, ({ tone, noise }) => {
    tone(0, 0.25, 0.88, 185, 46);
    noise(0, 0.71, 0.53, 66, 1460, 1.8);
    tone(0.04, 0.65, 0.18, 550, 160, 2, 0.04);
  }),
  weapon7: () => synth(0.54, ({ tone, noise }) => {
    tone(0, 0.36, 0.5, 780, 94);
    tone(0.015, 0.42, 0.34, 490, 62);
    noise(0, 0.48, 0.32, 620, 5250);
    for (let i = 0; i < 6; i++) tone(i * 0.047, 0.085, 0.13, 330 + i * 65, 1050);
  }),
  weapon8: () => synth(0.22, ({ tone, noise }) => {
    tone(0, 0.13, 0.45, 270, 82);
    noise(0, 0.2, 0.42, 800, 7400);
    tone(0.018, 0.105, 0.22, 540, 1120);
  }),
  weapon9: () => ambience("weapon9"),
  explosion: () => synth(1.65, ({ tone, noise }) => {
    tone(0, 0.82, 1, 180, 37, 3);
    noise(0, 0.31, 0.96, 135, 6300, 4);
    noise(0, 1.65, 1, 28, 380, 3);
    noise(0.18, 1.32, 0.36, 95, 1100, 2);
    for (let i = 0; i < 10; i++) noise(Math.random() * 0.62, 0.12, 0.2, 650, 5200, 4);
  }),
  bush: () => synth(0.57, ({ noise }) => {
    noise(0, 0.12, 0.57, 150, 2600);
    for (let i = 0; i < 8; i++) noise(i * 0.041, 0.24, 0.24, 900, 7600);
  }),
  rustle: () => synth(0.37, ({ noise }) => {
    noise(0, 0.29, 0.21, 1100, 5400, 1, 0.074);
    noise(0.12, 0.25, 0.15, 450, 3400, 1, 0.045);
  }),
  splash: () => synth(0.49, ({ tone, noise }) => {
    noise(0, 0.46, 0.46, 340, 6200, 2.6);
    noise(0, 0.22, 0.48, 110, 620);
    for (let j = 0; j < 19; j++) {
      const f = 360 + Math.random() * 1300;
      tone(Math.random() * 0.34, 0.087, 0.14, f, f * 1.75);
    }
  }),
  corrosion: () => ambience("corrosion"),
  step: () => synth(0.23, ({ noise }) => {
    noise(0, 0.14, 0.10, 45, 260, 2.5, 0.019);
    noise(0.016, 0.15, 0.065, 540, 2300, 2, 0.028);
    noise(0.085, 0.14, 0.038, 980, 3500, 1.8, 0.034);
  }),
  coin: () => synth(0.45, ({ tone }) => {
    tone(0, 0.13, 0.25, 1319, 1319);
    tone(0.068, 0.37, 0.23, 1976, 1976);
    tone(0.07, 0.18, 0.09, 3952, 3952);
  }),
  purchase: () => synth(0.5, ({ tone, noise }) => {
    noise(0, 0.072, 0.18, 2200, 5200);
    [523, 659, 784, 1047].forEach((f, i) => tone(0.057 * i, 0.28, 0.25, f, f));
  }),
};

const MUSIC_GAIN = 0.092;
const clampVolume = value => Math.max(0, Math.min(100, Math.round(value)));

const cooldown = { zombieHurt: 0.3, zombieDeath: 0.22, hurt: 0.27, rustle: 0.18 };

export class GameAudio {
  constructor() {
    this.buffers = new Map();
    this.clips = new Map();
    this.previousClip = new Map();
    this.growl = null;
    this.growlDelay = 0;
    this.proximity = 0;
    this.loops = new Map();
    this.last = new Map();
    this.effectsVolume = 75;
    this.musicVolume = 45;
    this.lastMix = [this.effectsVolume, this.musicVolume];
  }

  get muted() {
    return this.effectsVolume === 0 && this.musicVolume === 0;
  }

  setVolumes(effects, music) {
    if (!Number.isFinite(effects) || !Number.isFinite(music)) return;
    this.effectsVolume = clampVolume(effects);
    this.musicVolume = clampVolume(music);
    if (!this.muted) this.lastMix = [this.effectsVolume, this.musicVolume];
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.effectsGain.gain.setTargetAtTime(this.effectsVolume / 100, now, 0.015);
      this.musicGain.gain.setTargetAtTime(MUSIC_GAIN * this.musicVolume / 100, now, 0.015);
    }
  }

  async loadClips(file, layout) {
    try {
      const response = await fetch(new URL("../audio/" + file, import.meta.url));
      if (!response.ok) throw new Error(response.statusText);
      const track = await this.ctx.decodeAudioData(await response.arrayBuffer());
      const samples = track.getChannelData(0);
      let offset = 0;
      for (const [key, [count, seconds]] of Object.entries(layout)) {
        const clips = [];
        for (let i = 0; i < count; i++) {
          const start = Math.round(offset * track.sampleRate);
          offset += seconds;
          const end = Math.round(offset * track.sampleRate);
          const clip = this.ctx.createBuffer(1, end - start, track.sampleRate);
          clip.copyToChannel(samples.subarray(start, end), 0);
          clips.push(clip);
        }
        this.clips.set(key, clips);
      }
    } catch (error) {
      console.warn("Не вдалося завантажити " + file, error);
    }
  }

  updateGrowl(dt, distance, pan) {
    if (!this.ctx || !this.effectsVolume || distance >= 30 || !this.clips.has("growl")) {
      this.stopGrowl();
      return;
    }
    const proximity = distance < 7 ? 3 : distance < 14 ? 2 : 1;
    const level = 0.1 + 1.65 / (1 + (distance / 9) ** 2);
    this.growlDelay -= dt;
    if (proximity > this.proximity) this.growlDelay = 0;
    this.proximity = proximity;
    const time = this.ctx.currentTime;
    if (this.growl && time < this.growl.until) {
      this.growl.gain.gain.setTargetAtTime(level, time, 0.05);
      this.growl.stereo.pan.setTargetAtTime(pan, time, 0.045);
      return;
    }
    if (this.growlDelay > 0) return;
    const sound = this.start("growl", level, false, pan);
    sound.until = time + sound.source.buffer.duration / sound.source.playbackRate.value;
    this.growl = sound;
    this.growlDelay = 1.7 + distance * 0.14 + Math.random() * 0.45;
  }

  stopGrowl() {
    if (this.growl && this.ctx.currentTime < this.growl.until) {
      this.growl.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
      this.growl.source.stop(this.ctx.currentTime + 0.09);
    }
    this.growl = null;
    this.growlDelay = this.proximity = 0;
  }

  unlock() {
    if (!window.AudioContext) return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.46;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -15;
      limiter.ratio.value = 7;
      this.effectsGain = this.ctx.createGain();
      this.effectsGain.gain.value = this.effectsVolume / 100;
      this.master.connect(limiter).connect(this.effectsGain).connect(this.ctx.destination);
      this.loadClips("voices-and-tree.wav", recordings);
      this.loadClips("bee.wav", { bee: [1, 3] });
      this.loadClips("wheels.wav", { wheels: [1, 2] });
      this.loadClips("honey-shot.wav", { weapon10: [1, 1] });
      this.music = new Audio(new URL("../audio/music/sma_her_-_FART_PHONK_.m4a", import.meta.url).href);
      this.music.loop = true;
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = MUSIC_GAIN * this.musicVolume / 100;
      this.ctx.createMediaElementSource(this.music).connect(this.musicGain).connect(this.ctx.destination);
      this.loadClips("fire.wav", { burn: [1, 8] });
      this.loadClips("grass-steps.wav", { step: [6, 0.3] });
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }

  toggle() {
    if (this.muted) this.setVolumes(...this.lastMix);
    else this.setVolumes(0, 0);
    return this.muted;
  }

  start(key, level, loop, pan) {
    const ctx = this.ctx;
    const clips = this.clips.get(key);
    if (clips) {
      const previous = this.previousClip.get(key) ?? -1;
      const choices = previous < 0 ? clips.length : clips.length - 1;
      const index = (previous + 1 + Math.floor(Math.random() * choices)) % clips.length;
      this.previousClip.set(key, index);
      this.buffers.set(key, clips[index]);
    } else if (!this.buffers.has(key)) {
      const samples = recipes[key]();
      const buffer = ctx.createBuffer(1, samples.length, RATE);
      buffer.copyToChannel(samples, 0);
      this.buffers.set(key, buffer);
    }
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = this.buffers.get(key);
    source.loop = loop;
    const vary = key !== "coin" && key !== "purchase" && !loop;
    source.playbackRate.value = vary ? 0.93 + 0.14 * Math.random() : 1;
    if (key === "burn") {
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.setTargetAtTime(level, ctx.currentTime, 0.025);
    } else {
      gain.gain.value = level;
    }
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = Math.max(-1, Math.min(1, pan));
    source.connect(gain).connect(stereo).connect(this.master);
    source.onended = () => { source.disconnect(); gain.disconnect(); stereo.disconnect(); };
    source.start();
    return { source, gain, stereo };
  }

  play(key, level = 1, pan = 0) {
    if (!this.ctx || !this.effectsVolume || level < 0.015) return;
    if (!recipes[key] && !this.clips.has(key)) return;
    const now = this.ctx.currentTime;
    if (now - this.last.get(key) < (cooldown[key] ?? 0.028)) return;
    this.last.set(key, now);
    if (key === "step") level *= 0.86 + Math.random() * 0.14;
    this.start(key, level, false, pan);
  }

  loop(key, level) {
    if (!this.ctx || (!recipes[key] && !this.clips.has(key))) return;
    const active = this.loops.get(key);
    const now = this.ctx.currentTime;
    if (level < 0.015 || !this.effectsVolume) {
      if (!active) return;
      active.gain.gain.setTargetAtTime(0, now, 0.018);
      active.source.stop(now + 0.1);
      this.loops.delete(key);
    } else if (!active) {
      this.loops.set(key, this.start(key, level, true, 0));
    } else {
      active.gain.gain.setTargetAtTime(level, now, 0.035);
    }
  }

  resumeMusic() {
    this.music?.play().catch(error => {
      if (error.name !== "AbortError") console.warn("Не вдалося запустити музику", error);
    });
  }

  stopLoops() {
    this.music?.pause();
    this.stopGrowl();
    for (const key of this.loops.keys()) this.loop(key, 0);
  }
}
