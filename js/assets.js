(() => {
  'use strict';
  const LS = (window.LittleSky = window.LittleSky || {});

  const bgImages = {};
  const audioBuffers = {};
  const AUDIO_ONE_SHOTS = [
    'thunder', 'bark', 'meow', 'bubble_pop', 'firework_launch', 'firework_boom', 'giggle',
    'seagull', 'ribbit', 'owl', 'quack', 'munch', 'purr', 'penguin'
  ];
  const AUDIO_LOOPS = ['rain_loop', 'wind_loop', 'surf_loop'];
  const ALL_AUDIO = [...AUDIO_ONE_SHOTS, ...AUDIO_LOOPS];

  let loadedBgCount = 0;
  let settledBgCount = 0;
  let bgLoadStarted = false;

  let loadedSfxCount = 0;
  let settledSfxCount = 0;
  let audioLoadState = 'idle'; // 'idle' | 'loading' | 'ready' | 'fallback'
  let audioLoadStarted = false;

  function updateStatusBadge() {
    const el = document.getElementById('assetStatus');
    if (!el) return;
    const totalBg = LS.CONFIG.WEATHER_MODES.length;
    const totalSfx = ALL_AUDIO.length;

    const bgText = settledBgCount === 0
      ? `loading 0/${totalBg} backdrops`
      : (loadedBgCount === 0 && settledBgCount >= totalBg
        ? `0/${totalBg} backdrops (procedural fallback)`
        : `${loadedBgCount}/${totalBg} HD backdrops`);

    let sfxText;
    if (audioLoadState === 'idle') {
      sfxText = 'audio awaiting first tap';
    } else if (audioLoadState === 'loading') {
      sfxText = `audio loading (${loadedSfxCount}/${totalSfx})`;
    } else if (audioLoadState === 'fallback') {
      sfxText = loadedSfxCount > 0 ? `${loadedSfxCount}/${totalSfx} audio clips` : 'synth audio fallback';
    } else {
      sfxText = `${loadedSfxCount}/${totalSfx} audio clips`;
    }

    el.textContent = `Assets: ${bgText} · ${sfxText}`;
  }

  function probeImage(mode, exts, idx = 0) {
    if (idx >= exts.length) {
      settledBgCount++;
      console.warn(`[Assets] Backdrop failed for mode "${mode}"`);
      updateStatusBadge();
      return Promise.resolve(false);
    }
    const url = `./assets/bg/${mode}.${exts[idx]}`;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const commit = () => {
          bgImages[mode] = img;
          loadedBgCount++;
          settledBgCount++;
          updateStatusBadge();
          resolve(true);
        };
        if (typeof img.decode === 'function') {
          img.decode().catch((err) => {
            console.warn(`[Assets] Backdrop decode warning for "${url}":`, err);
          }).finally(commit);
        } else {
          commit();
        }
      };
      img.onerror = () => {
        probeImage(mode, exts, idx + 1).then(resolve);
      };
      img.src = url;
    });
  }

  function loadBackdrops() {
    if (bgLoadStarted) return;
    bgLoadStarted = true;
    const modes = LS.CONFIG.WEATHER_MODES;
    const rest = modes.filter((m) => m !== 'sunny');
    updateStatusBadge();
    if (modes.includes('sunny')) {
      probeImage('sunny', ['webp', 'jpg', 'png']).finally(() => {
        for (const mode of rest) {
          probeImage(mode, ['webp', 'jpg', 'png']);
        }
      });
    } else {
      for (const mode of modes) {
        probeImage(mode, ['webp', 'jpg', 'png']);
      }
    }
  }

  async function loadAudioAssets(audioCtx, onLoopLoaded) {
    if (audioLoadStarted) return;
    audioLoadStarted = true;
    if (!audioCtx || !location.protocol.startsWith('http')) {
      audioLoadState = 'fallback';
      settledSfxCount = ALL_AUDIO.length;
      updateStatusBadge();
      return;
    }

    audioLoadState = 'loading';
    updateStatusBadge();

    await Promise.all(ALL_AUDIO.map(async (name) => {
      let loaded = false;
      for (const ext of ['wav']) {
        const url = `./assets/sfx/${name}.${ext}`;
        try {
          const res = await fetch(url);
          if (!res.ok) {
            console.warn(`[Assets] Audio fetch failed (${res.status}) for "${url}"`);
            continue;
          }
          const arr = await res.arrayBuffer();
          audioBuffers[name] = await audioCtx.decodeAudioData(arr);
          loadedSfxCount++;
          loaded = true;
          updateStatusBadge();
          if (AUDIO_LOOPS.includes(name) && typeof onLoopLoaded === 'function') {
            onLoopLoaded(name, audioBuffers[name]);
          }
          break;
        } catch (err) {
          console.warn(`[Assets] Audio load/decode error for "${url}":`, err);
        }
      }
      settledSfxCount++;
      if (!loaded) updateStatusBadge();
    }));

    audioLoadState = loadedSfxCount > 0 ? 'ready' : 'fallback';
    updateStatusBadge();
  }

  LS.Assets = {
    loadBackdrops,
    loadAudioAssets,
    getBackdrop(mode) { return bgImages[mode] || null; },
    getAudioBuffer(name) { return audioBuffers[name] || null; }
  };
})();
