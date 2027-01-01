# Little Sky — Family World (PWA v5)

An offline-capable Progressive Web App built for toddler touch play, optimized for the Samsung Galaxy Z Fold 8 Ultra.

## What's New in v5
- **Sleepy Bedtime / Lullaby Mode**: Turn on **Bedtime Lullaby Mode** in Parent Settings (hold top-right lock for 2s) or drag the **Moon** down low near the horizon. The sky dims to gentle twilight with drifting golden fireflies and a soft music-box lullaby while Mum, Dad, Victoria, Henry, Izzy, Eliza, Zac, Corina & Jeremy, Daisy, and Tino yawn, cuddle onto a starry blanket, and nap with floating Zs.
- **Interactive Pet Treats & Toys**: Drag the **Dog Bone**, **Yarn Ball**, or any spawned **Cupcake** or **Watermelon** near **Daisy** or **Tino**—they trot/pounce right over, crunch treats or bat the yarn ball with munch/purr sounds, crumbs, and hearts.
- **Animal Discovery Mini-Pack**: Every biome features 2 tap-to-sound critters (Beach Seagull & Crab, Rainbow Frog & Butterfly, Playground Pond Duck & Squirrel, Snowy Baby Penguin & Snowy Owl, Fireworks Night Owl & Cricket, Sunny Robin & Bee, Stormy Rain Frog & Hedgehog, Windy Bluejay & Ladybug) with 7 newly bundled `.wav` animal/treat clips.
- **Full Offline PWA**: `sw.js` (`little-sky-v7`) precaches 38 entries (13 shell files + 25 media files: 8 HD backdrops + 17 audio clips).

## Quick Start on Galaxy Z Fold 8 Ultra
```bash
cd little-sky-pwa
python -m http.server 8080
```
Open `http://<your-pc-ip>:8080` in Chrome or Samsung Internet and tap **Install app** / **Add to Home screen**.

> **Note:** Service Worker offline caching, Wake Lock, and **Install app** require a secure context (`https://`, `http://localhost` via `adb reverse tcp:8080 tcp:8080`, or a local HTTPS tunnel) rather than plain LAN HTTP (`http://<your-pc-ip>:8080`).
