// Cozy adaptive Web Audio soundscape & studio acoustic BGM loader
// - Streams & seamlessly loops ./assets/bgm-cozy.m4a (100 BPM Soft Ukulele Breeze, gentle marimba & flute)
// - Layers adaptive nature breeze, proximity-aware babbling stream water, distant forest birdsong & crisp SFX
// - 3 independent volume buses: music, ambience, sfx
export function createAudioSystem() {
  let ctx = null;
  let muted = false;
  let initialized = false;

  // Mixing buses
  let masterGain = null;
  let musicGain = null;
  let ambienceGain = null;
  let sfxGain = null;
  let windGain = null;
  let waterGain = null;
  let musicTrackGain = null;

  // BGM buffer loading state
  let bgmRequested = false;
  let bgmPlaying = false;
  const BGM_URL = './assets/bgm-cozy.m4a?v=2';
  const BGM_LOOP_DURATION = (16 * 4 * 60) / 100; // Exact 16 bars at 100 BPM = 38.400s

  // Independent user-configurable volume levels (0..1)
  const volumes = {
    music: 0.72,
    ambience: 0.78,
    sfx: 0.82,
  };

  let chirpTimer = 5.0;

  // Create a smooth 4-second looping pink-ish noise buffer for gentle nature breeze & stream water
  function createPinkNoiseBuffer(c) {
    const length = c.sampleRate * 4;
    const buf = c.createBuffer(1, length, c.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
    const fadeSamples = Math.floor(c.sampleRate * 0.25);
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      data[length - fadeSamples + i] = data[length - fadeSamples + i] * (1 - t) + data[i] * t;
    }
    return buf;
  }

  async function startBgmTrack(c) {
    if (bgmRequested || bgmPlaying) return;
    bgmRequested = true;
    try {
      const res = await fetch(BGM_URL);
      if (!res.ok) throw new Error(`BGM HTTP ${res.status}`);
      const arr = await res.arrayBuffer();
      const decoded = await c.decodeAudioData(arr);

      const src = c.createBufferSource();
      src.buffer = decoded;
      src.loop = true;

      // Trim tiny AAC encoder priming padding (~48ms) for seamless sample-accurate bar looping
      const excess = Math.max(0, decoded.duration - BGM_LOOP_DURATION);
      const loopStart = excess > 0.02 ? Math.min(0.048, excess * 0.5) : 0;
      const loopEnd = Math.min(decoded.duration, loopStart + BGM_LOOP_DURATION);
      if (loopEnd - loopStart > 10) {
        src.loopStart = loopStart;
        src.loopEnd = loopEnd;
      }

      musicTrackGain = c.createGain();
      const now = c.currentTime;
      musicTrackGain.gain.setValueAtTime(0.0001, now);
      musicTrackGain.gain.linearRampToValueAtTime(0.78, now + 1.4);

      src.connect(musicTrackGain);
      musicTrackGain.connect(musicGain);
      src.start(0, loopStart);
      bgmPlaying = true;
    } catch (err) {
      bgmRequested = false;
      console.warn('BGM load deferred:', err);
    }
  }

  function setupSoundscape(c) {
    if (initialized) return;
    initialized = true;

    masterGain = c.createGain();
    masterGain.gain.setValueAtTime(muted ? 0.0001 : 0.92, c.currentTime);

    const masterTone = c.createBiquadFilter();
    masterTone.type = 'lowpass';
    masterTone.frequency.value = 11000;
    masterGain.connect(masterTone);
    masterTone.connect(c.destination);

    // Independent mixer buses
    sfxGain = c.createGain();
    sfxGain.gain.value = volumes.sfx;
    sfxGain.connect(masterGain);

    musicGain = c.createGain();
    musicGain.gain.value = volumes.music * 0.82;
    musicGain.connect(masterGain);

    ambienceGain = c.createGain();
    ambienceGain.gain.value = volumes.ambience;
    ambienceGain.connect(masterGain);

    const pinkBuf = createPinkNoiseBuffer(c);

    // 1. Gentle Forest Breeze Bed
    const windSrc = c.createBufferSource();
    windSrc.buffer = pinkBuf;
    windSrc.loop = true;

    const windFilter = c.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.65;

    const windLfo = c.createOscillator();
    windLfo.frequency.value = 0.11;
    const windLfoGain = c.createGain();
    windLfoGain.gain.value = 115;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    windGain = c.createGain();
    windGain.gain.setValueAtTime(0.0001, c.currentTime);
    windGain.gain.linearRampToValueAtTime(0.085, c.currentTime + 2.0);

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ambienceGain);
    windSrc.start();

    // 2. Proximity-Aware Babbling Brook / Stream Water Bed
    const waterSrc = c.createBufferSource();
    waterSrc.buffer = pinkBuf;
    waterSrc.loop = true;

    const brookBand1 = c.createBiquadFilter();
    brookBand1.type = 'bandpass';
    brookBand1.frequency.value = 820;
    brookBand1.Q.value = 2.4;

    const brookBand2 = c.createBiquadFilter();
    brookBand2.type = 'bandpass';
    brookBand2.frequency.value = 1480;
    brookBand2.Q.value = 3.2;

    const waterLfo1 = c.createOscillator();
    waterLfo1.frequency.value = 0.43;
    const waterLfo1Gain = c.createGain();
    waterLfo1Gain.gain.value = 210;
    waterLfo1.connect(waterLfo1Gain);
    waterLfo1Gain.connect(brookBand1.frequency);
    waterLfo1.start();

    const waterLfo2 = c.createOscillator();
    waterLfo2.frequency.value = 0.71;
    const waterLfo2Gain = c.createGain();
    waterLfo2Gain.gain.value = 290;
    waterLfo2.connect(waterLfo2Gain);
    waterLfo2Gain.connect(brookBand2.frequency);
    waterLfo2.start();

    waterGain = c.createGain();
    waterGain.gain.setValueAtTime(0.0001, c.currentTime);
    waterGain.gain.linearRampToValueAtTime(0.036, c.currentTime + 2.2);

    waterSrc.connect(brookBand1);
    waterSrc.connect(brookBand2);
    brookBand1.connect(waterGain);
    brookBand2.connect(waterGain);
    waterGain.connect(ambienceGain);
    waterSrc.start();

    // 3. Load & start the sunny 104 BPM acoustic BGM track!
    startBgmTrack(c);
  }

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      setupSoundscape(ctx);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (initialized && !bgmRequested && !bgmPlaying) {
      startBgmTrack(ctx);
    }
    return ctx;
  }

  function playTone(freq, {
    type = 'sine',
    duration = 0.14,
    gain = 0.12,
    slideTo = null,
    delay = 0,
    bus = 'sfx',
  } = {}) {
    if (muted) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(bus === 'music' ? musicGain : (bus === 'ambience' ? ambienceGain : sfxGain));
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  return {
    unlock() {
      ensureContext();
    },

    isMuted() {
      return muted;
    },

    getVolumes() {
      return { ...volumes };
    },

    setVolumes(partial) {
      if (typeof partial.music === 'number') volumes.music = Math.max(0, Math.min(1, partial.music));
      if (typeof partial.ambience === 'number') volumes.ambience = Math.max(0, Math.min(1, partial.ambience));
      if (typeof partial.sfx === 'number') volumes.sfx = Math.max(0, Math.min(1, partial.sfx));
      if (ctx) {
        const now = ctx.currentTime;
        if (musicGain) musicGain.gain.setTargetAtTime(volumes.music * 0.82, now, 0.06);
        if (ambienceGain) ambienceGain.gain.setTargetAtTime(volumes.ambience, now, 0.06);
        if (sfxGain) sfxGain.gain.setTargetAtTime(volumes.sfx, now, 0.06);
      }
    },

    toggleMute() {
      muted = !muted;
      if (ctx && masterGain) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.92, now, 0.08);
      }
      return muted;
    },

    playStep(sneak = false) {
      const base = sneak ? 185 : 145 + Math.random() * 30;
      playTone(base, {
        type: 'triangle',
        duration: sneak ? 0.045 : 0.06,
        gain: sneak ? 0.024 : 0.042,
        slideTo: base * 0.65,
      });
    },

    playNetSwing() {
      if (muted) return;
      const c = ensureContext();
      if (!c) return;
      const dur = 0.19;
      const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
      }
      const src = c.createBufferSource();
      src.buffer = buf;

      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, c.currentTime);
      filter.frequency.exponentialRampToValueAtTime(1600, c.currentTime + dur * 0.6);
      filter.frequency.exponentialRampToValueAtTime(420, c.currentTime + dur);
      filter.Q.value = 1.6;

      const g = c.createGain();
      g.gain.setValueAtTime(0.14, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);

      src.connect(filter);
      filter.connect(g);
      g.connect(sfxGain);
      src.start();
    },

    playCatch(isNewSpecies = false) {
      if (isNewSpecies) {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        notes.forEach((n, idx) => {
          playTone(n, {
            type: 'triangle',
            duration: idx === notes.length - 1 ? 0.42 : 0.16,
            gain: 0.11,
            delay: idx * 0.075,
          });
        });
      } else {
        playTone(587.33, { type: 'triangle', duration: 0.15, gain: 0.095, delay: 0 });
        playTone(880.0, { type: 'triangle', duration: 0.24, gain: 0.105, delay: 0.08 });
      }
    },

    playStartled() {
      playTone(680, { type: 'sine', duration: 0.09, gain: 0.06, slideTo: 980, delay: 0 });
      playTone(920, { type: 'sine', duration: 0.12, gain: 0.055, slideTo: 1280, delay: 0.07 });
    },

    playVictory() {
      const melody = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
      melody.forEach((n, i) => {
        playTone(n, {
          type: 'triangle',
          duration: i === melody.length - 1 ? 0.6 : 0.18,
          gain: 0.12,
          delay: i * 0.11,
        });
      });
    },

    playUiClick() {
      playTone(540, { type: 'sine', duration: 0.06, gain: 0.05, slideTo: 640 });
    },

    playIntroZoom() {
      const notes = [349.23, 440.0, 523.25, 659.25];
      notes.forEach((n, idx) => {
        playTone(n, {
          type: 'triangle',
          duration: 0.55,
          gain: 0.075,
          delay: idx * 0.14,
          bus: 'sfx',
        });
      });
    },

    // Adaptive ambient nature breeze, proximity stream water & distant birdsong
    updateAmbience(dt, biome) {
      if (muted || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;

      const biomeId = typeof biome === 'string' ? biome : (biome?.id || 'town');
      const waterProximity = typeof biome === 'object' && biome
        ? Math.max(biome.waterW || 0, Math.max(0, 1 - (biome.angles?.aStream ?? 1) * 4.2), Math.max(0, 1 - (biome.angles?.aPond ?? 1) * 3.0))
        : 0;

      if (waterGain) {
        const targetWater = 0.028 + waterProximity * 0.14;
        waterGain.gain.setTargetAtTime(targetWater, now, 0.45);
      }

      if (windGain) {
        const isWindy = biomeId === 'forest' || biomeId === 'glade' || biomeId === 'hill' || biomeId === 'lookout';
        const targetWind = isWindy ? 0.12 : 0.075;
        windGain.gain.setTargetAtTime(targetWind, now, 0.6);
      }

      chirpTimer -= dt;
      if (chirpTimer <= 0) {
        const inNature = biomeId === 'forest' || biomeId === 'glade' || biomeId === 'park' || biomeId === 'lookout';
        chirpTimer = inNature ? (5.0 + Math.random() * 6.0) : (9 + Math.random() * 9);
        const f = 1320 + Math.random() * 560;
        playTone(f, { type: 'sine', duration: 0.09, gain: 0.02, slideTo: f * 1.22, delay: 0, bus: 'ambience' });
        playTone(f * 1.15, { type: 'sine', duration: 0.11, gain: 0.017, slideTo: f * 0.96, delay: 0.13, bus: 'ambience' });
        if (Math.random() > 0.55) {
          playTone(f * 1.28, { type: 'sine', duration: 0.09, gain: 0.014, slideTo: f * 1.1, delay: 0.29, bus: 'ambience' });
        }
      }
    },
  };
}
