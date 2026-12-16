# CORNER · your personal virtual boxing coach

A static web app (PWA) laid out as a full boxing course: pick a module, a unit and a drill, then
**PLAY NOW** or **LEARN FIRST**. Elite American boxing first (Philly shell and high guard), plus the
Cuban and Soviet / Uzbek / Kazakh amateur schools.

Everything is drawn in code: the coaches, the boxer, the gym and the ring are live 3D animations
(three.js / WebGL) with a flat 2D fallback for low-power phones. All characters are original.
No photos, recordings, external images or copyrighted art or music. Sounds are synthesised with
Web Audio and the coach speaks with your device's built-in voice (en-GB preferred).

## Use it
- Open the GitHub Pages link on your phone, laptop or TV browser. Add it to your home screen to install it; it then works offline.
- Tap once anywhere to unlock sound (mobile browsers require it).
- **Camera tracking coaching**: the set-up says exactly what is wrong with the picture (too dark, feet out of shot, step left…), and during rounds the coach calls the one thing to fix after each combination (Settings › Live corrections).
- **Punch counter** in Shadow & Bag rounds with Camera tracking: punches each round, punches a minute, the coach tells you when your output drops; Progress charts it.
- **Use it offline** in Settings: store the coach voices and the camera tracker on the phone for a gym with no signal (the rest of the app is stored when it installs).
- **My boxer** in Settings: your name in sparring and on the scorecards, and any colours for your own boxer.
- **Phone mode**, **TV mode** (big landscape screen, keyboard or remote: arrows to move, Enter/Space to start or pause, Esc to go back) and **audio-only mode** (screen off, phone in your pocket) are in Settings.
- Southpaw mirrors everything.
- Pad drills are *shadow pads*: punch the air in front of the screen, never toward the TV or a wall.

## How a lesson runs
1. **Quick demo** (side-on): full speed, then slow motion with arrows for the feet, hips, hands, head and return to guard. Skip is always visible.
2. **Key points**: 3 key points, the common mistake, the cue word and why it works.
3. **Full breakdown** (optional): purpose, timing, feet, hips, hands, head, breathing, back to guard, mistakes, set-up, opponent reactions.
4. **My turn** (first person): your pace (medium by default) → fast → mixed with other drills under pressure, with the coach firing back like a real opponent. Then rate it 1–5; low ratings come back in your needs-work list.

## Notation
`1` jab · `2` cross · `3` lead hook · `4` rear hook · `5` lead uppercut · `6` rear uppercut · `b` = to the body.
`→` then · `+` at the same time · `C:` what the coach does · ` · ` separates alternatives (rep by rep).
Example: `1-2 → C: 2 → slip left → side-step left → 2`.

## Editing the content
All content lives in `data/` and the course map is generated from it, so adding a drill adds it to the app:
- `data/drills/*.js` — drills with their full teaching scripts and variations
- `data/counters.js` — the realistic counters table and what an opponent throws back
- `data/course.js` — modules, units, sections, quick start, school and guard info
- `data/technique.js` — technique notes used to build every full breakdown
- `data/coaches.js`, `data/cues.js` — the five coaches and the constant cues
- `data/today.js` — fight-camp blocks and what each kind of day is for
- `data/programmes.js` — the six multi-week programmes: each week's theme, drills, rounds and defence settings
- `data/conditioning.js`, `data/age.js` — Conditioning Camp sessions, the No equipment swaps, and what changes with age
- `data/gym.js`, `js/core/gym.js` — the Gym: four workouts, kit swaps, phases, the lift log and progressive-overload suggestions (research in `docs/gym-research.md`)

After changing files, run `node tools/precache.mjs` (refreshes the offline file list in `sw.js`) and bump `VERSION` in `sw.js`.

## Tests
```
npm test        # or: node --test tests/*.test.js
```
Checks that every drill's beats are valid, counters match the guard, timers are accurate,
cues never repeat back to back, reaction signals are truly random, every drill choreographs
cleanly and stays inside a small-ring-sized space, every drill is in the course map and search,
backup codes round-trip, and the content volume targets. Targets for modules built in later
phases are marked TODO until then.

## Run locally
Any static server works, e.g. `python3 -m http.server` in this folder, then open http://localhost:8000.

## Build phases
1. ✅ Course map, navigation, search, 3D rig with first-person and side cameras, demo → key points → breakdown flow, full pad engine (hit, incoming, simultaneous, move, feint, rhythm), phone/TV/audio modes, subtitles, timer, voice, sounds, Philly / high guard / counter-jab drills with realistic counters, constant cues.
2. Cuban, Soviet and peek-a-boo drills; Schools, Guard Academies, Counter-Punching, Defence Lab, Footwork, Shadow & Bag Rounds.
3. ✅ Programmes, mastery map, Conditioning Camp (with No equipment and age matching), reaction engine, pulse control, weekly load and jump counter, Mind & Calm, diary.
4. First-person ring sparring against 6 bots, corner advice, scouting reports.
5. ✅ Today (built from your week, programme and fight camp), 12-week fight camp in Soviet blocks, warm-up and cool-down on every session, training diary with trends, custom session builder.
6. ✅ My boxer (Settings): your name on the sparring scorecards, any colour for your gloves, vest, trim, shorts, boots, skin and hair. Coaches and sparring partners keep their own kit.
7. ✅ The Gym: four research-based gym workouts (lower strength and power, upper body with neck and grip, rotational power, elastic/isometric/mobility), swaps for your gym's kit, Foundation → Strength → Max → Power phases, a live logbook with rest timer and coach calls, lift history, personal bests and add-weight suggestions.

## Safety
Warm up first. Drink water. Stop if you feel dizzy or have chest pain. If you get headaches,
dizziness or blurred vision after sparring, stop and see a doctor.

## Credits
- 3D engine: [three.js](https://threejs.org) (MIT licence, see `vendor/THREE-LICENSE.txt`), vendored so the app works offline.
- Human base mesh, skin weights and shape targets: [MakeHuman](http://www.makehumancommunity.org) assets,
  released under CC0 1.0 (public domain); see `assets/mh/LICENSE.md`. Converted by `tools/mh/convert.mjs` into
  `assets/mh/human.b64.txt`. Every character's face and body is an original mix of those shape targets: no real
  person's likeness. Skin, kit, rig and animation are generated in code.
- Everything else: original code and content.
