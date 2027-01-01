(() => {
  'use strict';
  const LS = (window.LittleSky = window.LittleSky || {});

  let ctx = null, masterGain = null, compressor = null, noiseBuffer = null;
  let rainBed = null, windBed = null, surfBed = null, snowBed = null;
  let rainGain = null, windGain = null, windFilter = null, surfGain = null, snowGain = null;
  const realLoopGains = { rain_loop: null, wind_loop: null, surf_loop: null };
  let birdTimer = 1.6, snowChimeTimer = 1.8, rainbowTimer = 2.6;
  let lullabyTimer = 0.8, lullabyStep = 0;
  let ambientCooldown = 0;
  const lastTargets = { master: -1, rain: -1, wind: -1, windFreq: -1, surf: -1, snow: -1 };
  let initialized = false;

  const warmNotes = [196.00, 220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25];
  // Gentle Twinkle / music-box lullaby melody (Hz, soft warm octave)
  const lullabyMelody = [
    261.63, 261.63, 392.00, 392.00, 440.00, 440.00, 392.00, 0,
    349.23, 349.23, 329.63, 329.63, 293.66, 293.66, 261.63, 0,
    392.00, 392.00, 349.23, 349.23, 329.63, 329.63, 293.66, 0
  ];

  function stopSynthBed(bed) {
    if (!bed) return;
    try { bed.src.stop(); } catch (_) {}
    try { bed.src.disconnect(); } catch (_) {}
    try { bed.f.disconnect(); } catch (_) {}
    try { bed.g.disconnect(); } catch (_) {}
  }

  function disconnectOnEnd(lastNode, nodes) {
    lastNode.onended = () => {
      for (const n of nodes) {
        try { n.disconnect(); } catch (_) {}
      }
    };
  }

  function attachRealLoop(name, buffer) {
    if (!ctx || !masterGain || realLoopGains[name]) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.loop = true;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(g); g.connect(masterGain); src.start();
      realLoopGains[name] = g;
      if (name === 'rain_loop' && rainBed) { stopSynthBed(rainBed); rainBed = null; rainGain = null; lastTargets.rain = -1; }
      else if (name === 'wind_loop' && windBed) { stopSynthBed(windBed); windBed = null; windGain = null; windFilter = null; lastTargets.wind = -1; lastTargets.windFreq = -1; }
      else if (name === 'surf_loop' && surfBed) { stopSynthBed(surfBed); surfBed = null; surfGain = null; lastTargets.surf = -1; }
    } catch (_) {}
  }

  function init() {
    if (initialized) {
      if (ctx && ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      ctx = new AudioCtx();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10; compressor.knee.value = 16; compressor.ratio.value = 5;
      compressor.connect(ctx.destination);

      masterGain = ctx.createGain();
      masterGain.gain.value = LS.state.muted ? 0 : LS.state.volume * 0.96;
      masterGain.connect(compressor);

      const bufferSize = ctx.sampleRate * 2;
      noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029; b1 = 0.985 * b1 + white * 0.032; b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.12) * 0.65;
      }

      const makeBed = (type, freq, q = 1) => {
        const src = ctx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true;
        const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(f); f.connect(g); g.connect(masterGain); src.start();
        return { src, g, f };
      };
      rainBed = makeBed('bandpass', 1050, 0.75); rainGain = rainBed.g;
      windBed = makeBed('bandpass', 260, 2.2); windGain = windBed.g; windFilter = windBed.f;
      surfBed = makeBed('lowpass', 380, 0.8); surfGain = surfBed.g;
      snowBed = makeBed('lowpass', 520, 1); snowGain = snowBed.g;

      initialized = true;
      LS.Assets.loadAudioAssets(ctx, attachRealLoop);
    } catch (_) {
      stopSynthBed(rainBed); stopSynthBed(windBed); stopSynthBed(surfBed); stopSynthBed(snowBed);
      rainBed = windBed = surfBed = snowBed = null;
      rainGain = windGain = windFilter = surfGain = snowGain = null;
      masterGain = null; compressor = null; noiseBuffer = null;
      if (ctx) {
        try { ctx.close().catch(() => {}); } catch (__) {}
        ctx = null;
      }
      initialized = false;
    }
  }

  function playRealBuffer(name, gainLevel = 0.9, rate = 1.0) {
    const buf = LS.Assets.getAudioBuffer(name);
    if (!buf || !ctx || !masterGain || LS.state.muted) return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf; src.playbackRate.value = rate;
      const g = ctx.createGain(); g.gain.value = gainLevel;
      src.connect(g); g.connect(masterGain);
      src.onended = () => {
        try { src.disconnect(); } catch (_) {}
        try { g.disconnect(); } catch (_) {}
      };
      src.start(ctx.currentTime);
      return true;
    } catch (_) {
      return false;
    }
  }

  function setSuspended(paused) {
    if (!ctx) return;
    if (paused && ctx.state === 'running') ctx.suspend().catch(() => {});
    else if (!paused && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function playLullabyBell(freq, peak = 0.16) {
    if (!initialized || LS.state.muted || !ctx || !masterGain || !freq || peak <= 0) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator(), osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter(), gain = ctx.createGain(), g2 = ctx.createGain();
      osc.type = 'sine'; osc2.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq * 2, t);
      filter.type = 'lowpass'; filter.frequency.value = 1150;
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);
      g2.gain.value = 0.18;
      osc.connect(filter); osc2.connect(g2); g2.connect(filter);
      filter.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(osc, [osc, osc2, g2, filter, gain]);
      osc.start(t); osc2.start(t);
      osc.stop(t + 1.5); osc2.stop(t + 1.5);
    } catch (_) {}
  }

  function playWarmBird(offsetSec = 0) {
    if (!initialized || LS.state.muted || !ctx || !masterGain) return;
    try {
      const t = ctx.currentTime + offsetSec;
      const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      const base = 740 + Math.random() * 240;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(base, t); osc.frequency.exponentialRampToValueAtTime(base * 1.24, t + 0.08); osc.frequency.exponentialRampToValueAtTime(base * 0.96, t + 0.17);
      filter.type = 'lowpass'; filter.frequency.value = 1400;
      gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(0.16, t + 0.025); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(osc, [osc, filter, gain]);
      osc.start(t); osc.stop(t + 0.22);
    } catch (_) {}
  }

  function setTargetIfChanged(param, value, now, tc, key, eps = 0.005) {
    if (!param) return;
    if (Math.abs(value - lastTargets[key]) < eps) return;
    lastTargets[key] = value;
    param.setTargetAtTime(value, now, tc);
  }

  function updateAmbient(dt, mode, weights) {
    if (!initialized || !ctx || !masterGain || ctx.state !== 'running') return;
    const bed = LS.state.bedtimeLevel;
    ambientCooldown -= dt;
    if (ambientCooldown <= 0) {
      ambientCooldown = 0.1;
      const now = ctx.currentTime;
      const calmScale = 1.0 - bed * 0.72; // Soften wind/rain into gentle hush during Bedtime
      setTargetIfChanged(masterGain.gain, LS.state.muted ? 0 : LS.state.volume * 0.96, now, 0.06, 'master');

      const rainAmt = weights.storm * 0.56 * calmScale;
      if (realLoopGains.rain_loop) setTargetIfChanged(realLoopGains.rain_loop.gain, rainAmt * 0.85, now, 0.25, 'rain');
      else if (rainGain) setTargetIfChanged(rainGain.gain, rainAmt, now, 0.25, 'rain');

      const gust = 0.5 + 0.5 * Math.sin(LS.state.time * 1.15);
      const windAmt = weights.wind * (0.34 + gust * 0.36) * calmScale;
      if (realLoopGains.wind_loop) setTargetIfChanged(realLoopGains.wind_loop.gain, windAmt * 0.82, now, 0.22, 'wind');
      else if (windGain && windFilter) {
        setTargetIfChanged(windGain.gain, windAmt, now, 0.22, 'wind');
        setTargetIfChanged(windFilter.frequency, 190 + gust * 220 + weights.wind * 130, now, 0.18, 'windFreq', 2.0);
      }

      const surfAmt = weights.beach * (0.28 + (0.55 + 0.45 * Math.sin(LS.state.time * 0.72)) * 0.34) * (1.0 - bed * 0.35);
      if (realLoopGains.surf_loop) setTargetIfChanged(realLoopGains.surf_loop.gain, surfAmt * 0.9, now, 0.3, 'surf');
      else if (surfGain) setTargetIfChanged(surfGain.gain, surfAmt, now, 0.3, 'surf');

      if (snowGain) setTargetIfChanged(snowGain.gain, weights.snow * 0.22 * calmScale, now, 0.35, 'snow');
    }

    if (!LS.state.muted) {
      // Sleepy Bedtime music-box lullaby!
      if (bed > 0.35) {
        lullabyTimer -= dt;
        if (lullabyTimer <= 0) {
          lullabyTimer = 0.92;
          const note = lullabyMelody[lullabyStep % lullabyMelody.length];
          lullabyStep++;
          if (note > 0) playLullabyBell(note, 0.15 * bed);
        }
      } else {
        if ((mode === 'sunny' || mode === 'beach' || mode === 'playground') && (birdTimer -= dt) <= 0) {
          birdTimer = 2.2 + Math.random() * 2.2; playWarmBird(0);
          if (Math.random() < 0.45) playWarmBird(0.19);
        }
        if (mode === 'snowy' && (snowChimeTimer -= dt) <= 0) {
          snowChimeTimer = 2.1 + Math.random() * 1.8; playChime(4 + Math.floor(Math.random() * 4), 0.18, 0);
        }
        if (mode === 'rainbow' && (rainbowTimer -= dt) <= 0) {
          rainbowTimer = 3.4 + Math.random() * 2.0; playRainbowChord();
        }
      }
    }
  }

  function playChime(index, peak = 0.3, offsetSec = 0) {
    init();
    if (!initialized || LS.state.muted || !ctx || !masterGain) return;
    try {
      const t = ctx.currentTime + offsetSec;
      const len = warmNotes.length;
      const normIdx = Number.isFinite(index) ? ((Math.floor(index) % len) + len) % len : Math.floor(Math.random() * len);
      const freq = warmNotes[normIdx];
      const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass'; filter.frequency.value = 1400;
      gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + 0.015); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.78);
      osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(osc, [osc, filter, gain]);
      osc.start(t); osc.stop(t + 0.82);
    } catch (_) {}
  }

  function playGiggle() {
    init();
    if (playRealBuffer('giggle', 0.75, 0.96 + Math.random() * 0.08)) return;
    if (!initialized || LS.state.muted || !ctx) return;
    [5, 7, 6, 7].forEach((n, i) => playChime(n, 0.24, i * 0.11));
  }

  function playBubblePop(pitchBoost = 1.0) {
    init();
    if (playRealBuffer('bubble_pop', 0.82, (0.88 + Math.random() * 0.28) * pitchBoost)) return;
    if (!initialized || LS.state.muted || !ctx || !masterGain) return;
    try {
      const t = ctx.currentTime, osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(320 * pitchBoost, t); osc.frequency.exponentialRampToValueAtTime(1180 * pitchBoost, t + 0.075);
      gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(0.36, t + 0.008); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
      osc.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(osc, [osc, gain]);
      osc.start(t); osc.stop(t + 0.11);
    } catch (_) {}
  }

  function playPop(pitch = 300, offsetSec = 0) {
    init();
    if (!initialized || LS.state.muted || !ctx || !masterGain) return;
    try {
      const t = ctx.currentTime + offsetSec, osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.setValueAtTime(pitch, t); osc.frequency.exponentialRampToValueAtTime(pitch * 1.55, t + 0.09);
      filter.type = 'lowpass'; filter.frequency.value = 1200;
      gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(0.28, t + 0.01); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(filter); filter.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(osc, [osc, filter, gain]);
      osc.start(t); osc.stop(t + 0.18);
    } catch (_) {}
  }

  function playBark() {
    init();
    if (playRealBuffer('bark', 1.0, 0.96 + Math.random() * 0.08)) return;
    if (!initialized || LS.state.muted || !ctx || !masterGain) return;
    try {
      [0, 0.24].forEach((offset, i) => {
        const t = ctx.currentTime + offset, osc = ctx.createOscillator(), osc2 = ctx.createOscillator();
        const bp = ctx.createBiquadFilter(), gain = ctx.createGain(), base = i === 0 ? 155 : 172;
        osc.type = 'sawtooth'; osc2.type = 'triangle';
        osc.frequency.setValueAtTime(base, t); osc.frequency.exponentialRampToValueAtTime(base * 1.75, t + 0.055); osc.frequency.exponentialRampToValueAtTime(base * 0.68, t + 0.17);
        osc2.frequency.setValueAtTime(base * 2, t); osc2.frequency.exponentialRampToValueAtTime(base * 3.1, t + 0.055); osc2.frequency.exponentialRampToValueAtTime(base * 1.25, t + 0.17);
        bp.type = 'bandpass'; bp.frequency.setValueAtTime(520, t); bp.Q.value = 1.6;
        gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(0.55, t + 0.018); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
        osc.connect(bp); osc2.connect(bp); bp.connect(gain); gain.connect(masterGain);
        disconnectOnEnd(osc, [osc, osc2, bp, gain]);
        osc.start(t); osc2.start(t); osc.stop(t + 0.21); osc2.stop(t + 0.21);
      });
    } catch (_) {}
  }

  function playMeow() {
    init();
    if (playRealBuffer('meow', 0.95, 0.96 + Math.random() * 0.08)) return;
    if (!initialized || LS.state.muted || !ctx || !masterGain) return;
    try {
      const t = ctx.currentTime, osc = ctx.createOscillator(), osc2 = ctx.createOscillator(), bp = ctx.createBiquadFilter(), gain = ctx.createGain();
      osc.type = 'sawtooth'; osc2.type = 'triangle';
      osc.frequency.setValueAtTime(430, t); osc.frequency.exponentialRampToValueAtTime(690, t + 0.16); osc.frequency.exponentialRampToValueAtTime(340, t + 0.56);
      osc2.frequency.setValueAtTime(860, t); osc2.frequency.exponentialRampToValueAtTime(1380, t + 0.16); osc2.frequency.exponentialRampToValueAtTime(680, t + 0.56);
      bp.type = 'bandpass'; bp.frequency.setValueAtTime(1150, t); bp.frequency.exponentialRampToValueAtTime(620, t + 0.55); bp.Q.value = 2.2;
      gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(0.42, t + 0.08); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.60);
      osc.connect(bp); osc2.connect(bp); bp.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(osc, [osc, osc2, bp, gain]);
      osc.start(t); osc2.start(t); osc.stop(t + 0.62); osc2.stop(t + 0.62);
    } catch (_) {}
  }

  function playMunch() {
    init();
    if (playRealBuffer('munch', 0.9, 0.94 + Math.random() * 0.12)) return;
    if (!initialized || LS.state.muted || !ctx || !masterGain || !noiseBuffer) return;
    try {
      [0, 0.19, 0.38].forEach((off) => {
        const t = ctx.currentTime + off, src = ctx.createBufferSource(); src.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter(), g = ctx.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 950; bp.Q.value = 1.4;
        g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
        src.connect(bp); bp.connect(g); g.connect(masterGain);
        disconnectOnEnd(src, [src, bp, g]);
        src.start(t); src.stop(t + 0.12);
      });
    } catch (_) {}
  }

  function playPurr() {
    init();
    if (playRealBuffer('purr', 0.85, 0.96 + Math.random() * 0.08)) return;
    if (!initialized || LS.state.muted || !ctx || !masterGain) return;
    try {
      const t = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.setValueAtTime(52, t);
      g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.24, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      osc.connect(g); g.connect(masterGain);
      disconnectOnEnd(osc, [osc, g]);
      osc.start(t); osc.stop(t + 0.95);
    } catch (_) {}
  }

  // Animal Discovery Sound Bank (WAV + gentle warm synth fallbacks)
  function playAnimalSound(soundType) {
    init();
    if (!initialized || LS.state.muted || !ctx || !masterGain) return;
    try {
      if (soundType === 'seagull') {
        if (playRealBuffer('seagull', 0.85, 0.95 + Math.random() * 0.1)) return;
        [0, 0.32].forEach((off) => {
          const t = ctx.currentTime + off, o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.setValueAtTime(1120, t); o.frequency.exponentialRampToValueAtTime(680, t + 0.26);
          g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.24, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
          o.connect(g); g.connect(masterGain);
          disconnectOnEnd(o, [o, g]);
          o.start(t); o.stop(t + 0.3);
        });
      } else if (soundType === 'ribbit') {
        if (playRealBuffer('ribbit', 0.92, 0.94 + Math.random() * 0.12)) return;
        [0, 0.2].forEach((off, i) => {
          const t = ctx.currentTime + off, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(i === 0 ? 185 : 220, t); o.frequency.exponentialRampToValueAtTime(i === 0 ? 340 : 420, t + 0.16);
          f.type = 'bandpass'; f.frequency.value = 540; f.Q.value = 2.0;
          g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
          o.connect(f); f.connect(g); g.connect(masterGain);
          disconnectOnEnd(o, [o, f, g]);
          o.start(t); o.stop(t + 0.2);
        });
      } else if (soundType === 'owl') {
        if (playRealBuffer('owl', 0.9, 0.95 + Math.random() * 0.1)) return;
        [[0, 365, 0.22], [0.36, 380, 0.42]].forEach(([off, freq, dur]) => {
          const t = ctx.currentTime + off, o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.86, t + dur);
          g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.28, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          o.connect(g); g.connect(masterGain);
          disconnectOnEnd(o, [o, g]);
          o.start(t); o.stop(t + dur + 0.03);
        });
      } else if (soundType === 'quack') {
        if (playRealBuffer('quack', 0.9, 0.95 + Math.random() * 0.1)) return;
        [0, 0.22].forEach((off) => {
          const t = ctx.currentTime + off, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(310, t); o.frequency.exponentialRampToValueAtTime(220, t + 0.15);
          f.type = 'bandpass'; f.frequency.value = 920; f.Q.value = 2.4;
          g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
          o.connect(f); f.connect(g); g.connect(masterGain);
          disconnectOnEnd(o, [o, f, g]);
          o.start(t); o.stop(t + 0.19);
        });
      } else if (soundType === 'penguin') {
        if (playRealBuffer('penguin', 0.88, 0.95 + Math.random() * 0.1)) return;
        playWarmBird(0); playWarmBird(0.16);
      } else if (soundType === 'buzz') {
        const t = ctx.currentTime, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(145, t); o.frequency.linearRampToValueAtTime(165, t + 0.24); o.frequency.linearRampToValueAtTime(140, t + 0.45);
        f.type = 'lowpass'; f.frequency.value = 520;
        g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
        o.connect(f); f.connect(g); g.connect(masterGain);
        disconnectOnEnd(o, [o, f, g]);
        o.start(t); o.stop(t + 0.5);
      } else if (soundType === 'crab') {
        [0, 0.13].forEach((off, i) => playPop(i === 0 ? 520 : 620, off));
      } else if (soundType === 'cricket') {
        // Warm wooden mid-frequency double chirp (never shrill)
        [0, 0.11, 0.22].forEach((off) => playChime(6, 0.16, off));
      } else if (soundType === 'squeak') {
        playPop(460); playChime(7, 0.2, 0.09);
      } else if (soundType === 'chime') {
        playRainbowChord();
      } else {
        playWarmBird(0); playWarmBird(0.18);
      }
    } catch (_) {}
  }

  function playThud() {
    init();
    if (!initialized || LS.state.muted || !ctx || !masterGain) return;
    try {
      const t = ctx.currentTime, osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.setValueAtTime(160, t); osc.frequency.exponentialRampToValueAtTime(65, t + 0.16);
      gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(0.32, t + 0.015); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(osc, [osc, gain]);
      osc.start(t); osc.stop(t + 0.2);
    } catch (_) {}
  }

  function playThunder(soft = false) {
    init();
    if (playRealBuffer('thunder', soft ? 0.85 : 1.15, 0.94 + Math.random() * 0.12)) return;
    if (!initialized || LS.state.muted || !ctx || !masterGain || !noiseBuffer) return;
    try {
      const t = ctx.currentTime, mult = soft ? 0.82 : 1.25;
      const sub = ctx.createOscillator(), subGain = ctx.createGain();
      sub.type = 'sine'; sub.frequency.setValueAtTime(98, t); sub.frequency.exponentialRampToValueAtTime(30, t + 0.78);
      subGain.gain.setValueAtTime(0.001, t); subGain.gain.linearRampToValueAtTime(Math.min(1.0, 0.88 * mult), t + 0.04); subGain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
      sub.connect(subGain); subGain.connect(masterGain);
      disconnectOnEnd(sub, [sub, subGain]);
      sub.start(t); sub.stop(t + 1.2);
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.setValueAtTime(soft ? 380 : 620, t); filter.frequency.exponentialRampToValueAtTime(68, t + 2.8);
      const gain = ctx.createGain(); gain.gain.setValueAtTime(0.001, t); gain.gain.linearRampToValueAtTime(Math.min(1.0, 0.96 * mult), t + 0.06); gain.gain.exponentialRampToValueAtTime(0.45 * mult, t + 0.65); gain.gain.exponentialRampToValueAtTime(0.18 * mult, t + 1.5); gain.gain.exponentialRampToValueAtTime(0.0001, t + 3.0);
      src.connect(filter); filter.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(src, [src, filter, gain]);
      src.start(t); src.stop(t + 3.1);
    } catch (_) {}
  }

  function playFireworkLaunch() {
    init();
    if (playRealBuffer('firework_launch', 0.72, 0.92 + Math.random() * 0.16)) return;
    if (!initialized || LS.state.muted || !ctx || !masterGain || !noiseBuffer) return;
    try {
      const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.setValueAtTime(340, t); filter.frequency.exponentialRampToValueAtTime(820, t + 0.45); filter.Q.value = 1.4;
      const gain = ctx.createGain(); gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(0.28, t + 0.07); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      src.connect(filter); filter.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(src, [src, filter, gain]);
      src.start(t); src.stop(t + 0.54);
    } catch (_) {}
  }

  function playFireworkBurst(scale = 1) {
    init();
    if (playRealBuffer('firework_boom', Math.min(1.0, 0.85 * scale), 0.9 + Math.random() * 0.2)) return;
    if (!initialized || LS.state.muted || !ctx || !masterGain || !noiseBuffer) return;
    try {
      const t = ctx.currentTime, boom = ctx.createOscillator(), boomGain = ctx.createGain();
      boom.type = 'sine'; boom.frequency.setValueAtTime(135, t); boom.frequency.exponentialRampToValueAtTime(36, t + 0.42);
      boomGain.gain.setValueAtTime(0.001, t); boomGain.gain.exponentialRampToValueAtTime(Math.min(0.9, 0.72 * scale), t + 0.015); boomGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
      boom.connect(boomGain); boomGain.connect(masterGain);
      disconnectOnEnd(boom, [boom, boomGain]);
      boom.start(t); boom.stop(t + 0.5);
      const src = ctx.createBufferSource(); src.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.setValueAtTime(520 + Math.random() * 260, t); filter.Q.value = 0.75;
      const gain = ctx.createGain(); gain.gain.setValueAtTime(0.001, t); gain.gain.exponentialRampToValueAtTime(Math.min(0.8, 0.62 * scale), t + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      src.connect(filter); filter.connect(gain); gain.connect(masterGain);
      disconnectOnEnd(src, [src, filter, gain]);
      src.start(t); src.stop(t + 0.76);
    } catch (_) {}
  }

  function playRainbowChord() {
    init();
    if (!initialized || LS.state.muted || !ctx) return;
    [0, 2, 4, 5, 7].forEach((n, i) => playChime(n, 0.22, i * 0.095));
  }

  LS.Sound = {
    init, setSuspended, updateAmbient, playChime, playGiggle, playBubblePop, playPop,
    playBark, playMeow, playMunch, playPurr, playAnimalSound,
    playThud, playThunder, playFireworkLaunch, playFireworkBurst, playRainbowChord
  };
})();
