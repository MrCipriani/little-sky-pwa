(() => {
  'use strict';
  const LS = (window.LittleSky = window.LittleSky || {});

  LS.CONFIG = {
    OBJECT_TTL: 10.0,
    EXIT_DURATION: 1.1,
    MAX_DPR: 2.5,
    WEATHER_MODES: ['sunny', 'beach', 'playground', 'stormy', 'windy', 'snowy', 'rainbow', 'fireworks'],
    RAINBOW_COLORS: ['#FF6B6B', '#FFA94D', '#FFD43B', '#51CF66', '#339AF0', '#845EF7'],

    // Draggable treats & pet toys that Daisy & Tino love!
    PET_TREAT_TYPES: ['dogBone', 'yarnBall', 'cupcake', 'watermelon'],

    ENV_SKY_TYPES: {
      sunny:      ['sunBird', 'sunBalloon', 'sunGlider'],
      beach:      ['seagull', 'parasail', 'beachKite'],
      playground: ['paperPlane', 'bubbleCloud', 'parkBird'],
      stormy:     ['stormHawk', 'cloudWisp', 'lightningOrb'],
      windy:      ['windRibbonToy', 'leafSwirl', 'skyKite'],
      snowy:      ['snowOwl', 'frostStar', 'snowPuff'],
      rainbow:    ['prismBird', 'haloRing', 'sparkleCloud'],
      fireworks:  [] // Fireworks sky spawns ONLY fireworks
    },

    ENV_SEA_TYPES: {
      sunny:      ['sunBoat', 'sunDolphin', 'sunBuoy'],
      beach:      ['catamaran', 'seaTurtle', 'surfWave'],
      playground: ['pondDuck', 'toyBoat', 'lilyRipple'],
      stormy:     ['tugBoat', 'stormWave', 'seaGullFloat'],
      windy:      ['windSail', 'whitecap', 'windSurfer'],
      snowy:      ['iceFloe', 'sealPup', 'snowWave'],
      rainbow:    ['prismBoat', 'glowFish', 'rainbowWake'],
      fireworks:  ['partyBarge', 'glowJelly', 'fireWake']
    },

    ENV_LAND_TYPES: {
      sunny:      ['sunflower', 'castle', 'picnicBasket', 'wateringCan', 'gardenBench', 'dogBone', 'yarnBall'],
      beach:      ['beachTent', 'sandcastle', 'beachball', 'starfish', 'surfboard', 'dogBone'],
      playground: ['ball', 'hopscotch', 'scooter', 'pinwheelToy', 'trike', 'dogBone', 'yarnBall'],
      stormy:     ['rainTent', 'umbrella', 'puddle', 'rainBoots', 'sandbag'],
      windy:      ['kite', 'windsock', 'dandelion', 'windmill', 'pinwheelToy'],
      snowy:      ['snowman', 'igloo', 'pine', 'sled', 'hotCocoa'],
      rainbow:    ['picnicRug', 'picnicBasket', 'watermelon', 'cupcake', 'dogBone', 'yarnBall', 'gem', 'mushroom', 'clover'],
      fireworks:  ['lantern', 'sparkler', 'miniCake', 'viewingRug', 'glowBalloons']
    },

    LAND_EXIT_MAP: {
      snowman: 'melt', igloo: 'crumble', pine: 'shrink', sled: 'rollAway', hotCocoa: 'evaporate',
      puddle: 'evaporate', umbrella: 'flyAway', sandbag: 'sink', rainBoots: 'hopOff', rainTent: 'shrink',
      kite: 'blowAway', windsock: 'blowAway', dandelion: 'blowAway', windmill: 'blowAway',
      gem: 'sparklePop', mushroom: 'sparklePop', clover: 'sparklePop',
      picnicRug: 'shrink', picnicBasket: 'springPop', watermelon: 'springPop', cupcake: 'sparklePop',
      dogBone: 'hopOff', yarnBall: 'rollAway',
      beachTent: 'shrink', sandcastle: 'crumble', beachball: 'hopOff', starfish: 'sparklePop', surfboard: 'rollAway',
      ball: 'hopOff', hopscotch: 'sparklePop', scooter: 'rollAway', pinwheelToy: 'blowAway', trike: 'rollAway',
      sunflower: 'springPop', castle: 'crumble', wateringCan: 'springPop', gardenBench: 'shrink',
      lantern: 'floatAway', sparkler: 'floatAway', miniCake: 'sparklePop', viewingRug: 'shrink', glowBalloons: 'floatAway'
    },

    // Animal Discovery Mini-Pack: 2 tap-to-sound critters per biome
    BIOME_CRITTERS: {
      sunny: [
        { kind: 'robin',    zone: 'land', nx: 0.88, nyOff: 26, sound: 'bird',    label: 'Tweet!' },
        { kind: 'bee',      zone: 'sky',  nx: 0.72, nyFrac: 0.62, sound: 'buzz', label: 'Bzzz!' }
      ],
      beach: [
        { kind: 'seagull',  zone: 'sky',  nx: 0.76, nyFrac: 0.42, sound: 'seagull', label: 'Squawk!' },
        { kind: 'crab',     zone: 'land', nx: 0.86, nyOff: 34, sound: 'crab',       label: 'Snip-snap!' }
      ],
      playground: [
        { kind: 'pondDuck', zone: 'sea',  nx: 0.72, nyFrac: 0.55, sound: 'quack',   label: 'Quack!' },
        { kind: 'squirrel', zone: 'land', nx: 0.90, nyOff: 52, sound: 'squeak',     label: 'Chatter!' }
      ],
      stormy: [
        { kind: 'frog',     zone: 'land', nx: 0.14, nyOff: 14, sound: 'ribbit',     label: 'Ribbit!' },
        { kind: 'hedgehog', zone: 'land', nx: 0.88, nyOff: 52, sound: 'squeak',     label: 'Sniffle!' }
      ],
      windy: [
        { kind: 'bluejay',  zone: 'sky',  nx: 0.34, nyFrac: 0.45, sound: 'bird',    label: 'Chirp!' },
        { kind: 'ladybug',  zone: 'land', nx: 0.14, nyOff: 54, sound: 'squeak',     label: 'Tickle!' }
      ],
      snowy: [
        { kind: 'penguin',  zone: 'land', nx: 0.86, nyOff: 32, sound: 'penguin',    label: 'Waddle!' },
        { kind: 'snowOwl',  zone: 'sky',  nx: 0.78, nyFrac: 0.36, sound: 'owl',     label: 'Hoo-hoo!' }
      ],
      rainbow: [
        { kind: 'frog',     zone: 'land', nx: 0.86, nyOff: 16, sound: 'ribbit',     label: 'Ribbit!' },
        { kind: 'butterfly',zone: 'sky',  nx: 0.64, nyFrac: 0.56, sound: 'chime',   label: 'Flutter!' }
      ],
      fireworks: [
        { kind: 'nightOwl', zone: 'sky',  nx: 0.24, nyFrac: 0.36, sound: 'owl',     label: 'Hoo-hoo!' },
        { kind: 'cricket',  zone: 'land', nx: 0.88, nyOff: 44, sound: 'cricket',    label: 'Chirp!' }
      ]
    }
  };

  LS.utils = {
    lerp(a, b, t) { return a + (b - a) * t; },
    clamp(v, min, max) { return Math.max(min, Math.min(max, v)); },
    lerpColor(c1, c2, t) {
      const r = Math.round(c1[0] + (c2[0] - c1[0]) * t);
      const g = Math.round(c1[1] + (c2[1] - c1[1]) * t);
      const b = Math.round(c1[2] + (c2[2] - c1[2]) * t);
      return `rgb(${r},${g},${b})`;
    }
  };
})();
