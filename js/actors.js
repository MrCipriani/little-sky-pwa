(() => {
  'use strict';
  const LS = (window.LittleSky = window.LittleSky || {});

  function getBedtimeSpot(actorId) {
    const s = LS.state;
    const { grassTop, worldScale, safeBottomY } = LS.getLayoutMetrics();
    const cx = s.width * 0.50;
    const minCy = Math.min(safeBottomY, grassTop + 42);
    const maxCy = Math.max(minCy, safeBottomY - 12);
    const cy = LS.utils.clamp(grassTop + 92 * worldScale, minCy, maxCy);
    const offsets = {
      dad:      { dx: -102 * worldScale, dy: -10 * worldScale, face:  1 },
      mum:      { dx:  -54 * worldScale, dy: -10 * worldScale, face:  1 },
      izzy:     { dx:    0,              dy: -10 * worldScale, face:  1 },
      zac:      { dx:   54 * worldScale, dy: -10 * worldScale, face: -1 },
      corina:   { dx:  102 * worldScale, dy: -10 * worldScale, face: -1 },
      daisy:    { dx: -124 * worldScale, dy:  16 * worldScale, face:  1 },
      victoria: { dx:  -46 * worldScale, dy:   8 * worldScale, face:  1 },
      henry:    { dx:   -4 * worldScale, dy:  12 * worldScale, face:  1 },
      eliza:    { dx:   44 * worldScale, dy:   8 * worldScale, face: -1 },
      tino:     { dx:  124 * worldScale, dy:  16 * worldScale, face: -1 }
    };
    const o = offsets[actorId] || { dx: 0, dy: 0, face: 1 };
    const maxX = Math.max(38, s.width - 38);
    const minY = Math.min(safeBottomY, grassTop + 34);
    return {
      x: LS.utils.clamp(cx + o.dx, 38, maxX),
      y: LS.utils.clamp(cy + o.dy, minY, safeBottomY),
      face: o.face
    };
  }

  function interruptFamilyToward(x, y) {
    const s = LS.state;
    if (s.bedtimeLevel > 0.5) return; // Keep bedtime calm!
    const { grassTop, safeBottomY } = LS.getLayoutMetrics();
    const gy = LS.utils.clamp(y, grassTop + 32, safeBottomY);
    const candidates = s.actors.filter((a) => !a.dragged && !a.playMode);
    candidates.sort((a, b) => Math.hypot(a.x - x, a.y - gy) - Math.hypot(b.x - x, b.y - gy));
    candidates.slice(0, 3).forEach((a, idx) => {
      const offset = (idx - 1) * 46;
      a.targetX = LS.utils.clamp(x + offset, 40, s.width - 40);
      a.targetY = LS.utils.clamp(gy + (idx === 0 ? 10 : 22), grassTop + 32, safeBottomY);
      a.cheer = 1.0;
      a.jump = a.id === 'henry' ? 0.3 : 0.85;
      a.partnerId = null;
      a.socialTimer = 4.2;
    });
  }

  // Trigger Daisy or Tino to munch a treat or pounce on a yarn ball!
  function attractPetToTreat(treatObj, isSpawned = false) {
    const s = LS.state;
    if (s.bedtimeLevel > 0.65) return false;
    const { worldScale } = LS.getLayoutMetrics();
    const daisy = LS.getActor('daisy'), tino = LS.getActor('tino');
    const type = treatObj.type;

    const daisyLoves = type === 'dogBone' || type === 'cupcake' || type === 'watermelon';
    const tinoLoves  = type === 'yarnBall' || type === 'cupcake' || type === 'watermelon';

    let chosen = null;
    if (type === 'dogBone' && daisy && !daisy.dragged) chosen = daisy;
    else if (type === 'yarnBall' && tino && !tino.dragged) chosen = tino;
    else {
      const opts = [];
      if (daisyLoves && daisy && !daisy.dragged) opts.push(daisy);
      if (tinoLoves && tino && !tino.dragged) opts.push(tino);
      opts.sort((a, b) => Math.hypot(a.x - treatObj.x, a.y - treatObj.y) - Math.hypot(b.x - treatObj.x, b.y - treatObj.y));
      chosen = opts[0] || null;
    }
    if (!chosen) return false;

    const dist = Math.hypot(chosen.x - treatObj.x, chosen.y - treatObj.y);
    if (dist > 220 * worldScale && type !== 'dogBone' && type !== 'yarnBall') return false;

    chosen.playMode = null;
    chosen.partnerId = null;
    chosen.targetX = LS.utils.clamp(treatObj.x + (chosen.x < treatObj.x ? -22 : 22), 36, s.width - 36);
    chosen.targetY = treatObj.y;
    chosen.treatTarget = { obj: treatObj, type, isSpawned };
    chosen.emotion = type === 'yarnBall' ? 'pounce!' : 'treat!!';
    chosen.labelTimer = 3.2;
    chosen.jump = 0.7;
    return true;
  }

  function startDadPushSwing(pusherId) {
    const s = LS.state;
    const rider = s.actors.find((x) => x.playMode === 'swing');
    const preferred = pusherId ? LS.getActor(pusherId) : null;
    const pusher = (preferred && !preferred.dragged) ? preferred : (LS.getActor('dad') && !LS.getActor('dad').dragged ? LS.getActor('dad') : LS.getActor('zac'));
    if (!rider || !pusher || pusher.dragged) return;
    const { grassTop, worldScale } = LS.getLayoutMetrics();
    const { swing } = LS.getPlaygroundAnchors(grassTop, worldScale);
    pusher.playMode = 'pushSwing';
    pusher.playDuration = Math.max(3.5, rider.playTimer + 0.4); pusher.playTimer = pusher.playDuration;
    pusher.playAnchorX = swing.x - 30 * swing.S; pusher.playAnchorY = swing.y + 4 * worldScale;
    pusher.facing = 1; pusher.emotion = 'push!'; pusher.labelTimer = 3.2;
    rider.playTimer = Math.max(rider.playTimer, 5.2); rider.emotion = 'higher!!'; rider.labelTimer = 3.4;
    s.dadPushBoost = 1.0;
    LS.Effects.spawnHeart(swing.x, swing.y - 54 * worldScale);
    LS.Sound.playGiggle();
  }

  function startHenryDuckRide() {
    const s = LS.state, henry = LS.getActor('henry'), mum = LS.getActor('mum');
    if (!henry || henry.dragged) return;
    const { grassTop, worldScale } = LS.getLayoutMetrics(), pt = s.playgroundToys;
    const dx = pt.duck.nx * s.width, dy = grassTop + pt.duck.yOff * worldScale;
    henry.playMode = 'duckRide'; henry.playDuration = 6.0; henry.playTimer = 6.0;
    henry.playAnchorX = dx; henry.playAnchorY = dy;
    henry.facing = 1; henry.emotion = 'quack!'; henry.labelTimer = 3.4;
    pt.duck.rockVel = 7.2; LS.Sound.playGiggle();
    if (mum && !mum.dragged && !mum.playMode) {
      mum.playMode = 'cheerDuck'; mum.playDuration = 6.0; mum.playTimer = 6.0;
      mum.playAnchorX = dx - 44 * worldScale; mum.playAnchorY = dy + 8 * worldScale;
      mum.facing = 1; mum.emotion = 'yay Henry!'; mum.labelTimer = 3.4;
      LS.Effects.spawnHeart(dx - 16 * worldScale, dy - 42 * worldScale);
    }
  }

  function startHenryWagonRide() {
    const s = LS.state, henry = LS.getActor('henry'), mum = LS.getActor('mum'), dad = LS.getActor('dad');
    if (!henry || henry.dragged) return;
    const { grassTop, worldScale } = LS.getLayoutMetrics(), pt = s.playgroundToys;
    const wx = pt.wagon.nx * s.width, wy = grassTop + pt.wagon.yOff * worldScale;
    henry.playMode = 'wagonRide'; henry.playDuration = 5.5; henry.playTimer = 5.5;
    henry.playAnchorX = wx; henry.playAnchorY = wy;
    henry.emotion = 'beep beep!'; henry.labelTimer = 3.2; pt.wagon.shake = 1.0;
    const helper = (mum && !mum.dragged && !mum.playMode) ? mum : ((dad && !dad.dragged && !dad.playMode) ? dad : null);
    if (helper) {
      helper.playMode = 'cheerWagon'; helper.playDuration = 5.5; helper.playTimer = 5.5;
      helper.playAnchorX = wx + 46 * worldScale; helper.playAnchorY = wy + 4 * worldScale;
      helper.facing = -1; helper.emotion = 'zoom!'; helper.labelTimer = 3.0;
    }
    LS.Sound.playGiggle();
  }

  function startDaisyBallChase() {
    const s = LS.state, daisy = LS.getActor('daisy'), pt = s.playgroundToys;
    pt.ball.vx = (Math.random() > 0.5 ? 1 : -1) * 210; pt.ball.bounce = 1.0;
    if (daisy && !daisy.dragged) {
      daisy.playMode = 'chaseBall'; daisy.playDuration = 4.5; daisy.playTimer = 4.5;
      daisy.emotion = 'woof!!'; daisy.labelTimer = 3.0;
    }
    LS.Sound.playPop(440); LS.Sound.playBark();
  }

  function startTinoGymPerch() {
    const tino = LS.getActor('tino');
    if (!tino || tino.dragged) return;
    const { grassTop, worldScale } = LS.getLayoutMetrics(), { gym } = LS.getPlaygroundAnchors(grassTop, worldScale);
    tino.playMode = 'perchGym'; tino.playDuration = 6.5; tino.playTimer = 6.5;
    tino.playAnchorX = gym.x + 12 * gym.S; tino.playAnchorY = gym.y - 64 * gym.S;
    tino.emotion = 'purr!'; tino.labelTimer = 3.2; LS.Sound.playMeow();
  }

  function checkActorDropInteractions(actor) {
    if (LS.state.weather !== 'playground' || LS.state.bedtimeLevel > 0.5) return;
    const { grassTop, worldScale } = LS.getLayoutMetrics();
    const { swing, slide, gym } = LS.getPlaygroundAnchors(grassTop, worldScale);
    const pt = LS.state.playgroundToys;
    const swingRider = LS.state.actors.find((x) => x.playMode === 'swing');

    if ((actor.id === 'dad' || actor.id === 'zac') && swingRider && Math.hypot(actor.x - swing.x, actor.y - swing.y) < 110 * worldScale) { startDadPushSwing(actor.id); return; }
    if (actor.id === 'victoria' || actor.id === 'eliza') {
      if (!swingRider && Math.hypot(actor.x - swing.x, actor.y - (swing.y - 24 * worldScale)) < swing.r) { actor.playMode = 'swing'; actor.playDuration = 6.5; actor.playTimer = 6.5; actor.playAnchorX = swing.x; actor.playAnchorY = swing.y; actor.emotion = 'wheee!'; actor.labelTimer = 3.2; LS.Sound.playChime(4, 0.3); return; }
      if (Math.hypot(actor.x - slide.x, actor.y - (slide.y - 24 * worldScale)) < slide.r) { actor.playMode = 'slide'; actor.playDuration = 1.35; actor.playTimer = 1.35; actor.playAnchorX = slide.x; actor.playAnchorY = slide.y; actor.emotion = 'woosh!'; actor.labelTimer = 2.6; LS.Sound.playPop(540); return; }
      if (Math.hypot(actor.x - gym.x, actor.y - (gym.y - 24 * worldScale)) < gym.r) { actor.playMode = 'climb'; actor.playDuration = 5.0; actor.playTimer = 5.0; actor.playAnchorX = gym.x; actor.playAnchorY = gym.y; actor.emotion = 'up high!'; actor.labelTimer = 3.2; LS.Sound.playChime(6, 0.3); return; }
    }
    if (actor.id === 'izzy') {
      if (Math.hypot(actor.x - slide.x, actor.y - (slide.y - 24 * worldScale)) < slide.r) { actor.playMode = 'slide'; actor.playDuration = 1.35; actor.playTimer = 1.35; actor.playAnchorX = slide.x; actor.playAnchorY = slide.y; actor.emotion = 'woosh!'; actor.labelTimer = 2.6; LS.Sound.playPop(540); return; }
      if (Math.hypot(actor.x - gym.x, actor.y - (gym.y - 24 * worldScale)) < gym.r) { actor.playMode = 'climb'; actor.playDuration = 5.0; actor.playTimer = 5.0; actor.playAnchorX = gym.x; actor.playAnchorY = gym.y; actor.emotion = 'up high!'; actor.labelTimer = 3.2; LS.Sound.playChime(6, 0.3); return; }
    }
    if (actor.id === 'henry') {
      const dx = pt.duck.nx * LS.state.width, dy = grassTop + pt.duck.yOff * worldScale;
      if (Math.hypot(actor.x - dx, actor.y - dy) < 62 * worldScale) { startHenryDuckRide(); return; }
      const wx = pt.wagon.nx * LS.state.width, wy = grassTop + pt.wagon.yOff * worldScale;
      if (Math.hypot(actor.x - wx, actor.y - wy) < 62 * worldScale) { startHenryWagonRide(); return; }
    }
    if (actor.id === 'daisy') {
      const bx = pt.ball.nx * LS.state.width, by = grassTop + pt.ball.yOff * worldScale;
      if (Math.hypot(actor.x - bx, actor.y - by) < 70 * worldScale) { startDaisyBallChase(); return; }
    }
    if (actor.id === 'tino') {
      if (Math.hypot(actor.x - gym.x, actor.y - (gym.y - 24 * worldScale)) < gym.r * 1.1) { startTinoGymPerch(); return; }
    }
  }

  function updateFamilyEmotions(mode) {
    for (const a of LS.state.actors) {
      a.playMode = null; a.playTimer = 0; a.treatTarget = null;
      if (LS.state.bedtimeLevel > 0.5) { a.emotion = 'sleepy~'; }
      else if (mode === 'stormy') { a.emotion = 'cozy'; a.shiver = 0.7; }
      else if (mode === 'snowy') { a.emotion = 'bundled!'; a.shiver = 1.0; a.jump = 0.6; }
      else if (mode === 'windy') { a.emotion = 'breezy!'; a.wave = 1.0; }
      else if (mode === 'beach') { a.emotion = 'beach!'; a.cheer = 1.0; a.jump = 0.8; }
      else if (mode === 'playground') { a.emotion = 'play!'; a.cheer = 1.1; a.jump = 0.9; }
      else if (mode === 'rainbow') { a.emotion = 'picnic!'; a.wave = 1.2; a.cheer = 0.9; }
      else if (mode === 'fireworks') { a.emotion = 'wow!'; a.cheer = 1.4; a.jump = 0.9; }
      else { a.emotion = 'happy'; a.wave = 0.9; }
      a.labelTimer = 2.6;
    }
  }

  function updateFamilySocial(dt, m) {
    const s = LS.state;
    const { grassTop, worldScale, safeBottomY } = LS.getLayoutMetrics();
    const { slide } = LS.getPlaygroundAnchors(grassTop, worldScale);
    const swingRider = s.actors.find((x) => x.playMode === 'swing');
    const dad = LS.getActor('dad'), zac = LS.getActor('zac');

    // Bedtime Cuddle Routine when Bedtime Lullaby is active!
    if (s.bedtimeLevel > 0.5) {
      s.dadPushBoost = LS.utils.lerp(s.dadPushBoost, 0, dt * 4);
      for (const a of s.actors) {
        if (a.cheer > 0) a.cheer = Math.max(0, a.cheer - dt * 1.4);
        if (a.jump > 0) a.jump = Math.max(0, a.jump - dt * 2.5);
        if (a.wave > 0) a.wave = Math.max(0, a.wave - dt * 1.4);
        if (a.labelTimer > 0) a.labelTimer = Math.max(0, a.labelTimer - dt);
        if (a.dragged) continue;
        a.playMode = null; a.treatTarget = null;
        const spot = getBedtimeSpot(a.id);
        const dx = spot.x - a.x, dy = spot.y - a.y, dist = Math.hypot(dx, dy);
        if (dist > 6) {
          a.facing = dx >= 0 ? 1 : -1;
          const step = Math.min(dist, a.speed * 0.85 * dt * m);
          a.x += (dx / dist) * step; a.y += (dy / dist) * step;
          a.walkPhase += dt * 7 * m;
          a.emotion = 'yawn~';
        } else {
          a.facing = spot.face;
          a.emotion = 'zzz~';
          a.sleepZTimer -= dt;
          if (a.sleepZTimer <= 0) {
            a.sleepZTimer = 2.4 + Math.random() * 2.4;
            const zH = (a.id === 'dad' || a.id === 'mum' || a.id === 'zac' || a.id === 'corina') ? 62 : (a.id === 'izzy' ? 54 : (a.id === 'victoria' || a.id === 'eliza' ? 48 : 26));
            LS.Effects.spawnSleepZ(a.x + a.facing * 8, a.y - zH * worldScale);
            if (Math.random() < 0.25) LS.Effects.spawnHeart(a.x, a.y - 38 * worldScale);
          }
        }
      }
      return;
    }

    const activePusher = (dad && dad.playMode === 'pushSwing') ? dad : ((zac && zac.playMode === 'pushSwing') ? zac : null);
    if (s.weather === 'playground' && swingRider && !activePusher && swingRider.playTimer < 4.8 && swingRider.playTimer > 1.8) {
      if (dad && !dad.dragged && !dad.playMode) startDadPushSwing('dad');
      else if (zac && !zac.dragged && !zac.playMode) startDadPushSwing('zac');
    }
    const isPushing = Boolean(swingRider && activePusher);
    s.dadPushBoost = LS.utils.lerp(s.dadPushBoost, isPushing ? 1 : 0, dt * 3.5);

    for (const a of s.actors) {
      if (a.cheer > 0) a.cheer = Math.max(0, a.cheer - dt * 0.9);
      if (a.jump > 0) a.jump = Math.max(0, a.jump - dt * 2.2);
      if (a.wave > 0) a.wave = Math.max(0, a.wave - dt * 0.8);
      if (a.shiver > 0) a.shiver = Math.max(0, a.shiver - dt * 0.35);
      if (a.labelTimer > 0) a.labelTimer = Math.max(0, a.labelTimer - dt);
      if (a.dragged) continue;

      if (a.playMode) {
        a.playTimer -= dt;
        if (a.playMode === 'duckRide') {
          if (Math.abs(s.playgroundToys.duck.rockVel) < 2.2) s.playgroundToys.duck.rockVel = 5.4 * Math.sign(Math.sin(s.time * 4) || 1);
        } else if (a.playMode === 'wagonRide') {
          s.playgroundToys.wagon.shake = Math.max(s.playgroundToys.wagon.shake, 0.35);
        } else if (a.playMode === 'chaseBall') {
          const pt = s.playgroundToys, bx = pt.ball.nx * s.width, by = grassTop + pt.ball.yOff * worldScale;
          const dx = bx - a.x, dy = by - a.y, dist = Math.hypot(dx, dy);
          if (dist > 22 * worldScale) {
            a.facing = dx >= 0 ? 1 : -1;
            const step = Math.min(dist, a.speed * 1.35 * dt * m);
            a.x += (dx / dist) * step; a.y += (dy / dist) * step; a.walkPhase += dt * 15 * m;
          } else {
            pt.ball.vx = (a.facing || 1) * 185; pt.ball.bounce = 0.95; a.jump = 0.7; LS.Sound.playPop(420);
          }
        } else if (a.playMode === 'pushSwing') {
          if (s.swingAngle < -0.45 && Math.random() < dt * 2.4) LS.Effects.spawnHeart(a.playAnchorX + 26 * worldScale, a.playAnchorY - 56 * worldScale);
        } else if (a.playMode === 'munching') {
          if (Math.random() < dt * 3.5) LS.Effects.spawnCrumbs(a.x + a.facing * 18 * worldScale, a.y - 16 * worldScale, a.treatType === 'watermelon' ? '#ff6b6b' : '#f4d58d');
        }

        if (a.playTimer <= 0) {
          const endedMode = a.playMode;
          a.playMode = null; a.treatType = null; a.jump = 0.85; a.cheer = 0.9;
          if (endedMode === 'slide') {
            a.x = LS.utils.clamp(slide.x + 48 * slide.S, 44, s.width - 44);
            a.y = LS.utils.clamp(slide.y + 12 * slide.S, grassTop + 34, safeBottomY);
          } else if (endedMode !== 'chaseBall' && endedMode !== 'munching') {
            a.x = LS.utils.clamp(a.playAnchorX + (a.id === 'dad' || a.id === 'zac' ? -24 : 38) * worldScale, 44, s.width - 44);
            a.y = LS.utils.clamp(a.playAnchorY + 18 * worldScale, grassTop + 34, safeBottomY);
          }
        }
        continue;
      }

      if (a.targetX !== null) {
        const dx = a.targetX - a.x, dy = (a.targetY ?? a.y) - a.y, dist = Math.hypot(dx, dy);
        if (dist > 6) {
          a.facing = dx >= 0 ? 1 : -1;
          const spd = a.treatTarget ? a.speed * 1.35 : a.speed;
          const step = Math.min(dist, spd * dt * m);
          a.x += (dx / dist) * step; a.y += (dy / dist) * step;
          a.walkPhase += dt * (a.id === 'henry' ? 7 : 11) * m;
        } else {
          a.targetX = null; a.targetY = null;
          // Arrived at a pet treat or toy!
          if (a.treatTarget) {
            const tt = a.treatTarget;
            a.treatTarget = null;
            if (tt.type === 'yarnBall') {
              // Tino playfully bats the yarn ball across the grass + purrs!
              if (tt.obj) { tt.obj.vx = (a.facing || 1) * 165; tt.obj.bounce = 0.8; }
              a.emotion = 'purr~!'; a.labelTimer = 3.0; a.jump = 0.9;
              LS.Effects.spawnHeart(a.x, a.y - 38 * worldScale);
              LS.Sound.playPurr();
            } else {
              // Daisy or Tino munches the bone / cupcake / watermelon!
              a.playMode = 'munching'; a.playDuration = 1.6; a.playTimer = 1.6;
              a.treatType = tt.type;
              a.emotion = 'yum!!'; a.labelTimer = 3.2; a.jump = 0.7;
              LS.Effects.spawnHeart(a.x, a.y - 38 * worldScale);
              LS.Effects.spawnHeart(a.x + 14, a.y - 46 * worldScale);
              LS.Effects.spawnCrumbs(a.x + a.facing * 16 * worldScale, a.y - 16 * worldScale, tt.type === 'watermelon' ? '#ff6b6b' : '#f4d58d');
              LS.Sound.playMunch();
              if (a.id === 'daisy') LS.Sound.playBark();
              else if (a.id === 'tino') LS.Sound.playPurr();
              // Consume spawned food treats cleanly
              if (tt.isSpawned && tt.obj) {
                tt.obj.exiting = true; tt.obj.exitProgress = 0.45;
              } else if (tt.obj) {
                tt.obj.bounce = 0.9;
              }
            }
            continue;
          }
          if (a.partnerId) {
            const partner = LS.getActor(a.partnerId);
            if (partner && !partner.dragged && Math.hypot(partner.x - a.x, partner.y - a.y) < 76) {
              LS.Effects.spawnHeart((a.x + partner.x) * 0.5, Math.min(a.y, partner.y) - 44);
              a.wave = 1.0; partner.wave = 1.0;
              a.jump = a.id === 'henry' ? 0.25 : 0.65;
              partner.jump = partner.id === 'henry' ? 0.25 : 0.65;
            }
            a.partnerId = null;
          }
        }
        continue;
      }

      a.socialTimer -= dt;
      if (a.socialTimer <= 0) {
        a.socialTimer = 3.2 + Math.random() * 3.5;
        const others = s.actors.filter((o) => o.id !== a.id && !o.dragged && !o.playMode);
        if (others.length) {
          const partner = others[Math.floor(Math.random() * others.length)];
          a.partnerId = partner.id;
          const side = a.x < partner.x ? -36 : 36;
          a.targetX = LS.utils.clamp(partner.x + side, 40, s.width - 40);
          a.targetY = LS.utils.clamp(partner.y + (Math.random() - 0.5) * 18, grassTop + 32, safeBottomY);
        }
      }
    }
  }

  const INK = '#2b2420';
  function fillStroke(ctx, fillStyle, lineW = 1.5, strokeStyle = INK) {
    ctx.fillStyle = fillStyle; ctx.fill();
    ctx.lineWidth = lineW; ctx.strokeStyle = strokeStyle; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  }

  function drawLimb(ctx, x1, y1, x2, y2, innerCol, width) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = width + 2.4;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = innerCol; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  function drawUmbrellaHeld(ctx, x, y, color, scale = 1) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -35); ctx.stroke();
    const g = ctx.createRadialGradient(-6, -42, 3, 0, -32, 26);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.28, color); g.addColorStop(1, '#2b2d42');
    ctx.beginPath(); ctx.arc(0, -32, 24, Math.PI, 0); ctx.closePath();
    fillStroke(ctx, g, 1.6); ctx.restore();
  }

  function drawGoldenLabrador(ctx, a, isSnow, stride, isSleeping) {
    if (isSleeping) {
      // Curled-up sleeping Golden Labrador with gentle breathing!
      const breathe = 1 + Math.sin(LS.state.time * 2.2) * 0.04;
      ctx.save(); ctx.scale(breathe, 1 / breathe);
      const coat = ctx.createRadialGradient(-2, -12, 3, 0, -10, 20);
      coat.addColorStop(0, '#fae4bc'); coat.addColorStop(0.7, '#e4aa52'); coat.addColorStop(1, '#c0822d');
      ctx.beginPath(); ctx.ellipse(0, -9, 19, 11, 0, 0, Math.PI * 2); fillStroke(ctx, coat, 1.6);
      // Tucked head on paws
      ctx.beginPath(); ctx.arc(12, -10, 8.2, 0, Math.PI * 2); fillStroke(ctx, '#f6d7a0', 1.5);
      ctx.beginPath(); ctx.ellipse(8.5, -8, 3.8, 6.2, 0.25, 0, Math.PI * 2); fillStroke(ctx, '#be802b', 1.3);
      // Closed peaceful eye + nose
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(15, -10.5, 2.4, 0.15, Math.PI - 0.15); ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(20, -9.5, 2.0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }

    const wag = Math.sin(LS.state.time * (a.playMode === 'munching' ? 22 : 14)) * 9;
    drawLimb(ctx, -10, -10, -10 - stride * 0.65, 1, '#c88c3a', 4.4);
    drawLimb(ctx, 8, -10, 8 + stride * 0.65, 1, '#c88c3a', 4.4);

    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 7.4;
    ctx.beginPath(); ctx.moveTo(-14, -14); ctx.quadraticCurveTo(-26, -20 + wag * 0.5, -24, -29 + wag); ctx.stroke();
    ctx.strokeStyle = '#e6ad54'; ctx.lineWidth = 4.8;
    ctx.beginPath(); ctx.moveTo(-14, -14); ctx.quadraticCurveTo(-26, -20 + wag * 0.5, -24, -29 + wag); ctx.stroke();

    const coat = ctx.createLinearGradient(-18, -24, 18, -6);
    coat.addColorStop(0, '#f9e3b8'); coat.addColorStop(0.55, '#e6ae55'); coat.addColorStop(1, '#c48632');
    ctx.beginPath(); ctx.ellipse(0, -15, 17, 9.5, 0, 0, Math.PI * 2); fillStroke(ctx, coat, 1.6);
    ctx.fillStyle = '#fdf0d5'; ctx.beginPath(); ctx.ellipse(11, -13.5, 6.5, 5.5, 0.25, 0, Math.PI * 2); ctx.fill();

    drawLimb(ctx, -6, -9, -6 + stride * 0.8, 1.5, '#e6ae55', 4.4);
    drawLimb(ctx, 11, -9, 11 - stride * 0.8, 1.5, '#e6ae55', 4.4);

    if (isSnow) {
      ctx.beginPath(); ctx.roundRect(-12, -23, 20, 14, 5); fillStroke(ctx, '#d6336c', 1.4);
      ctx.fillStyle = '#ffd43b'; ctx.fillRect(-10.5, -18, 17, 3);
    }

    ctx.strokeStyle = '#e03131'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(9, -18); ctx.lineTo(17, -15); ctx.stroke();
    ctx.beginPath(); ctx.arc(16.5, -13, 2.3, 0, Math.PI * 2); fillStroke(ctx, '#ffd43b', 1.0);

    const headBob = a.playMode === 'munching' ? Math.sin(LS.state.time * 20) * 3 : 0;
    const headGrad = ctx.createRadialGradient(13, -25 + headBob, 2, 15, -22 + headBob, 11);
    headGrad.addColorStop(0, '#fae4bc'); headGrad.addColorStop(1, '#d89b42');
    ctx.beginPath(); ctx.ellipse(22.5, -20.8 + headBob, 5.8, 4.3, 0, 0, Math.PI * 2); fillStroke(ctx, '#f5d498', 1.4);
    ctx.beginPath(); ctx.arc(15, -23 + headBob, 9.2, 0, Math.PI * 2); fillStroke(ctx, headGrad, 1.6);
    ctx.beginPath(); ctx.ellipse(10, -20.5 + headBob, 4.2, 7.2, 0.22, 0, Math.PI * 2); fillStroke(ctx, '#c1822d', 1.4);
    ctx.beginPath(); ctx.ellipse(23.5, -16.8 + headBob, 2.1, 3.0, 0.18, 0, Math.PI * 2); fillStroke(ctx, '#ff8787', 1.0);
    ctx.fillStyle = '#1f1b18';
    ctx.beginPath(); ctx.arc(18.5, -24.4 + headBob, 2.0, 0, Math.PI * 2); ctx.arc(26.8, -22.0 + headBob, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(19.1, -25.1 + headBob, 0.7, 0, Math.PI * 2); ctx.fill();
  }

  function drawNorwegianForestCat(ctx, a, isSnow, stride, isSleeping) {
    if (isSleeping) {
      // Fluffy curled-up Norwegian Forest Cat sleep ball!
      const breathe = 1 + Math.sin(LS.state.time * 2.5 + 1) * 0.045;
      ctx.save(); ctx.scale(breathe, 1 / breathe);
      const bodyGrad = ctx.createRadialGradient(-2, -11, 2, 0, -9, 17);
      bodyGrad.addColorStop(0, '#856244'); bodyGrad.addColorStop(0.55, '#626870'); bodyGrad.addColorStop(1, '#282b30');
      ctx.beginPath(); ctx.ellipse(0, -8.5, 16, 9.5, 0, 0, Math.PI * 2); fillStroke(ctx, bodyGrad, 1.6);
      // Creamy ruff & curled plumed tail around front
      ctx.beginPath(); ctx.ellipse(6, -8, 7, 5.5, 0.2, 0, Math.PI * 2); fillStroke(ctx, '#e4e0d8', 1.2);
      ctx.beginPath(); ctx.arc(10, -11, 6.8, 0, Math.PI * 2); fillStroke(ctx, '#6e645a', 1.5);
      // Tufted ears
      ctx.beginPath(); ctx.moveTo(6, -16); ctx.lineTo(7.5, -23); ctx.lineTo(11, -17); ctx.closePath(); fillStroke(ctx, '#3e4248', 1.2);
      ctx.beginPath(); ctx.moveTo(11, -17); ctx.lineTo(15, -23); ctx.lineTo(16, -15); ctx.closePath(); fillStroke(ctx, '#3e4248', 1.2);
      // Peaceful closed eye
      ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(13, -10.5, 2.0, 0.15, Math.PI - 0.15); ctx.stroke();
      ctx.restore();
      return;
    }

    const swish = Math.sin(LS.state.time * 4.8) * 7;
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 10.2;
    ctx.beginPath(); ctx.moveTo(-12, -13); ctx.quadraticCurveTo(-24, -24, -17 + swish, -33); ctx.stroke();
    ctx.strokeStyle = '#5a6068'; ctx.lineWidth = 7.4;
    ctx.beginPath(); ctx.moveTo(-12, -13); ctx.quadraticCurveTo(-24, -24, -17 + swish, -33); ctx.stroke();
    ctx.strokeStyle = '#26292e'; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(-19 + swish * 0.6, -28); ctx.lineTo(-17 + swish, -33); ctx.stroke();

    drawLimb(ctx, -8, -8, -8 + stride * 0.65, 1, '#686f77', 4.0);
    drawLimb(ctx, 6, -8, 6 - stride * 0.65, 1, '#686f77', 4.0);
    ctx.fillStyle = '#22252a';
    ctx.beginPath(); ctx.ellipse(-8 + stride * 0.65, 1.5, 3.2, 1.9, 0, 0, Math.PI * 2); ctx.ellipse(6 - stride * 0.65, 1.5, 3.2, 1.9, 0, 0, Math.PI * 2); ctx.fill();

    const bodyGrad = ctx.createLinearGradient(-14, -22, 12, -6);
    bodyGrad.addColorStop(0, '#787f87'); bodyGrad.addColorStop(0.52, '#825e3f'); bodyGrad.addColorStop(1, '#31353a');
    ctx.beginPath(); ctx.ellipse(-1, -13.5, 14.5, 8.6, 0, 0, Math.PI * 2); fillStroke(ctx, bodyGrad, 1.6);

    ctx.strokeStyle = '#1f2226'; ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.moveTo(-6, -20); ctx.lineTo(-5, -13); ctx.moveTo(-1, -21); ctx.lineTo(0, -13); ctx.moveTo(4, -20); ctx.lineTo(5, -13); ctx.stroke();

    ctx.beginPath(); ctx.ellipse(9, -14.8, 7.6, 8.2, 0.15, 0, Math.PI * 2); fillStroke(ctx, '#e4e0d8', 1.4);
    if (isSnow) { ctx.beginPath(); ctx.roundRect(3.5, -18.5, 10, 4.4, 2); fillStroke(ctx, '#e03131', 1.0); }

    const headBob = a.playMode === 'munching' ? Math.sin(LS.state.time * 20) * 2.5 : 0;
    ctx.beginPath(); ctx.moveTo(6.5, -26 + headBob); ctx.lineTo(8.5, -36 + headBob); ctx.lineTo(13, -27 + headBob); ctx.closePath(); fillStroke(ctx, '#474c52', 1.4);
    ctx.beginPath(); ctx.moveTo(12.5, -27 + headBob); ctx.lineTo(17.5, -36 + headBob); ctx.lineTo(18.8, -25 + headBob); ctx.closePath(); fillStroke(ctx, '#474c52', 1.4);
    ctx.strokeStyle = '#1a1c1f'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(8.5, -36 + headBob); ctx.lineTo(7.8, -38.5 + headBob); ctx.moveTo(17.5, -36 + headBob); ctx.lineTo(18.5, -38.5 + headBob); ctx.stroke();

    const hg = ctx.createRadialGradient(11, -23 + headBob, 2, 12, -21 + headBob, 9);
    hg.addColorStop(0, '#967150'); hg.addColorStop(0.65, '#626970'); hg.addColorStop(1, '#2b2f34');
    ctx.beginPath(); ctx.arc(12, -21.2 + headBob, 8.0, 0, Math.PI * 2); fillStroke(ctx, hg, 1.6);

    ctx.beginPath(); ctx.ellipse(15.6, -21.5 + headBob, 2.3, 1.8, 0, 0, Math.PI * 2); fillStroke(ctx, '#a9e34b', 0.9);
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(15.8, -21.5 + headBob, 0.85, 1.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(16.3, -22.2 + headBob, 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffa8a8'; ctx.beginPath(); ctx.arc(19.2, -19.4 + headBob, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(18, -19 + headBob); ctx.lineTo(24.5, -20.2 + headBob); ctx.moveTo(18, -18.4 + headBob); ctx.lineTo(24.5, -17.4 + headBob); ctx.stroke();
  }

  function drawActor(ctx, a, worldScale) {
    const s = LS.state;
    const isSnow = s.weather === 'snowy', isRain = s.weather === 'stormy' && s.bedtimeLevel < 0.5;
    const isSleeping = s.bedtimeLevel > 0.5 && !a.dragged && a.emotion === 'zzz~';
    const light = LS.getLightingState();
    let ax = a.x, ay = a.y, rot = 0;
    const hop = Math.sin(a.jump * Math.PI) * (a.id === 'henry' ? 6 : 16);
    const stride = isSleeping ? 0 : Math.sin(a.walkPhase) * 6;
    const armWave = (!isSleeping && (a.wave > 0.1 || a.cheer > 0.1 || a.playMode === 'cheerDuck' || a.playMode === 'cheerWagon')) ? Math.sin(s.time * 12) * 0.65 : 0;

    if (!a.dragged && a.playMode) {
      const { grassTop } = LS.getLayoutMetrics();
      const { swing, slide } = LS.getPlaygroundAnchors(grassTop, worldScale);
      const pt = s.playgroundToys;
      if (a.playMode === 'swing') {
        ax = swing.pivotX - Math.sin(s.swingAngle) * swing.chainLen;
        ay = swing.pivotY + Math.cos(s.swingAngle) * swing.chainLen + 2 * worldScale;
        rot = s.swingAngle;
      } else if (a.playMode === 'pushSwing') {
        ax = a.playAnchorX; ay = a.playAnchorY;
      } else if (a.playMode === 'slide') {
        const rawT = 1 - Math.max(0, a.playTimer) / a.playDuration, u = Math.pow(rawT, 1.35), S = slide.S;
        const p0x = -28, p0y = -70, p1x = 8, p1y = -16, p2x = 48, p2y = 7;
        ax = slide.x + ((1 - u) * (1 - u) * p0x + 2 * (1 - u) * u * p1x + u * u * p2x) * S;
        ay = slide.y + ((1 - u) * (1 - u) * p0y + 2 * (1 - u) * u * p1y + u * u * p2y) * S;
        rot = 0.45;
      } else if (a.playMode === 'climb') {
        ax = a.playAnchorX + Math.sin(s.time * 2.5) * 14 * worldScale;
        ay = a.playAnchorY - 16 * worldScale - Math.abs(Math.sin(s.time * 4.5) * 28 * worldScale);
      } else if (a.playMode === 'duckRide') {
        const duckAngle = pt.duck.rock * 0.25;
        ax = a.playAnchorX + Math.sin(duckAngle) * 14 * worldScale; ay = a.playAnchorY - 18 * worldScale; rot = duckAngle;
      } else if (a.playMode === 'cheerDuck' || a.playMode === 'cheerWagon') {
        ax = a.playAnchorX; ay = a.playAnchorY;
      } else if (a.playMode === 'wagonRide') {
        ax = a.playAnchorX + Math.sin(pt.wagon.shake * 28) * 3; ay = a.playAnchorY - 14 * worldScale;
      } else if (a.playMode === 'perchGym') {
        ax = a.playAnchorX; ay = a.playAnchorY;
      }
    }

    a.renderX = ax;
    a.renderY = ay - (a.playMode && a.playMode !== 'chaseBall' ? 0 : hop);

    ctx.save();
    ctx.translate(a.renderX, a.renderY);
    ctx.rotate(rot);
    ctx.scale(worldScale * a.facing, worldScale);

    if (!a.playMode || a.playMode === 'pushSwing' || a.playMode === 'cheerDuck' || a.playMode === 'cheerWagon' || a.playMode === 'chaseBall' || a.playMode === 'munching') {
      ctx.fillStyle = `rgba(0, 0, 0, ${0.24 - light.dusk * 0.06})`;
      ctx.beginPath();
      ctx.ellipse(light.shadowDx * a.facing * 0.35, hop + 4, (a.id === 'henry' ? 16 : 18) * light.shadowScaleX, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (a.id === 'daisy') {
      drawGoldenLabrador(ctx, a, isSnow, stride, isSleeping);
    } else if (a.id === 'tino') {
      drawNorwegianForestCat(ctx, a, isSnow, stride, isSleeping);
    } else if (a.id === 'henry') {
      const crawl = isSleeping ? 0 : Math.sin(a.walkPhase) * 5;
      drawLimb(ctx, -9, -8, -11 + crawl, 1, '#f3d1ad', 4.0);
      drawLimb(ctx, 7, -8, 9 - crawl, 1, '#f3d1ad', 4.0);

      const bodyGrad = ctx.createLinearGradient(-12, -18, 12, -4);
      bodyGrad.addColorStop(0, isSnow ? '#74c0fc' : '#a5d8ff'); bodyGrad.addColorStop(1, isSnow ? '#1971c2' : '#4dabf7');
      ctx.beginPath(); ctx.ellipse(0, -11, 13.5, 8.2, 0, 0, Math.PI * 2); fillStroke(ctx, bodyGrad, 1.5);

      const hg = ctx.createRadialGradient(10, -21, 2, 12, -18, 10.5);
      hg.addColorStop(0, '#ffe6cc'); hg.addColorStop(1, '#e1b086');
      ctx.beginPath(); ctx.arc(12, -18, 9.8, 0, Math.PI * 2); fillStroke(ctx, hg, 1.6);

      if (isSnow) {
        ctx.beginPath(); ctx.arc(12, -21, 10, Math.PI, 0); ctx.closePath(); fillStroke(ctx, '#339af0', 1.4);
        ctx.beginPath(); ctx.arc(12, -31.5, 3.2, 0, Math.PI * 2); fillStroke(ctx, '#ffffff', 1.2);
      } else {
        ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(12, -27.5, 3.4, Math.PI * 0.8, Math.PI * 2.1); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,135,135,0.48)'; ctx.beginPath(); ctx.arc(14.8, -15.2, 2.2, 0, Math.PI * 2); ctx.fill();
      if (isSleeping) {
        ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(16.2, -18.2, 2.1, 0.15, Math.PI - 0.15); ctx.stroke();
      } else {
        ctx.fillStyle = '#1f1812'; ctx.beginPath(); ctx.arc(16.2, -18.6, 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16.7, -19.2, 0.55, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#8b453a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(16.2, -15.8, 2.4, 0.15, Math.PI - 0.15); ctx.stroke();
      if (isRain) drawUmbrellaHeld(ctx, 4, -14, '#74c0fc', 0.72);
    } else {
      const isAdult = a.id === 'mum' || a.id === 'dad' || a.id === 'zac' || a.id === 'corina';
      const isPants = a.id === 'dad' || a.id === 'zac' || a.id === 'izzy';
      const hScaleMap = { dad: 1.38, zac: 1.35, mum: 1.28, corina: 1.28, izzy: 1.15, victoria: 1.0, eliza: 0.98 };
      const hScale = hScaleMap[a.id] || 1.0;
      ctx.scale(hScale, hScale);
      if (isSleeping) {
        // Gentle cozy seated cuddle posture during Bedtime
        ctx.translate(0, 7);
      }

      const legColMap = { dad: '#364fc7', zac: '#495057', izzy: '#4c6ef5' };
      const shoeColMap = { dad: '#343a40', zac: '#212529', izzy: '#9775fa', mum: '#c2255c', corina: '#862e9c', victoria: '#e03131', eliza: '#f06595' };
      const legCol = legColMap[a.id] || '#f0cba7';
      if (isSleeping) {
        drawLimb(ctx, -6, -12, -12, -3, legCol, 4.6);
        drawLimb(ctx, 6, -12, 12, -3, legCol, 4.6);
      } else {
        drawLimb(ctx, -5, -14, -5 + stride * 0.8, 1, legCol, 4.6);
        drawLimb(ctx, 5, -14, 5 - stride * 0.8, 1, legCol, 4.6);
        const shoeCol = shoeColMap[a.id] || '#e03131';
        ctx.beginPath(); ctx.ellipse(-5 + stride * 0.8, 2, 5.5, 3.1, 0, 0, Math.PI * 2); fillStroke(ctx, shoeCol, 1.3);
        ctx.beginPath(); ctx.ellipse(5 - stride * 0.8, 2, 5.5, 3.1, 0, 0, Math.PI * 2); fillStroke(ctx, shoeCol, 1.3);
      }

      const snowTopMap = { dad: '#495057', zac: '#3b5bdb', mum: '#ae3ec9', corina: '#20c997', izzy: '#9c36b5', victoria: '#f06595', eliza: '#ff922b' };
      const snowBotMap = { dad: '#212529', zac: '#1c3faa', mum: '#702459', corina: '#099268', izzy: '#5f3dc4', victoria: '#a61e4d', eliza: '#d9480f' };
      const normTopMap = { dad: '#339af0', zac: '#51cf66', mum: '#38d9a9', corina: '#f783ac', izzy: '#b197fc', victoria: '#ff8787', eliza: '#ffd43b' };
      const normBotMap = { dad: '#1864ab', zac: '#2b8a3e', mum: '#0ca678', corina: '#c2255c', izzy: '#7950f2', victoria: '#c92a2a', eliza: '#f08c00' };
      const armCol = isSnow ? (snowTopMap[a.id] || '#f06595') : '#f3d1ad';

      if (a.playMode === 'swing') drawLimb(ctx, -7, -32, -7, -44, armCol, 4.2);
      else if (a.playMode === 'pushSwing') { const pe = Math.max(0, -Math.sin(s.swingPhase)) * 12; drawLimb(ctx, -4, -32, 12 + pe, -34, armCol, 4.2); }
      else if (a.id === 'corina') drawLimb(ctx, -7, -32, 0, -24, armCol, 4.0);
      else if (isSleeping) drawLimb(ctx, -7, -30, -11, -18, armCol, 4.2);
      else drawLimb(ctx, -7, -32, -15, -20 - armWave * 12, armCol, 4.2);

      const cTop = isSnow ? (snowTopMap[a.id] || '#f06595') : (normTopMap[a.id] || '#ff8787');
      const cBot = isSnow ? (snowBotMap[a.id] || '#a61e4d') : (normBotMap[a.id] || '#c92a2a');
      const outfitGrad = ctx.createLinearGradient(-14, -36, 14, -12);
      outfitGrad.addColorStop(0, cTop); outfitGrad.addColorStop(1, cBot);
      ctx.beginPath();
      if (isPants) ctx.roundRect(-10, -37, 20, 25, 6);
      else { ctx.moveTo(-7.5, -36); ctx.lineTo(7.5, -36); ctx.lineTo(15.5, -13); ctx.lineTo(-15.5, -13); ctx.closePath(); }
      fillStroke(ctx, outfitGrad, 1.6);
      if (isSnow) { ctx.beginPath(); ctx.roundRect(-9.5, -37, 19, 5.5, 2.5); fillStroke(ctx, '#ffd43b', 1.2); }

      if (a.id === 'corina') {
        // Infant Jeremy cradled gently in Corina's arms
        const rock = isSleeping ? 0 : Math.sin(s.time * 3.0) * 0.8;
        ctx.save();
        ctx.translate(5, -24 + rock);
        ctx.rotate(-0.18);
        const swadGrad = ctx.createLinearGradient(-9, -5, 9, 5);
        if (isSnow) { swadGrad.addColorStop(0, '#fff3bf'); swadGrad.addColorStop(1, '#fcc419'); }
        else { swadGrad.addColorStop(0, '#c3fae8'); swadGrad.addColorStop(1, '#63e6be'); }
        ctx.beginPath(); ctx.ellipse(0, 0, 9.2, 5.4, 0, 0, Math.PI * 2); fillStroke(ctx, swadGrad, 1.3);
        ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(-4, -3.5); ctx.quadraticCurveTo(0, 1.5, 3, -4); ctx.stroke();
        const bhg = ctx.createRadialGradient(6.2, -4.2, 1, 7.5, -2.5, 6.2);
        bhg.addColorStop(0, '#ffe6cc'); bhg.addColorStop(1, '#e1b086');
        ctx.beginPath(); ctx.arc(7.5, -2.5, 5.6, 0, Math.PI * 2); fillStroke(ctx, bhg, 1.3);
        if (isSnow) {
          ctx.beginPath(); ctx.arc(7.5, -4.0, 5.9, Math.PI * 0.98, Math.PI * 2.02); ctx.closePath(); fillStroke(ctx, '#fcc419', 1.1);
        } else {
          ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(7.5, -8.3, 2.0, Math.PI * 0.8, Math.PI * 2.1); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,135,135,0.48)'; ctx.beginPath(); ctx.arc(9.4, -0.8, 1.5, 0, Math.PI * 2); ctx.fill();
        if (isSleeping) {
          ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.arc(10.0, -2.6, 1.3, 0.15, Math.PI - 0.15); ctx.stroke();
        } else {
          ctx.fillStyle = '#1f1812'; ctx.beginPath(); ctx.arc(10.1, -2.8, 1.1, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(10.4, -3.2, 0.35, 0, Math.PI * 2); ctx.fill();
        }
        ctx.strokeStyle = '#8b453a'; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(10.2, -1.0, 1.3, 0.15, Math.PI - 0.15); ctx.stroke();
        ctx.restore();
        drawLimb(ctx, 7, -31, 3, -20.5, armCol, 3.8);
      } else if (a.playMode === 'swing') drawLimb(ctx, 7, -32, 7, -44, armCol, 4.2);
      else if (a.playMode === 'pushSwing') { const pe = Math.max(0, -Math.sin(s.swingPhase)) * 12; drawLimb(ctx, 6, -32, 16 + pe, -31, armCol, 4.2); }
      else if (isSleeping) drawLimb(ctx, 7, -30, 11, -18, armCol, 4.2);
      else drawLimb(ctx, 7, -32, 15, -22 - (a.cheer > 0.2 ? 16 : armWave * 9), armCol, 4.2);

      if (!isSnow) {
        if (a.id === 'victoria') { ctx.beginPath(); ctx.ellipse(-13.5, -46, 5.2, 8.2, 0.2, 0, Math.PI * 2); fillStroke(ctx, '#5c3a21', 1.4); ctx.beginPath(); ctx.ellipse(13.5, -46, 5.2, 8.2, -0.2, 0, Math.PI * 2); fillStroke(ctx, '#5c3a21', 1.4); }
        if (a.id === 'eliza') { ctx.beginPath(); ctx.ellipse(-11.5, -44, 5.4, 7.2, 0.22, 0, Math.PI * 2); fillStroke(ctx, '#c68b3e', 1.3); ctx.beginPath(); ctx.ellipse(11.5, -44, 5.4, 7.2, -0.22, 0, Math.PI * 2); fillStroke(ctx, '#c68b3e', 1.3); }
        if (a.id === 'izzy') {
          // Teenage high ponytail on back-left
          ctx.beginPath(); ctx.ellipse(-14.5, -46.5, 4.6, 11.2, 0.42, 0, Math.PI * 2); fillStroke(ctx, '#6e3b23', 1.4);
          ctx.beginPath(); ctx.arc(-10.5, -53, 3.0, 0, Math.PI * 2); fillStroke(ctx, '#b197fc', 1.1);
        }
        if (a.id === 'mum') { ctx.beginPath(); ctx.ellipse(-11, -40, 5.6, 13.5, 0.12, 0, Math.PI * 2); fillStroke(ctx, '#5c3a21', 1.4); ctx.beginPath(); ctx.ellipse(11, -40, 5.6, 13.5, -0.12, 0, Math.PI * 2); fillStroke(ctx, '#5c3a21', 1.4); }
        if (a.id === 'corina') { ctx.beginPath(); ctx.ellipse(-11.5, -39, 6.2, 14.2, 0.14, 0, Math.PI * 2); fillStroke(ctx, '#3e2416', 1.4); ctx.beginPath(); ctx.ellipse(11.5, -39, 6.2, 14.2, -0.14, 0, Math.PI * 2); fillStroke(ctx, '#3e2416', 1.4); }
      }

      const headGrad = ctx.createRadialGradient(-3, -52, 2, 0, -48, 13);
      headGrad.addColorStop(0, '#ffe6cc'); headGrad.addColorStop(1, '#e1b086');
      ctx.beginPath(); ctx.arc(0, -48, 12.2, 0, Math.PI * 2); fillStroke(ctx, headGrad, 1.6);

      if (isSnow) {
        const hatColMap = { dad: '#495057', zac: '#20c997', mum: '#e64980', corina: '#f783ac', izzy: '#cc5de8', victoria: '#ff922b', eliza: '#ffd43b' };
        ctx.beginPath(); ctx.arc(0, -52, 12.8, Math.PI, 0); ctx.closePath(); fillStroke(ctx, hatColMap[a.id] || '#ff922b', 1.5);
        ctx.beginPath(); ctx.arc(0, -65.5, 3.8, 0, Math.PI * 2); fillStroke(ctx, '#ffffff', 1.2);
      } else {
        const hairColMap = { dad: '#2b211a', zac: '#6b4423', izzy: '#6e3b23', eliza: '#c68b3e', corina: '#3e2416' };
        const hairCol = hairColMap[a.id] || '#5c3a21';
        ctx.beginPath(); ctx.arc(0, -51, 12.8, Math.PI * 0.94, Math.PI * 2.06); ctx.closePath(); fillStroke(ctx, hairCol, 1.4);
        if (a.id === 'zac') {
          // Friendly chestnut front tuft
          ctx.beginPath(); ctx.ellipse(5, -61, 5.2, 2.8, 0.25, 0, Math.PI * 2); fillStroke(ctx, '#6b4423', 1.2);
        } else if (a.id === 'eliza') {
          // Tiny coral hair bow on top-left
          ctx.beginPath(); ctx.ellipse(-7.5, -58.5, 3.4, 2.2, -0.35, 0, Math.PI * 2); fillStroke(ctx, '#ff6b6b', 1.0);
          ctx.beginPath(); ctx.ellipse(-2.5, -59.5, 3.0, 2.0, 0.3, 0, Math.PI * 2); fillStroke(ctx, '#ff6b6b', 1.0);
          ctx.beginPath(); ctx.arc(-5.0, -59.0, 1.6, 0, Math.PI * 2); fillStroke(ctx, '#ffe066', 0.9);
        }
      }

      ctx.fillStyle = 'rgba(255,135,135,0.44)'; ctx.beginPath(); ctx.arc(2.2, -44.8, 2.2, 0, Math.PI * 2); ctx.arc(10.0, -44.8, 2.2, 0, Math.PI * 2); ctx.fill();
      if (isSleeping) {
        // Peaceful closed sleeping eyes
        ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(4.0, -47.6, 2.2, 0.15, Math.PI - 0.15); ctx.stroke();
        ctx.beginPath(); ctx.arc(9.2, -47.6, 2.2, 0.15, Math.PI - 0.15); ctx.stroke();
      } else {
        ctx.fillStyle = '#1f1812'; ctx.beginPath(); ctx.arc(4.0, -48.0, 1.85, 0, Math.PI * 2); ctx.arc(9.2, -48.0, 1.85, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(4.5, -48.6, 0.6, 0, Math.PI * 2); ctx.arc(9.7, -48.6, 0.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#8b453a'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(6.6, -44.5, isSleeping ? 2.4 : 3.1, 0.15, Math.PI - 0.15); ctx.stroke();

      if (isRain) {
        const umbColMap = { dad: '#1c7ed6', zac: '#2b8a3e', mum: '#e64980', corina: '#f06595', izzy: '#9775fa', victoria: '#ffd43b', eliza: '#ff922b' };
        const umbX = a.id === 'corina' ? -12 : 12;
        drawUmbrellaHeld(ctx, umbX, -26, umbColMap[a.id] || '#ffd43b', isAdult ? 1.15 : 0.9);
      }
    }
    ctx.restore();

    if (a.labelTimer > 0 || a.dragged) {
      const text = `${a.name} · ${a.emotion}`;
      ctx.save();
      ctx.globalAlpha = Math.min(1, a.labelTimer * 0.6 + (a.dragged ? 0.6 : 0));
      ctx.font = '600 11px -apple-system, sans-serif'; ctx.textAlign = 'center';
      const pillW = Math.max(66, ctx.measureText(text).width + 14), pillH = 18;
      const pillHMap = { dad: 98, zac: 98, mum: 90, corina: 90, izzy: 82, victoria: 74, eliza: 74 };
      const py = a.renderY - (pillHMap[a.id] || 48) * worldScale;
      ctx.fillStyle = 'rgba(14, 26, 40, 0.74)';
      ctx.beginPath(); ctx.roundRect(a.renderX - pillW / 2, py, pillW, pillH, 9); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillText(text, a.renderX, py + 12.5);
      ctx.restore();
    }
  }

  LS.Actors = {
    getBedtimeSpot, interruptFamilyToward, attractPetToTreat,
    updateFamilyEmotions, updateFamilySocial, drawActor,
    startDadPushSwing, startHenryDuckRide, startHenryWagonRide, startDaisyBallChase, startTinoGymPerch,
    checkActorDropInteractions
  };
})();
