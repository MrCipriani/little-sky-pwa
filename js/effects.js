(() => {
  'use strict';
  const LS = (window.LittleSky = window.LittleSky || {});

  let skySpawnIdx = 0;
  let seaSpawnIdx = 0;

  function pushCapped(arr, item, maxLen) {
    if (arr.length >= maxLen) arr.splice(0, arr.length - maxLen + 1);
    arr.push(item);
  }

  function pushSparkle(item) {
    pushCapped(LS.state.sparkles, item, 150);
  }

  function makeTrail(cap) {
    return {
      trailCap: cap,
      trailX: new Float32Array(cap),
      trailY: new Float32Array(cap),
      trailLen: 0,
      trailHead: 0
    };
  }

  function spawnHeart(x, y) {
    pushCapped(LS.state.hearts, {
      x, y, vy: -34 - Math.random() * 18, vx: (Math.random() - 0.5) * 18,
      life: 1.5, maxLife: 1.5, size: 7 + Math.random() * 4
    }, 24);
  }

  function spawnSleepZ(x, y) {
    pushCapped(LS.state.sleepZs, {
      x, y, vx: 8 + Math.random() * 10, vy: -20 - Math.random() * 10,
      life: 2.1, maxLife: 2.1, size: 10 + Math.random() * 5
    }, 18);
  }

  function spawnCrumbs(x, y, color = '#f4d58d') {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      pushSparkle({
        x, y, vx: Math.cos(a) * (38 + Math.random() * 55), vy: -28 - Math.random() * 45,
        life: 0.65, maxLife: 0.65, size: 3.5 + Math.random() * 2.5, color
      });
    }
  }

  function spawnBubble(x, y, r = null) {
    const s = LS.state;
    if (s.bubbles.length >= 14) s.bubbles.shift();
    const { worldScale } = LS.getLayoutMetrics();
    const radius = (r ?? (18 + Math.random() * 18)) * worldScale;
    s.bubbles.push({
      x: x ?? (s.width * (0.12 + Math.random() * 0.76)),
      y: y ?? (s.height * (0.58 + Math.random() * 0.24)),
      vx: (Math.random() - 0.5) * 24,
      vy: -(28 + Math.random() * 26),
      r: radius,
      phase: Math.random() * Math.PI * 2,
      hue: Math.floor(Math.random() * 360),
      life: 11.5
    });
  }

  function popBubble(index) {
    const s = LS.state;
    const b = s.bubbles.splice(index, 1)[0];
    if (!b) return;
    pushCapped(s.pops, { x: b.x, y: b.y, r: b.r * 0.7, alpha: 0.95, color: '#e7f5ff' }, 32);
    for (let i = 0; i < 9; i++) {
      const a = (Math.PI * 2 * i) / 9 + Math.random() * 0.3;
      const spd = 65 + Math.random() * 70;
      pushSparkle({
        x: b.x, y: b.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 16,
        life: 0.55 + Math.random() * 0.3, maxLife: 0.85,
        size: 4 + Math.random() * 4, color: LS.CONFIG.RAINBOW_COLORS[i % LS.CONFIG.RAINBOW_COLORS.length]
      });
    }
    const pitchBoost = LS.utils.clamp(1.3 - b.r / 60, 0.75, 1.35);
    LS.Sound.playBubblePop(pitchBoost);
    const v = LS.getActor('victoria'), h = LS.getActor('henry');
    if (v && !v.playMode) { v.cheer = 0.75; v.jump = 0.45; }
    if (h && !h.playMode) { h.wave = 0.8; }
  }

  function seedBiomeCritters(mode) {
    const s = LS.state;
    const defs = LS.CONFIG.BIOME_CRITTERS[mode] || [];
    const { horizonY, waterH, grassTop, worldScale, safeBottomY } = LS.getLayoutMetrics();
    const minLandY = Math.min(safeBottomY, grassTop + 14);
    const maxLandY = Math.max(minLandY, safeBottomY - 12);
    const maxX = Math.max(32, s.width - 32);
    s.critters = defs.map((d, i) => {
      let y;
      if (d.zone === 'sky') y = horizonY * d.nyFrac;
      else if (d.zone === 'sea') y = horizonY + waterH * d.nyFrac;
      else y = LS.utils.clamp(grassTop + d.nyOff * worldScale, minLandY, maxLandY);
      const x = LS.utils.clamp(s.width * d.nx, 32, maxX);
      return {
        ...d,
        x,
        baseX: x,
        y, baseY: y,
        phase: i * 2.1,
        hop: 0,
        calloutTimer: 0
      };
    });
  }

  function triggerCritter(critter) {
    critter.hop = 1.0;
    critter.calloutTimer = 2.1;
    spawnPopBurst(critter.x, critter.y, '#FFF3BF');
    LS.Sound.playAnimalSound(critter.sound);
    const v = LS.getActor('victoria');
    if (v && !v.playMode && LS.state.bedtimeLevel < 0.4) { v.wave = 0.9; v.cheer = 0.7; }
  }

  function spawnPopBurst(x, y, color = '#FFF3BF') {
    pushCapped(LS.state.pops, { x, y, r: 8, alpha: 0.9, color }, 32);
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6 + Math.random() * 0.4;
      pushSparkle({
        x, y, vx: Math.cos(a) * (60 + Math.random() * 60), vy: Math.sin(a) * (60 + Math.random() * 60) - 20,
        life: 0.65 + Math.random() * 0.35, maxLife: 1.0, size: 5 + Math.random() * 5, color
      });
    }
  }

  function triggerLightning(x, soft = false) {
    const s = LS.state, { horizonY, worldScale } = LS.getLayoutMetrics();
    const points = [{ x: x ?? s.width * (0.25 + Math.random() * 0.5), y: 72 }];
    let curX = points[0].x, curY = points[0].y;
    while (curY < horizonY - 12) {
      curY += 28 + Math.random() * 22; curX += (Math.random() - 0.5) * 48 * worldScale;
      points.push({ x: curX, y: curY });
    }
    pushCapped(s.lightningBolts, { points, life: 0.36, maxLife: 0.36 }, 6);
    const targetFlash = (soft ? 0.24 : 0.38) * (s.reducedMotion ? 0.35 : 1);
    s.flashAlpha = Math.max(s.flashAlpha, targetFlash);
    LS.Sound.playThunder(soft);
  }

  function buildShapeVelocities(shape, scale) {
    const pts = [], s = 150 * scale;
    if (shape === 'smiley') {
      for (let i = 0; i < 36; i++) { const a = (Math.PI * 2 * i) / 36; pts.push({ vx: Math.cos(a) * s, vy: Math.sin(a) * s, colorIdx: 0 }); }
      for (let i = 0; i < 5; i++) {
        const a = (Math.PI * 2 * i) / 5;
        pts.push({ vx: -s * 0.34 + Math.cos(a) * s * 0.11, vy: -s * 0.24 + Math.sin(a) * s * 0.11, colorIdx: 1 });
        pts.push({ vx: s * 0.34 + Math.cos(a) * s * 0.11, vy: -s * 0.24 + Math.sin(a) * s * 0.11, colorIdx: 1 });
      }
      for (let i = 0; i < 16; i++) { const a = Math.PI * 0.16 + (i / 15) * Math.PI * 0.68; pts.push({ vx: Math.cos(a) * s * 0.56, vy: s * 0.08 + Math.sin(a) * s * 0.46, colorIdx: 2 }); }
      return pts;
    }
    if (shape === 'heart') { for (let i = 0; i < 42; i++) { const t = (Math.PI * 2 * i) / 42; pts.push({ vx: 16 * Math.pow(Math.sin(t), 3) * 9.8 * scale, vy: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 9.8 * scale, colorIdx: i % 3 }); } return pts; }
    if (shape === 'star') { for (let i = 0; i < 10; i++) { const a1 = -Math.PI / 2 + (Math.PI * i) / 5, a2 = -Math.PI / 2 + (Math.PI * (i + 1)) / 5; const r1 = i % 2 === 0 ? s * 1.15 : s * 0.48, r2 = (i + 1) % 2 === 0 ? s * 1.15 : s * 0.48; for (let k = 0; k < 5; k++) { const u = k / 5; pts.push({ vx: LS.utils.lerp(Math.cos(a1) * r1, Math.cos(a2) * r2, u), vy: LS.utils.lerp(Math.sin(a1) * r1, Math.sin(a2) * r2, u), colorIdx: i % 3 }); } } return pts; }
    if (shape === 'doubleRing') { for (let i = 0; i < 32; i++) { const a = (Math.PI * 2 * i) / 32; pts.push({ vx: Math.cos(a) * s, vy: Math.sin(a) * s, colorIdx: 0 }); pts.push({ vx: Math.cos(a) * s * 0.55, vy: Math.sin(a) * s * 0.55, colorIdx: 1 }); } return pts; }
    if (shape === 'willow') { for (let i = 0; i < 44; i++) { const a = (Math.PI * 2 * i) / 44 + (Math.random() - 0.5) * 0.14; const sp = (0.55 + Math.random() * 0.65) * s * 0.72; pts.push({ vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25, colorIdx: i % 3 }); } return pts; }
    for (let i = 0; i < 46; i++) { const a = (Math.PI * 2 * i) / 46 + (Math.random() - 0.5) * 0.16; const sp = (0.45 + Math.random() * 0.75) * s; pts.push({ vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, colorIdx: i % 3 }); }
    return pts;
  }

  function launchFirework(targetX, targetY, forcedShape = null, forcedScale = null) {
    const s = LS.state, { worldScale, horizonY } = LS.getLayoutMetrics();
    const startX = s.width * (0.16 + Math.random() * 0.68), startY = s.height * 0.68;
    const destX = targetX ?? (s.width * (0.18 + Math.random() * 0.64)), destY = targetY ?? (horizonY * (0.28 + Math.random() * 0.36));
    const palettes = [['#FFD43B', '#FF6B6B', '#FFF9DB'], ['#339AF0', '#74C0FC', '#FFE066'], ['#51CF66', '#B2F2BB', '#FFE066'], ['#DA77F2', '#FFA94D', '#FFF3BF'], ['#FF8787', '#63E6BE', '#FFD43B']];
    const palette = palettes[Math.floor(Math.random() * palettes.length)];
    const shapes = ['smiley', 'heart', 'star', 'doubleRing', 'willow', 'chrysanthemum', 'cluster'];
    const shell = forcedShape ?? shapes[Math.floor(Math.random() * shapes.length)];
    const scale = (forcedScale ?? (0.68 + Math.random() * 0.58)) * worldScale;
    pushCapped(s.rockets, {
      sx: startX, sy: startY, x: startX, y: startY, tx: destX, ty: destY,
      progress: 0, dur: 0.5 + Math.random() * 0.22, color: palette[0], palette, shell, scale,
      ...makeTrail(14)
    }, 12);
    LS.Sound.playFireworkLaunch();
  }

  function burstFirework(x, y, palette, shell, scale, isSubBurst = false) {
    const s = LS.state, effectiveShape = shell === 'cluster' ? 'chrysanthemum' : shell, pts = buildShapeVelocities(effectiveShape, scale);
    s.fireworkGlow = Math.min(0.7, 0.45 * scale);
    s.fireworkGlowColor = palette[0];
    s.fireworkGlowX = x / Math.max(1, s.width);
    s.fireworkGlowY = y / Math.max(1, s.height);
    for (let i = 0; i < 6; i++) {
      pushCapped(s.fireworkSmoke, {
        x: x + (Math.random() - 0.5) * 24 * scale, y: y + (Math.random() - 0.5) * 24 * scale,
        r: (12 + Math.random() * 12) * scale, alpha: 0.2,
        vx: (Math.random() - 0.5) * 18, vy: -8 - Math.random() * 12
      }, 48);
    }
    const isShape = effectiveShape === 'smiley' || effectiveShape === 'heart' || effectiveShape === 'star';
    for (const p of pts) {
      pushCapped(s.fireworkSparks, {
        x, y, vx: p.vx, vy: p.vy, color: palette[p.colorIdx % palette.length],
        life: effectiveShape === 'willow' ? 1.85 + Math.random() * 0.45 : 1.15 + Math.random() * 0.45,
        maxLife: effectiveShape === 'willow' ? 2.3 : 1.6,
        size: (effectiveShape === 'willow' ? 2.6 : 3.4) * Math.sqrt(scale),
        gravity: isShape ? 38 : (effectiveShape === 'willow' ? 125 : 92),
        drag: isShape ? 0.96 : (effectiveShape === 'willow' ? 0.968 : 0.976),
        twinkle: !isShape && Math.random() > 0.45,
        ...makeTrail(8)
      }, 450);
    }
    if (!isSubBurst && (shell === 'cluster' || (Math.random() < 0.35 && effectiveShape !== 'smiley'))) {
      const subCount = shell === 'cluster' ? 3 : 2;
      for (let i = 0; i < subCount; i++) {
        const ang = (Math.PI * 2 * i) / subCount + Math.random() * 0.5;
        pushCapped(s.pendingSubBursts, {
          delay: 0.32 + i * 0.14,
          x: x + Math.cos(ang) * 68 * scale, y: y + Math.sin(ang) * 52 * scale,
          palette: [palette[(i + 1) % palette.length], '#FFF9DB', palette[0]],
          scale: Math.max(0.45, scale * 0.62)
        }, 18);
      }
    }
    LS.Sound.playFireworkBurst(scale);
  }

  function spawnSkyObject(x, y, mode) {
    const list = LS.CONFIG.ENV_SKY_TYPES[mode] || [];
    if (!list.length) return;
    const s = LS.state, idx = skySpawnIdx++ % list.length, kind = list[idx], dir = Math.random() > 0.5 ? 1 : -1;
    if (s.skyObjects.length >= 9) s.skyObjects.shift();
    s.skyObjects.push({ kind, idx, x, y, dir, vx: dir * (48 + Math.random() * 44), phase: Math.random() * Math.PI * 2, ttl: LS.CONFIG.OBJECT_TTL, exiting: false, exitProgress: 0, scale: 0.2 });
    LS.Sound.playChime(idx + 2, 0.25);
  }

  function spawnSeaObject(x, y, mode) {
    const list = LS.CONFIG.ENV_SEA_TYPES[mode] || LS.CONFIG.ENV_SEA_TYPES.sunny;
    if (!list.length) return;
    const s = LS.state, idx = seaSpawnIdx++ % list.length, kind = list[idx], dir = Math.random() > 0.5 ? 1 : -1;
    if (s.seaObjects.length >= 9) s.seaObjects.shift();
    s.seaObjects.push({ kind, idx, x, y, dir, vx: dir * (32 + Math.random() * 34), phase: Math.random() * Math.PI * 2, ttl: LS.CONFIG.OBJECT_TTL, exiting: false, exitProgress: 0, scale: 0.2 });
    LS.Sound.playPop(360 + idx * 70);
  }

  function spawnRainbowBurst(x, y, bandIdx) {
    const col = LS.CONFIG.RAINBOW_COLORS[bandIdx % LS.CONFIG.RAINBOW_COLORS.length];
    LS.state.rainbowBandGlow[bandIdx] = 1.0; LS.state.rainbowPulse = 1.0;
    const v = LS.getActor('victoria');
    if (v) { v.wave = 1.2; v.emotion = 'oooh!'; v.labelTimer = 2.2; }
    spawnPopBurst(x, y, col);
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2, spd = 45 + Math.random() * 85;
      pushSparkle({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 20, life: 0.9 + Math.random() * 0.4, maxLife: 1.3, size: 6 + Math.random() * 5, color: LS.CONFIG.RAINBOW_COLORS[i % LS.CONFIG.RAINBOW_COLORS.length] });
    }
    LS.Sound.playChime(bandIdx + 1, 0.34);
  }

  function triggerExitEffect(obj) {
    if (obj.type === 'snowman' || obj.exit === 'melt') { spawnPopBurst(obj.x, obj.y - 12, '#E7F5FF'); LS.Sound.playPop(220); }
    else if (obj.exit === 'sparklePop' || obj.exit === 'springPop') { spawnPopBurst(obj.x, obj.y - 18, obj.color || '#FFE066'); LS.Sound.playChime(5, 0.2); }
    else if (obj.exit === 'crumble') { spawnPopBurst(obj.x, obj.y - 10, '#FFFFFF'); LS.Sound.playThud(); }
  }

  LS.Effects = {
    pushSparkle, spawnHeart, spawnSleepZ, spawnCrumbs, spawnBubble, popBubble,
    seedBiomeCritters, triggerCritter, spawnPopBurst, triggerLightning,
    launchFirework, burstFirework, spawnSkyObject, spawnSeaObject, spawnRainbowBurst, triggerExitEffect
  };
})();
