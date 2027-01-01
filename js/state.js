(() => {
  'use strict';
  const LS = (window.LittleSky = window.LittleSky || {});

  function createActor(id, name, nx, ny, speed) {
    const x = window.innerWidth * nx;
    const y = window.innerHeight * ny;
    return {
      id, name, x, y,
      renderX: x, renderY: y,
      targetX: null, targetY: null,
      dragged: false, facing: 1,
      speed, walkPhase: Math.random() * 6,
      cheer: 0, jump: 0, wave: 0, shiver: 0,
      playMode: null, playTimer: 0, playDuration: 4.5,
      playAnchorX: 0, playAnchorY: 0,
      treatType: null,
      treatTarget: null,
      emotion: 'happy', labelTimer: 3.0,
      socialTimer: 1.5 + Math.random() * 3.0,
      partnerId: null,
      sleepZTimer: 1.0 + Math.random() * 2.0
    };
  }

  LS.state = {
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, LS.CONFIG.MAX_DPR),
    time: 0,
    weather: 'sunny',
    weights: { sun: 1, beach: 0, playground: 0, wind: 0.08, snow: 0, rainbow: 0, storm: 0, fireworks: 0 },
    snowDepth: 0,
    // Draggable Sun & Moon
    sunNx: 0.2, sunNy: 0.17, sunDragged: false, sunSpinSpeed: 0.28, sunHappy: 0, sunBounce: 0,
    moonNx: 0.78, moonNy: 0.18, moonDragged: false, moonHappy: 0, moonBounce: 0,
    // Bedtime Lullaby Mode (manual toggle OR dragging the Moon low!)
    bedtimeManual: false,
    bedtimeLevel: 0,
    fireflies: [],
    sleepZs: [],
    rainbowBandGlow: [0, 0, 0, 0, 0, 0],
    rainbowPulse: 0,
    swingAngle: 0,
    swingPhase: 0,
    dadPushBoost: 0,
    playgroundToys: {
      ball:  { nx: 0.36, yOff: 92, vx: 0, bounce: 0, rot: 0 },
      duck:  { nx: 0.65, yOff: 84, rock: 0, rockVel: 0 },
      wagon: { nx: 0.14, yOff: 98, shake: 0 }
    },
    // Persistent draggable Pet Toys (Dog Bone & Yarn Ball)
    petToys: [
      { id: 'boneToy', type: 'dogBone',  nx: 0.63, yOff: 108, x: 0, y: 0, dragged: false, vx: 0, bounce: 0 },
      { id: 'yarnToy', type: 'yarnBall', nx: 0.84, yOff: 108, x: 0, y: 0, dragged: false, vx: 0, rot: 0 }
    ],
    // Biome Discovery Critters (2 tap-to-sound animals per mode)
    critters: [],
    actors: [
      createActor('dad',      'Dad',             0.12, 0.71, 66),
      createActor('mum',      'Mum',             0.21, 0.72, 66),
      createActor('victoria', 'Victoria',        0.30, 0.75, 98),
      createActor('henry',    'Henry',           0.38, 0.78, 46),
      createActor('izzy',     'Izzy',            0.47, 0.72, 84),
      createActor('eliza',    'Eliza',           0.55, 0.76, 96),
      createActor('zac',      'Zac',             0.64, 0.71, 68),
      createActor('corina',   'Corina & Jeremy', 0.73, 0.73, 62),
      createActor('daisy',    'Daisy',           0.82, 0.77, 118),
      createActor('tino',     'Tino',            0.90, 0.76, 88)
    ],
    hearts: [],
    bubbles: [],
    bubbleTimer: 1.4,
    tiltX: 0, tiltY: 0,
    pointerParallaxX: 0,
    parallaxX: 0, parallaxY: 0,
    muted: false, volume: 0.9, motionScale: 1.0,
    reducedMotion: typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
    autoDemo: false, demoTimer: 0,
    wakeLockEnabled: true,
    dockLocked: false,
    stormTimer: 2.2, flashAlpha: 0, lightningBolts: [],
    fireworkTimer: 0.45, fireworkGlow: 0, fireworkGlowColor: '#FFD43B', fireworkGlowX: 0.5, fireworkGlowY: 0.3,
    rockets: [], fireworkSparks: [], fireworkSmoke: [], pendingSubBursts: [],
    clouds: [], skyObjects: [], seaObjects: [],
    raindrops: [], snowflakes: [], ripples: [], windRibbons: [], leaves: [],
    flowers: [], sparkles: [], spawned: [], pops: [],
    pointers: new Map()
  };

  LS.getActor = (id) => LS.state.actors.find((a) => a.id === id);

  LS.getTargetWeights = (mode) => {
    switch (mode) {
      case 'sunny':      return { sun: 1,    beach: 0, playground: 0, wind: 0.08, snow: 0, rainbow: 0,    storm: 0, fireworks: 0 };
      case 'beach':      return { sun: 0.92, beach: 1, playground: 0, wind: 0.22, snow: 0, rainbow: 0.12, storm: 0, fireworks: 0 };
      case 'playground': return { sun: 0.85, beach: 0, playground: 1, wind: 0.14, snow: 0, rainbow: 0.18, storm: 0, fireworks: 0 };
      case 'stormy':     return { sun: 0.02, beach: 0, playground: 0, wind: 0.55, snow: 0, rainbow: 0,    storm: 1, fireworks: 0 };
      case 'windy':      return { sun: 0.62, beach: 0, playground: 0, wind: 1,    snow: 0, rainbow: 0,    storm: 0, fireworks: 0 };
      case 'snowy':      return { sun: 0.14, beach: 0, playground: 0, wind: 0.25, snow: 1, rainbow: 0,    storm: 0, fireworks: 0 };
      case 'rainbow':    return { sun: 0.88, beach: 0, playground: 0, wind: 0.12, snow: 0, rainbow: 1,    storm: 0, fireworks: 0 };
      case 'fireworks':  return { sun: 0.02, beach: 0, playground: 0, wind: 0.1,  snow: 0, rainbow: 0,    storm: 0, fireworks: 1 };
      default:           return { sun: 1,    beach: 0, playground: 0, wind: 0.08, snow: 0, rainbow: 0,    storm: 0, fireworks: 0 };
    }
  };

  LS.getLayoutMetrics = () => {
    const s = LS.state;
    const isTall = s.height > s.width * 1.15;
    const horizonY = s.height * (isTall ? 0.45 : 0.48);
    const waterH = s.height * (isTall ? 0.13 : 0.14);
    const grassTop = horizonY + waterH * 0.78;
    const worldScale = LS.utils.clamp(Math.min(s.width, s.height) / 560, 0.72, 1.32);
    const safeBottomY = Math.max(grassTop + 28, s.height - 86);
    return { horizonY, waterH, grassTop, worldScale, safeBottomY };
  };

  LS.getLightingState = () => {
    const s = LS.state;
    const { horizonY } = LS.getLayoutMetrics();
    const minY = 52, maxY = Math.max(minY + 40, horizonY - 26);
    const sunY = LS.utils.clamp(s.sunNy * s.height, minY, maxY);
    const elev = LS.utils.clamp(1 - (sunY - minY) / (maxY - minY), 0, 1);
    const sunActive = LS.utils.clamp(s.weights.sun * (1 - s.bedtimeLevel), 0, 1);
    const dusk = Math.pow(1 - elev, 1.45) * sunActive;
    const sunDir = (0.5 - s.sunNx) * 2;
    const shadowDx = sunDir * (8 + dusk * 22) * sunActive;
    const shadowScaleX = 1 + dusk * 0.75 * sunActive;
    const moonVisibility = LS.utils.clamp(
      Math.max(s.bedtimeLevel, s.weights.fireworks, s.weights.storm * 0.72, dusk > 0.55 ? (dusk - 0.55) * 1.85 : 0),
      0, 1
    );
    return { elev, dusk, sunActive, shadowDx, shadowScaleX, moonVisibility, bedtime: s.bedtimeLevel };
  };

  LS.getPlaygroundAnchors = (grassTop, worldScale) => {
    const S = worldScale * 1.25;
    const w = LS.state.width;
    const swing = {
      x: w * 0.20, y: grassTop + 34 * worldScale, r: 82 * worldScale,
      pivotX: w * 0.20 + 8 * S, pivotY: grassTop + 34 * worldScale - 76 * S,
      chainLen: 56 * S, S
    };
    const slide = { x: w * 0.52, y: grassTop + 42 * worldScale, r: 88 * worldScale, S };
    const gym   = { x: w * 0.80, y: grassTop + 36 * worldScale, r: 84 * worldScale, S };
    return { swing, slide, gym };
  };

  LS.getSunPos = (horizonY) => {
    const s = LS.state;
    const minY = 52, maxY = Math.max(minY + 40, horizonY - 24);
    const sunVis = s.weights.sun * (1 - s.bedtimeLevel);
    const x = s.sunNx * s.width;
    const targetY = LS.utils.clamp(s.sunNy * s.height, minY, maxY);
    const y = LS.utils.lerp(horizonY + 80, targetY, sunVis);
    const r = Math.min(s.width, s.height) * 0.072;
    return { x, y, r, visibility: sunVis };
  };

  LS.getMoonPos = (horizonY) => {
    const s = LS.state;
    const minY = 52, maxY = Math.max(minY + 40, horizonY - 24);
    const { moonVisibility } = LS.getLightingState();
    const x = s.moonNx * s.width;
    const targetY = LS.utils.clamp(s.moonNy * s.height, minY, maxY);
    const y = LS.utils.lerp(horizonY + 80, targetY, moonVisibility);
    const r = Math.min(s.width, s.height) * 0.068;
    return { x, y, r, visibility: moonVisibility };
  };

  LS.getRainbowGeom = (horizonY) => {
    const baseR = Math.max(0, Math.min(LS.state.width * 0.44, horizonY * 0.9));
    const maxBandW = baseR / (LS.CONFIG.RAINBOW_COLORS.length + 0.5);
    const bandW = Math.min(Math.max(10, baseR * 0.075), maxBandW);
    return { cx: LS.state.width * 0.5, cy: horizonY + 12, baseR, bandW };
  };

  LS.hitRainbowBand = (x, y) => {
    if (LS.state.weights.rainbow < 0.25 || LS.state.bedtimeLevel > 0.6) return -1;
    const { horizonY } = LS.getLayoutMetrics();
    const { cx, cy, baseR, bandW } = LS.getRainbowGeom(horizonY);
    if (y > cy) return -1;
    const dist = Math.hypot(x - cx, y - cy);
    for (let i = 0; i < LS.CONFIG.RAINBOW_COLORS.length; i++) {
      if (Math.abs(dist - (baseR - i * bandW)) <= bandW * 0.6) return i;
    }
    return -1;
  };

  LS.resetPetToys = () => {
    const s = LS.state;
    const { grassTop, worldScale, safeBottomY } = LS.getLayoutMetrics();
    const minY = Math.min(safeBottomY, grassTop + 36);
    const maxY = Math.max(minY, safeBottomY);
    s.petToys[0].x = s.width * 0.62;
    s.petToys[0].y = LS.utils.clamp(grassTop + 104 * worldScale, minY, maxY);
    s.petToys[0].dragged = false; s.petToys[0].vx = 0;
    s.petToys[1].x = s.width * 0.84;
    s.petToys[1].y = LS.utils.clamp(grassTop + 104 * worldScale, minY, maxY);
    s.petToys[1].dragged = false; s.petToys[1].vx = 0;
  };

  LS.seedWorld = () => {
    const s = LS.state;
    s.clouds = [];
    for (let i = 0; i < 6; i++) {
      s.clouds.push({
        x: (i / 6) * s.width + 60, y: 66 + (i % 3) * 42,
        scale: 0.78 + Math.random() * 0.42, speed: 12 + Math.random() * 14,
        puffs: [
          { dx: -40, dy: 9, r: 29 }, { dx: -15, dy: -11, r: 36 },
          { dx: 19, dy: -7, r: 32 }, { dx: 44, dy: 10, r: 25 }
        ],
        dragged: false, bounce: 0
      });
    }
    s.flowers = [];
    const flowerColors = ['#FF8787', '#FFD43B', '#FFA94D', '#DA77F2', '#74C0FC'];
    for (let i = 0; i < 18; i++) {
      s.flowers.push({
        nx: 0.04 + (i / 17) * 0.92, nyOffset: Math.random() * 0.24,
        height: 18 + Math.random() * 18, bloom: 0.6 + Math.random() * 0.4,
        color: flowerColors[i % flowerColors.length], phase: Math.random() * Math.PI * 2
      });
    }
    // Soft glowing fireflies for Bedtime Lullaby Mode
    s.fireflies = [];
    for (let i = 0; i < 24; i++) {
      s.fireflies.push({
        x: Math.random() * s.width,
        y: s.height * (0.28 + Math.random() * 0.56),
        vx: (Math.random() - 0.5) * 18,
        vy: (Math.random() - 0.5) * 12,
        phase: Math.random() * Math.PI * 2,
        size: 2.4 + Math.random() * 2.2
      });
    }
    LS.resetPetToys();
  };

  LS.clearLingeringEnvironment = (canvasEl) => {
    const s = LS.state;
    if (canvasEl) {
      for (const pid of s.pointers.keys()) {
        try { canvasEl.releasePointerCapture(pid); } catch (_) {}
      }
    }
    s.snowDepth = 0; s.flashAlpha = 0; s.fireworkGlow = 0; s.dadPushBoost = 0;
    s.lightningBolts = []; s.rockets = []; s.fireworkSparks = [];
    s.fireworkSmoke = []; s.pendingSubBursts = []; s.raindrops = [];
    s.snowflakes = []; s.ripples = []; s.windRibbons = [];
    s.leaves = []; s.sparkles = []; s.spawned = [];
    s.skyObjects = []; s.seaObjects = []; s.pops = []; s.hearts = [];
    s.bubbles = []; s.sleepZs = [];
    s.rainbowBandGlow = [0, 0, 0, 0, 0, 0]; s.rainbowPulse = 0;
    s.sunDragged = false; s.moonDragged = false;
    for (const c of s.clouds) c.dragged = false;
    for (const a of s.actors) {
      a.dragged = false;
      a.playMode = null;
      a.targetX = a.targetY = a.partnerId = null;
      a.treatType = null;
      a.treatTarget = null;
    }
    for (const pt of s.petToys) { pt.dragged = false; pt.vx = 0; }
    s.pointers.clear();
  };
})();
