(() => {
  'use strict';
  const LS = (window.LittleSky = window.LittleSky || {});

  let grainPattern = null;
  let fireflySprite = null;
  const drawList = [];
  let cachedCloudDusk = -1;
  let cachedCloudDark = -1;
  let cachedLitTop = '#ffffff';
  let cachedLitMid = '#ecf4fc';
  let cachedLitBot = '#b8cee4';

  function ensureGrain(ctx) {
    if (grainPattern) return grainPattern;
    const g = document.createElement('canvas'); g.width = 96; g.height = 96;
    const gctx = g.getContext('2d');
    if (!gctx) return null;
    const img = gctx.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() > 0.5 ? 255 : 0;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = Math.floor(Math.random() * 14);
    }
    gctx.putImageData(img, 0, 0);
    grainPattern = ctx.createPattern(g, 'repeat');
    return grainPattern;
  }

  function ensureFireflySprite() {
    if (fireflySprite) return fireflySprite;
    const size = 64;
    const c = document.createElement('canvas'); c.width = size; c.height = size;
    const gctx = c.getContext('2d');
    if (!gctx) return null;
    const half = size * 0.5;
    const g = gctx.createRadialGradient(half, half, 1, half, half, half);
    g.addColorStop(0, '#fff9db');
    g.addColorStop(0.45, 'rgba(216, 245, 102, 0.6)');
    g.addColorStop(1, 'rgba(216, 245, 102, 0)');
    gctx.fillStyle = g;
    gctx.beginPath(); gctx.arc(half, half, half, 0, Math.PI * 2); gctx.fill();
    fireflySprite = c;
    return fireflySprite;
  }

  function drawCoverImage(ctx, img, w, h, px = 0, py = 0) {
    const pad = 28;
    const tw = w + pad * 2, th = h + pad * 2;
    const ir = img.width / img.height, cr = tw / th;
    let dw = tw, dh = th, ox = -pad + px, oy = -pad + py;
    if (ir > cr) { dw = th * ir; ox = (w - dw) * 0.5 + px; }
    else { dh = tw / ir; oy = (h - dh) * 0.5 + py; }
    ctx.drawImage(img, ox, oy, dw, dh);
  }

  // Crisp Dog Bone & Yarn Ball drawing helper (used for both persistent & spawned items)
  function drawPetTreatGraphic(ctx, type, rot = 0) {
    if (type === 'dogBone') {
      ctx.fillStyle = '#fff9e6'; ctx.strokeStyle = '#6c584c'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-13, -4.5, 5.2, 0, Math.PI * 2); ctx.arc(-13, 4.5, 5.2, 0, Math.PI * 2);
      ctx.arc(13, -4.5, 5.2, 0, Math.PI * 2); ctx.arc(13, 4.5, 5.2, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillRect(-13, -5, 26, 10);
      ctx.beginPath(); ctx.moveTo(-12, -5); ctx.lineTo(12, -5); ctx.moveTo(-12, 5); ctx.lineTo(12, 5); ctx.stroke();
    } else if (type === 'yarnBall') {
      ctx.save(); ctx.rotate(rot);
      const yg = ctx.createRadialGradient(-4, -4, 2, 0, 0, 14);
      yg.addColorStop(0, '#ffa8c5'); yg.addColorStop(1, '#d6336c');
      ctx.fillStyle = yg; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffe3ec'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, 9, -0.4, 2.2); ctx.stroke();
      ctx.beginPath(); ctx.arc(-2, 1, 7, 1.4, 4.4); ctx.stroke();
      ctx.restore();
      // Trailing yarn tail
      ctx.strokeStyle = '#d6336c'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(10, 8); ctx.quadraticCurveTo(22, 14, 26, 4); ctx.stroke();
    }
  }

  function drawEnvironmentSceneProps(ctx, grassTop, worldScale) {
    const s = LS.state, w = s.weights, light = LS.getLightingState();

    // BEDTIME: Cozy starry family cuddle blanket in center!
    if (s.bedtimeLevel > 0.08) {
      const { safeBottomY } = LS.getLayoutMetrics();
      const minBy = Math.min(safeBottomY, grassTop + 46);
      const maxBy = Math.max(minBy, safeBottomY - 10);
      const bx = s.width * 0.50, by = LS.utils.clamp(grassTop + 96 * worldScale, minBy, maxBy);
      ctx.save(); ctx.globalAlpha = Math.min(1, s.bedtimeLevel * 1.2);
      ctx.translate(bx, by); ctx.scale(worldScale, worldScale);
      const bg = ctx.createLinearGradient(-150, -26, 150, 30);
      bg.addColorStop(0, '#364fc7'); bg.addColorStop(0.5, '#5f3dc4'); bg.addColorStop(1, '#2b4596');
      ctx.fillStyle = bg; ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-138, -26); ctx.lineTo(138, -26); ctx.lineTo(158, 30); ctx.lineTo(-158, 30); ctx.closePath(); ctx.fill(); ctx.stroke();
      // Tiny golden embroidered stars on blanket
      ctx.fillStyle = '#ffe066';
      for (const [sx, sy] of [[-112, -8], [-78, 12], [-34, -10], [0, 14], [34, -10], [78, 12], [112, -8], [-128, 18], [128, 18]]) {
        ctx.beginPath(); ctx.arc(sx, sy, 2.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    if (w.beach > 0.45) {
      const tx = s.width * 0.16, ty = grassTop + 44 * worldScale;
      ctx.save(); ctx.translate(tx, ty); ctx.scale(worldScale * 1.15, worldScale * 1.15);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(light.shadowDx * 0.35, 8, 52 * light.shadowScaleX, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#339af0'; ctx.strokeStyle = '#1d3557'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-46, 6); ctx.quadraticCurveTo(-40, -48, 0, -52); ctx.quadraticCurveTo(40, -48, 46, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-18, 6); ctx.quadraticCurveTo(-14, -46, 0, -52); ctx.quadraticCurveTo(14, -46, 18, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1d3557'; ctx.beginPath(); ctx.moveTo(-30, 6); ctx.quadraticCurveTo(-22, -26, 0, -30); ctx.quadraticCurveTo(22, -26, 30, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.roundRect(-24, 6, 48, 16, 4); ctx.fill();
      ctx.fillStyle = '#ffe066'; ctx.fillRect(-16, 6, 8, 16); ctx.fillRect(8, 6, 8, 16);
      ctx.fillStyle = '#228be6'; ctx.strokeStyle = '#1864ab'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(48, -10, 22, 16, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(47, -12, 24, 5);
      ctx.restore();
    }

    if (w.rainbow > 0.45) {
      const rx = s.width * 0.22, ry = grassTop + 62 * worldScale;
      ctx.save(); ctx.translate(rx, ry); ctx.scale(worldScale * 1.12, worldScale * 1.12);
      ctx.fillStyle = '#fff5f5'; ctx.strokeStyle = '#c92a2a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-54, -14); ctx.lineTo(54, -14); ctx.lineTo(66, 20); ctx.lineTo(-66, 20); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 107, 107, 0.72)';
      for (let col = -44; col <= 36; col += 24) { ctx.fillRect(col, -12, 12, 14); ctx.fillRect(col + 10, 4, 12, 14); }
      ctx.fillStyle = '#d49a52'; ctx.strokeStyle = '#6f4e37'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.roundRect(-38, -28, 30, 20, 4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(-23, -28, 11, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#2f9e44'; ctx.beginPath(); ctx.arc(14, 2, 13, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(14, 2, 10, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#212529'; ctx.beginPath(); ctx.arc(10, 6, 1.2, 0, Math.PI * 2); ctx.arc(16, 7, 1.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(38, 8, 11, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e6a87c'; ctx.fillRect(32, -2, 12, 9);
      ctx.fillStyle = '#f783ac'; ctx.beginPath(); ctx.arc(38, -3, 7, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#e03131'; ctx.beginPath(); ctx.arc(38, -10, 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    if (w.snow > 0.45) {
      const sx = s.width * 0.16, sy = grassTop + 54 * worldScale;
      ctx.save(); ctx.translate(sx, sy); ctx.scale(worldScale, worldScale);
      ctx.strokeStyle = '#adb5bd'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-28, 6); ctx.lineTo(28, 6); ctx.quadraticCurveTo(38, 6, 36, -6); ctx.stroke();
      ctx.fillStyle = '#c92a2a'; ctx.strokeStyle = '#5c1a1a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(-26, -6, 52, 8, 3); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    if (w.fireworks > 0.45 && s.bedtimeLevel < 0.35) {
      const fx = s.width * 0.20, fy = grassTop + 62 * worldScale;
      ctx.save(); ctx.translate(fx, fy); ctx.scale(worldScale, worldScale);
      ctx.fillStyle = '#364fc7'; ctx.strokeStyle = '#ffd43b'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-48, -10); ctx.lineTo(48, -10); ctx.lineTo(58, 16); ctx.lineTo(-58, 16); ctx.closePath(); ctx.fill(); ctx.stroke();
      const glow = ctx.createRadialGradient(-30, -14, 2, -30, -14, 28);
      glow.addColorStop(0, 'rgba(255, 224, 102, 0.75)'); glow.addColorStop(1, 'rgba(255, 224, 102, 0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(-30, -14, 28, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.roundRect(-36, -24, 12, 16, 4); ctx.fill();
      ctx.restore();
    }
  }

  // Animal Discovery Mini-Pack Critter Renderer
  function drawCritters(ctx, worldScale) {
    const INK = '#2b2420';
    for (const c of LS.state.critters) {
      const hopY = Math.sin(c.hop * Math.PI) * 20 * worldScale;
      const idle = Math.sin(LS.state.time * 3.2 + c.phase) * 4 * worldScale;
      const cx = c.x, cy = c.y - hopY + (c.zone === 'sky' ? idle : 0);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(worldScale, worldScale);

      if (c.zone === 'land') {
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(0, hopY / worldScale + 6, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
      }

      ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      switch (c.kind) {
        case 'frog':
          ctx.fillStyle = '#40c057'; ctx.beginPath(); ctx.ellipse(0, 0, 14, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#b2f2bb'; ctx.beginPath(); ctx.ellipse(0, 3, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-6, -10, 5, 0, Math.PI * 2); ctx.arc(6, -10, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-6, -10, 2.2, 0, Math.PI * 2); ctx.arc(6, -10, 2.2, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(0, -1, 6, 0.2, Math.PI - 0.2); ctx.stroke();
          break;
        case 'seagull': {
          const flap = Math.sin(LS.state.time * 7 + c.phase) * 7;
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-4, -2); ctx.quadraticCurveTo(-16, -14 + flap, -24, -4 + flap); ctx.moveTo(4, -2); ctx.quadraticCurveTo(16, -14 + flap, 24, -4 + flap); ctx.stroke();
          ctx.fillStyle = '#fcc419'; ctx.beginPath(); ctx.moveTo(12, -2); ctx.lineTo(20, 0); ctx.lineTo(12, 3); ctx.closePath(); ctx.fill();
          break;
        }
        case 'crab':
          ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(-14, -10, 5, 0.4, Math.PI * 1.8); ctx.arc(14, -10, 5, 1.3, Math.PI * 2.6); ctx.fill(); ctx.stroke();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-5, -4, 2, 0, Math.PI * 2); ctx.arc(5, -4, 2, 0, Math.PI * 2); ctx.fill();
          break;
        case 'pondDuck':
          ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.ellipse(0, 2, 15, 8.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(10, -8, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#f76707'; ctx.beginPath(); ctx.moveTo(16, -9); ctx.lineTo(24, -7); ctx.lineTo(16, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(12, -9.5, 1.6, 0, Math.PI * 2); ctx.fill();
          break;
        case 'owl': case 'nightOwl': case 'snowOwl': {
          const isSnowOwl = c.kind === 'snowOwl';
          ctx.fillStyle = isSnowOwl ? '#f8f9fa' : '#8d6e63';
          ctx.beginPath(); ctx.ellipse(0, 0, 13, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = isSnowOwl ? '#e9ecef' : '#d7ccc8'; ctx.beginPath(); ctx.ellipse(0, 4, 8, 9, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(-5, -6, 4.5, 0, Math.PI * 2); ctx.arc(5, -6, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-5, -6, 2, 0, Math.PI * 2); ctx.arc(5, -6, 2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f59f00'; ctx.beginPath(); ctx.moveTo(-2.5, -2); ctx.lineTo(2.5, -2); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill();
          break;
        }
        case 'penguin':
          ctx.fillStyle = '#2b303a'; ctx.beginPath(); ctx.ellipse(0, -6, 12, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, -3, 8, 11, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ff922b'; ctx.beginPath(); ctx.moveTo(-3, -12); ctx.lineTo(3, -12); ctx.lineTo(0, -7); ctx.closePath(); ctx.fill();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-4, -15, 1.8, 0, Math.PI * 2); ctx.arc(4, -15, 1.8, 0, Math.PI * 2); ctx.fill();
          break;
        case 'bee':
          ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(-3, -10, 6, 9, -0.3, 0, Math.PI * 2); ctx.ellipse(4, -10, 6, 9, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = INK; ctx.fillRect(-5, -7, 3, 14); ctx.fillRect(1, -7, 3, 14);
          break;
        case 'butterfly': {
          const bw = 0.65 + Math.abs(Math.sin(LS.state.time * 9 + c.phase)) * 0.55;
          ctx.fillStyle = '#da77f2'; ctx.beginPath(); ctx.ellipse(-9 * bw, -4, 10 * bw, 8, -0.3, 0, Math.PI * 2); ctx.ellipse(9 * bw, -4, 10 * bw, 8, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.ellipse(-7 * bw, 5, 7 * bw, 6, 0.2, 0, Math.PI * 2); ctx.ellipse(7 * bw, 5, 7 * bw, 6, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(0, 0, 2.5, 9, 0, 0, Math.PI * 2); ctx.fill();
          break;
        }
        case 'robin': case 'bluejay':
          ctx.fillStyle = c.kind === 'bluejay' ? '#339af0' : '#8d6e63';
          ctx.beginPath(); ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          if (c.kind === 'robin') { ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.ellipse(5, 2, 7, 5, 0, 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = '#fcc419'; ctx.beginPath(); ctx.moveTo(12, -2); ctx.lineTo(19, 0); ctx.lineTo(12, 3); ctx.closePath(); ctx.fill();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(7, -3, 1.8, 0, Math.PI * 2); ctx.fill();
          break;
        case 'squirrel': case 'hedgehog':
          ctx.fillStyle = c.kind === 'squirrel' ? '#c97a3a' : '#795548';
          ctx.beginPath(); ctx.ellipse(0, 0, 13, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          if (c.kind === 'squirrel') { ctx.beginPath(); ctx.ellipse(-12, -10, 7, 13, -0.35, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(7, -3, 1.8, 0, Math.PI * 2); ctx.fill();
          break;
        case 'ladybug':
          ctx.fillStyle = '#e03131'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(9, 0, 5, 0, Math.PI * 2); ctx.arc(-3, -4, 2, 0, Math.PI * 2); ctx.arc(-3, 4, 2, 0, Math.PI * 2); ctx.arc(2, 0, 2, 0, Math.PI * 2); ctx.fill();
          break;
        default: // cricket
          ctx.fillStyle = '#5c940d'; ctx.beginPath(); ctx.ellipse(0, 0, 12, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-12, -10); ctx.lineTo(-16, 4); ctx.stroke();
      }
      ctx.restore();

      // Sound discovery word bubble when tapped!
      if (c.calloutTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, c.calloutTimer);
        ctx.font = '700 12px -apple-system, sans-serif'; ctx.textAlign = 'center';
        const tw = Math.max(54, ctx.measureText(c.label).width + 16);
        const minBx = tw / 2 + 8;
        const maxBx = Math.max(minBx, LS.state.width - tw / 2 - 8);
        const bx = LS.utils.clamp(cx, minBx, maxBx);
        const py = Math.max(8, cy - 34 * worldScale);
        ctx.fillStyle = '#fffdf0'; ctx.strokeStyle = '#ff9f43'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(bx - tw / 2, py, tw, 22, 11); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#243b53'; ctx.fillText(c.label, bx, py + 15);
        ctx.restore();
      }
    }
  }

  function drawSkyAndSeaObject(ctx, obj, worldScale) {
    const p = obj.exiting ? obj.exitProgress : 0, alpha = obj.exiting ? Math.max(0, 1 - p) : 1;
    const scale = obj.scale * worldScale * (obj.exiting ? (1 + p * 0.35) : 1);
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.translate(obj.x, obj.y + Math.sin(obj.phase) * 5);
    ctx.scale(scale * obj.dir, scale);
    switch (obj.kind) {
      case 'sunBoat': case 'toyBoat': case 'windSail': case 'prismBoat':
        ctx.fillStyle = obj.kind === 'prismBoat' ? '#845ef7' : '#c92a2a';
        ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(22, 0); ctx.lineTo(14, 10); ctx.lineTo(-14, 10); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, -30); ctx.lineTo(16, -6); ctx.closePath(); ctx.fill(); break;
      case 'catamaran': case 'partyBarge': case 'tugBoat':
        ctx.fillStyle = obj.kind === 'tugBoat' ? '#495057' : '#1c7ed6';
        ctx.beginPath(); ctx.roundRect(-24, -4, 48, 12, 4); ctx.fill();
        ctx.fillStyle = '#ffd43b'; ctx.fillRect(-10, -16, 18, 12); break;
      case 'sunDolphin': case 'sealPup':
        ctx.fillStyle = obj.kind === 'sealPup' ? '#868e96' : '#339af0';
        ctx.beginPath(); ctx.ellipse(0, 0, 18, 7.5, -0.18, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(1, -5); ctx.lineTo(9, -16); ctx.lineTo(13, -4); ctx.fill(); break;
      case 'seaTurtle': case 'glowFish':
        ctx.fillStyle = obj.kind === 'glowFish' ? '#63e6be' : '#2f9e44';
        ctx.beginPath(); ctx.ellipse(0, 0, 14, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-22, -7); ctx.lineTo(-22, 7); ctx.closePath(); ctx.fill(); break;
      case 'pondDuck':
        ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.ellipse(0, 0, 12, 7, 0, 0, Math.PI * 2); ctx.arc(9, -8, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f76707'; ctx.beginPath(); ctx.moveTo(14, -9); ctx.lineTo(20, -7); ctx.lineTo(14, -5); ctx.closePath(); ctx.fill(); break;
      case 'iceFloe':
        ctx.fillStyle = '#e7f5ff'; ctx.strokeStyle = '#74c0fc'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-24, 4); ctx.lineTo(-16, -6); ctx.lineTo(16, -6); ctx.lineTo(24, 4); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'glowJelly':
        ctx.fillStyle = 'rgba(218, 119, 242, 0.85)'; ctx.beginPath(); ctx.arc(0, -4, 12, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#f3d9fa'; ctx.lineWidth = 2; for (let t = -8; t <= 8; t += 4) { ctx.beginPath(); ctx.moveTo(t, -4); ctx.lineTo(t, 12); ctx.stroke(); } break;
      case 'sunBuoy': case 'surfWave': case 'lilyRipple': case 'stormWave': case 'whitecap': case 'windSurfer': case 'snowWave': case 'rainbowWake': case 'fireWake': case 'seaGullFloat':
        ctx.strokeStyle = '#e7f5ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 4, 14, Math.PI, Math.PI * 1.85); ctx.stroke();
        ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(0, -4, 6, 0, Math.PI * 2); ctx.fill(); break;
      case 'seagull': case 'sunBird': case 'parkBird': case 'stormHawk': case 'snowOwl': case 'prismBird':
        ctx.strokeStyle = obj.kind === 'stormHawk' ? '#ced4da' : (obj.kind === 'prismBird' ? '#ffd43b' : '#ffffff');
        ctx.lineWidth = 3.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(-9, 0, 9, Math.PI * 1.15, 0); ctx.arc(9, 0, 9, Math.PI, Math.PI * 1.85); ctx.stroke(); break;
      case 'sunBalloon': case 'parasail':
        ctx.fillStyle = obj.kind === 'parasail' ? '#4dabf7' : '#ff6b6b';
        ctx.beginPath(); ctx.ellipse(0, -6, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, 26); ctx.stroke(); break;
      case 'paperPlane': case 'sunGlider':
        ctx.fillStyle = '#f8f9fa'; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-14, -10); ctx.lineTo(-8, 0); ctx.lineTo(-14, 9); ctx.closePath(); ctx.fill(); break;
      case 'beachKite': case 'skyKite':
        ctx.fillStyle = '#ff922b'; ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(13, 0); ctx.lineTo(0, 16); ctx.lineTo(-13, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(0, 16); ctx.quadraticCurveTo(-12, 30, 4, 44); ctx.stroke(); break;
      case 'frostStar': case 'haloRing': case 'lightningOrb':
        ctx.strokeStyle = obj.kind === 'frostStar' ? '#e7f5ff' : '#ffe066'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.stroke(); break;
      default:
        ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.beginPath(); ctx.arc(-8, 0, 9, 0, Math.PI * 2); ctx.arc(2, -4, 11, 0, Math.PI * 2); ctx.arc(11, 1, 8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawSpawnedObject(ctx, obj, worldScale) {
    const p = obj.exiting ? obj.exitProgress : 0, light = LS.getLightingState();
    let dx = 0, dy = 0, sx = obj.scale * worldScale, sy = obj.scale * worldScale, rot = 0, alpha = 1;
    if (obj.exiting) {
      switch (obj.exit) {
        case 'melt': sy *= Math.max(0.05, 1 - p * 0.95); sx *= 1 + p * 0.55; dy += p * 12; break;
        case 'crumble': sy *= Math.max(0.05, 1 - p); rot = Math.sin(p * 26) * 0.25; break;
        case 'shrink': sx *= Math.max(0.01, 1 - p); sy *= Math.max(0.01, 1 - p); break;
        case 'evaporate': sx *= 1 + p * 0.8; sy *= Math.max(0.05, 1 - p * 0.8); alpha = Math.max(0, 1 - p); break;
        case 'flyAway': dy = -p * 260; dx = Math.sin(p * 8) * 32; break;
        case 'hopOff': dx = p * 220; dy = -Math.abs(Math.sin(p * Math.PI * 3)) * 45; break;
        case 'sink': dy = p * 55; alpha = Math.max(0, 1 - p); break;
        case 'blowAway': dx = p * 340; dy = -p * 110; rot = p * 4; break;
        case 'sparklePop': sx *= 1 + p * 0.9; sy *= 1 + p * 0.9; alpha = Math.max(0, 1 - p * 1.2); break;
        case 'rollAway': dx = p * 240; rot = p * 7; break;
        case 'springPop': sy *= 1 + Math.sin(p * Math.PI) * 0.6; sx *= Math.max(0.05, 1 - p); break;
        case 'floatAway': dy = -p * 280; dx = Math.sin(p * 6) * 20; alpha = Math.max(0, 1 - p * 0.8); break;
      }
    }
    ctx.save(); ctx.globalAlpha = Math.max(0, alpha); ctx.translate(obj.x + dx, obj.y + dy); ctx.rotate(rot); ctx.scale(sx, sy);
    switch (obj.type) {
      case 'dogBone': case 'yarnBall': drawPetTreatGraphic(ctx, obj.type, obj.rot || 0); break;
      case 'beachTent': case 'rainTent':
        ctx.fillStyle = obj.type === 'beachTent' ? '#ff6b6b' : '#339af0'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-36, 6); ctx.lineTo(0, -44); ctx.lineTo(36, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-14, 6); ctx.lineTo(0, -44); ctx.lineTo(14, 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#243b53'; ctx.beginPath(); ctx.moveTo(-10, 6); ctx.lineTo(0, -18); ctx.lineTo(10, 6); ctx.closePath(); ctx.fill(); break;
      case 'surfboard':
        ctx.fillStyle = obj.color; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, -24, 11, 30, 0.14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-4, -50); ctx.lineTo(4, 2); ctx.stroke(); break;
      case 'picnicRug': case 'viewingRug':
        ctx.fillStyle = obj.type === 'viewingRug' ? '#364fc7' : '#fff5f5'; ctx.strokeStyle = obj.type === 'viewingRug' ? '#ffd43b' : '#c92a2a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-38, -10); ctx.lineTo(38, -10); ctx.lineTo(46, 14); ctx.lineTo(-46, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = obj.type === 'viewingRug' ? 'rgba(255,224,102,0.5)' : 'rgba(255,107,107,0.75)';
        for (let c = -30; c <= 22; c += 20) ctx.fillRect(c, -8, 10, 18); break;
      case 'picnicBasket':
        ctx.fillStyle = '#d49a52'; ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-20, -20, 40, 24, 5); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -20, 13, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = '#ff6b6b'; ctx.fillRect(-20, -14, 40, 4); break;
      case 'watermelon':
        ctx.fillStyle = '#2f9e44'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, -10, 20, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(0, -10, 16, 0, Math.PI); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#212529'; ctx.beginPath(); ctx.arc(-6, -3, 1.5, 0, Math.PI * 2); ctx.arc(0, -1, 1.5, 0, Math.PI * 2); ctx.arc(6, -3, 1.5, 0, Math.PI * 2); ctx.fill(); break;
      case 'cupcake':
        ctx.fillStyle = '#e6a87c'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(12, -12); ctx.lineTo(9, 4); ctx.lineTo(-9, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f783ac'; ctx.beginPath(); ctx.arc(0, -14, 13, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e03131'; ctx.beginPath(); ctx.arc(0, -27, 3.2, 0, Math.PI * 2); ctx.fill(); break;
      case 'wateringCan':
        ctx.fillStyle = '#339af0'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.roundRect(-14, -22, 26, 22, 4); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(12, -10); ctx.lineTo(26, -24); ctx.stroke(); break;
      case 'gardenBench':
        ctx.fillStyle = '#a47148'; ctx.strokeStyle = '#3d2817'; ctx.lineWidth = 1.8;
        ctx.fillRect(-28, -22, 56, 8); ctx.strokeRect(-28, -22, 56, 8);
        ctx.fillRect(-28, -10, 56, 6); ctx.strokeRect(-28, -10, 56, 6);
        ctx.fillRect(-22, -4, 5, 10); ctx.fillRect(17, -4, 5, 10); break;
      case 'sled':
        ctx.strokeStyle = '#adb5bd'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-24, 5); ctx.lineTo(24, 5); ctx.quadraticCurveTo(32, 5, 30, -6); ctx.stroke();
        ctx.fillStyle = '#e03131'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(-22, -6, 44, 7, 3); ctx.fill(); ctx.stroke(); break;
      case 'hotCocoa':
        ctx.fillStyle = '#e03131'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.roundRect(-12, -20, 24, 22, 4); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.arc(12, -10, 6, -Math.PI / 2, Math.PI / 2); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-4, -20, 4, 0, Math.PI * 2); ctx.arc(4, -20, 4, 0, Math.PI * 2); ctx.fill(); break;
      case 'windmill': case 'pinwheelToy':
        ctx.strokeStyle = '#5c4018'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -34); ctx.stroke();
        ctx.save(); ctx.translate(0, -34); ctx.rotate(LS.state.time * 4.5);
        ['#ff6b6b', '#ffd43b', '#51cf66', '#339af0'].forEach((c) => { ctx.rotate(Math.PI / 2); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(18, -5); ctx.lineTo(12, 12); ctx.closePath(); ctx.fill(); });
        ctx.restore(); break;
      case 'trike':
        ctx.strokeStyle = obj.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-16, -2); ctx.lineTo(14, -2); ctx.lineTo(10, -22); ctx.stroke();
        ctx.fillStyle = '#212529'; ctx.beginPath(); ctx.arc(-16, 2, 7, 0, Math.PI * 2); ctx.arc(14, 2, 8.5, 0, Math.PI * 2); ctx.fill(); break;
      case 'rainBoots':
        ctx.fillStyle = '#ffd43b'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.roundRect(-15, -20, 12, 22, 4); ctx.roundRect(3, -20, 12, 22, 4); ctx.fill(); ctx.stroke(); break;
      case 'glowBalloons':
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(-8, -26); ctx.moveTo(0, 4); ctx.lineTo(8, -32); ctx.stroke();
        ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.ellipse(-8, -34, 10, 12, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.ellipse(8, -40, 10, 12, 0, 0, Math.PI * 2); ctx.fill(); break;
      case 'sandcastle':
        ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(light.shadowDx * 0.55, 10, 56 * light.shadowScaleX, 13, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,168,204,0.38)'; ctx.beginPath(); ctx.ellipse(0, 8, 66, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e7be76'; ctx.strokeStyle = '#8b5e24'; ctx.lineWidth = 2.2;
        ctx.fillRect(-44, -34, 88, 42); ctx.strokeRect(-44, -34, 88, 42);
        ctx.fillRect(-52, -56, 22, 64); ctx.strokeRect(-52, -56, 22, 64);
        ctx.fillRect(30, -56, 22, 64); ctx.strokeRect(30, -56, 22, 64);
        ctx.fillRect(-16, -68, 32, 34); ctx.strokeRect(-16, -68, 32, 34);
        ctx.fillStyle = '#ff6b6b';
        ctx.beginPath(); ctx.moveTo(-41, -56); ctx.lineTo(-41, -80); ctx.lineTo(-20, -72); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(41, -56); ctx.lineTo(41, -80); ctx.lineTo(62, -72); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -68); ctx.lineTo(0, -94); ctx.lineTo(24, -85); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#7c5326'; ctx.beginPath(); ctx.arc(0, 8, 14, Math.PI, 0); ctx.fill(); break;
      case 'beachball': ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, -18, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = obj.color; ctx.beginPath(); ctx.arc(0, -18, 22, 0, Math.PI * 0.75); ctx.fill(); break;
      case 'starfish': ctx.fillStyle = '#ff922b'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (Math.PI * i) / 5, r = i % 2 === 0 ? 22 : 9; i === 0 ? ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'ball': ctx.fillStyle = obj.color; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, -16, 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); break;
      case 'hopscotch': ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.strokeRect(-22, -12, 44, 22); break;
      case 'scooter': ctx.strokeStyle = obj.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-20, 2); ctx.lineTo(20, 2); ctx.lineTo(15, -28); ctx.stroke(); break;
      case 'snowman':
        ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#7b98b2'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.arc(0, -28, 16, 0, Math.PI * 2); ctx.arc(0, -50, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = obj.scarf; ctx.fillRect(-13, -38, 26, 6);
        ctx.fillStyle = '#2B3A4A'; ctx.beginPath(); ctx.arc(-4, -52, 1.8, 0, Math.PI * 2); ctx.arc(4, -52, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FF922B'; ctx.beginPath(); ctx.moveTo(0, -49); ctx.lineTo(10, -47); ctx.lineTo(0, -45); ctx.closePath(); ctx.fill();
        if (obj.hat) { ctx.fillStyle = '#343A40'; ctx.fillRect(-14, -61, 28, 4); ctx.fillRect(-9, -74, 18, 14); } break;
      case 'igloo': ctx.fillStyle = '#F1F8FF'; ctx.strokeStyle = '#7b98b2'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 4, 30, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#4C6E8A'; ctx.beginPath(); ctx.arc(0, 4, 11, Math.PI, 0); ctx.closePath(); ctx.fill(); break;
      case 'pine': ctx.fillStyle = '#2F9E44'; ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(-22, -24); ctx.lineTo(22, -24); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(0, -36); ctx.lineTo(-28, 2); ctx.lineTo(28, 2); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(0, -56); ctx.lineTo(-9, -40); ctx.lineTo(9, -40); ctx.closePath(); ctx.fill(); break;
      case 'puddle': ctx.fillStyle = 'rgba(116,192,252,0.85)'; ctx.beginPath(); ctx.ellipse(0, 0, 38, 13, 0, 0, Math.PI * 2); ctx.fill(); break;
      case 'umbrella': ctx.strokeStyle = '#5C4018'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 28); ctx.stroke(); ctx.fillStyle = obj.color; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 4, 28, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'sandbag': ctx.fillStyle = '#D4A373'; ctx.strokeStyle = '#5c4018'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-22, -16, 44, 20, 8); ctx.fill(); ctx.stroke(); break;
      case 'kite': ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 18); ctx.quadraticCurveTo(-14, 48, 8, 76); ctx.stroke(); ctx.fillStyle = obj.color; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(16, 0); ctx.lineTo(0, 22); ctx.lineTo(-16, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'windsock': ctx.fillStyle = obj.color; ctx.beginPath(); ctx.moveTo(-14, -16); ctx.lineTo(28, -8); ctx.lineTo(28, 10); ctx.lineTo(-14, 16); ctx.closePath(); ctx.fill(); break;
      case 'dandelion': ctx.strokeStyle = '#2F9E44'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -34); ctx.stroke(); ctx.fillStyle = '#FFF9DB'; ctx.beginPath(); ctx.arc(0, -36, 12, 0, Math.PI * 2); ctx.fill(); break;
      case 'gem': ctx.fillStyle = obj.color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(20, -8); ctx.lineTo(0, 14); ctx.lineTo(-20, -8); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'mushroom': ctx.fillStyle = '#FFF9DB'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.5; ctx.fillRect(-6, -12, 12, 16); ctx.strokeRect(-6, -12, 12, 16); ctx.fillStyle = obj.color; ctx.beginPath(); ctx.arc(0, -12, 20, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
      case 'clover': ctx.fillStyle = '#51CF66'; for (let i = 0; i < 4; i++) { const a = (Math.PI * i) / 2; ctx.beginPath(); ctx.arc(Math.cos(a) * 9, -10 + Math.sin(a) * 9, 8, 0, Math.PI * 2); ctx.fill(); } break;
      case 'sunflower': ctx.strokeStyle = '#2F9E44'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -34); ctx.stroke(); ctx.fillStyle = '#FFD43B'; ctx.beginPath(); ctx.arc(0, -36, 16, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#6F4E37'; ctx.beginPath(); ctx.arc(0, -36, 8, 0, Math.PI * 2); ctx.fill(); break;
      case 'castle': ctx.fillStyle = '#FFE8A3'; ctx.strokeStyle = '#8b5e24'; ctx.lineWidth = 1.6; ctx.fillRect(-20, -28, 40, 32); ctx.strokeRect(-20, -28, 40, 32); ctx.fillStyle = obj.color; ctx.beginPath(); ctx.moveTo(-24, -28); ctx.lineTo(-10, -48); ctx.lineTo(4, -28); ctx.closePath(); ctx.fill(); break;
      case 'lantern': case 'sparkler': case 'miniCake': ctx.fillStyle = obj.color; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-12, -26, 24, 26, 8); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#FFF9DB'; ctx.beginPath(); ctx.arc(0, -13, 6, 0, Math.PI * 2); ctx.fill(); break;
    }
    ctx.restore();
  }

  function drawPlaygroundEquipment(ctx, grassTop, worldScale) {
    const s = LS.state, light = LS.getLightingState();
    const { swing, slide, gym } = LS.getPlaygroundAnchors(grassTop, worldScale), S = swing.S;

    ctx.save(); ctx.translate(swing.x, swing.y); ctx.scale(S, S);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(4 + light.shadowDx * 0.4, 6, 46 * light.shadowScaleX, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#9c2222'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-36, 4); ctx.lineTo(-10, -76); ctx.lineTo(36, 4); ctx.moveTo(-10, -76); ctx.lineTo(26, -76); ctx.moveTo(26, -76); ctx.lineTo(42, 4); ctx.stroke();
    ctx.strokeStyle = '#e03131'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-36, 4); ctx.lineTo(-10, -76); ctx.moveTo(-10, -76); ctx.lineTo(26, -76); ctx.stroke();
    ctx.save(); ctx.translate(8, -76); ctx.rotate(s.swingAngle);
    ctx.strokeStyle = '#dee2e6'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-6, 56); ctx.moveTo(6, 0); ctx.lineTo(6, 56); ctx.stroke();
    ctx.fillStyle = '#1971c2'; ctx.beginPath(); ctx.roundRect(-14, 54, 28, 8, 3); ctx.fill();
    ctx.restore(); ctx.restore();

    ctx.save(); ctx.translate(slide.x, slide.y); ctx.scale(S, S);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(6 + light.shadowDx * 0.4, 8, 50 * light.shadowScaleX, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9480f'; ctx.lineWidth = 5.5;
    ctx.beginPath(); ctx.moveTo(-42, 8); ctx.lineTo(-28, -70); ctx.lineTo(-12, 8); ctx.stroke();
    for (let r = -56; r <= -8; r += 14) { ctx.beginPath(); ctx.moveTo(-37, r); ctx.lineTo(-16, r); ctx.stroke(); }
    ctx.strokeStyle = '#1864ab'; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-28, -70); ctx.quadraticCurveTo(8, -16, 48, 7); ctx.stroke();
    ctx.strokeStyle = '#4dabf7'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-28, -72); ctx.quadraticCurveTo(8, -18, 48, 5); ctx.stroke();
    ctx.restore();

    ctx.save(); ctx.translate(gym.x, gym.y); ctx.scale(S, S);
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(light.shadowDx * 0.4, 8, 44 * light.shadowScaleX, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1f6f31'; ctx.lineWidth = 5.5; ctx.strokeRect(-34, -64, 68, 68);
    ctx.strokeStyle = '#40c057'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-34, -42); ctx.lineTo(34, -42); ctx.moveTo(-34, -20); ctx.lineTo(34, -20); ctx.moveTo(-11, -64); ctx.lineTo(-11, 4); ctx.moveTo(11, -64); ctx.lineTo(11, 4); ctx.stroke();
    ctx.restore();

    const pt = s.playgroundToys;
    const bx = pt.ball.nx * s.width, by = grassTop + pt.ball.yOff * worldScale - Math.abs(Math.sin(pt.ball.bounce * Math.PI * 2)) * 28 * worldScale;
    ctx.save(); ctx.translate(bx, by); ctx.scale(worldScale, worldScale); ctx.rotate(pt.ball.rot);
    const bGrad = ctx.createRadialGradient(-5, -5, 2, 0, 0, 15); bGrad.addColorStop(0, '#ffec99'); bGrad.addColorStop(0.5, '#ff6b6b'); bGrad.addColorStop(1, '#a61e4d');
    ctx.fillStyle = bGrad; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();

    const dx = pt.duck.nx * s.width, dy = grassTop + pt.duck.yOff * worldScale;
    ctx.save(); ctx.translate(dx, dy); ctx.scale(worldScale, worldScale);
    ctx.strokeStyle = '#495057'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, -10); ctx.stroke();
    ctx.translate(0, -10); ctx.rotate(pt.duck.rock * 0.25);
    ctx.fillStyle = '#fcc419'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, -6, 16, 10, 0, 0, Math.PI * 2); ctx.arc(10, -16, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f76707'; ctx.beginPath(); ctx.moveTo(16, -17); ctx.lineTo(24, -15); ctx.lineTo(16, -12); ctx.closePath(); ctx.fill();
    ctx.restore();

    const wx = pt.wagon.nx * s.width + Math.sin(pt.wagon.shake * 28) * 3, wy = grassTop + pt.wagon.yOff * worldScale;
    ctx.save(); ctx.translate(wx, wy); ctx.scale(worldScale, worldScale);
    ctx.fillStyle = '#c92a2a'; ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(-22, -16, 44, 15, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#339af0'; ctx.fillRect(-12, -24, 10, 9);
    ctx.fillStyle = '#51cf66'; ctx.fillRect(0, -26, 11, 11);
    ctx.fillStyle = '#212529'; ctx.beginPath(); ctx.arc(-13, 1, 5.5, 0, Math.PI * 2); ctx.arc(13, 1, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawMoon(ctx, horizonY) {
    const s = LS.state, moon = LS.getMoonPos(horizonY);
    if (moon.visibility < 0.05) return;
    const bounceScale = 1 + Math.sin(s.moonBounce * Math.PI) * 0.18 + (s.moonDragged ? 0.1 : 0);
    ctx.save(); ctx.translate(moon.x, moon.y); ctx.scale(bounceScale, bounceScale); ctx.globalAlpha = Math.min(1, moon.visibility * 1.15);

    const halo = ctx.createRadialGradient(0, 0, moon.r * 0.5, 0, 0, moon.r * 3.4);
    halo.addColorStop(0, 'rgba(225, 240, 255, 0.62)'); halo.addColorStop(0.45, 'rgba(165, 210, 255, 0.24)'); halo.addColorStop(1, 'rgba(140, 190, 255, 0)');
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, moon.r * 3.4, 0, Math.PI * 2); ctx.fill();

    const mg = ctx.createRadialGradient(-moon.r * 0.28, -moon.r * 0.28, moon.r * 0.1, 0, 0, moon.r);
    mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.65, '#edf4ff'); mg.addColorStop(1, '#b8cde6');
    ctx.fillStyle = mg; ctx.strokeStyle = 'rgba(120, 150, 190, 0.65)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, moon.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = 'rgba(154, 178, 208, 0.42)';
    ctx.beginPath(); ctx.arc(-moon.r * 0.36, -moon.r * 0.24, moon.r * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(moon.r * 0.34, moon.r * 0.22, moon.r * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-moon.r * 0.14, moon.r * 0.42, moon.r * 0.10, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = 'rgba(255, 168, 192, 0.42)';
    ctx.beginPath(); ctx.arc(-moon.r * 0.38, moon.r * 0.12, moon.r * 0.12, 0, Math.PI * 2); ctx.arc(moon.r * 0.38, moon.r * 0.12, moon.r * 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#48607e'; ctx.lineWidth = Math.max(2.2, moon.r * 0.075); ctx.lineCap = 'round';
    if (s.moonDragged || s.moonHappy > 0.2 || s.bedtimeLevel > 0.5) {
      ctx.beginPath(); ctx.arc(-moon.r * 0.24, -moon.r * 0.04, moon.r * 0.11, s.bedtimeLevel > 0.5 ? 0.15 : Math.PI, s.bedtimeLevel > 0.5 ? Math.PI - 0.15 : 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(moon.r * 0.24, -moon.r * 0.04, moon.r * 0.11, s.bedtimeLevel > 0.5 ? 0.15 : Math.PI, s.bedtimeLevel > 0.5 ? Math.PI - 0.15 : 0); ctx.stroke();
    } else {
      ctx.fillStyle = '#48607e';
      ctx.beginPath(); ctx.arc(-moon.r * 0.24, -moon.r * 0.08, moon.r * 0.08, 0, Math.PI * 2); ctx.arc(moon.r * 0.24, -moon.r * 0.08, moon.r * 0.08, 0, Math.PI * 2); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, moon.r * 0.05, moon.r * 0.28, 0.18, Math.PI - 0.18); ctx.stroke();
    ctx.restore();
  }

  function drawBackground(ctx, horizonY, worldScale) {
    const s = LS.state, w = s.weights, light = LS.getLightingState();
    const bgPx = s.parallaxX * 14, bgPy = s.parallaxY * 6;
    const photo = LS.Assets.getBackdrop(s.weather);

    if (photo) drawCoverImage(ctx, photo, s.width, horizonY + 18, bgPx, bgPy);
    else {
      const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
      grad.addColorStop(0, '#2272c6'); grad.addColorStop(1, '#e2f2fc');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, s.width, s.height);
    }

    if (light.dusk > 0.04 && w.fireworks < 0.3 && w.storm < 0.3) {
      const duskGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      duskGrad.addColorStop(0, `rgba(42, 32, 92, ${light.dusk * 0.56})`);
      duskGrad.addColorStop(0.52, `rgba(224, 104, 72, ${light.dusk * 0.44})`);
      duskGrad.addColorStop(1, `rgba(255, 174, 78, ${light.dusk * 0.62})`);
      ctx.fillStyle = duskGrad; ctx.fillRect(0, 0, s.width, horizonY);
    }

    // Bedtime deep velvety night indigo glaze!
    if (s.bedtimeLevel > 0.02) {
      const nGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      nGrad.addColorStop(0, `rgba(8, 13, 36, ${s.bedtimeLevel * 0.84})`);
      nGrad.addColorStop(1, `rgba(24, 34, 72, ${s.bedtimeLevel * 0.72})`);
      ctx.fillStyle = nGrad; ctx.fillRect(0, 0, s.width, horizonY);
    }

    const starAlpha = Math.max(s.bedtimeLevel * 0.95, w.fireworks > 0.25 ? (w.fireworks - 0.25) * 0.95 : 0, light.dusk > 0.55 ? (light.dusk - 0.55) * 1.4 : 0);
    if (starAlpha > 0.03) {
      ctx.save(); ctx.globalAlpha = Math.min(0.95, starAlpha); ctx.fillStyle = '#FFF9DB';
      const starH = horizonY * (w.fireworks > 0.3 || s.bedtimeLevel > 0.4 ? 0.8 : 0.46);
      ctx.beginPath();
      for (let i = 0; i < 48; i++) {
        const sx = ((i * 197) % 1000) / 1000 * s.width + bgPx * 0.5;
        const sy = ((i * 313) % 1000) / 1000 * starH;
        const sr = s.reducedMotion ? 1.5 : Math.max(0.5, 1.2 + Math.sin(s.time * 2.8 + i) * 1.1);
        ctx.moveTo(sx + sr, sy);
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
    }

    if (s.fireworkGlow > 0.02) {
      const gx = s.fireworkGlowX * s.width, gy = s.fireworkGlowY * s.height;
      const glow = ctx.createRadialGradient(gx, gy, 10, gx, gy, Math.min(s.width, s.height) * 0.55);
      glow.addColorStop(0, s.fireworkGlowColor); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalAlpha = s.fireworkGlow * 0.38; ctx.fillStyle = glow; ctx.fillRect(0, 0, s.width, horizonY); ctx.restore();
    }
    if (s.flashAlpha > 0.01) { ctx.fillStyle = `rgba(255, 250, 214, ${s.flashAlpha})`; ctx.fillRect(0, 0, s.width, horizonY); }

    if (w.rainbow > 0.02 && s.bedtimeLevel < 0.85) {
      const { cx, cy, baseR, bandW } = LS.getRainbowGeom(horizonY), pulse = Math.sin(s.rainbowPulse * Math.PI) * 5;
      ctx.save();
      for (let i = 0; i < LS.CONFIG.RAINBOW_COLORS.length; i++) {
        const col = LS.CONFIG.RAINBOW_COLORS[i];
        const glow = s.rainbowBandGlow[i];
        const r = baseR - i * bandW + pulse + glow * 6;
        if (r <= 0) continue;
        ctx.globalAlpha = Math.min(1, w.rainbow * (1 - s.bedtimeLevel * 0.8) * (0.76 + glow * 0.24));
        ctx.beginPath(); ctx.arc(cx + s.parallaxX * 16, cy, r, Math.PI, 0, false);
        ctx.strokeStyle = glow > 0.2 ? '#FFFFFF' : col; ctx.lineWidth = bandW + 1 + glow * 8; ctx.stroke();
        if (glow > 0.2) { ctx.strokeStyle = col; ctx.lineWidth = bandW + 2; ctx.stroke(); }
      }
      ctx.restore();
    }

    const sun = LS.getSunPos(horizonY);
    if (sun.visibility > 0.04) {
      const bounceScale = 1 + Math.sin(s.sunBounce * Math.PI) * 0.2 + (s.sunDragged ? 0.1 : 0);
      ctx.save(); ctx.translate(sun.x, sun.y); ctx.scale(bounceScale, bounceScale); ctx.globalAlpha = Math.min(1, sun.visibility * 1.15);
      const halo = ctx.createRadialGradient(0, 0, sun.r * 0.4, 0, 0, sun.r * (3.0 + light.dusk * 1.4));
      halo.addColorStop(0, light.dusk > 0.35 ? 'rgba(255, 190, 110, 0.85)' : 'rgba(255, 244, 178, 0.72)');
      halo.addColorStop(0.5, light.dusk > 0.35 ? 'rgba(255, 120, 70, 0.34)' : 'rgba(255, 224, 102, 0.22)');
      halo.addColorStop(1, 'rgba(255, 160, 80, 0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, sun.r * (3.0 + light.dusk * 1.4), 0, Math.PI * 2); ctx.fill();
      const rayPulse = 1 + Math.sin(s.time * 2.4) * 0.08 + s.sunHappy * 0.14 + (s.sunDragged ? 0.12 : 0);
      ctx.save(); ctx.rotate(s.time * s.sunSpinSpeed);
      for (let i = 0; i < 12; i++) {
        ctx.rotate((Math.PI * 2) / 12); ctx.beginPath(); ctx.moveTo(0, -sun.r * 1.2); ctx.lineTo(0, -sun.r * 1.55 * rayPulse);
        ctx.strokeStyle = light.dusk > 0.4 ? '#ffa94d' : (s.sunDragged ? '#FFF3BF' : '#FFE066');
        ctx.lineWidth = sun.r * 0.2; ctx.lineCap = 'round'; ctx.stroke();
      }
      ctx.restore();
      const sunGrad = ctx.createRadialGradient(-sun.r * 0.25, -sun.r * 0.25, sun.r * 0.1, 0, 0, sun.r);
      sunGrad.addColorStop(0, '#FFF9DB'); sunGrad.addColorStop(0.55, LS.utils.lerpColor([255, 212, 59], [255, 146, 43], light.dusk)); sunGrad.addColorStop(1, LS.utils.lerpColor([240, 140, 0], [217, 72, 15], light.dusk));
      ctx.beginPath(); ctx.arc(0, 0, sun.r, 0, Math.PI * 2); ctx.fillStyle = sunGrad; ctx.fill();
      ctx.fillStyle = 'rgba(255, 135, 135, 0.55)'; ctx.beginPath(); ctx.arc(-sun.r * 0.42, sun.r * 0.12, sun.r * 0.14, 0, Math.PI * 2); ctx.arc(sun.r * 0.42, sun.r * 0.12, sun.r * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5C4018';
      if (s.sunDragged || s.sunHappy > 0.2) { ctx.lineWidth = Math.max(2.5, sun.r * 0.075); ctx.strokeStyle = '#5C4018'; ctx.beginPath(); ctx.arc(-sun.r * 0.26, -sun.r * 0.05, sun.r * 0.11, Math.PI, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(sun.r * 0.26, -sun.r * 0.05, sun.r * 0.11, Math.PI, 0); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(-sun.r * 0.26, -sun.r * 0.1, sun.r * 0.09, 0, Math.PI * 2); ctx.arc(sun.r * 0.26, -sun.r * 0.1, sun.r * 0.09, 0, Math.PI * 2); ctx.fill(); }
      ctx.beginPath(); ctx.arc(0, sun.r * 0.04, sun.r * (s.sunDragged ? 0.4 : 0.34), 0.15, Math.PI - 0.15); ctx.strokeStyle = '#5C4018'; ctx.lineWidth = Math.max(3, sun.r * 0.08); ctx.lineCap = 'round'; ctx.stroke(); ctx.restore();
    }

    drawMoon(ctx, horizonY);

    for (const bolt of s.lightningBolts) { ctx.save(); ctx.globalAlpha = Math.max(0, bolt.life / bolt.maxLife); ctx.strokeStyle = '#FFF3BF'; ctx.lineWidth = 10 * worldScale; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); bolt.points.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)); ctx.stroke(); ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 4 * worldScale; ctx.stroke(); ctx.restore(); }
    for (const obj of s.skyObjects) drawSkyAndSeaObject(ctx, obj, worldScale);
  }

  function drawClouds(ctx, worldScale) {
    const s = LS.state, light = LS.getLightingState();
    const darkness = Math.min(1, Math.max(s.weights.storm * 0.85, s.bedtimeLevel * 0.8));
    if (Math.abs(light.dusk - cachedCloudDusk) > 0.004 || Math.abs(darkness - cachedCloudDark) > 0.004) {
      cachedCloudDusk = light.dusk;
      cachedCloudDark = darkness;
      cachedLitTop = light.dusk > 0.2 ? LS.utils.lerpColor([255, 255, 255], [255, 192, 138], light.dusk) : LS.utils.lerpColor([255, 255, 255], [96, 112, 140], darkness);
      cachedLitMid = light.dusk > 0.2 ? LS.utils.lerpColor([236, 244, 252], [224, 142, 118], light.dusk) : LS.utils.lerpColor([236, 244, 252], [62, 76, 102], darkness);
      cachedLitBot = light.dusk > 0.2 ? LS.utils.lerpColor([184, 206, 228], [110, 82, 118], light.dusk) : LS.utils.lerpColor([184, 206, 228], [32, 42, 64], darkness);
    }
    const cloudPx = s.parallaxX * 24;
    for (const c of s.clouds) {
      ctx.save(); ctx.translate(c.x + cloudPx, c.y); const sc = c.scale * worldScale * (1 + Math.sin(c.bounce * Math.PI) * 0.14); ctx.scale(sc, sc);
      for (const p of c.puffs) {
        const g = ctx.createRadialGradient(p.dx - p.r * 0.25, p.dy - p.r * 0.35, p.r * 0.1, p.dx, p.dy + 4, p.r * 1.15);
        g.addColorStop(0, cachedLitTop); g.addColorStop(0.65, cachedLitMid); g.addColorStop(1, cachedLitBot);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.dx, p.dy, p.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawGroundAndWater(ctx, horizonY, waterH, grassTop, worldScale) {
    const s = LS.state, w = s.weights, light = LS.getLightingState();
    const seaGrad = ctx.createLinearGradient(0, horizonY, 0, horizonY + waterH);
    const isNightSea = w.fireworks > 0.5 || s.bedtimeLevel > 0.5;
    const topSea = isNightSea ? '#0b1832' : (w.beach > 0.4 ? '#0077b6' : '#125e96');
    const botSea = isNightSea ? '#17305a' : (w.beach > 0.4 ? '#48cae4' : '#3ea6de');
    seaGrad.addColorStop(0, topSea); seaGrad.addColorStop(1, botSea); ctx.fillStyle = seaGrad; ctx.fillRect(0, horizonY, s.width, waterH);

    if (light.dusk > 0.05 && !isNightSea && w.storm < 0.3) {
      ctx.fillStyle = `rgba(255, 134, 62, ${light.dusk * 0.32})`; ctx.fillRect(0, horizonY, s.width, waterH);
    }

    if (light.sunActive > 0.3) {
      const sx = s.sunNx * s.width;
      ctx.save(); ctx.globalAlpha = (0.28 + light.dusk * 0.25) * light.sunActive;
      const glintCol = LS.utils.lerpColor([255, 249, 219], [255, 152, 66], light.dusk);
      for (let i = 0; i < 8; i++) {
        const wy = horizonY + 6 + i * (waterH / 8), rw = (18 + i * 7 + light.dusk * 10) * (0.8 + 0.2 * Math.sin(s.time * 3 + i));
        ctx.fillStyle = glintCol; ctx.fillRect(sx - rw / 2 + Math.sin(s.time * 2 + i) * 6, wy, rw, 2.8);
      }
      ctx.restore();
    }

    if (light.moonVisibility > 0.2) {
      const mx = s.moonNx * s.width;
      ctx.save(); ctx.globalAlpha = 0.38 * light.moonVisibility;
      for (let i = 0; i < 8; i++) {
        const wy = horizonY + 6 + i * (waterH / 8), rw = (14 + i * 6) * (0.8 + 0.2 * Math.sin(s.time * 2.6 + i));
        ctx.fillStyle = '#e7f5ff'; ctx.fillRect(mx - rw / 2 + Math.sin(s.time * 1.8 + i) * 5, wy, rw, 2.4);
      }
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.34)'; ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) { const wy = horizonY + 8 + row * (waterH * 0.26); ctx.beginPath(); for (let x = 0; x <= s.width; x += 28) { const yOff = Math.sin(x * 0.03 + s.time * (2.2 + row * 0.6)) * 3; x === 0 ? ctx.moveTo(x, wy + yOff) : ctx.lineTo(x, wy + yOff); } ctx.stroke(); }

    for (const obj of s.seaObjects) drawSkyAndSeaObject(ctx, obj, worldScale);

    const landGrad = ctx.createLinearGradient(0, grassTop, 0, s.height);
    if (w.beach > 0.45) { landGrad.addColorStop(0, '#f7e5be'); landGrad.addColorStop(0.45, '#e6c284'); landGrad.addColorStop(1, '#c39552'); }
    else if (w.fireworks > 0.5) { landGrad.addColorStop(0, '#1c4236'); landGrad.addColorStop(1, '#0b1e19'); }
    else { landGrad.addColorStop(0, '#62b866'); landGrad.addColorStop(0.5, '#3b8c4c'); landGrad.addColorStop(1, '#235933'); }
    ctx.fillStyle = landGrad;
    ctx.beginPath(); ctx.moveTo(0, s.height); ctx.lineTo(0, grassTop + 8); ctx.quadraticCurveTo(s.width * 0.3, grassTop - 16, s.width * 0.6, grassTop + 6); ctx.quadraticCurveTo(s.width * 0.85, grassTop + 18, s.width, grassTop - 4); ctx.lineTo(s.width, s.height); ctx.closePath(); ctx.fill();

    const pat = ensureGrain(ctx);
    if (pat) { ctx.save(); ctx.fillStyle = pat; ctx.fill(); ctx.restore(); }

    if (light.dusk > 0.06 && !isNightSea && w.storm < 0.3) {
      ctx.save(); ctx.fillStyle = `rgba(218, 92, 42, ${light.dusk * 0.22})`; ctx.fill(); ctx.restore();
    }
    if (s.bedtimeLevel > 0.04) {
      ctx.save(); ctx.fillStyle = `rgba(10, 18, 46, ${s.bedtimeLevel * 0.52})`; ctx.fill(); ctx.restore();
    }

    if (w.beach > 0.4) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.68)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, grassTop + 7 + Math.sin(s.time * 1.6) * 2);
      ctx.quadraticCurveTo(s.width * 0.3, grassTop - 16, s.width * 0.6, grassTop + 6);
      ctx.quadraticCurveTo(s.width * 0.85, grassTop + 18, s.width, grassTop - 4); ctx.stroke(); ctx.restore();
    }

    if (w.playground > 0.45) drawPlaygroundEquipment(ctx, grassTop, worldScale);

    if (w.beach < 0.4 && w.snow < 0.4) {
      const bloomScale = (0.55 + w.sun * 0.55 + w.rainbow * 0.2) * worldScale, fgPx = s.parallaxX * 6;
      for (const f of s.flowers) {
        const fx = f.nx * s.width + fgPx, fy = grassTop + 18 + (f.nyOffset ?? 0) * s.height, sway = Math.sin(s.time * (2 + w.wind * 5) + f.phase) * (4 + w.wind * 12);
        ctx.save(); ctx.translate(fx, fy); ctx.strokeStyle = '#2f9e44'; ctx.lineWidth = 3.5 * worldScale; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sway * 0.5, -f.height * 0.5, sway, -f.height); ctx.stroke();
        ctx.translate(sway, -f.height); const r = 5.5 * bloomScale; ctx.fillStyle = f.color; for (let i = 0; i < 5; i++) { const a = (Math.PI * 2 * i) / 5; ctx.beginPath(); ctx.arc(Math.cos(a) * r, Math.sin(a) * r, r * 0.72, 0, Math.PI * 2); ctx.fill(); } ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    }

    if (s.snowDepth > 0.5) {
      const snowGrad = ctx.createLinearGradient(0, grassTop - 24, 0, s.height); snowGrad.addColorStop(0, '#ffffff'); snowGrad.addColorStop(1, '#d8e8f5');
      ctx.fillStyle = snowGrad; ctx.beginPath(); ctx.moveTo(0, s.height); ctx.lineTo(0, grassTop + 22 - s.snowDepth); ctx.quadraticCurveTo(s.width * 0.5, grassTop - 6 - s.snowDepth, s.width, grassTop + 14 - s.snowDepth); ctx.lineTo(s.width, s.height); ctx.closePath(); ctx.fill();
    }

    drawEnvironmentSceneProps(ctx, grassTop, worldScale);

    // Persistent Draggable Pet Toys (Dog Bone & Yarn Ball) visible during daytime play
    const showPetToys = s.bedtimeLevel < 0.5 && ['sunny', 'beach', 'playground', 'rainbow'].includes(s.weather);
    let drawCount = 0;
    const pushEntry = (y, kind, ref) => {
      const entry = drawList[drawCount] || (drawList[drawCount] = { y: 0, kind: 0, ref: null });
      entry.y = y; entry.kind = kind; entry.ref = ref;
      drawCount++;
    };
    for (let i = 0; i < s.spawned.length; i++) pushEntry(s.spawned[i].y, 0, s.spawned[i]);
    for (let i = 0; i < s.actors.length; i++) {
      const a = s.actors[i];
      pushEntry(a.playMode && a.playMode !== 'chaseBall' && a.playMode !== 'munching' ? grassTop + 140 : a.y, 1, a);
    }
    if (showPetToys) {
      for (let i = 0; i < s.petToys.length; i++) pushEntry(s.petToys[i].y, 2, s.petToys[i]);
    }
    drawList.length = drawCount;
    drawList.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawCount; i++) {
      const item = drawList[i];
      if (item.kind === 0) drawSpawnedObject(ctx, item.ref, worldScale);
      else if (item.kind === 1) LS.Actors.drawActor(ctx, item.ref, worldScale);
      else {
        const pt = item.ref;
        const by = Math.sin(pt.bounce * Math.PI) * 14 * worldScale;
        ctx.save(); ctx.translate(pt.x, pt.y - by); ctx.scale(worldScale, worldScale);
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(0, by / worldScale + 7, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
        drawPetTreatGraphic(ctx, pt.type, pt.rot || 0);
        ctx.restore();
      }
    }

    // Biome Discovery Critters (drawn cleanly on top so toddlers can always spot & tap them!)
    drawCritters(ctx, worldScale);

    for (const h of s.hearts) {
      ctx.save(); ctx.globalAlpha = Math.max(0, h.life / h.maxLife); ctx.translate(h.x, h.y);
      ctx.fillStyle = '#ff6b6b'; const sz = h.size;
      ctx.beginPath(); ctx.moveTo(0, sz * 0.4); ctx.bezierCurveTo(-sz, -sz * 0.4, -sz * 0.5, -sz * 1.2, 0, -sz * 0.4); ctx.bezierCurveTo(sz * 0.5, -sz * 1.2, sz, -sz * 0.4, 0, sz * 0.4); ctx.fill();
      ctx.restore();
    }

    // Floating Bedtime "Z"s
    for (const z of s.sleepZs) {
      ctx.save(); ctx.globalAlpha = Math.max(0, z.life / z.maxLife);
      ctx.font = `700 ${Math.round(z.size)}px -apple-system, sans-serif`;
      ctx.fillStyle = '#fff9db'; ctx.strokeStyle = 'rgba(20, 32, 68, 0.7)'; ctx.lineWidth = 2.5;
      ctx.strokeText('z', z.x, z.y); ctx.fillText('z', z.x, z.y);
      ctx.restore();
    }
  }

  function drawBubbles(ctx) {
    for (const b of LS.state.bubbles) {
      ctx.save(); ctx.translate(b.x, b.y);
      const grad = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, b.r * 0.1, 0, 0, b.r);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      grad.addColorStop(0.55, `hsla(${(b.hue + LS.state.time * 40) % 360}, 90%, 82%, 0.24)`);
      grad.addColorStop(0.88, `hsla(${(b.hue + 140 + LS.state.time * 40) % 360}, 95%, 78%, 0.42)`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
      ctx.fillStyle = grad; ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.beginPath(); ctx.ellipse(-b.r * 0.34, -b.r * 0.34, b.r * 0.22, b.r * 0.12, -0.7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawFireflies(ctx) {
    const s = LS.state;
    if (s.bedtimeLevel < 0.08) return;
    const sprite = ensureFireflySprite();
    if (!sprite) return;
    ctx.save();
    for (const f of s.fireflies) {
      const pulse = s.reducedMotion ? 0.72 : (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(s.time * 2.6 + f.phase)));
      ctx.globalAlpha = s.bedtimeLevel * pulse;
      const r = f.size * 4.5;
      ctx.drawImage(sprite, f.x - r, f.y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  function drawParticles(ctx) {
    const s = LS.state;
    for (const sm of s.fireworkSmoke) { ctx.save(); ctx.globalAlpha = Math.max(0, sm.alpha); ctx.fillStyle = '#b8c4d8'; ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    for (const rk of s.rockets) {
      if (rk.trailLen > 1) {
        const start = (rk.trailHead - rk.trailLen + rk.trailCap) % rk.trailCap;
        ctx.save();
        ctx.strokeStyle = rk.color;
        ctx.lineCap = 'round';
        for (let i = 1; i < rk.trailLen; i++) {
          const i0 = (start + i - 1) % rk.trailCap;
          const i1 = (start + i) % rk.trailCap;
          const frac = i / rk.trailLen;
          ctx.globalAlpha = frac * 0.8;
          ctx.lineWidth = frac * 5;
          ctx.beginPath(); ctx.moveTo(rk.trailX[i0], rk.trailY[i0]); ctx.lineTo(rk.trailX[i1], rk.trailY[i1]); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.save(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(rk.x, rk.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const sp of s.fireworkSparks) {
      const lifeRatio = Math.max(0, sp.life / sp.maxLife);
      const twinkleAlpha = !s.reducedMotion && sp.twinkle && Math.random() < 0.25 ? 0.35 : 1;
      if (sp.trailLen > 1) {
        const start = (sp.trailHead - sp.trailLen + sp.trailCap) % sp.trailCap;
        ctx.strokeStyle = sp.color;
        ctx.lineCap = 'round';
        for (let i = 1; i < sp.trailLen; i++) {
          const i0 = (start + i - 1) % sp.trailCap;
          const i1 = (start + i) % sp.trailCap;
          const frac = i / sp.trailLen;
          ctx.globalAlpha = frac * lifeRatio * 0.65 * twinkleAlpha;
          ctx.lineWidth = sp.size * frac;
          ctx.beginPath(); ctx.moveTo(sp.trailX[i0], sp.trailY[i0]); ctx.lineTo(sp.trailX[i1], sp.trailY[i1]); ctx.stroke();
        }
      }
      ctx.globalAlpha = lifeRatio * twinkleAlpha; ctx.fillStyle = sp.color; ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.size * 0.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    for (const rp of s.ripples) { ctx.save(); ctx.globalAlpha = Math.max(0, rp.alpha); ctx.strokeStyle = '#e7f5ff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.36, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
    if (s.raindrops.length) { ctx.save(); ctx.strokeStyle = 'rgba(210, 238, 255, 0.82)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); for (const d of s.raindrops) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + s.weights.wind * 6, d.y + d.len); } ctx.stroke(); ctx.restore(); }
    for (const r of s.windRibbons) { ctx.save(); ctx.globalAlpha = r.alpha; ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.bezierCurveTo(r.x + r.len * 0.35, r.y - Math.sin(r.phase) * 22, r.x + r.len * 0.65, r.y + Math.sin(r.phase) * 22, r.x + r.len, r.y); ctx.stroke(); ctx.restore(); }
    for (const l of s.leaves) { ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.rot); ctx.fillStyle = l.color; ctx.beginPath(); ctx.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    if (s.snowflakes.length) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      for (const fl of s.snowflakes) {
        ctx.moveTo(fl.x + fl.r, fl.y);
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    drawBubbles(ctx);
    drawFireflies(ctx);
    for (const sp of s.sparkles) { ctx.save(); ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife); ctx.fillStyle = sp.color; ctx.translate(sp.x, sp.y); ctx.beginPath(); ctx.moveTo(0, -sp.size); ctx.lineTo(sp.size * 0.3, -sp.size * 0.3); ctx.lineTo(sp.size, 0); ctx.lineTo(sp.size * 0.3, sp.size * 0.3); ctx.lineTo(0, sp.size); ctx.lineTo(-sp.size * 0.3, sp.size * 0.3); ctx.lineTo(-sp.size, 0); ctx.lineTo(-sp.size * 0.3, -sp.size * 0.3); ctx.closePath(); ctx.fill(); ctx.restore(); }
    for (const p of s.pops) { ctx.save(); ctx.globalAlpha = Math.max(0, p.alpha); ctx.strokeStyle = p.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); }
  }

  LS.Renderer = {
    render(ctx) {
      const { horizonY, waterH, grassTop, worldScale } = LS.getLayoutMetrics();
      ctx.clearRect(0, 0, LS.state.width, LS.state.height);
      drawBackground(ctx, horizonY, worldScale);
      drawClouds(ctx, worldScale);
      drawGroundAndWater(ctx, horizonY, waterH, grassTop, worldScale);
      drawParticles(ctx);
    }
  };
})();
