# 🌿 Recursive Garden

**Grow a fractal tree. Hear the recursion.**

Recursive Garden turns a single recursive function — `branch()` — into a calm, original piece of music.
As the recursion goes deeper, the tree grows on screen, branches light up as they sing, and when the
recursion reaches its **base case** the leaves blossom into glass bells. Same seed, same song.
Every change to the parameters grows a new garden.

> Hub's Quest · Epoch 1 · *Make recursion audible. Make simulation beautiful. Make the experience relaxing.*

| | |
|---|---|
| 🌐 **Live demo** | https://YOUR-APP.onrender.com  ← replace after deploying |
| 🎬 **Demo video** | https://youtu.be/YOUR-VIDEO  ← replace after uploading |
| 🤖 **AI prompt log** | [PROMPTS.md](PROMPTS.md) |

## ☁️ Deploy (Render, free)

1. Push this repo to GitHub (public).
2. On [render.com](https://render.com), choose **New → Blueprint** and pick the repo. `render.yaml` configures everything.
   Alternatively, choose **New → Web Service** with build command `echo ok` and start command `npm start`.
3. Open the `*.onrender.com` URL. The free tier sleeps when idle, so the first load can take about 50 s.


---

## ✨ Features

| Requirement | How it's met |
|---|---|
| 1. Recursive algorithm with parameters | `branch()` in `frontend/js/recursion.js`, with depth, branches per call, spread, length decay, wind (randomness) and seed |
| 2. Interactive visualization | A canvas tree that grows level by level in sync with the music. Branches glow when they play a note and leaves blossom at the base case |
| 3. Procedural music from the recursion | `frontend/js/composer.js` maps every recursion level to a bar, a chord, melody notes, bells and a drone |
| 4. UI controls and playback | 13 parameters, Play / Pause / Stop, volume, and Once / Loop / **Endless** (a new tree grows every cycle) |
| 5. Audio export | **Download WAV**: an offline render (faster than realtime) to a 16-bit stereo file that sounds exactly like playback |
| 6. Relaxing and accessible | Night-garden visuals, breathing guide, Zen mode, 4 ambiences, keyboard shortcuts, screen-reader captions, `prefers-reduced-motion` support, mobile layout |
| Extras | Curated gallery, save and share links (backend), PNG snapshot |

All sound is synthesised with the **Web Audio API** (no samples and no audio library), so the app works offline and loads instantly.

## 🌟 What makes it unique

- **Mood onboarding.** The first screen asks *"How would you like to feel?"* and offers Calm, Focus, Sleep or Dream. Each mood sets the season, scale, ambience, tempo, repeat mode and sleep timer, then starts playing straight away.
- **Touch a branch and its sub-tree sings.** Every sub-tree of a fractal is itself a smaller tree (self-similarity). Clicking any branch runs a second, depth-limited recursive walk over that sub-tree and plays it as its own melody, which lights up branch by branch.
- **Live call stack.** A panel shows the actual recursion stack (`branch(L0, trunk) → branch(L1, left) → …`) for the branch that is singing right now, and the same root-to-branch path glows on the tree. You can *see* recursion depth while you *hear* it.
- **Seasons.** Spring blossoms with falling petals, summer fireflies, autumn leaves drifting down, winter frost and snow. The whole UI recolours with the season (keys `1`–`4`).
- **Living weather.** The sky follows the ambience and cross-fades when you change it. Rain brings drifting clouds, slanted rain and splashes on the ground. Wind brings fast clouds and flowing streaks, and the tree sways harder. Ocean puts the tree on an island in a moonlit sea with rolling waves and a shimmering reflection. Night brings a glowing moon, fireflies and the odd shooting star (`frontend/js/weather.js`).
- **A living tree.** Branches sway using forward kinematics (each limb inherits its parent's motion), and moving the mouse sends a gust through the canopy.
- **Audio-reactive aurora.** An analyser on the master bus makes the northern lights and the play button glow with the music.
- **Sleep timer.** 10–60 minutes, with a 90-second fade-out and then a gentle stop. Combined with Endless mode, it gives an all-night generative soundscape.

---

## 🎼 Recursion → music mapping

| Recursion | Music | Visual |
|---|---|---|
| Recursion level (call depth) | One bar of music: the song grows as the tree grows | Branches of that level grow, sweeping left → right |
| Level number | Chord for the bar (soft 4-chord cycle) | — |
| Branch x-position | Pitch (left = low, right = high) and stereo pan | Golden glow on the branch tip |
| Number of calls at a level | Number of notes rippling across the bar | Density of branches |
| Depth | Octave lift, softer velocity | Colour shifts from bark brown to spring green |
| Trunk (first call) | Warm bass drone | Trunk |
| **Base case** (`level === depth`) | FM glass bells, then resolution to the home chord | Blossoms |
| Seed | Exact shape and melody (deterministic PRNG) | Exact shape |
| Call stack (root → current call) | — | Glowing path on the tree and the live stack panel |
| Any sub-tree (tap a branch) | Its own arpeggio from a depth-first recursive walk | Cascading glow |

Musical safety net: every scale (pentatonic major/minor, lydian, dorian, hirajōshi) is consonant,
so *any* parameter combination sounds calm.

---

## ⚡ Performance (smooth audio first)

- **Look-ahead audio scheduler** (`audio/engine.js`). Sounds are created about 1.5 s before they play, instead of all at once, so only a few voices exist at any moment. Every voice disconnects itself when it finishes.
- One shared reverb impulse per audio context, and branch touches reuse the existing effects chain.
- The aurora is drawn at ¼ resolution and scaled up. There is no `shadowBlur` and no live `backdrop-filter`, and the canvas pixel ratio is capped at 1.5.
- **Adaptive quality.** If frames stay slow for 2 s, the visuals lighten automatically (half-rate drawing, fewer raindrops) so the music never stutters.
- Measured with 4× CPU throttling in Chrome: the earlier build ran at 7 fps with every frame over 50 ms; this build runs at about 39 fps.

## 🗂 Project structure

```
recursive-garden/
├── package.json              # root scripts:  npm start / npm run dev
├── README.md
├── PROMPTS.md                # AI prompt chain + responses (required by the rules)
├── .vscode/launch.json       # F5 runs the server in VS Code
│
├── frontend/                 # static site, vanilla ES modules, no build step
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── main.js           # UI wiring, animation loop, shortcuts, gallery, export
│       ├── params.js         # parameter schema + sanitizer (shared with backend)
│       ├── scales.js         # scales, chords, note helpers
│       ├── recursion.js      # ★ the recursive algorithm (fractal tree)
│       ├── composer.js       # ★ recursion → musical timeline
│       ├── visualizer.js     # canvas rendering (tree, glow, blossoms, sky)
│       ├── weather.js        # rain / wind / ocean / night sky that follows the ambience
│       ├── api.js            # backend client
│       └── audio/
│           ├── instruments.js  # kalimba / glass / harp plucks, FM bell, pad, bass
│           ├── effects.js      # algorithmic reverb, feedback delay
│           ├── ambient.js      # rain, wind, ocean, night (procedural noise)
│           ├── mixer.js        # mix graph + scheduler (shared by playback & export)
│           ├── engine.js       # realtime play / pause / stop
│           └── exporter.js     # OfflineAudioContext → WAV encoder
│
└── backend/                  # zero-dependency Node.js server
    ├── package.json
    ├── server.js             # HTTP server: static files + /api
    ├── src/
    │   ├── router.js         # API routes
    │   ├── store.js          # JSON-file store with atomic writes
    │   ├── static.js         # static file serving (path-traversal safe)
    │   └── http.js           # JSON helpers, body limit, CORS
    └── data/
        └── presets.json      # curated gardens
```

The backend imports the **same** `params.js`, `recursion.js` and `composer.js` as the browser. Validation and the
stats it stores (recursive calls, leaves, duration) can therefore never drift from what the user hears.

---

## 🚀 Run it

Requires **Node.js 18+**. No `npm install` needed: there are zero dependencies.

```bash
npm start          # or: npm run dev   (auto-restarts on change)
```

Open **http://localhost:3000**, press ▶ and put on headphones 🎧

In VS Code you can also press **F5** (uses `.vscode/launch.json`).

## 🔌 API

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/presets` | Curated gardens |
| GET | `/api/compositions` | 30 most recent shared gardens |
| POST | `/api/compositions` | `{ name, author?, params }` → saves the garden (params are sanitised) and returns `{ id, stats, … }` |
| GET | `/api/compositions/:id` | One shared garden (the frontend loads `/?c=:id`) |
| POST | `/api/compositions/:id/like` | +1 like |

## ⌨️ Keyboard

`Space` play/pause · `S` stop · `R` new seed · `Z` / `Esc` zen mode · `E` export WAV · `1`–`4` seasons

## ♿ Accessibility

- Every control is labelled and keyboard-operable, with visible focus rings
- A live caption narrates the recursion ("Recursion level 3 · 8 branches · chord on F#") for screen readers
- `prefers-reduced-motion` turns off twinkling, drifting and growth easing
- High-contrast text on a dark, low-glare palette, and responsive layout down to phones
