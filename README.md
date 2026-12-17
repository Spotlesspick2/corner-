# CORNER · your personal virtual boxing coach

## [Play CORNER · published version](https://spotlesspick2.github.io/corner-/)

GitHub Pages runs the `main` branch. Selecting another branch on GitHub changes the files you see here. To try changes before release, see [Run locally](#run-locally).

[Development guide and roadmap](docs/development.md) · [Validation and known issues](docs/validation.md) · [Contributor instructions](AGENTS.md)

A static web app (PWA) laid out as a full boxing course: pick a module, a unit and a drill, then
**PLAY NOW** or **LEARN FIRST**. Elite American boxing first (Philly shell and high guard), plus the
Cuban and Soviet / Uzbek / Kazakh amateur schools.

The coaches, boxer, gym and ring use live Three.js animation with a 2D fallback. The app uses an
adapted MakeHuman mesh, synthesised Web Audio effects, generated speech packs and device speech.
See the [asset and privacy record](docs/development.md#assets-and-dependencies).

## Use it
- Open the GitHub Pages link on your phone, laptop or TV browser. Add it to your home screen to install it. Check Settings › Use it offline before leaving Wi-Fi. If files are missing, choose Repair offline copy while connected. A different build on the server may require an update first.
- Tap once anywhere to unlock sound (mobile browsers require it).
- **Camera tracking** provides estimated framing hints and corrections. Frames stay local. Review the MediaPipe metrics notice in Settings before enabling tracking. Older camera profiles and restored backups start in Automatic mode until you opt in again.
- **Punch counter** estimates output in Shadow & Bag Rounds. A session rate is saved only with enough tracking coverage in every round. Tracking gaps can exclude calls from the technique score.
- **Boxing basics** (`#/basics`) guides you through high guard, stepping, the jab, the one-two and catching a jab. It follows your stance. The five questions check your understanding. You can read them with Limited space on.
- **Auto Coach** uses your round and rest times. At Levels 1 and 2 or on Slow, Auto Coach and standalone Defence Lab offer three rounds with no automatic pad speed surge. Other settings allow up to 30 rounds. Stop for a break whenever you need one.
- **Stationary rounds** (`#/stationary`) offer gentle jab, one-two and catch practice without a camera. Switch on Limited space to pause travelling routines. Only train with clearance for both arms.
- **Boxing IQ** (`#/iq`) asks you to read three situations at a time and explains each choice. Missed situations return for review. Catch or hold (`#/iq/read`) offers six visual decisions with no speed bonus. Watch the lead glove and the gold line. You can hide movement captions before a set. Replay at half speed or review missed reads afterwards. Reduced motion shows the key position with a caption.
- **Perfect Form** shows numbered coaching cues on phones and small tablets. Use Previous and Next to inspect a step, then try Feet or Behind to check the stance.
- **Settings → Screen → 3D graphics** offers Auto, Performance, Balanced, High and Ultra. Try Performance and 30 fps on a slower phone. Battery saver limits resolution to 85% and keeps your previous choices. Low-power graphics uses flat 2D.
- Adjust resolution, shadow limit and gym activity, then tap **Check graphics with a jab**. Background training partners only appear when the pad gym is running smoothly with tracking off. Choose **Reduce motion** to disable gym activity, automatic camera sweeps and hit jolts. See the [graphics and padwork study](docs/graphics-motion-research.md).
- To see the updated characters, tap **Check graphics with a jab**, then choose **His view** in the camera controls. Use **Side** to check the catch and **Behind** to see the mitt targets. The first 3D session may take longer while this device rebuilds the boxer and kit.
- **Boxer Passport** (`#/passport`) shows your current focus, recent practice and seven-day totals locally. Anyone sharing the same browser profile can see it. Keep backup codes private.
- **Footwork** (`#/m/footwork`) lets you pause, step through or slow down a single repetition before training. Select a clear floor area and leave a safety margin beyond it.
- **Use it offline** in Settings: store the coach voices and the camera tracker on the phone for a gym with no signal (the rest of the app is stored when it installs).
- **My boxer** in Settings: your name in sparring and on the scorecards, and any colours for your own boxer.
- **Phone mode**, **TV mode** (big landscape screen, keyboard or remote: arrows to move, Enter/Space to start or pause, Esc to go back) and **audio-only mode** (screen off, phone in your pocket) are in Settings.
- Southpaw mirrors everything.
- Pad drills are *shadow pads*: punch the air in front of the screen, never toward the TV or a wall.

## How a lesson runs
1. **Quick demo** (side-on): full speed, then slow motion with arrows for the feet, hips, hands, head and return to guard. Skip is always visible.
2. **Key points**: 3 key points, the common mistake, the cue word and why it works.
3. **Full breakdown** (optional): purpose, timing, feet, hips, hands, head, breathing, back to guard, mistakes, set-up, opponent reactions.
4. **My turn** (first person): start at your pace, repeat, then mix in other drills. At Levels 3 and 4 the repeat can speed up unless you selected Slow. Then rate it 1–5; low ratings come back in your needs-work list.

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

For runtime changes, bump `VERSION` in `js/core/version.js` first. Then run `node tools/precache.mjs` and review `sw.js` and `assets/offline.json`.

## Tests
```
npm test        # or: node --test tests/*.test.js
```
Checks that every drill's beats are valid, counters match the guard, timers are accurate,
cues never repeat back to back, reaction signals are truly random, every drill choreographs
cleanly and stays inside a small-ring-sized space, every drill is in the course map and search,
backup codes round-trip, and the content volume targets. See the [browser checks](docs/validation.md) for offline upgrades, mobile screens and camera cleanup.

## Run locally
With Node 24 installed, run `npm start` from the checkout and open the address it prints on that computer. No package installation is required. Choose **Quick start → Boxing basics** to check the development build.

For a private Codex Cloud preview, configure HTTP preview port 3000 in the environment and apply it to the chat. Run `npm start -- --cloud` in the cloud checkout, then open the authenticated preview URL on your phone. This option listens on all network interfaces, so use it only in an isolated workspace. Restart the server if the workspace has stopped. Refresh the page and accept the update prompt after a new build. Training history stays in the browser profile for each address.

## Build phases
1. ✅ Course map, navigation, search, 3D rig with first-person and side cameras, demo → key points → breakdown flow, full pad engine (hit, incoming, simultaneous, move, feint, rhythm), phone/TV/audio modes, subtitles, timer, voice, sounds, Philly / high guard / counter-jab drills with realistic counters, constant cues.
2. ✅ Cuban, Soviet and peek-a-boo drills, Schools, Guard Academies, Counter-Punching, Defence Lab, Footwork, Shadow & Bag Rounds.
3. ✅ Programmes, mastery map, Conditioning Camp (with No equipment and age matching), reaction engine, pulse control, weekly load and jump counter, Mind & Calm, diary.
4. ✅ First-person ring sparring against 7 bots, corner advice, scouting reports.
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
- MediaPipe Tasks Vision and pose models are vendored under `vendor/mediapipe/`. Read the licence and privacy notice there.
- See `tools/voice/render.py` for synthetic coach voice provenance and the development guide for outstanding rights checks.
