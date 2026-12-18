# CORNER development guide

Start with [AGENTS.md](../AGENTS.md), the [validation log](validation.md) and the roadmap below. This guide tracks what is in the checkout.

## Audit and ownership

The starting commit was Claude’s `7fcd3884`. At inspection the only branch advertised by origin was `main`, at that commit. The cloud checkout was a clean local `work` branch. Development is on `codex/corner-mobile`. Claude’s recent commits cover Back behaviour, the Settings layout, body and foot tracking, camera timing, pad corrections and sparring. No WebXR entry point or published VR branch was visible. Unpublished work cannot be inferred from Git.

Codex owns the mobile and tablet work in the roadmap. Coordinate with Claude before touching VR. Review upstream changes to shared files, particularly player, camera, renderer, service worker and version, before integrating. Regenerate the offline list after reconciling versions. Do not push over someone else's branch.

## Architecture and feature inventory

The app is a static, hash-routed PWA suited to GitHub Pages subpaths. There is no application build, dependency install, backend, account system or CI workflow in this baseline. Node runs the test suite and maintenance scripts. The manifest launches `index.html`. The browser loads ES modules directly.

| Area | Existing features | Main locations |
| --- | --- | --- |
| Navigation | Home, 14 modules, breadcrumbs, search, favourites, last activity, keyboard and TV navigation, phone, mirrored and audio modes | `js/app.js`, `js/ui/views.js`, `css/app.css` |
| Education | 504 pad lessons including generated variations, 238 base entries, 357 tagged counters, 51 footwork drills, technique breakdowns, guard academies, school filters and slow demonstrations | `data/course.js`, `data/drills/`, `js/content/`, `js/player/studio.js` |
| Home practice | Five stance-aware beginner checks, three camera-free stationary rounds, a saved space preference, Boxing IQ decision sets, six catch-or-hold reads, local Boxer Passport, a personal focus and a seven-day overview | `js/core/{stationary,academy}.js`, matching UI, `js/ui/reads.js` and `data/iq.js` |
| Footwork | Four floor sizes, three speeds, mirrored directions, step-by-step previews, a slower replay option, animated floor paths and mixed practice logs | `js/core/feet.js`, `js/ui/footwork.js`, `data/footwork.js` |
| Guided training | Five coaches, Auto Coach, Defence Lab, free and mixed pads, shadow and bag rounds, reaction cues, round timer, southpaw mirroring | `js/player/player.js`, `js/ui/rounds.js`, `js/core/timer.js`, `data/cues.js` |
| Sparring | Seven fictional opponents and brains, five tiers, technical, hard and competition settings, scouting, counters, corner advice and results | `data/bots.js`, `js/engine/spar.js`, `js/player/spar.js` |
| Planning | Today, schedule, 12-week fight camp, six programmes, custom sessions, age recommendations, training load, rest and jump warnings | `js/core/{today,camp,programmes}.js`, `data/age.js`, `js/ui/parts.js` |
| Conditioning and recovery | Conditioning Camp, kit substitutions, four gym workouts, lift log, personal bests, Mind & Calm, breathing and journal | `data/{gym,conditioning,mind}.js`, matching UI and core modules |
| Tracking | Optional upper or full body pose, framing, movement estimates, feedback, punch counts and last-session diagnostics | `js/track/`, `js/ui/rounds.js`, `js/player/player.js` |
| Presentation | Adaptive 3D quality presets, WebGL, 2D fallback, animated portraits, gaze, speech, breathing, customised kit and colours, gym, ring, cues, captions and separate voice and effects volume | `js/engine/`, `js/player/view.js`, `js/core/{audio,voice,visemes}.js` |
| Progress | Ratings and review dates, completion history, daily diary, output, training trends, gym drafts and backup codes | `js/core/store.js`, `js/ui/diary.js`, `js/ui/gym.js` |

Counts overlap. Generate them with `counts()` in `js/content/library.js` and inspect the exports of the corresponding data modules. The count of lessons does not establish technical accuracy.

### Session lifecycle

Pad, lesson and sparring results use the session clock with skipped time removed. Only fully played work rounds count. Skipping a rest does not invalidate a round. After at least one full round or 60 seconds of work, incomplete practice can add a partial log entry without awarding lesson, programme, mastery or opponent credit. Closing a sparring session early discards the fight. Replays reset counters and camera state. Pause stops rendering and releases the screen wake lock. When enabled, camera tracking remains active for hands-free resume. Finishing stops tracking before the results screen waits for input.

Shadowboxing, bagwork, stationary practice, footwork and conditioning use modal controls and ordered cue cursors. Finish or Back clears scheduled speech, listeners and wake locks. Pause stops rendering in the footwork and conditioning runners. Conditioning records elapsed exercise intervals separately from the timeline position. Jump estimates use the existing 60% segment rule and exclude entirely skipped work. The pulse input distinguishes a 15-second count from a monitor reading in bpm. A pause during counting requires a fresh count.

### Reading distance

Boxing IQ uses an original overhead ring drawn on the device. The static canvas is reused across the six reads. The motion model in `js/core/read-motion.js` distinguishes shoulder feints from hand feints and starting range from extension. A repeat jab retracts to guard before extending again. Only review shows a receiving motion by the rear glove. The scored view keeps both blue gloves still. The gold line is a training aid for these scenarios. It does not measure real distance. No camera or new asset pack is needed. Only the existing score summary is saved. Review stays in memory and cannot change it.

### Mobile graphics

`js/core/graphics.js` sets a ceiling for the existing adaptive renderer. Auto uses local memory and logical processor hints when available. It chooses Performance, Balanced or High. Ultra is opt-in. The 3D resolution caps are 1, 1.25, 1.75 and 2 times CSS resolution. Shadow maps are disabled, 512, 1024 or 2048 pixels per side respectively. Performance uses the simpler figure for untracked practice. The live camera retains the detailed rig for glove contact and eye position. The overlay remains independent for readable markers. Changing graphics does not change the exercise timeline, scoring or tracking thresholds. The existing 2D option takes priority.

The three sliders limit 3D scale, shadow resolution and gym activity. The summary shows effective limits. Stored preset keys remain compatible. Room texture ceilings are 512, 1024, 2048 and 4096 pixels. Resizing on upload still incurs the cost of creating the initial procedural source. Only the highest untracked Ultra step requests four-sample antialiasing. Six consecutive draws slower than half the selected frame rate trigger an early quality review. A gap of one second or more breaks the sequence. Returning to full quality takes multiple healthy measurement windows. A change in sample count releases the old render target even at the same resolution. Battery saver caps resolution at 85% and requests 30 fps. The draw clock handles frame cadence separately from input, audio and scoring. Camera easing accumulates elapsed time across skipped draws. The studio still settles into an idle state when paused.

The pad gym uses original canvas materials, two point lights and optional instanced partners. The colour pass allocates bloom and depth blur only when requested. See the [measurements and licensing notes](graphics-motion-research.md). No research recordings are bundled.

The detailed gym has a framed club archive and a trophy shelf painted once into its 2048 × 640 wall canvas. Performance uses a simpler 1024 × 320 mural and skips the unused metallic material map. The number of room draws stays the same.

### Characters and motion

The detailed model uses the existing CC0 MakeHuman data. The worker sculpts the limbs, shades the face, fits clothing folds and stores two signed bytes per body vertex for eyelid travel and brow tension. A hash of the sculpting sources refreshes the local model cache. The head and its shadow share expression uniforms. Jaw and lip speech controls take priority over breathing. Trunks and shirts use bind coordinates so the chevrons and piping travel with the cloth.

The detailed figure has shaped deltoids, shaded eye sockets and a shadow that follows the upper lid during gaze and blinks. Warm and cool lights separate skin, kit and the background. The character worker gathers the glove leather at the thumb and wrist after the last panel subdivision. It recomputes smooth normals and leaves the striking cap in place. The grain fades with distance. A coach wearing mitts and sleeves gets a contoured chest protector on the fitted shirt mesh. Its straps and contrast stitching follow the torso. The mitt face still takes the live feedback colour and the number overlay.

In later sparring rounds the detailed opponent's skin reflects a little more light and the jaw opens further on an exhale. The existing round fatigue value drives the change for that actor only. The eye target moves the upper eyelid, with the influence reduced as the eye closes. The face painter positions beard and lip shading from the same mouth seam as the speech rig.

Untracked Performance uses a shared head profile with moving eyes and mouth. Each visible face gets a local 256 × 192 portrait from `js/engine/portrait.js` when its model is created. The stage releases it on replacement or teardown. Vertex colours carry the shirt mark, seams and folded hems. Opaque Performance actors draw before the room. The camera checks each eye group and the mouth separately in head coordinates and skips fully hidden features. The pose continues to update during the turn. Coaches in tracksuits skip the separate shorts mesh.

Both models use `easeSpeech` in `js/engine/human.js` for the timed mouth shapes. Performance scales and moves a curved opening. Three cached surfaces shade the upper teeth as the lips part. The dark iris rim, pupil and reflection share one mesh per eye. The eyelid edge is part of the eye surface. All these pieces reuse the character's vertex colour material, including during fades. Tracked Performance keeps the detailed rig with a resolution ceiling and no dynamic shadows. The scene clock drives both versions. The approach to contact suppresses blinks. The exhale follows the downward shoulder movement. These values stay separate from the joints used for scoring. Coach fades preserve shader hooks and mitt feedback.

The lightweight boxer now wears one coloured mesh per glove. The two hands share its geometry. The selected kit sets padding, cuff length and contrasting panels. The cuff opening accommodates the forearm width. Both character rigs use the same wrist rotation, including when the forearm is nearly vertical. The lightweight renderer reflects the thumb and the chest direction in a mirrored view. The first-person arm meshes are separate.

### Catch and recovery

The action track eases the visible mitt angle between cues. The integer orientation still sets the pad target. When cues overlap across hands the free mitt can rise early. The torso changes direction after the first catch. Hooks and uppercuts use a shorter reach and travel with the pad briefly. A live camera hit has no automatic follow-through on the player.

A high guard rides the moving jaw through rolls and level changes. The two renderers share a wrist orientation derived from the chest and forearm. The scene clock alone determines each pose, so reversing a replay yields the same result. See the [measurements and limits](graphics-motion-research.md#wrist-rotation-and-the-first-30-ms-of-a-catch).

### Foot placement

The motion track checks whether a turn starts and ends on the same forefoot. That point stays planted as the heel rotates. The rear boot follows a circular path if the stance is unchanged. Directional steps carry a separate toe lift and heel height. In the lighter rig one profiled mesh per shoe replaces a sphere and rectangular sole. The detailed rig measures the front edge, height and toe slope while the character worker builds the shoe. Each animation frame uses the three saved values to align the boot. Exercise poses that specify their own foot orientation keep it. No floor or foot estimate feeds back into the camera analyser.

On a regular directional step the first forefoot lands halfway through the movement, when the following foot can start to lift. A quick switch retains its overlapping steps. The moving sole rises by up to 6 cm with a slight heel roll. A long stride lowers the hips by up to 3 cm during the weight transfer. A view-only follower offset leaves the underlying hip and pad heights alone.

The punch adds its local shoe turn after the step has placed the feet. The ankle moves around the ball and the heel can rise when the hips would pull the knee straight. A check hook gets most of its turn from the pivot itself. The same aiming function selects the striking side for a regular punch and a simultaneous counter. During a switch, the guard passes through a protected central position as the feet exchange roles. The guard selected for subsequent punches still changes halfway through.

On angled exits both feet step unless one forefoot stays at its original world position. An L-step moves the rear foot back before the lead foot moves across. On a lead-side exit a short third step restores stance width. The floor path and shoe sounds follow the sequence.

When the holder has more than 46 cm to recover, the move breaks into shuffles of at most 40 cm. Each takes at least 320 ms. The next feed can therefore come later after a large pivot. On a long advance for a roll or hook, the lead foot lands at 39% of the step so the rear foot can release before the leg reaches full extension.

Footstep sounds and movement use the same timing. A pivot makes a scuff at mid-turn and a landing as the other foot comes down. Camera-driven steps marked quiet remain silent. The motion track reuses its latest step calculation while the starting guard, ending guard and both movement endpoints remain the same objects. Live position corrections replace the endpoints. The coach can take a short lead step on an attack, skip it when already moving into range and complete a retreat before resetting for another drill.

When a low lead glove has a long way up to a head jab, it gains height early so it can finish straight into the pad. The pad holder measures each advance from the start of the step, even when an earlier attack cue is still active. After a roll out, the next straight waits for the holder to turn to the new angle.

The character worker paints the detailed boot's laces, cuff, toe and heel panels into the existing vertex colours. Changing the boot source invalidates the saved model on the next build. The lightweight character keeps its simpler shoe.

### Perfect Form playback

The studio holds scene time and impact sounds until the character models are ready. Guided practice stops first at Stance & guard. Each guided hold has its own timer so a late voice callback cannot override manual controls. The paused camera eases independently of the demonstration clock. Static views stop requesting frames after settling. Orbit keeps moving by design. Controls, rotation and dragging request fresh frames. Low-power devices use the existing 2D view.

### Mobile training and recovery

* `js/core/pads.js` shares pace decisions between menus and training. Auto Coach uses only eligible drills and shows the first available level for an empty style. A focused pad lesson can be selected directly at any level. Automatic mixes respect the saved ceiling. The saved Slow preference and Levels 1 and 2 keep a steady pad pace, skip the push at 30 seconds and offer three standalone Auto Coach or Defence Lab rounds. Advanced settings keep the existing 30-round maximum. Explicit programme lengths and manual speed controls still apply. Standalone Defence Lab allows an explicit attack speed.
* Programme progression begins one level below the selected ceiling where possible. Sparse weeks draw from earlier work and supporting drills. The pad pool can include high-guard basics when a style lacks enough eligible material. Programme defence starts simple and slow at Level 1. Today filters review drills by level and caps short days at the configured round length or two minutes, whichever is shorter.
* `data/foundations.js` connects the guard, in-and-out step, jab, one-two and catch to `tq-g-high`, `tq-in-out`, `tq-1`, `co-12` and `tq-catch-1h`. The cues draw on the existing lesson scripts and the guard, straight punch and defence sections of the animation notes. They mirror the lead and rear sides. The checks are original reading exercises, give feedback without adding training credit and omit physical demos in limited space. Advanced guard notes direct learners to the fundamentals. The federation websites for England, USA, Canada and Australia returned HTTP 403 through the cloud proxy. Independent coaching review remains open.
* Mind & Calm uses a native dialog. Pause releases the wake lock and stops cues. Box breathing resumes at the start of the interrupted cycle. When the timer runs in the background, elapsed time advances and stale speech is skipped. Paused breathing movement stops, and reduced motion hides the moving dot and expanding circle. The screen wake helper shares in-flight requests and ignores refusals after the session ends.
* `js/track/window.js` maintains exact sliding medians and 92nd percentiles of recent samples. The analyser resets motion and smoothing history on a gap of at least 400 ms. Explicit recalibration also resets guard and face references. If a glove needed to judge a failed block is invisible and there is no clear step or head defence, the action is excluded from the technique score. The estimate cannot establish real contact.
* Settings asks the active service worker to compare the full required URL list with its own cache. Repair requests only missing entries in one batch with SHA-256 integrity checks generated from this build. This protects against mixed versions during repair. It does not detect corruption of an existing entry. A failed first installation retries on reconnect. Keep the precache generator and digest test together. Browser storage eviction and unsupported service workers still require an online recovery path.

### Data boundaries

* The profile, settings and progress share one localStorage entry, `corner.v1`. Writes are debounced and flushed on hide. A storage warning gives access to the in-memory backup. Codes are reversible text with a checksum. They can contain health information and journal entries. Keep them private. Never paste real profiles in bug reports.
* The worker installs a versioned shell under a scope-specific cache key. It normally updates on Home or after all tabs close. Voice MP3s and MediaPipe use `corner-static-1` with absolute request URLs. Change URLs for incompatible static replacements. Optional downloads are resumable. Browser eviction remains possible. IndexedDB stores regenerable character meshes in `corner-models`.
* Automatic mode needs no camera. The camera pipeline uses video only, a small preview, a worker and a main-thread fallback. A device-local choice precedes tracking. Legacy camera profiles and restored camera backups start on Automatic. Select camera again in Settings. Model scores are estimates. Test on real hardware before judging accuracy.
* No new service or cost was added. Keep online work behind a separate storage and transport boundary. Do not sync existing local records by default. Before any launch estimate storage, requests, egress, moderation and peak simultaneous sessions at each projected scale. Monthly active users alone cannot predict concurrent load.

## Research and safety references

Preserve the [animation and tactics notes](animation-research.md) and [strength research](gym-research.md). The code in `data/age.js` cites [Lloyd et al. on youth resistance training](https://doi.org/10.1136/bjsports-2013-092952), [ACSM screening](https://doi.org/10.1249/MSS.0000000000000664) and [Tanaka et al. on population heart-rate estimates](https://doi.org/10.1016/S0735-1097(00)01054-8). These references were inventoried from the repository. They do not validate individual thresholds or every in-app prescription. Obtain qualified review of age bands, recovery advice, pulse limits, contact guidance and symptoms before release.

For technique review, start with stance, guard, balance, range, recovery and a safe exit in both stances. Record the source, lesson ID, learning goal, common error, correction, prerequisites and coach sign-off. Check slow and full-speed demonstrations against the same cue. Keep tactical alternatives distinct from stereotypes. Boxing IQ currently has ten original tactical situations. The preferred answer is conditional on the specific prompt. A qualified reviewer should check the alternatives, the three stationary sessions and the two moving-jab timings. Attempts to retrieve additional sources including England Boxing were blocked by the environment proxy (HTTP 403). External verification and independent review of the curriculum remain open.

### Implementation decisions

* Home, stationary, Settings and the router use the same saved space choice. The router redirects physical routines to stationary practice while the choice is active. The timer, diary, progress, private profile, study and breathing remain available. Stationary uses recorded cue fragments with no camera, steps or speed surge. The floor view checks planned paths, never the actual room.
* Shared shadow and bag plans respect the selected level even when a theme has fewer than six eligible drills. Empty pools use introductory spoken cues. Levels 1 and 2, slow pace and explicitly light sessions get a steady finish. A regular higher-level round retains its faster ending. Footwork uses short learning defaults at lower levels while retaining saved manual choices.
* The footwork preview loops one complete repetition and starts paused with reduced motion. The upper-body drawing is schematic. Guard continuity, direction and timing are checked numerically. In `fw-jab-inout` the jab meets the first footfall. In `fw-lat-jab` it meets the second. These follow the drills’ own teaching notes. See [animation research](animation-research.md) for the qualitative basis for shoulder rotation and a slightly longer return. No physical timing or absolute joint-angle claims follow from this model.
* Camera results use conservative engineering heuristics. The worker ignores poses at least 400 ms old. After a break in usable samples the analyser clears incomplete movements. Scoring an undetected punch as a miss requires observations of the expected glove around the cue. Settings shows median and 95th percentile tracker processing and transfer delays on qualifying sessions. A saved bag or shadow rate requires estimated two-hand availability for at least 90% of every work period. Revalidate all thresholds in supervised device tests. No camera score measures force or proves mastery.
* Passport data stays in the local progress record. The IQ queue stores the last result, attempt count and time by scenario. The separate reaction exercise saves only the latest total correct, early answers and set size. Mixed footwork gives one session log entry and a practice mark per distinct drill with a complete scheduled repetition. A checkmark cannot confirm real-world performance. Old duplicate logs are left intact to avoid guessing which entries belong together. All new graphics, movement code and exercises are original. Existing vendored resources and voice clips retain their previous licensing requirements.

## Assets and dependencies

| Component | Evidence in checkout | Follow-up |
| --- | --- | --- |
| App code, UI and authored training data | MIT declared in `package.json`. No root licence file found. | Confirm copyright holder and distribution terms before store submission. |
| Three.js r187 | [MIT text](../vendor/THREE-LICENSE.txt), revision in vendored JS | Keep attribution. Check upstream advisories and version provenance before release. |
| Portraits, eye and mouth surfaces, glove relief, pad protectors, club posters and cups | Original canvas drawing, geometry and vertex colours in `js/engine/` | No external textures or photos |
| MakeHuman base mesh, weights and targets | [CC0 record](../assets/mh/LICENSE.md), conversion in `tools/mh/` | Retain source record and original character designs. |
| MediaPipe Tasks Vision and pose models | [Vendor readme](../vendor/mediapipe/README.txt) lists 1.3.0 and Apache 2.0. See [licence](../vendor/mediapipe/LICENSE.txt) and [notices](../vendor/mediapipe/NOTICE.txt). | Verify binary origins and model terms. Notice says input stays local and usage and performance metrics go to Google. Audit actual traffic and consent, including children, with qualified reviewers. |
| Voice packs and sound | `tools/voice/render.py` identifies Kokoro-82M under Apache 2.0 and kokoro-onnx under MIT. Five synthetic packs, device speech fallback, Web Audio effects and a locally generated silent wake video | Verify voice model, voice file and output rights and redistribution obligations. Device speech can depend on platform services. |
| Glove icons, models, kit, environments and motion | `tools/icon/`, `js/engine/`, system fonts, app-authored graphics | Record any new source and rights before adding assets. No real likenesses, commercial logos or unlicensed music. |

No npm runtime packages are declared. A package-manager scan alone would miss vendored binaries and optional generation tools. This inventory is not a legal clearance or a vulnerability assessment.

## Roadmap and decision log

1. **Audit** — Initial inventory, branch, baseline, cache, storage, timer and camera lifecycle review completed. Refresh against upstream before merge.
2. **Core** — First fixes verified in the [test record](validation.md). Stationary practice, route restrictions, footwork bounds and interruption handling now have automated coverage. Mind & Calm, screen wake ownership, offline repair and automatic pad selection are covered. Next check paused rendering and audio in the 3D player and the form studio on representative hardware.
3. **Boxing authenticity** — Directional mitt catches, punch-specific recovery, cheek-relative guard targets, level changes, retreat timing and mirrored check hooks have automated coverage. Tests also cover wrist rotation, two-hand cues and bent-arm catches. Review the longer recovery rhythm after quarter turns in a timed round. Have a coach review the one-two, body cross, hook and uppercut from both sides, including transitions into defence.
4. **Tracking and performance** — Measure confidence, startup and loss recovery across devices, camera heights and light levels. Benchmark frame time, heat and power before quality changes.
5. **Presentation** — Mobile controls, the character and kit update, animated faces and the windowed pad gym are in place. The pivot, stepping and boot height checks cover common guards and both stances. Checks now cover combined strikes, stance changes, coach recovery, moving-foot clearance and wrist rotation on both rigs. Performance shares shirt trim and speech timing with the detailed boxer. The low-cost mouth approximates jaw movement and has no separate tongue. Compare the face, material contrast, glove clipping, stance changes and sound synchronisation on hardware. Check leather detail, mitt cue contrast, face shading and strap edges at arm’s length. Measure a full round with the camera active before increasing defaults. Coordinate any change to the glove icon that Claude recently reverted.
6. **Advanced training** — First Boxing IQ sets, a private Boxer Passport and practice recommendations are implemented. The six-read exercise scores correct decisions and treats guesses before the cue as early. Review the tactical explanations and diagram with a coach before adding more situations.
7. **VR** — Claude leads. Await source coordination and physical hardware. Do not assume desktop sparring validates headset play.
8. **Online readiness** — See the [online readiness proposal](online-readiness.md) for staged trials, safety gates and traffic estimates. Obtain authorisation before choosing a service or changing the architecture. No public communication or multiplayer launch.
9. **Release** — Require device, privacy, licensing, security, accessibility, coaching and store policy reviews.
10. **Launch** — Defer promotion until reliability and safety are established and publication is authorised.

Owner approval is required for spending, paid services, irreversible or destructive actions, removing major features, major merges to production, app store publication and substantial privacy, legal or security risks. Billing and prices remain undecided. No production merge, paid service, community rollout or VR changes were part of this work.
