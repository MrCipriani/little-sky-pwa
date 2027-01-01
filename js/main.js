(() => {
  'use strict';
  const LS = (window.LittleSky = window.LittleSky || {});
  const canvas = document.getElementById('skyCanvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  if (!canvas || !ctx) {
    console.error('[LittleSky] Missing #skyCanvas or 2D rendering context.');
    return;
  }
  const dock = document.getElementById('dock');
  const dockHandle = document.getElementById('dockHandle');
  const muteBtn = document.getElementById('muteBtn');
  const muteIcon = document.getElementById('muteIcon');
  const lockBtn = document.getElementById('lockBtn');
  const holdCircle = document.getElementById('holdCircle');
  const drawer = document.getElementById('parentDrawer');
  const closeDrawerBtn = document.getElementById('closeDrawer');
  const volSlider = document.getElementById('volumeSlider');
  const volVal = document.getElementById('volVal');
  const motionSlider = document.getElementById('motionSlider');
  const motionVal = document.getElementById('motionVal');
  const bedtimeToggle = document.getElementById('bedtimeToggle');
  const wakeLockToggle = document.getElementById('wakeLockToggle');
  const dockLockToggle = document.getElementById('dockLockToggle');
  const fullscreenToggle = document.getElementById('fullscreenToggle');
  const demoToggle = document.getElementById('demoToggle');
  const resetDockBtn = document.getElementById('resetDockBtn');
  const weatherBtns = document.querySelectorAll('.weather-btn');

  let dockCustomPositioned = false;
  let wakeLockSentinel = null;
  let wakeLockPending = false;
  let lastCanvasW = 0;
  let lastCanvasH = 0;
  let resizeRaf = 0;
  let orientationTimer = 0;
  let resetBtnTimer = 0;
  let lastBedtimeVisual = '';

  function setToggleVisual(btn, on, labelOn = 'ON', labelOff = 'OFF') {
    if (!btn) return;
    btn.textContent = on ? labelOn : labelOff;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(Boolean(on)));
  }

  function syncBedtimeVisual(moonLow = false) {
    const s = LS.state;
    const next = s.bedtimeManual ? 'on' : (moonLow ? 'moon' : 'off');
    if (next === lastBedtimeVisual) return;
    lastBedtimeVisual = next;
    if (next === 'on') {
      setToggleVisual(bedtimeToggle, true, 'ON', 'OFF');
    } else if (next === 'moon') {
      setToggleVisual(bedtimeToggle, true, 'MOON', 'OFF');
    } else {
      setToggleVisual(bedtimeToggle, false, 'ON', 'OFF');
    }
  }

  function pushTrailPoint(obj, x, y) {
    obj.trailX[obj.trailHead] = x;
    obj.trailY[obj.trailHead] = y;
    obj.trailHead = (obj.trailHead + 1) % obj.trailCap;
    if (obj.trailLen < obj.trailCap) obj.trailLen++;
  }

  function getFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function updateFsButton() {
    setToggleVisual(fullscreenToggle, Boolean(getFullscreenElement()));
  }

  async function syncWakeLock() {
    if (!('wakeLock' in navigator) || typeof navigator.wakeLock.request !== 'function') {
      if (wakeLockToggle) {
        wakeLockToggle.textContent = 'N/A';
        wakeLockToggle.classList.remove('on');
        wakeLockToggle.setAttribute('aria-pressed', 'false');
        wakeLockToggle.disabled = true;
      }
      return;
    }
    if (wakeLockPending) return;
    if (LS.state.wakeLockEnabled && !document.hidden) {
      if (wakeLockSentinel && !wakeLockSentinel.released) return;
      wakeLockPending = true;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (!LS.state.wakeLockEnabled || document.hidden) {
          await sentinel.release().catch(() => {});
        } else {
          wakeLockSentinel = sentinel;
          sentinel.addEventListener('release', () => {
            if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
          });
        }
      } catch (err) {
        console.warn('[WakeLock] request failed:', err);
        LS.state.wakeLockEnabled = false;
        setToggleVisual(wakeLockToggle, false);
      } finally {
        wakeLockPending = false;
      }
    } else if (wakeLockSentinel) {
      wakeLockPending = true;
      try {
        await wakeLockSentinel.release();
      } catch (err) {
        console.warn('[WakeLock] release failed:', err);
      } finally {
        wakeLockSentinel = null;
        wakeLockPending = false;
      }
    }
  }

  function clampDockXY(left, top, width, height) {
    const padX = 8;
    const padY = 8;
    const maxL = Math.max(padX, LS.state.width - width - padX);
    const maxT = Math.max(padY, LS.state.height - height - padY);
    return {
      left: LS.utils.clamp(left, padX, maxL),
      top: LS.utils.clamp(top, padY, maxT)
    };
  }

  function clampDockToViewport() {
    if (!dock || !dockCustomPositioned) return;
    const r = dock.getBoundingClientRect();
    const pos = clampDockXY(r.left, r.top, r.width, r.height);
    dock.style.left = `${pos.left}px`;
    dock.style.top = `${pos.top}px`;
  }

  function resetDockPosition() {
    if (!dock) return;
    dockCustomPositioned = false;
    dock.style.left = '';
    dock.style.top = '';
    dock.style.bottom = '';
    dock.style.transform = '';
    if (resetDockBtn) {
      resetDockBtn.textContent = 'CENTERED';
      if (resetBtnTimer) clearTimeout(resetBtnTimer);
      resetBtnTimer = setTimeout(() => {
        resetBtnTimer = 0;
        if (resetDockBtn) resetDockBtn.textContent = 'CENTER';
      }, 1200);
    }
  }

  function resize() {
    const s = LS.state;
    s.dpr = Math.min(window.devicePixelRatio || 1, LS.CONFIG.MAX_DPR);
    s.width = Math.max(1, window.innerWidth);
    s.height = Math.max(1, window.innerHeight);
    const nextW = Math.floor(s.width * s.dpr);
    const nextH = Math.floor(s.height * s.dpr);
    if (nextW !== lastCanvasW || nextH !== lastCanvasH) {
      canvas.width = nextW;
      canvas.height = nextH;
      lastCanvasW = nextW;
      lastCanvasH = nextH;
    }
    ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
    const { horizonY, waterH, grassTop, worldScale, safeBottomY } = LS.getLayoutMetrics();
    const maxActorX = Math.max(36, s.width - 36);
    const minActorY = Math.min(safeBottomY, grassTop + 28);
    for (const a of s.actors) {
      a.x = LS.utils.clamp(a.x, 36, maxActorX);
      a.y = LS.utils.clamp(a.y, minActorY, safeBottomY);
    }

    // Clamp existing pet toys without snapping dragged toys out of a toddler's hand
    const minToyY = Math.min(safeBottomY, grassTop + 36);
    const maxToyY = Math.max(minToyY, safeBottomY);
    const maxToyX = Math.max(30, s.width - 30);
    for (const toy of s.petToys) {
      if (toy.x === 0 && toy.y === 0) {
        LS.resetPetToys();
        break;
      }
      if (!toy.dragged) {
        toy.x = LS.utils.clamp(toy.x, 30, maxToyX);
        toy.y = LS.utils.clamp(toy.y, minToyY, maxToyY);
      }
    }

    // Reposition existing critters in-place to preserve active hop/callout animations
    if (!s.critters.length) {
      LS.Effects.seedBiomeCritters(s.weather);
    } else {
      const minLandY = Math.min(safeBottomY, grassTop + 14);
      const maxLandY = Math.max(minLandY, safeBottomY - 12);
      const maxCritX = Math.max(32, s.width - 32);
      for (const c of s.critters) {
        c.baseX = LS.utils.clamp(s.width * c.nx, 32, maxCritX);
        c.x = c.baseX;
        if (c.zone === 'sky') c.baseY = horizonY * c.nyFrac;
        else if (c.zone === 'sea') c.baseY = horizonY + waterH * c.nyFrac;
        else c.baseY = LS.utils.clamp(grassTop + c.nyOff * worldScale, minLandY, maxLandY);
        c.y = c.baseY;
      }
    }

    clampDockToViewport();
  }

  function scheduleResize() {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      resize();
    });
  }

  function setWeather(mode) {
    if (!LS.CONFIG.WEATHER_MODES.includes(mode)) return;
    LS.state.weather = mode;
    LS.clearLingeringEnvironment(canvas);
    LS.state.weights = { ...LS.getTargetWeights(mode) };
    weatherBtns.forEach((btn) => {
      const active = btn.dataset.weather === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    LS.resetPetToys();
    LS.Effects.seedBiomeCritters(mode);
    LS.Actors.updateFamilyEmotions(mode);

    if (LS.state.bedtimeLevel < 0.4) {
      if (mode === 'rainbow') LS.Sound.playRainbowChord();
      else if (mode === 'stormy') LS.Effects.triggerLightning(LS.state.width * 0.55, false);
      else if (mode === 'fireworks') LS.Effects.launchFirework(LS.state.width * 0.5, LS.state.height * 0.22, 'smiley', 1.2);
      else LS.Sound.playChime(LS.CONFIG.WEATHER_MODES.indexOf(mode));
    }
    if (mode === 'sunny' || mode === 'beach' || mode === 'playground') LS.state.sunHappy = 1.2;
    if (mode === 'fireworks' || mode === 'stormy') LS.state.moonBounce = 1.0;

    if (LS.state.bedtimeLevel < 0.4 && ['sunny', 'beach', 'playground', 'rainbow'].includes(mode)) {
      for (let i = 0; i < 3; i++) LS.Effects.spawnBubble();
    }
  }

  function addSpawned(obj) {
    const s = LS.state;
    if (s.spawned.length >= 22) {
      const evictIdx = s.spawned.findIndex((o) => !o.dragged);
      if (evictIdx !== -1) s.spawned.splice(evictIdx, 1);
    }
    const item = { ttl: LS.CONFIG.OBJECT_TTL, exiting: false, exitProgress: 0, scale: 0.15, dragged: false, rot: 0, ...obj };
    s.spawned.push(item);
    // If it's a pet treat/toy, attract Daisy or Tino directly!
    if (LS.CONFIG.PET_TREAT_TYPES.includes(item.type)) {
      LS.Actors.attractPetToTreat(item, true);
    } else {
      LS.Actors.interruptFamilyToward(item.x, item.y);
    }
  }

  function handleEnvironmentClick(x, y) {
    const s = LS.state;
    const { horizonY, waterH, grassTop, worldScale, safeBottomY } = LS.getLayoutMetrics();
    const isGround = y >= grassTop - 16;
    const isWater = !isGround && y >= horizonY - 4;
    const mode = s.weather;
    const minGy = Math.min(safeBottomY, grassTop + 28);
    const gy = LS.utils.clamp(y, minGy, safeBottomY);

    if (mode === 'playground' && s.bedtimeLevel < 0.5) {
      const { swing, slide, gym } = LS.getPlaygroundAnchors(grassTop, worldScale);
      const v = LS.getActor('victoria');
      if (!v) return;
      if (Math.hypot(x - swing.x, y - (swing.y - 34 * worldScale)) < swing.r * 1.15) {
        if (v.playMode === 'swing') LS.Actors.startDadPushSwing();
        else { v.playMode = 'swing'; v.playDuration = 6.5; v.playTimer = 6.5; v.playAnchorX = swing.x; v.playAnchorY = swing.y; v.emotion = 'wheee!'; v.labelTimer = 3.2; LS.Sound.playChime(4, 0.3); }
        return;
      }
      if (Math.hypot(x - slide.x, y - (slide.y - 32 * worldScale)) < slide.r * 1.15) {
        v.playMode = 'slide'; v.playDuration = 1.35; v.playTimer = 1.35; v.playAnchorX = slide.x; v.playAnchorY = slide.y; v.emotion = 'woosh!'; v.labelTimer = 2.6; LS.Sound.playPop(540); return;
      }
      if (Math.hypot(x - gym.x, y - (gym.y - 36 * worldScale)) < gym.r * 1.15) {
        if (v.playMode && v.playMode !== 'climb') LS.Actors.startTinoGymPerch();
        else { v.playMode = 'climb'; v.playDuration = 5.0; v.playTimer = 5.0; v.playAnchorX = gym.x; v.playAnchorY = gym.y; v.emotion = 'up high!'; v.labelTimer = 3.2; LS.Sound.playChime(6, 0.3); }
        return;
      }
      const pt = s.playgroundToys;
      if (Math.hypot(x - pt.ball.nx * s.width, y - (grassTop + pt.ball.yOff * worldScale)) < 36 * worldScale) { LS.Actors.startDaisyBallChase(); return; }
      if (Math.hypot(x - pt.duck.nx * s.width, y - (grassTop + pt.duck.yOff * worldScale)) < 38 * worldScale) { LS.Actors.startHenryDuckRide(); return; }
      if (Math.hypot(x - pt.wagon.nx * s.width, y - (grassTop + pt.wagon.yOff * worldScale)) < 40 * worldScale) { LS.Actors.startHenryWagonRide(); return; }
    }

    if (mode === 'fireworks' && !isGround && !isWater && s.bedtimeLevel < 0.6) {
      const shapes = ['smiley', 'heart', 'star', 'doubleRing', 'cluster', 'willow'];
      LS.Effects.launchFirework(x, Math.min(y, horizonY * 0.68), shapes[Math.floor(Math.random() * shapes.length)], 0.72 + Math.random() * 0.55);
      return;
    }

    if (isWater) {
      const minWy = horizonY + 8;
      const maxWy = Math.max(minWy, horizonY + waterH - 6);
      LS.Effects.spawnSeaObject(x, LS.utils.clamp(y, minWy, maxWy), mode);
      return;
    }

    if (isGround) {
      const types = LS.CONFIG.ENV_LAND_TYPES[mode] || LS.CONFIG.ENV_LAND_TYPES.sunny;
      const t = types[Math.floor(Math.random() * types.length)];
      addSpawned({
        type: t, exit: LS.CONFIG.LAND_EXIT_MAP[t] || 'springPop', x, y: gy,
        color: ['#FF6B6B', '#339AF0', '#FFD43B', '#51CF66'][Math.floor(Math.random() * 4)],
        scarf: ['#FF6B6B', '#339AF0', '#51CF66'][Math.floor(Math.random() * 3)],
        hat: Math.random() > 0.35, bob: 0
      });
      LS.Sound.playChime(2, 0.24);
      return;
    }

    if (mode === 'stormy' && s.bedtimeLevel < 0.5) LS.Effects.triggerLightning(x, false);
    if (s.bedtimeLevel > 0.5) {
      // Gentle starry sparkle tap in Bedtime mode
      LS.Sound.playChime(Math.floor(Math.random() * 6), 0.16);
      return;
    }
    LS.Effects.spawnSkyObject(x, y, mode);
    if (['sunny', 'beach', 'playground', 'rainbow', 'windy'].includes(mode)) {
      LS.Effects.spawnBubble(x + (Math.random() - 0.5) * 26, y + (Math.random() - 0.5) * 20);
      if (Math.random() < 0.65) LS.Effects.spawnBubble(x + (Math.random() - 0.5) * 44, y + 18);
    }
  }

  function update(dt) {
    const s = LS.state, m = s.motionScale;
    const calmMotion = s.reducedMotion ? m * 0.5 : m;
    s.time += dt * m;

    if (s.autoDemo && s.bedtimeLevel < 0.4 && (s.demoTimer += dt) > 9.5) {
      s.demoTimer = 0;
      setWeather(LS.CONFIG.WEATHER_MODES[(LS.CONFIG.WEATHER_MODES.indexOf(s.weather) + 1) % LS.CONFIG.WEATHER_MODES.length]);
    }

    const target = LS.getTargetWeights(s.weather), fade = Math.min(1, dt * 1.45);
    for (const k of Object.keys(s.weights)) s.weights[k] = LS.utils.lerp(s.weights[k], target[k], fade);
    const w = s.weights;

    // Bedtime level: driven by Parent Settings toggle OR dragging the Moon low near horizon!
    const { horizonY } = LS.getLayoutMetrics();
    const moonLow = (w.fireworks > 0.4 || w.storm > 0.4) && (s.moonNy * s.height > horizonY * 0.68);
    const desiredBedtime = (s.bedtimeManual || moonLow) ? 1.0 : 0.0;
    s.bedtimeLevel = LS.utils.lerp(s.bedtimeLevel, desiredBedtime, dt * 1.6);
    syncBedtimeVisual(moonLow);

    LS.Sound.updateAmbient(dt, s.weather, w);

    const desiredPx = LS.utils.clamp(s.tiltX * 0.9 + s.pointerParallaxX * 0.35 + Math.sin(s.time * 0.35) * 0.12, -1, 1);
    const desiredPy = LS.utils.clamp(s.tiltY * 0.6, -1, 1);
    s.parallaxX = LS.utils.lerp(s.parallaxX, desiredPx, dt * 3.0);
    s.parallaxY = LS.utils.lerp(s.parallaxY, desiredPy, dt * 3.0);

    const swingRider = s.actors.find((a) => a.playMode === 'swing');
    const swingRate = swingRider ? (4.2 + s.dadPushBoost * 0.65) : 2.8;
    const swingAmp = swingRider ? (0.62 + s.dadPushBoost * 0.22) : 0.34;
    s.swingPhase += dt * swingRate * m;
    s.swingAngle = Math.sin(s.swingPhase) * swingAmp;

    const pt = s.playgroundToys;
    if (Math.abs(pt.ball.vx) > 2) {
      pt.ball.nx += (pt.ball.vx * dt) / Math.max(1, s.width); pt.ball.rot += pt.ball.vx * dt * 0.04; pt.ball.vx *= 0.96;
      if (pt.ball.nx < 0.08 || pt.ball.nx > 0.92) { pt.ball.vx *= -0.75; pt.ball.nx = LS.utils.clamp(pt.ball.nx, 0.08, 0.92); }
    }
    pt.ball.bounce = Math.max(0, pt.ball.bounce - dt * 1.8);
    pt.duck.rock += pt.duck.rockVel * dt; pt.duck.rockVel += (-18 * pt.duck.rock - 2.6 * pt.duck.rockVel) * dt;
    pt.wagon.shake = Math.max(0, pt.wagon.shake - dt * 3);

    // Update persistent draggable pet toys (yarn ball roll + dog bone bounce)
    const maxToyX = Math.max(36, s.width - 36);
    for (const toy of s.petToys) {
      if (!toy.dragged && Math.abs(toy.vx) > 2) {
        toy.x += toy.vx * dt;
        toy.rot = (toy.rot || 0) + toy.vx * dt * 0.05;
        toy.vx *= 0.95;
        if (toy.x < 36 || toy.x > maxToyX) { toy.vx *= -0.7; toy.x = LS.utils.clamp(toy.x, 36, maxToyX); }
      }
      toy.bounce = Math.max(0, (toy.bounce || 0) - dt * 2.4);
    }

    // Update Biome Discovery Critters
    for (const c of s.critters) {
      c.phase += dt * 1.6 * m;
      if (c.hop > 0) c.hop = Math.max(0, c.hop - dt * 2.6);
      if (c.calloutTimer > 0) c.calloutTimer = Math.max(0, c.calloutTimer - dt);
      if (c.kind === 'crab') c.x = c.baseX + Math.sin(s.time * 1.4) * 26;
      else if (c.kind === 'bee' || c.kind === 'butterfly') { c.x = c.baseX + Math.sin(s.time * 1.8 + c.phase) * 32; c.y = c.baseY + Math.cos(s.time * 2.4) * 14; }
    }

    // Update Fireflies & Sleep Zs (respecting motionScale / reducedMotion)
    if (s.bedtimeLevel > 0.05) {
      for (const f of s.fireflies) {
        f.x += (f.vx + Math.sin(s.time + f.phase) * 8) * dt * calmMotion;
        f.y += (f.vy + Math.cos(s.time * 0.9 + f.phase) * 6) * dt * calmMotion;
        if (f.x < 10) f.x = s.width - 10; if (f.x > s.width - 10) f.x = 10;
        if (f.y < 30) f.y = s.height * 0.8; if (f.y > s.height * 0.86) f.y = 40;
      }
    }
    for (let i = s.sleepZs.length - 1; i >= 0; i--) {
      const z = s.sleepZs[i];
      z.x += z.vx * dt * calmMotion;
      z.y += z.vy * dt * calmMotion;
      z.size += dt * 2.4 * calmMotion;
      if ((z.life -= dt) <= 0) s.sleepZs.splice(i, 1);
    }

    if (s.sunHappy > 0) s.sunHappy = Math.max(0, s.sunHappy - dt * 0.7);
    if (s.sunBounce > 0) s.sunBounce = Math.max(0, s.sunBounce - dt * 3.5);
    s.sunSpinSpeed = LS.utils.lerp(s.sunSpinSpeed, s.sunDragged ? 2.6 : 0.28, dt * 4);
    if (s.moonHappy > 0) s.moonHappy = Math.max(0, s.moonHappy - dt * 0.7);
    if (s.moonBounce > 0) s.moonBounce = Math.max(0, s.moonBounce - dt * 3.5);

    s.rainbowPulse = Math.max(0, s.rainbowPulse - dt * 2.2);
    for (let i = 0; i < s.rainbowBandGlow.length; i++) s.rainbowBandGlow[i] = Math.max(0, s.rainbowBandGlow[i] - dt * 1.8);

    LS.Actors.updateFamilySocial(dt, m);

    if (s.bedtimeLevel < 0.4 && ['sunny', 'beach', 'playground', 'rainbow', 'windy'].includes(s.weather)) {
      s.bubbleTimer -= dt;
      if (s.bubbleTimer <= 0 && s.bubbles.length < 7) { s.bubbleTimer = 2.0 + Math.random() * 1.8; LS.Effects.spawnBubble(); }
    }
    const windDrift = w.wind * 190 + s.tiltX * 90;
    for (let i = s.bubbles.length - 1; i >= 0; i--) {
      const b = s.bubbles[i]; b.phase += dt * 2.4 * m;
      b.x += (b.vx + Math.sin(b.phase) * 24 + windDrift * 0.22) * dt * m; b.y += b.vy * dt * m; b.life -= dt;
      if (b.life <= 0 || b.y < -b.r * 2 || b.x < -80 || b.x > s.width + 80) s.bubbles.splice(i, 1);
    }

    for (let i = s.hearts.length - 1; i >= 0; i--) { const h = s.hearts[i]; h.x += h.vx * dt; h.y += h.vy * dt; if ((h.life -= dt) <= 0) s.hearts.splice(i, 1); }

    for (const arr of [s.spawned, s.skyObjects, s.seaObjects]) {
      for (let i = arr.length - 1; i >= 0; i--) {
        const obj = arr[i];
        if (obj.scale < 1 && !obj.exiting) obj.scale = Math.min(1, obj.scale + dt * 5);
        obj.bob = (obj.bob || 0) + dt * 2.4;
        if (obj.vx && !obj.dragged) { obj.phase += dt * 3.5 * m; obj.x += obj.vx * dt * m; if (obj.x > s.width + 90) obj.x = -90; if (obj.x < -90) obj.x = s.width + 90; }
        if (!obj.exiting) {
          if (!obj.dragged) obj.ttl -= dt;
          if (obj.ttl <= 0) { obj.exiting = true; obj.exitProgress = 0; LS.Effects.triggerExitEffect(obj); }
        } else if ((obj.exitProgress += dt / LS.CONFIG.EXIT_DURATION) >= 1) arr.splice(i, 1);
      }
    }

    s.flashAlpha = Math.max(0, s.flashAlpha - dt * (s.reducedMotion ? 1.8 : 1.25));
    if (w.storm > 0.55 && s.bedtimeLevel < 0.4 && (s.stormTimer -= dt) <= 0) { s.stormTimer = 4.2 + Math.random() * 4.5; LS.Effects.triggerLightning(s.width * (0.18 + Math.random() * 0.64), false); }
    for (let i = s.lightningBolts.length - 1; i >= 0; i--) if ((s.lightningBolts[i].life -= dt) <= 0) s.lightningBolts.splice(i, 1);
    for (let i = s.pendingSubBursts.length - 1; i >= 0; i--) { const sb = s.pendingSubBursts[i]; if ((sb.delay -= dt) <= 0) { LS.Effects.burstFirework(sb.x, sb.y, sb.palette, 'chrysanthemum', sb.scale, true); s.pendingSubBursts.splice(i, 1); } }
    s.fireworkGlow = Math.max(0, s.fireworkGlow - dt * 1.15);
    if (w.fireworks > 0.55 && s.bedtimeLevel < 0.4 && (s.fireworkTimer -= dt) <= 0) { s.fireworkTimer = 1.4 + Math.random() * 1.5; LS.Effects.launchFirework(); }
    for (let i = s.rockets.length - 1; i >= 0; i--) {
      const rk = s.rockets[i];
      rk.progress += (dt * m) / rk.dur;
      const t = Math.min(1, rk.progress);
      rk.x = LS.utils.lerp(rk.sx, rk.tx, t);
      rk.y = LS.utils.lerp(rk.sy, rk.ty, 1 - Math.pow(1 - t, 3));
      pushTrailPoint(rk, rk.x, rk.y);
      if (rk.progress >= 1) {
        LS.Effects.burstFirework(rk.tx, rk.ty, rk.palette, rk.shell, rk.scale, false);
        s.rockets.splice(i, 1);
      }
    }
    for (let i = s.fireworkSparks.length - 1; i >= 0; i--) {
      const sp = s.fireworkSparks[i];
      pushTrailPoint(sp, sp.x, sp.y);
      sp.x += sp.vx * dt * m;
      sp.y += sp.vy * dt * m;
      sp.vy += sp.gravity * dt * m;
      sp.vx *= sp.drag;
      sp.vy *= sp.drag;
      if ((sp.life -= dt) <= 0) s.fireworkSparks.splice(i, 1);
    }
    for (let i = s.fireworkSmoke.length - 1; i >= 0; i--) { const sm = s.fireworkSmoke[i]; sm.x += sm.vx * dt; sm.y += sm.vy * dt; sm.r += 14 * dt; if ((sm.alpha -= 0.14 * dt) <= 0) s.fireworkSmoke.splice(i, 1); }

    if (w.snow > 0.35) s.snowDepth = Math.min(28, s.snowDepth + dt * 4.5 * w.snow);
    else s.snowDepth = Math.max(0, s.snowDepth - dt * 14);

    for (const c of s.clouds) { if (!c.dragged) { c.x += (c.speed + w.wind * 95 + s.tiltX * 35) * dt * m; if (c.x > s.width + 130) c.x = -130; if (c.x < -140) c.x = s.width + 120; } c.bounce = Math.max(0, c.bounce - dt * 4); }
    while (s.raindrops.length < Math.floor(w.storm * (1 - s.bedtimeLevel * 0.7) * 90)) s.raindrops.push({ x: Math.random() * (s.width + 120) - 60, y: Math.random() * -s.height * 0.4, len: 14 + Math.random() * 16, speed: 390 + Math.random() * 170 });
    for (let i = s.raindrops.length - 1; i >= 0; i--) { const d = s.raindrops[i]; d.x += windDrift * 0.35 * dt; d.y += d.speed * dt * m; if (d.y > horizonY + Math.random() * (s.height * 0.16)) { if (s.ripples.length < 36) s.ripples.push({ x: d.x, y: Math.min(d.y, s.height * 0.85), r: 3, maxR: 22 + Math.random() * 20, alpha: 0.65 }); if (w.storm > 0.08 && s.bedtimeLevel < 0.7) { d.y = -20 - Math.random() * 60; d.x = Math.random() * (s.width + 100) - 50; } else s.raindrops.splice(i, 1); } }
    while (s.snowflakes.length < Math.floor(w.snow * 85)) s.snowflakes.push({ x: Math.random() * s.width, y: Math.random() * -120, r: 3 + Math.random() * 5, speed: 42 + Math.random() * 50, sway: Math.random() * Math.PI * 2 });
    for (let i = s.snowflakes.length - 1; i >= 0; i--) { const fl = s.snowflakes[i]; fl.sway += dt * 1.8; fl.x += (Math.sin(fl.sway) * 28 + windDrift * 0.32) * dt * m; fl.y += fl.speed * dt * m; if (fl.y > horizonY + 18) { if (w.snow > 0.08) { fl.y = -15; fl.x = Math.random() * s.width; } else s.snowflakes.splice(i, 1); } }
    if (w.wind > 0.25 && s.bedtimeLevel < 0.5 && s.windRibbons.length < 10 && Math.random() < dt * 3.5) s.windRibbons.push({ x: -140, y: 60 + Math.random() * Math.max(10, horizonY - 70), len: 90 + Math.random() * 90, speed: 260 + Math.random() * 140, phase: Math.random() * Math.PI * 2, alpha: 0.55 });
    for (let i = s.windRibbons.length - 1; i >= 0; i--) { const r = s.windRibbons[i]; r.x += r.speed * dt * m; r.phase += dt * 5; if (r.x > s.width + 180) s.windRibbons.splice(i, 1); }
    if (w.wind > 0.2 && s.bedtimeLevel < 0.5 && s.leaves.length < 14 && Math.random() < dt * 2.8) { const cols = ['#FF922B', '#51CF66', '#FCC419', '#FF6B6B']; s.leaves.push({ x: -30, y: 60 + Math.random() * horizonY, vx: 140 + Math.random() * 95, vy: 15 + Math.random() * 25, rot: Math.random() * Math.PI * 2, vrot: (Math.random() - 0.5) * 6, color: cols[Math.floor(Math.random() * cols.length)] }); }
    for (let i = s.leaves.length - 1; i >= 0; i--) { const l = s.leaves[i]; l.x += l.vx * dt * m; l.y += (Math.sin(s.time * 4 + l.rot) * 45 + l.vy) * dt * m; l.rot += l.vrot * dt * m; if (l.x > s.width + 40 || l.y > s.height) s.leaves.splice(i, 1); }
    for (let i = s.ripples.length - 1; i >= 0; i--) { const rp = s.ripples[i]; rp.r += 48 * dt; if ((rp.alpha -= 1.05 * dt) <= 0 || rp.r > rp.maxR) s.ripples.splice(i, 1); }
    if ((w.sun > 0.6 || w.rainbow > 0.4) && s.bedtimeLevel < 0.4 && s.sparkles.length < 28 && Math.random() < dt * 4) LS.Effects.pushSparkle({ x: Math.random() * s.width, y: 40 + Math.random() * Math.max(10, horizonY - 30), vx: (Math.random() - 0.5) * 18, vy: -12 - Math.random() * 14, life: 1.6, maxLife: 1.6, size: 5 + Math.random() * 5, color: w.rainbow > 0.4 ? LS.CONFIG.RAINBOW_COLORS[Math.floor(Math.random() * LS.CONFIG.RAINBOW_COLORS.length)] : '#FFF9DB' });
    for (let i = s.sparkles.length - 1; i >= 0; i--) { const sp = s.sparkles[i]; sp.x += sp.vx * dt; sp.y += sp.vy * dt; if ((sp.life -= dt) <= 0) s.sparkles.splice(i, 1); }
    for (let i = s.pops.length - 1; i >= 0; i--) { const p = s.pops[i]; p.r += 110 * dt; if ((p.alpha -= 2.1 * dt) <= 0) s.pops.splice(i, 1); }
  }

  function getCanvasCoords(e) { const rect = canvas.getBoundingClientRect(); return { x: e.clientX - rect.left, y: e.clientY - rect.top }; }
  function hitCloud(x, y) { const cloudPx = LS.state.parallaxX * 24; for (let i = LS.state.clouds.length - 1; i >= 0; i--) { const c = LS.state.clouds[i]; if (Math.hypot(x - (c.x + cloudPx), y - c.y) < 62 * c.scale) return c; } return null; }
  function hitBubble(x, y) { for (let i = LS.state.bubbles.length - 1; i >= 0; i--) { const b = LS.state.bubbles[i]; if (Math.hypot(x - b.x, y - b.y) < b.r + 16) return i; } return -1; }
  function hitCritter(x, y, worldScale) { for (const c of LS.state.critters) { if (Math.hypot(x - c.x, y - c.y) < 34 * worldScale) return c; } return null; }

  function hasOtherPointerHolding(excludePid, predicate) {
    for (const [pid, d] of LS.state.pointers.entries()) {
      if (pid !== excludePid && predicate(d)) return true;
    }
    return false;
  }

  canvas.addEventListener('pointerdown', (e) => {
    LS.Sound.init();
    syncWakeLock();
    const { x, y } = getCanvasCoords(e);
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const { horizonY, worldScale } = LS.getLayoutMetrics();

    // 1. Poppable iridescent bubbles
    const bIdx = hitBubble(x, y);
    if (bIdx !== -1) { LS.Effects.popBubble(bIdx); return; }

    // 2. Animal Discovery Critters (tap-to-sound!)
    const crit = hitCritter(x, y, worldScale);
    if (crit) { LS.Effects.triggerCritter(crit); return; }

    // 3. Draggable Persistent Pet Toys (Dog Bone & Yarn Ball)
    if (LS.state.bedtimeLevel < 0.5 && ['sunny', 'beach', 'playground', 'rainbow'].includes(LS.state.weather)) {
      for (const toy of LS.state.petToys) {
        if (Math.hypot(x - toy.x, y - toy.y) < 30 * worldScale) {
          toy.dragged = true; toy.vx = 0; toy.bounce = 0.6;
          LS.state.pointers.set(e.pointerId, { type: 'petToy', toy, ox: toy.x - x, oy: toy.y - y });
          LS.Sound.playPop(460); return;
        }
      }
    }

    // 4. Draggable Spawned Pet Treats (dogBone, yarnBall, cupcake, watermelon)
    for (let i = LS.state.spawned.length - 1; i >= 0; i--) {
      const obj = LS.state.spawned[i];
      if (!obj.exiting && LS.CONFIG.PET_TREAT_TYPES.includes(obj.type) && Math.hypot(x - obj.x, y - (obj.y - 8 * worldScale)) < 32 * worldScale) {
        obj.dragged = true;
        LS.state.pointers.set(e.pointerId, { type: 'spawnedTreat', obj, ox: obj.x - x, oy: obj.y - y });
        LS.Sound.playPop(440); return;
      }
    }

    // 5. Family & Pets
    const sortedActors = [...LS.state.actors].sort((a, b) => b.renderY - a.renderY);
    for (const a of sortedActors) {
      const hitOff = (a.id === 'dad' || a.id === 'mum' || a.id === 'zac' || a.id === 'corina') ? 42 : (a.id === 'izzy' ? 36 : (a.id === 'victoria' || a.id === 'eliza' ? 30 : 16));
      const hitY = a.renderY - hitOff * worldScale;
      if (Math.hypot(x - a.renderX, y - hitY) < 42 * worldScale) {
        a.dragged = true; a.playMode = null; a.targetX = null; a.wave = 1.4; a.jump = 0.85; a.labelTimer = 3.0;
        a.x = a.renderX; a.y = a.renderY;
        LS.state.pointers.set(e.pointerId, { type: 'actor', actor: a, ox: a.x - x, oy: a.y - y });
        LS.Effects.spawnHeart(a.x, hitY - 14);
        if (a.id === 'daisy') { a.emotion = 'woof!!'; LS.Sound.playBark(); }
        else if (a.id === 'tino') { a.emotion = 'meow~'; LS.Sound.playMeow(); }
        else if (a.id === 'henry' || a.id === 'victoria' || a.id === 'eliza') { LS.Sound.playGiggle(); }
        else if (a.id === 'corina') { LS.Effects.spawnHeart(a.x + 12 * worldScale, hitY + 6 * worldScale); LS.Sound.playGiggle(); }
        else if (a.id === 'izzy') { LS.Sound.playChime(6, 0.28); }
        else if (a.id === 'zac') { LS.Sound.playChime(4, 0.28); }
        else { LS.Sound.playChime(5, 0.28); }
        return;
      }
    }

    // 6. Draggable Moon
    const moon = LS.getMoonPos(horizonY);
    if (moon.visibility > 0.25 && Math.hypot(x - moon.x, y - moon.y) < moon.r + 24) {
      LS.state.moonDragged = true; LS.state.moonHappy = 1.4; LS.state.moonBounce = 1;
      LS.state.pointers.set(e.pointerId, { type: 'moon', ox: moon.x - x, oy: moon.y - y });
      LS.Effects.spawnPopBurst(moon.x, moon.y, '#e7f5ff'); LS.Sound.playChime(6, 0.3); return;
    }

    // 7. Draggable Sun
    const sun = LS.getSunPos(horizonY);
    if (sun.visibility > 0.3 && Math.hypot(x - sun.x, y - sun.y) < sun.r + 24) {
      LS.state.sunDragged = true; LS.state.sunHappy = 1.4; LS.state.sunBounce = 1;
      LS.state.pointers.set(e.pointerId, { type: 'sun', ox: sun.x - x, oy: sun.y - y });
      LS.Effects.spawnPopBurst(sun.x, sun.y, '#FFE066'); LS.Sound.playChime(7, 0.32); return;
    }

    // 8. Interactive Rainbow
    const bandIdx = LS.hitRainbowBand(x, y);
    if (bandIdx !== -1) { LS.state.pointers.set(e.pointerId, { type: 'rainbow', lastBand: bandIdx }); LS.Effects.spawnRainbowBurst(x, y, bandIdx); return; }

    // 9. Draggable Cloud
    const cloud = hitCloud(x, y);
    if (cloud) { cloud.dragged = true; cloud.bounce = 1; LS.state.pointers.set(e.pointerId, { type: 'cloud', cloud, ox: cloud.x - x, oy: cloud.y - y }); LS.Sound.playPop(240); return; }

    LS.Effects.spawnPopBurst(x, y, '#FFFFFF');
    handleEnvironmentClick(x, y);
  });

  canvas.addEventListener('pointermove', (e) => {
    const { x, y } = getCanvasCoords(e);
    LS.state.pointerParallaxX = (x / Math.max(1, LS.state.width) - 0.5) * 2;
    const drag = LS.state.pointers.get(e.pointerId); if (!drag) return;
    const { horizonY, grassTop, safeBottomY } = LS.getLayoutMetrics();

    if (drag.type === 'petToy' && drag.toy) {
      const maxX = Math.max(30, LS.state.width - 30);
      const minY = Math.min(safeBottomY, grassTop + 20);
      drag.toy.x = LS.utils.clamp(x + drag.ox, 30, maxX);
      drag.toy.y = LS.utils.clamp(y + drag.oy, minY, safeBottomY);
    } else if (drag.type === 'spawnedTreat' && drag.obj) {
      const maxX = Math.max(30, LS.state.width - 30);
      const minY = Math.min(safeBottomY, grassTop + 20);
      drag.obj.x = LS.utils.clamp(x + drag.ox, 30, maxX);
      drag.obj.y = LS.utils.clamp(y + drag.oy, minY, safeBottomY);
    } else if (drag.type === 'actor' && drag.actor) {
      const a = drag.actor, prevX = a.x;
      const maxX = Math.max(36, LS.state.width - 36);
      const minY = Math.min(safeBottomY, grassTop + 26);
      a.x = LS.utils.clamp(x + drag.ox, 36, maxX);
      a.y = LS.utils.clamp(y + drag.oy, minY, safeBottomY);
      if (Math.abs(a.x - prevX) > 1) { a.facing = a.x >= prevX ? 1 : -1; a.walkPhase += 0.35; }
    } else if (drag.type === 'moon') {
      const safeW = Math.max(1, LS.state.width);
      const safeH = Math.max(1, LS.state.height);
      const maxNy = Math.max(0.08, (horizonY - 24) / safeH);
      LS.state.moonNx = LS.utils.clamp((x + drag.ox) / safeW, 0.08, 0.92);
      LS.state.moonNy = LS.utils.clamp((y + drag.oy) / safeH, 0.08, maxNy);
      if (Math.random() < 0.38) LS.Effects.pushSparkle({ x: LS.state.moonNx * LS.state.width + (Math.random() - 0.5) * 36, y: LS.state.moonNy * LS.state.height + (Math.random() - 0.5) * 36, vx: (Math.random() - 0.5) * 34, vy: (Math.random() - 0.5) * 34, life: 0.65, maxLife: 0.65, size: 5 + Math.random() * 4, color: '#e7f5ff' });
    } else if (drag.type === 'sun') {
      const safeW = Math.max(1, LS.state.width);
      const safeH = Math.max(1, LS.state.height);
      const maxNy = Math.max(0.08, (horizonY - 24) / safeH);
      LS.state.sunNx = LS.utils.clamp((x + drag.ox) / safeW, 0.08, 0.92);
      LS.state.sunNy = LS.utils.clamp((y + drag.oy) / safeH, 0.08, maxNy);
      if (Math.random() < 0.35) LS.Effects.pushSparkle({ x: LS.state.sunNx * LS.state.width + (Math.random() - 0.5) * 40, y: LS.state.sunNy * LS.state.height + (Math.random() - 0.5) * 40, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, life: 0.55, maxLife: 0.55, size: 5 + Math.random() * 4, color: '#FFF3BF' });
    } else if (drag.type === 'rainbow') {
      const bandIdx = LS.hitRainbowBand(x, y); if (bandIdx !== -1 && bandIdx !== drag.lastBand) { drag.lastBand = bandIdx; LS.Effects.spawnRainbowBurst(x, y, bandIdx); }
    } else if (drag.type === 'cloud' && drag.cloud) {
      const maxY = Math.max(44, horizonY - 40);
      drag.cloud.x = x + drag.ox; drag.cloud.y = LS.utils.clamp(y + drag.oy, 44, maxY);
    }
  });

  function endPointer(e, isCancel = false) {
    const drag = LS.state.pointers.get(e.pointerId);
    if (drag) {
      if (drag.type === 'petToy' && drag.toy) {
        if (!hasOtherPointerHolding(e.pointerId, (d) => d.type === 'petToy' && d.toy === drag.toy)) {
          drag.toy.dragged = false;
          if (!isCancel) LS.Actors.attractPetToTreat(drag.toy, false);
        }
      }
      if (drag.type === 'spawnedTreat' && drag.obj) {
        if (!hasOtherPointerHolding(e.pointerId, (d) => d.type === 'spawnedTreat' && d.obj === drag.obj)) {
          drag.obj.dragged = false;
          if (!isCancel) LS.Actors.attractPetToTreat(drag.obj, true);
        }
      }
      if (drag.type === 'actor' && drag.actor) {
        if (!hasOtherPointerHolding(e.pointerId, (d) => d.type === 'actor' && d.actor === drag.actor)) {
          drag.actor.dragged = false;
          if (!isCancel) LS.Actors.checkActorDropInteractions(drag.actor);
        }
      }
      if (drag.type === 'moon' && !hasOtherPointerHolding(e.pointerId, (d) => d.type === 'moon')) {
        LS.state.moonDragged = false; LS.state.moonBounce = 1;
      }
      if (drag.type === 'sun' && !hasOtherPointerHolding(e.pointerId, (d) => d.type === 'sun')) {
        LS.state.sunDragged = false; LS.state.sunBounce = 1;
      }
      if (drag.type === 'cloud' && drag.cloud && !hasOtherPointerHolding(e.pointerId, (d) => d.type === 'cloud' && d.cloud === drag.cloud)) {
        drag.cloud.dragged = false;
      }
    }
    LS.state.pointers.delete(e.pointerId);
  }
  canvas.addEventListener('pointerup', (e) => endPointer(e, false));
  canvas.addEventListener('pointercancel', (e) => endPointer(e, true));

  let dockDrag = null;
  if (dockHandle && dock) {
    dockHandle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (LS.state.dockLocked || dockDrag) return;
      try { dockHandle.setPointerCapture(e.pointerId); } catch (_) {}
      const r = dock.getBoundingClientRect();
      dockDrag = { pointerId: e.pointerId, ox: e.clientX - r.left, oy: e.clientY - r.top, w: r.width, h: r.height };
    });
    dockHandle.addEventListener('pointermove', (e) => {
      if (!dockDrag || e.pointerId !== dockDrag.pointerId || LS.state.dockLocked) return;
      dockCustomPositioned = true;
      const pos = clampDockXY(e.clientX - dockDrag.ox, e.clientY - dockDrag.oy, dockDrag.w, dockDrag.h);
      dock.style.left = `${pos.left}px`;
      dock.style.top = `${pos.top}px`;
      dock.style.bottom = 'auto';
      dock.style.transform = 'none';
    });
    const endDockDrag = (e) => {
      if (dockDrag && e.pointerId === dockDrag.pointerId) dockDrag = null;
    };
    dockHandle.addEventListener('pointerup', endDockDrag);
    dockHandle.addEventListener('pointercancel', endDockDrag);
  }

  if (window.DeviceOrientationEvent) {
    window.addEventListener('deviceorientation', (e) => {
      if (typeof e.gamma === 'number') LS.state.tiltX = LS.utils.clamp(e.gamma / 30, -1, 1);
      if (typeof e.beta === 'number') LS.state.tiltY = LS.utils.clamp((e.beta - 35) / 30, -1, 1);
    }, { passive: true });
  }

  weatherBtns.forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation(); if (LS.state.dockLocked) return;
    LS.Sound.init(); syncWakeLock(); setWeather(btn.dataset.weather);
  }));

  if (muteBtn && muteIcon) {
    muteBtn.addEventListener('click', (e) => {
      e.stopPropagation(); LS.Sound.init(); LS.state.muted = !LS.state.muted;
      muteBtn.classList.toggle('muted', LS.state.muted);
      muteBtn.setAttribute('aria-pressed', String(LS.state.muted));
      muteBtn.setAttribute('aria-label', LS.state.muted ? 'Unmute sound' : 'Mute sound');
      muteIcon.innerHTML = LS.state.muted
        ? '<path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/>'
        : '<path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/>';
    });
  }

  const CIRCUMFERENCE = holdCircle && holdCircle.r && holdCircle.r.baseVal
    ? 2 * Math.PI * holdCircle.r.baseVal.value
    : 150.8;
  if (holdCircle) {
    holdCircle.style.strokeDasharray = String(CIRCUMFERENCE);
    holdCircle.style.strokeDashoffset = String(CIRCUMFERENCE);
  }
  let holdStart = 0, holdRaf = 0, holdPointerId = null;

  function cancelHold() {
    holdStart = 0;
    holdPointerId = null;
    if (holdRaf) cancelAnimationFrame(holdRaf);
    holdRaf = 0;
    if (holdCircle) holdCircle.style.strokeDashoffset = String(CIRCUMFERENCE);
  }

  function isDrawerOpen() {
    return Boolean(drawer && !drawer.classList.contains('hidden'));
  }

  function setDrawerOpen(open) {
    if (!drawer) return;
    drawer.classList.toggle('hidden', !open);
    drawer.setAttribute('aria-hidden', String(!open));
    drawer.inert = !open;
    if (lockBtn) lockBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      if (closeDrawerBtn) closeDrawerBtn.focus();
    } else if (lockBtn) {
      lockBtn.focus();
    }
  }

  function stepHold(ts) {
    const p = Math.min(1, (ts - holdStart) / 2000);
    if (holdCircle) holdCircle.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - p));
    if (p >= 1) {
      cancelHold();
      setDrawerOpen(!isDrawerOpen());
    } else {
      holdRaf = requestAnimationFrame(stepHold);
    }
  }

  if (lockBtn) {
    lockBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      cancelHold();
      holdPointerId = e.pointerId;
      holdStart = performance.now();
      holdRaf = requestAnimationFrame(stepHold);
    });
    const endHold = (e) => {
      if (holdPointerId === null || e.pointerId === holdPointerId) cancelHold();
    };
    lockBtn.addEventListener('pointerup', endHold);
    lockBtn.addEventListener('pointerleave', endHold);
    lockBtn.addEventListener('pointercancel', endHold);
    lockBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.detail === 0) setDrawerOpen(!isDrawerOpen());
    });
  }

  if (closeDrawerBtn) {
    closeDrawerBtn.addEventListener('click', () => setDrawerOpen(false));
  }

  document.addEventListener('keydown', (e) => {
    if (!isDrawerOpen() || !drawer) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      setDrawerOpen(false);
      return;
    }
    if (e.key === 'Tab') {
      const focusables = drawer.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  if (volSlider && volVal) {
    volSlider.addEventListener('input', () => {
      LS.state.volume = Number(volSlider.value) / 100;
      const txt = `${volSlider.value}%`;
      volVal.textContent = txt;
      volSlider.setAttribute('aria-valuetext', txt);
    });
  }
  if (motionSlider && motionVal) {
    motionSlider.addEventListener('input', () => {
      LS.state.motionScale = Number(motionSlider.value) / 100;
      const txt = `${motionSlider.value}%`;
      motionVal.textContent = txt;
      motionSlider.setAttribute('aria-valuetext', txt);
    });
  }

  if (bedtimeToggle) {
    bedtimeToggle.addEventListener('click', () => {
      LS.Sound.init();
      // If moonLow is driving bedtime while bedtimeManual is off, clicking turns bedtime OFF cleanly
      if (LS.state.bedtimeLevel > 0.5 && !LS.state.bedtimeManual) {
        LS.state.bedtimeManual = false;
        LS.state.moonNy = 0.18;
        lastBedtimeVisual = 'off';
        setToggleVisual(bedtimeToggle, false);
        LS.Actors.updateFamilyEmotions(LS.state.weather);
        return;
      }
      LS.state.bedtimeManual = !LS.state.bedtimeManual;
      lastBedtimeVisual = LS.state.bedtimeManual ? 'on' : 'off';
      setToggleVisual(bedtimeToggle, LS.state.bedtimeManual);
      if (!LS.state.bedtimeManual) {
        LS.state.moonNy = 0.18; // Lift moon back up if user turned bedtime off
        LS.Actors.updateFamilyEmotions(LS.state.weather);
      }
    });
  }

  if (wakeLockToggle) {
    wakeLockToggle.addEventListener('click', () => {
      LS.state.wakeLockEnabled = !LS.state.wakeLockEnabled;
      setToggleVisual(wakeLockToggle, LS.state.wakeLockEnabled);
      syncWakeLock();
    });
  }

  if (dockLockToggle && dock && dockHandle) {
    dockLockToggle.addEventListener('click', () => {
      LS.state.dockLocked = !LS.state.dockLocked;
      if (LS.state.dockLocked) dockDrag = null;
      setToggleVisual(dockLockToggle, LS.state.dockLocked);
      dock.classList.toggle('locked', LS.state.dockLocked);
      dockHandle.textContent = LS.state.dockLocked ? '🔒' : '⋮⋮';
      weatherBtns.forEach((btn) => btn.setAttribute('aria-disabled', String(LS.state.dockLocked)));
    });
  }

  if (fullscreenToggle) {
    fullscreenToggle.addEventListener('click', () => {
      if (!getFullscreenElement()) {
        const req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
        if (req) {
          Promise.resolve(req.call(document.documentElement)).catch((err) => {
            console.warn('[Fullscreen] enter failed:', err);
          });
        }
      } else {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) {
          Promise.resolve(exit.call(document)).catch((err) => {
            console.warn('[Fullscreen] exit failed:', err);
          });
        }
      }
    });
    document.addEventListener('fullscreenchange', updateFsButton);
    document.addEventListener('webkitfullscreenchange', updateFsButton);
    document.addEventListener('fullscreenerror', (e) => console.warn('[Fullscreen] error:', e));
    updateFsButton();
  }

  if (demoToggle) {
    demoToggle.addEventListener('click', () => {
      LS.state.autoDemo = !LS.state.autoDemo;
      LS.state.demoTimer = 0;
      setToggleVisual(demoToggle, LS.state.autoDemo);
    });
  }
  if (resetDockBtn) resetDockBtn.addEventListener('click', resetDockPosition);

  let rafId = 0, lastTime = performance.now();

  function startLoop() {
    if (rafId || document.hidden) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  document.addEventListener('visibilitychange', () => {
    LS.Sound.setSuspended(document.hidden);
    if (document.hidden) {
      cancelHold();
      stopLoop();
    } else {
      syncWakeLock();
      startLoop();
    }
  });

  function loop(now) {
    rafId = 0;
    if (document.hidden) return;
    try {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      update(dt);
      LS.Renderer.render(ctx);
    } catch (err) {
      console.error('[LittleSky] Frame error:', err);
    }
    if (!document.hidden) rafId = requestAnimationFrame(loop);
  }

  window.addEventListener('resize', scheduleResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', () => {
    if (orientationTimer) clearTimeout(orientationTimer);
    orientationTimer = setTimeout(() => {
      orientationTimer = 0;
      scheduleResize();
    }, 120);
  });
  window.addEventListener('beforeunload', () => {
    stopLoop();
    cancelHold();
    if (resizeRaf) { cancelAnimationFrame(resizeRaf); resizeRaf = 0; }
    if (orientationTimer) { clearTimeout(orientationTimer); orientationTimer = 0; }
    if (resetBtnTimer) { clearTimeout(resetBtnTimer); resetBtnTimer = 0; }
  });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          console.info(`[SW] state: ${installing.state}`);
        });
      });
    }).catch((err) => {
      console.warn('[SW] registration failed:', err);
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      console.info('[SW] controller updated.');
    });
  }

  if (!('wakeLock' in navigator) || typeof navigator.wakeLock.request !== 'function') {
    syncWakeLock();
  }

  resize();
  LS.seedWorld();
  LS.Effects.seedBiomeCritters(LS.state.weather);
  LS.Assets.loadBackdrops();
  for (let i = 0; i < 3; i++) LS.Effects.spawnBubble();
  startLoop();
})();
