# AI Prompt Chain

The competition rules require every prompt given to an AI coding agent, and the agent's response,
to be included in the repo. This file logs them in order.

**Agent used:** Claude (Anthropic), Claude Opus 5.5 model
**Format:** each entry has the exact prompt, the agent's response (summarised when it was code; the full code is in the repo), and what we changed afterwards.

> ✏️ Keep adding an entry for **every** new prompt you send, to Claude or any other tool.
> Paste the full response text where you can. For code responses, list the files that were created or changed.

---

## Prompt 1

**Prompt (verbatim):**

> *(The full challenge statement was pasted here.)* … ekhon amake ki banate bolce r ki ki korte bolce ?
> *(English: "What is it asking me to build and what do I need to do?")*

**Agent response (summary):**
Explained the challenge in Bangla. Build an interactive app that runs a recursive function, visualises it and
turns it into relaxing music. Listed the 6 mandatory deliverables and the scoring weights (UX 35%, music
25%, so polish matters more than code complexity). Suggested candidate functions (fractal tree, Tower of Hanoi,
Fibonacci spiral, Sierpinski) and a stack (Canvas plus Web Audio/Tone.js). Warned that the prompt log is required.

---

## Prompt 2

**Prompt (verbatim):**

> ok ami VSCODE e korbo ekhon tomi amake frontend and backend 2 tar e full code structure deo .tomi best idea ta choose korba.
> *(English: "OK, I'll do it in VS Code. Now give me the full code structure for both frontend and backend. You choose the best idea.")*

**Agent response (summary):**
Chose a **recursive fractal tree** ("Recursive Garden") because it is the most visual and naturally calming option,
and it maps cleanly to music (level → bar, position → pitch, base case → bells). Generated the full project:

- `frontend/`: `index.html`, `css/style.css`, `js/main.js`, `params.js`, `scales.js`, `recursion.js`,
  `composer.js`, `visualizer.js`, `api.js`, `audio/{instruments,effects,ambient,mixer,engine,exporter}.js`
- `backend/`: zero-dependency Node server, `server.js` and `src/{router,store,static,http}.js`, plus `data/presets.json`
- Root `package.json`, `README.md`, `PROMPTS.md`, `.gitignore`, `.vscode/launch.json`

Design decisions explained by the agent:
- Pure Web Audio synthesis (no samples), so there are no licensing issues and no loading time.
- The same scheduler is used for live playback and offline WAV export, so the export sounds identical.
- The backend reuses the frontend's recursion and composer modules for validation and stats.
- The agent tested it in headless Chrome: playback, captions, gallery, WAV export for all ambiences, and the mobile layout.

**Our changes after this prompt:** _(fill in)_

---

## Prompt 3

**Prompt (verbatim):**

> *(Pasted a Windows terminal error: `npm error enoent Could not read package.json`.)* eita asce terminal e
> *(English: "This is what appeared in the terminal.")*

**Agent response (summary):**
Explained that Windows unzipped the project into a nested folder (`recursive-garden\recursive-garden`).
The fix is to `cd recursive-garden` and then run `npm start`, or to open the inner folder in VS Code.

---

## Prompt 4

**Prompt (verbatim):**

> acca tomi ki aro unique kico idea add korte parba idea tar modde r  UI ta aro best koro
> *(English: "Can you add some more unique ideas to the project, and make the UI even better?")*

**Agent response (summary):**
Added these features:
1. A mood onboarding screen (Calm / Focus / Sleep / Dream) that configures everything and starts playback.
2. **Touch a branch:** `composeSubtree()`, a depth-limited recursive DFS over the clicked sub-tree that plays it as its own melody (self-similarity).
3. A live **call-stack panel**, plus a glowing root-to-branch path drawn on the tree.
4. **Seasons** (spring, summer, autumn, winter) with themed colours, particles and a UI that recolours with the season.
5. A swaying tree using forward kinematics, with mouse gusts.
6. An audio-reactive aurora driven by an `AnalyserNode`, and a pulsing play button.
7. A sleep timer with a 90-second fade-out.

The UI was redesigned with a tabbed settings panel (Grow / Sound / Mood), chip selectors, custom sliders, a seed box with a dice button,
a share dialog instead of `prompt()`, an animated "How it works" dialog showing the code, and better mobile layouts.
Files changed: `index.html`, `css/style.css`, `js/main.js`, `js/visualizer.js`, `js/composer.js`, `js/recursion.js`,
`js/params.js`, `js/audio/engine.js`, `js/audio/mixer.js`, `backend/data/presets.json`, `README.md`.
Tested in headless Chrome.

**Our changes after this prompt:** _(fill in)_

---

## Prompt 5

**Prompt (verbatim):**

> *(Pasted PowerShell error: `cd Recursive garden` → "A positional parameter cannot be found…")*

**Agent response (summary):**
The folder name uses a hyphen (`recursive-garden`), not a space. Use `cd recursive-garden`, or press Tab to autocomplete.
If a name contains spaces, wrap it in quotes. Run `npm start` from the folder that contains `package.json`.

---

## Prompt 6

**Prompt (verbatim):**

> acca emon ki korle vlo hobe j background e mood er sathe mil rakhe ki motion background change hobe, mane weighter  r ki.
> *(English: "Would it be good if the background motion changed to match the mood, like weather?")*

**Agent response (summary):**
Added `frontend/js/weather.js`, a living weather system linked to the ambience setting, with cross-fades of about 2 s between states:
- **Rain:** drifting cloud sprites, slanted rain, splash ripples on the ground, dimmed stars and aurora
- **Wind:** fast clouds, flowing streaks, stronger tree sway, petals pushed sideways
- **Ocean:** the tree stands on an island in a moonlit sea, with perspective waves and a shimmering moon reflection
- **Night:** a glowing moon, extra fireflies, occasional shooting stars
- **Silence:** a clear starry sky with a faint moon

The ambience level controls how strong the weather is. Respects `prefers-reduced-motion`.
Moved the breathing guide to the bottom right so the moon has the top-right corner. Tested every weather type in headless Chrome.

**Our changes after this prompt:** _(fill in)_

---

## Prompt 7

**Prompt (verbatim):**

> acca tomi j update ta dico oita te music ta kete kete ase ekto hang marar moto r ki ,baki sob thik chilo , tomi music jeno run korar por smoth babe ase thik kore deo
> *(English: "In the update you gave, the music cuts in and out, like it's hanging. Everything else was fine. Make the music play smoothly.")*

**Agent response (summary):**
Diagnosed two causes. First, every note's audio nodes were created at once when Play was pressed, more than 1000 nodes that the audio thread processed on every frame. Second, heavy visuals (full-resolution canvas blur, `shadowBlur`, live `backdrop-filter` over an animated canvas) starved the CPU and GPU.
Fixes:
- A look-ahead scheduler in `audio/engine.js` creates sounds just in time (1.5 s ahead, or 8 s in hidden tabs).
- Voices clean up their own nodes (`cleanupOnEnd`). The reverb impulse is cached and shorter (3.6 s). Branch touches reuse the effects chain.
- Rain drops and crickets are deferred too (`ambient.js`). The export still renders everything offline and sounds identical.
- The aurora is drawn at ¼ resolution. `shadowBlur` and live `backdrop-filter`s are removed, the DPR is capped at 1.5, and DOM writes are throttled. The progress bar uses `transform`.
- Adaptive low-power mode kicks in automatically on slow devices.
Measured under 4× CPU throttling: 7 fps → about 39 fps, and frames over 50 ms dropped from 107 to 11. WAV export was verified.

**Our changes after this prompt:** _(fill in)_

---

## Prompt 8

**Prompt (verbatim):**

> *(Pasted the Hub's Quest Epoch 1 submission form text and checklist.)* acca ekhon amake ki babe upload dite hobe r ki ki file thaka lagbe?
> *(English: "How do I upload/submit now, and which files must be included?")*

**Agent response (summary):**
Explained the submission steps: create a public GitHub repo and push the project; deploy a live demo on Render (added `render.yaml`);
record and upload a demo video; put the live and video links in the README; keep PROMPTS.md complete; then submit the form.
Also corrected the event name in the app and README (an earlier response had mislabelled it "NeuraHack 2026"; it is Hub's Quest · Epoch 1).

**Our changes after this prompt:** _(fill in)_

---

## Prompt 9

**Prompt (verbatim):**

> _(next prompt here)_

**Agent response:**

> _(paste response here)_
