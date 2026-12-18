# Validation and progress log

## Reproduce

Use Node 24 and npm from the repository root. No build or runtime dependency install is required. The separate browser test uses Python 3, Python Playwright and Chromium. It runs a temporary server bound to loopback at a GitHub Pages style subpath. It uses a fresh browser profile, synthetic video and simulated deployment responses. It does not request the machine's camera.

```sh
npm test
CORNER_PAD_SWEEP=1 node --test --test-name-pattern="pads: every punch" tests/engine.test.js
python3 tests/browser_smoke.py
python3 tests/studio_webgl.py  # optional, requires WebGL
python3 tests/training_webgl.py
python3 tests/graphics_probe.py low --dpr 0.75
python3 tests/graphics_probe.py low --motion --dpr 0.75 --frames 91
python3 tests/graphics_probe.py high --dpr 1
node tools/bench-rounds.mjs
node tools/bench-tracking.mjs
node tools/check-roster.mjs
node tools/check-punch-motion.mjs
python3 tests/graphics_probe.py ultra --dpr 1
python3 tests/graphics_probe.py high  # optional software or GPU scene comparison
git diff --check
```

For runtime edits, change `js/core/version.js` before running `node tools/precache.mjs`. Review generated diffs and rerun tests. Verify that the helper produces the same output a second time. There is no npm build or type-check script.

## Latest verified runtime

**corner-g112 at c4cd128f** on `codex/corner-mobile`. Development only.

| Build | Revision | Node tests passed | High triangles | Median / p95 ms | Main change |
| --- | --- | ---: | ---: | ---: | --- |
| g108 | dde8941f | 243 | 595,542 | 351.0 / 571.65 | Angled exits and L-step sequence |
| g109 | f0e50d22 | 244 | 600,926 | 350.0 / 504.0 | Shoulders, skin, cuffs and gym and ring light |
| g110 | dc016d18 | 245 | 592,022 | 351.5 / 545.85 | Moving eyelid shadow and finite glove colours |
| g111 | 50a189cc | 247 | 592,142 | 342.0 / 386.55 | Gathered leather, mitts, protector and club wall |
| g112 | c4cd128f | 248 | 592,142 | 351.0 / 453.5 | Coach foot placement and lighter Performance wall |

* All five builds passed syntax checks, repeat precache generation and Chromium tests with 76 layouts, offline restart and repair, synthetic camera input, voice, pause and resume, studio orbit, pad play, sparring and tracked rig selection. All 202 rear views matched full rendering in each run. The digest of all 1,766 synthetic tracking frames stayed the same. All 14 detailed characters built in g109 and g111.
* The High jab used a fixed 390 × 844 viewport, pixel ratio 1, 31 draws and 30 measured intervals in software WebGL. Each build used 141 draw calls, 23 textures after warm-up and at the end, one post pass and one target. The Performance static check at 0.75 used 117 draws, 23,726 triangles and 13 textures. Its smaller mural and skipped roughness map save 9,175,040 bytes of nominal RGBA canvas storage on a cold Performance load. This calculation excludes browser copies, GPU storage and previously cached rooms. Timings vary and cannot establish phone frame rates or thermal behaviour.
* The g112 Performance check measured a median 108 ms interval during concurrent rendering and 21 ms in isolation. In Ultra at pixel ratio 1, stepping down released the old render target exactly once and dropped the sample count from four to zero. Recovery restored four samples without advancing the paused lesson.
* The blue pro glove fell from 48,622 triangles in g108 to 46,858 in g110 and g111. The cuff had 27 invalid colour samples before the fix. All four styles now have finite attributes, unit normals and mirrored bounds. The detailed coach’s shirt remained at 14,510 triangles. Matched High captures cover the gym, raised cue, contact, close guard and portrait layout. Test the new straps and mitt cue in sunlight on real phones.
* Across lesson variants at their authored pace, 44 short angled boxer moves and 15 holder moves previously slipped more than 1 cm. In g108 none did. All 75 fixed pivots stayed anchored. At that stage 100 longer returns still slipped up to 22.11 cm and 10 short advances up to 1.66 cm. In g112 we sampled each scheduled movement in 100 intervals, excluding switches, at the authored pace with 0.6 s reaction, fast with 0.35 s and slow with 1.2 s. None of the 232 boxer and 1,292 holder movements per run exceeded 1 cm of accumulated planted slide. Check the extra time after a long turn in live coaching.
* All 19,335 pad contacts passed on g108 and g112. On g112 the largest gap was 10.16 cm and minimum facing cosine was 0.726. Across 70,560 hand intervals at 60 Hz the 95th percentile and maximum turns were 20.68° and 45.15°. The largest elbow angle at contact across 80 bent-arm shots was 131.4°.

## Coach speech and camera checks

**corner-g107 at 6b2a3fbc** on `codex/corner-mobile`. Development only.

| Build | Revision | Node tests passed | Main check |
| --- | --- | ---: | --- |
| g106 | b8e4fabe | 240 | Detailed lip and beard fit, shared speech timing and breathing |
| g107 | 6b2a3fbc | 241 | Eye and lip geometry, shading, cue transitions and opacity |

* Both builds passed script syntax checks, repeated precache generation, 76 layout checks and Chromium workflows. These include offline camera inference, voice download and removal, interrupted training, offline padwork and sparring, studio orbit, camera settling and tracked rig selection. All 1,766 synthetic tracking frames retained the g105 pose and punch digest. The detailed roster built all 14 models in g106. The g107 changes affect only the lightweight renderer.
* The browser test supplies a speech cue to the stage and checks that the same coach opens and relaxes the mouth. Each build matched 202 rear camera views pixel for pixel against full rendering. An additional g107 sweep with an exaggerated mouth opening and lateral gaze matched 588 paired renders. The geometry tests cover fades, unit normals and independent actors.
* Sampling the [bundled line](graphics-motion-research.md#a-speaking-coach-at-both-quality-settings) at 15, 24, 30 and 60 updates per second exercised all three mouth surfaces and returned to breathing. These are controlled animation samples. Verify end-to-end audio timing on phones and tablets.
* The g107 contact sweep passed all 19,335 checks. The maximum turn in 70,560 hand intervals at 60 Hz remained 45.15°. All 80 bent-arm shots remained below 155° at the pad.
* With the offline moving jab at 390 × 844 and pixel ratio 0.75, g107 used 118 draw calls and 23,822 triangles compared with 121 and 24,414 in g105. Both kept 13 textures after warm-up. The first g107 run measured 24 ms median and 44.1 ms at the 95th percentile. Repeat runs in order, with each pair showing median / 95th percentile in ms over 180 intervals, were g105 (25 / 40), g107 (23 / 41.05), g107 (25 / 41.1) and g105 (26 / 45). These software WebGL timings vary. Check sustained pacing and temperature on devices before changing quality defaults.

## Guard, mitt and portrait checks

**corner-g105 at d63afdb7** on `codex/corner-mobile`. Development only.

| Build | Revision | Node tests passed | Main check |
| --- | --- | ---: | --- |
| g99 | 9da88cf9 | 230 | Guard height, roll, cue boundaries and pad angles |
| g100 | 3c1d1b16 | 232 | Portrait lifecycle, garment geometry and mirrored gaze |
| g101 | 0e019f79 | 233 | Lid travel, breath, sweat and independent expression controls |
| g102 | 46489ffb | 234 | Glove axes and turnover timing across 120 cases |
| g103 | 345b4130 | 236 | Holder range, follow-through and overlapping catches |
| g104 | 606b0894 | 237 | Tracksuit fit, vertex attributes, shirt marks and shared geometry |
| g105 | d63afdb7 | 238 | Hidden facial features, transparent views and camera angles |

* The g98 baseline had 839 angular jumps above 0.01° across 3,598 start and end boundaries in 548 course variations. The largest was 90°. Sampling one microsecond either side of the same boundaries gave zero jumps above that threshold with the g99 change. All pad targets retained their original direction at contact.
* The first g103 experiment missed the contact tolerances on 75 of 19,335 cases. Delaying the change of the coach's lean until the catch and retaining the simultaneous counter's existing timing fixed those failures. The full sweep again passed with maximum wrist-to-face gap 10.164 cm or less and minimum approach cosine 0.726 or better. See the [study](graphics-motion-research.md) for the separate motion audit.
* The detailed character audit passed 14 builds after the face and wrist changes. The high-detail software probe at pixel ratio 1 in g101 used 141 calls, 595,542 triangles and 23 textures. The first short Performance timing run slowed from 24 ms to 28 ms in g100. Alternating three isolated 90-interval runs each gave g98 medians of 25, 25 and 23 ms and g100 medians of 21, 22 and 22 ms.
* g99, g100, g101, g103, g104 and g105 passed the Chromium workflow checks including 76 layouts, offline camera inference, interrupted training, playback, kit replacement, padwork and sparring. Replay and the Feet camera settled while paused. The g105 tracking benchmark preserved the same SHA-256 for 1,766 synthetic frames as g99.
* In the 390 × 844 untracked Performance scene with pixel ratio 0.75, the moving g104 jab used 125 calls and 24,974 triangles. Its three 90-interval medians were 24, 22 and 25 ms versus 23, 21 and 21 ms in g98. The timing prompted work on hidden facial features and foreground rendering.
* The first rear-view experiment skipped visible eyebrow pixels. Testing each side separately and retaining the mouth near the edge of the face solved that in 1,176 paired renders across two head styles and two expression settings. Transparent faces keep all features. The offline regression test matched all 202 rear views with full rendering.
* In the final moving-jab comparison, g105 used 121 calls and 24,414 triangles versus 145 calls and 27,318 triangles for g98. The portrait textures increased the texture count from 11 to 13, stable across all measured frames. Two 180-interval runs in each build gave 21 and 21 ms medians for g105 and 22 and 22 ms for g98. The 95th percentiles were 34 and 37 ms versus 35 and 34 ms. Frame pacing on physical devices remains unverified.
* Check a full round on a low-end Android phone, an iPhone and a tablet, including tracked play, heat, camera loss and re-entry. A coach should assess uppercut distance, high-guard visibility and defence in motion. Character builds and software timing cannot establish device performance, coaching quality or realism.

## Ground contact and lightweight gloves

**corner-g98 at 1b6f434c** on `codex/corner-mobile`. Development only.

* **fdd1e415** passed 223 Node tests. Each of the four glove styles shares one mesh between the two hands. Thumb, knuckle and hand-back axes agree with the detailed rig for six punches and three guards, sampled in both views.
* **1b6f434c** passed 226 Node tests. A separate audit checked the actual detailed boot mesh in 4,920 poses. The new step test covers four directions, five guards, both stances and 101 samples per movement. It checks ground contact, takeoff, heel roll, height and time clear of the mat. A separate check covers follower offsets. The footstep test isolates the boxer from the coach's earlier landing sound. A new cuff check covers every kit and three arm widths.
* All 19,335 virtual pad contacts passed the extended sweep. Maximum gap increased from 9.92 cm or less in g96 to 10.17 cm or less in g98. The minimum approach cosine stayed above 0.726. The limits remain 11 cm and 0.7. See the [contact and clearance measurements](graphics-motion-research.md).
* Both builds passed the offline Chromium suite with 76 layout checks, 3D replay, camera settling, sparring, padwork and tracked rig selection. Syntax checks passed and the service worker and optional manifest reproduced identically. All 1,766 synthetic tracking frames produced the same combined hash. One concurrent run timed out on the demonstration link while two software renderers were recording. The repeat passed with the same 10-second limit after rendering finished.
* The untracked Performance jab at 390 × 844 and pixel ratio 0.75 used 145 draws and 27,318 triangles in both builds, down from 151 draws and 27,934 triangles in g96. The 60-interval software medians were 23.5 ms in g96, 26 ms in g97 and 24.0 ms in g98. These figures do not establish a phone frame rate.
* Staged renders compare the boxer, holder and ring to g58, and the step, retreat, step-cross and lightweight gloves to g96. Next check the footwork at full speed with a coach, the fit of different gloves against the face and sustained frame times on older phones. Stance switches intentionally allow a short flight phase. Quick sparring exchanges and contact with other parts of the body still need review.

## Stepping punches and pad range

**corner-g96 at 36f8cdc5** on `codex/corner-mobile`. Development only.

* **521a78f9** passed 214 Node tests. In both stances and five guards the stationary punch tests keep both forefoot markers within 0.01 cm. Travelling crosses and hooks retain their shoe turn, including at the step boundaries. The boot mesh check covers eight actions. Counter and check-hook tests verify the correct hand, turn direction and recovery.
* **2436ad98** passed 219 Node tests including switches by all seven sparring partners, two-foot timing, quiet tracking steps, foot feints, the coach's attack step and the return after a hook. One initial assertion expected the left foot to lead both halves of a switch. The return starts with the right foot. The corrected check verifies both.
* **f728a45f** passed 220 Node tests and the 14-character audit. A separate comparison confirmed the new boot paint kept the mesh and contact measurements unchanged. The player's detailed pair still uses 21,408 triangles. An offline High jab at pixel ratio one used 141 draws, 595,542 triangles and 23 textures. Its six draw intervals had a median of 370.5 ms under software rendering. A staged, silent six-second slow-motion render shows a switch, a step-cross and a check hook in this build.
* **d64fa89a** passed 221 Node tests. In g94, 11 boundaries in the normal course run still exceeded the 0.01 cm tolerance. The final regression samples nine joints one microsecond either side of each step start and end. Across 548 variations with the lesson pace and 0.6 s reaction, fast with 0.35 s, and slow with 1.2 s, all 7,930 boundaries passed. Pad contact, reaction timing and roll checks passed. This build changes chained retreats, the holder's follow after a lunge and the time before a following attack.
* **36f8cdc5** passed 221 Node tests. The expanded pad test checks all 548 drill variations at the earlier start phase and at three more combinations of pace and reaction time, for 5,156 scheduled contacts. A separate run at three paces and five reaction times passed all 19,335 contacts. The largest wrist-to-pad-face distance was 9.92 cm or less and the lowest approach cosine was above 0.72. The thresholds remained 11 cm and 0.7. These are virtual geometry checks. See the [pad range notes](graphics-motion-research.md).
* Each build passed the Chromium 156 offline suite with 76 layout checks, 3D camera settling, paused replay, Performance padwork and sparring, and tracked rig selection. Syntax checks passed and the precache and optional manifest regenerated identically. The synthetic camera benchmark gave the same output hash on all 1,766 frames. No physical camera was used.
* In the 390 × 844 Performance jab at pixel ratio 0.75 all five builds retained 151 draws and 27,934 triangles. Medians over 60 intervals were 21, 27, 34.5, 27 and 23.5 ms respectively. The variable software timings include a slower g94 sample. They do not establish real device speed. A separate Node comparison of 12,000 pairs of poses across four actions per run gave medians of 0.0112 ms per pair in g91 and 0.0106 in g93 across seven alternating runs. This excludes the renderer, camera and speech.
* Next review check hooks and switches from both sides with a coach. Check audio delay, glove clearance, sustained performance and heat during tracked rounds on older phones and tablets. The measurements cover sampled sequences in software. Freely generated sparring, hand tracking under occlusion and full-speed form still need device review. See the [motion study](graphics-motion-research.md).

## Pivot paths and sole contact

**corner-g91 at 5d026c66** on `codex/corner-mobile`. Development only.

* **d72d9d80** corrected the step height and pivot paths and rebuilt the Performance boots. All 210 Node tests passed. Across five guards, five turns and two stances, 101 samples per turn kept the lead forefoot within 0.01 cm of its mark and the rear ankle within 0.25 cm of its starting radius. Forward, backward and lateral steps lift the correct foot first. A quarter-turn replay exposed clipping on the detailed rig.
* **5d026c66** measures the actual boot profile. All 211 Node tests passed. The new skinned-vertex check sampled both soles at 11 points in each of five actions. The maximum permitted vertical error is 1 mm. The separate offline audit checked both feet in the default pose for 14 characters. Explicit exercise foot orientations bypass the boxing correction. See the [motion measurements](graphics-motion-research.md).
* Both builds passed the Chromium 156 offline suite with 76 layout checks, paused 3D camera checks, Performance padwork and sparring, and tracked rig selection. The 1,766-frame synthetic tracking result retained the previous SHA-256. Syntax checks passed and the service worker and optional manifest regenerated identically.
* At 390 × 844 and pixel ratio 0.75 the untracked Performance jab used 151 draw calls and 27,934 triangles. The previous geometry used 155 draws and 28,398 triangles. The latest 60 intervals had a median of 26 ms, compared with 27 ms in the previous build and 21 ms in the pooled g88 comparison. The independent runs varied. Small differences in geometry do not establish sustained frame pacing. Check on physical tablets and phones with a camera active, especially during long rounds, turns and quality changes.

## Adaptive Ultra and character audit

**corner-g89 at 090cfdd7** on `codex/corner-mobile`. Development only.

* All 207 Node tests passed. Chromium 156 passed the offline suite including 76 layout checks, the 3D studio camera and material checks, Performance padwork, sparring and tracking rig selection. Changed JavaScript passed syntax checks. Regenerating the 120-file precache and optional manifest produced identical hashes.
* The separate roster audit built the player, defensive partner, five coaches and seven sparring opponents from the bundled CC0 data. All 14 passed checks for mesh bounds, finite attributes, normalised skeletal weights, expected kit and left and right eyebrow and eyelid masks. This checks data integrity. Review headgear fit, gaze and clothing intersections in motion on devices.
* In g88 a fixed-density Balanced draw took a median 342.5 ms and Ultra took 937.5 ms on this software renderer. Ultra kept multisampling during automatic quality reductions. In g89 the top untracked Ultra step uses four samples. All lower steps and all tracked modes use zero. Unit tests cover sustained overload, interruption, 30 fps targets, recovery and disposal.
* In a fresh offline Chromium profile at 390 × 844 and density one, the g89 Ultra probe forced a single step down and back up at the same dimensions. The WebGL target switched from four samples to zero and back to four. It released the original buffer once and held the same paused animation time. Median draw intervals were 865.5 ms at the top step and 370 ms reduced. The first measured transition included a 1,916 ms stall. This short software comparison isolates a buffer change. It cannot establish sustained phone FPS. Check for transition hitches during an actual round on older phones and tablets.

## Character and gym update

**corner-g88 at b16bb928** on `codex/corner-mobile`. Development only.

* All 204 Node tests passed. New tests cover deterministic expression timing, open eyes on contact, shoulder and mouth coordination, the offline model, signed eyelid movement and glove and mitt triangle counts. The synthetic tracking output retained its previous SHA-256 across 1,766 frames. All changed JavaScript passed syntax checks. The 120-file precache and optional manifest regenerated identically.
* Chromium 156 passed the offline browser suite with 76 layout checks. One earlier run timed out opening the guard demonstration during simultaneous video rendering. The isolated rerun passed with the original timeout. The offline WebGL tests passed camera settling, coach material retention after fading, play, pause and exit in both Performance padwork and sparring, plus tracked rig selection. No physical camera was used.
* Inspected the one-two in close-up, at guard, at impact and in a wider view. Compared the detailed and lightweight characters. Checked the blink, gloved guard and the coach's target. A frame-by-frame render demonstrates the motion and does not measure live FPS.

### Same-resolution comparison

The device can choose a different resolution between runs. The optional `--dpr` setting freezes resolution and shadow cadence and warms the resized targets. Use the same probe on both checkouts, a fresh Chromium profile for each run, 390 × 844, offline, with the jab held in Behind. The final draw includes shadow geometry. The last column is the median interval of the six draws after the first.

| Version and setting | Pixel ratio | Draws | Triangles | Textures | Median interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| g87 Performance | 0.75 | 165 | 31,482 | 10 | 22.5 ms |
| g88 Performance | 0.75 | 155 | 28,398 | 11 | 27.5 ms |
| g87 High | 1 | 144 | 833,962 | 22 | 437 ms |
| g88 High | 1 | 141 | 595,542 | 23 | 345 ms |

The first short Performance sample was slower despite fewer triangles. Two longer trials per version used `low --dpr 0.75 --frames 61` in g88, g87, g87, g88 order. Discard the first draw of each trial. Over the remaining 120 intervals per version, the median changed from 23 to 21 ms and the 90th percentile stayed at 34 ms. Independent unpinned runs varied substantially, including a 680 ms High sample. High drew 28.6% fewer triangles and Performance drew 9.8% fewer in the fixed comparison.

These are short software WebGL samples. A faster or slower sample here cannot predict phone frame rates. The new walls cost one additional texture. Test a complete round on older iOS and Android hardware with and without tracking. Check cold model build time, memory, heat, readability of mitt cues and sustained frame pacing. Keep graphics defaults conservative until then.

## Earlier mobile controls and padwork

**corner-g87 at ff034ef0** on `codex/corner-mobile`. No production deployment.

* **5ca22535** added adjustable graphics controls, optional gym activity and a smaller rendering workload. 195 Node tests passed. Chromium 156 passed the offline browser suite and a separate WebGL check at 70% resolution with shadows off.
* **fb3e3990** changed pad timing, level changes, directional catches, knee motion, camera easing and pause handling. 199 Node tests passed. The offline suite covered 76 layouts and the optional WebGL test passed. A slow-motion one-two exposed the remaining free-hand error on the cross.
* **ff034ef0** anchors the free hand to the moving cheek on all twelve head and body targets. 200 Node tests passed, including 120 mirrored guard cases. The full drill test checks finite joints and the existing pad contact audit samples over 1,000 strikes. Chromium 156 passed the offline suite with 76 layout checks, the WebGL gate and camera checks, and separate Performance padwork and sparring sessions. A tracked Performance view retained the detailed rig with shadows off. The updated worker lists 120 core files and regenerates identically. See [graphics and motion research](graphics-motion-research.md) for methods, design choices and remaining validation.

### Frozen scene comparison

In separate fresh offline Chromium profiles, open the jab in Behind at 390 × 844, density 1. Hold the stance, hide labels, reset WebGL counters per draw and wait for a display callback before drawing. Issue a finish after each render. Take the median of the six intervals after the first draw. These short samples include browser scheduling and software rendering. They cannot predict sustained hardware speed.

| Build and preset | Renderer calls | Post passes | Render targets | Textures | Median interval |
| --- | ---: | ---: | ---: | ---: | ---: |
| g84 High | 153 | 10 | 11 | 29 | 1,123 ms |
| g85 High | 144 | 1 | 1 | 22 | 1,288.5 ms |
| g86 High | 144 | 1 | 1 | 22 | 479 ms |
| g87 High | 144 | 1 | 1 | 22 | 373 ms |
| g87 Performance | 165 | 0 | 0 | 10 | 21 ms |

The g87 probe ran on its own at effective pixel ratios of 1 for High and 0.75 for Performance. The difference between High samples shows run-to-run variability. The g87 guard fix runs during choreography and should receive no credit for a faster draw. The synthetic tracking benchmark completed 1,766 frames at a median 223.29 ms per run, excluding camera inference. A separate 112,080-tick scheduler comparison delivered all 608 calls.

Removing unused passes reduced allocations, but the first High test still regressed. Restricting multisampling to untracked Ultra brought the median down on this machine. Aliasing may be visible on low-density displays. High still draws around 834,000 triangles including shadow work. The simple Performance path drew about 31,500 triangles in the comparison. The detailed tracked rig remains expensive. Test on physical phones and tablets, especially budget devices with camera tracking and a warm battery. The current study does not certify sustained FPS, App Store readiness or equivalence to commercial games.

## Earlier mobile graphics verification

**corner-g84 at c4f2e3ba** on `codex/corner-mobile`. No production deployment.

- **40579655** added animated Boxing IQ reads and review. Node passed 189 tests. Offline browser checks covered caption choice, reduced motion, half-speed replay, unscored review, interruption and score persistence.
- **c4f2e3ba** added the graphics settings and compact coaching markers. Node passed 191 tests, including fractional screen densities and invalid preset fallback. Changed JavaScript passed syntax checks. The service worker and offline manifest regenerated byte-for-byte.
- Chromium 156 passed the full browser suite including 76 layout checks, offline start, 2D priority and restoring the previous 3D option. The separate WebGL run checked model loading, frozen time through camera changes, a visible rear-heel cue and one shared glove cue.
- A separate offline 390 × 844 test at 2× density opened the jab in all four 3D presets. Each showed the stance at 0.5 s in the same 2.7 s lesson. The observed rendering densities were 0.75, 1.25, 1.75 and 2. Offline pads and sparring both entered the work round and paused with Low 3D. A tracked Low view kept the detailed rig with shadows disabled. These are cloud browser observations. No claim about physical phone frame rate, thermals or battery life follows.
- Next checks include physical iOS and Android performance, a tablet in landscape, tracking with low graphics, coach review of distance examples and live glove alignment. VR and the production branch remain outside this pass.

## Previous studio verification

**corner-g82 at 71b64b99** on `codex/corner-mobile`. No production deployment.

- Node 24 passed 186 tests with zero failures or skips. The offline manifest and service worker regenerated with identical hashes. Changed JavaScript files passed syntax checks.
- Chromium 156 passed the full browser suite including the 76 layout checks and offline synthetic camera inference on the worker. At 390 × 844, the paused low-power studio rendered zero additional frames during a 300 ms sample. The test also covers a keyboard step, scrubbing, replay, rotation and the first guided stance. A separate pad check found visible canvas pixels with no clock advance after rotation to 844 × 390.
- Offline WebGL held the clock at zero during forced model loading. An early camera test exceeded 30 seconds with the animation time cap applied to a paused camera. After separating camera timing, Feet settled in 2.69 seconds on the focused run and 3.09 seconds on the final run. Orbit kept moving and Behind stopped at its target without advancing the boxer. These are cloud Chromium observations, not phone performance targets.
- Next hardware checks include cold model loading, temperature, frame pacing, camera accuracy and wake behaviour on physical phones and tablets. Coaching review and coordination with the VR work remain open.

## Player and preview verification

**corner-g81 through bdae4d96** on `codex/corner-mobile`. No production deployment.

- Node 24 passed all 186 tests, including partial practice accounting and preview file access. Regenerating the service worker and offline manifest produced identical hashes.
- Chromium 156 passed the full browser suite with 76 layout checks and offline synthetic camera inference on the worker. The player checks advance the debug clock to test skipped rounds, replay, pause, keyboard controls, wake lock counts, a tracker stop spy and unchanged sparring records. These are simulated sessions.
- The cloud preview served the game on port 3000. A 390 × 844 browser loaded Boxing basics after an offline reload. The cloud desktop displayed the home screen. No physical phone, headset or live camera was used. A hosted phone link requires an HTTP preview in the selected environment.

## Previous mobile verification

**corner-g80 at 064de3fa** on `codex/corner-mobile`. No production deployment.

| Check | Result |
| --- | --- |
| Node v24.22.3 | 184 passes in 6.50 s on the review branch, zero failures, cancellations, skips or TODOs. |
| Chromium 156 | 76 width probes across 19 routes at four sizes, plus rotated sessions. Two complete runs exercised synthetic camera processing on a worker and on the main thread respectively. |
| Offline | 116 files plus root, 8,003,732 uncompressed bytes including both entry URLs. Two generator runs agreed. All repair digests matched disk. Five controlled fetches made zero requests to the server. |
| Hygiene | Changed JS and MJS files passed syntax checks and the baseline diff passed whitespace checks. |

### Changes since g72

* **1882da47** and **2b0662dc** cover the shared wake request, late success and refusal, keyboard Pause, rotation, returning to a fresh inhale, hidden-page time, Escape, Back and completion credit. Verify audio timing and screen locking on devices.
* **56b1de73** and **b410297e** cover all 1,056 programme combinations of week, session, selected guard and level. Previously 126 of 132 Level 1 sessions with the default guard could include a harder pad drill. No tested mix now exceeded its ceiling. Offline browser checks include a one-drill style, an empty style, mixed unit pads and a late programme week.
* **4625a92d** changed the movement analyser's rolling statistics. With seed 71, 1,766 simulated frames and five timed samples after warm-up, the median went from 1,440.80 ms to 79.27 ms total, or 0.816 to 0.045 ms per frame on the cloud CPU. The serialized poses and punch records had identical SHA-256 hashes across that optimisation. This excludes rendering, inference, camera and device heat.
* **b7546961** then changed recovery after lost frames. On the same input the first changed pose followed a 467 ms gap at 30.6 s. All 12 detected punch records remained identical. Tests cover malformed results, invisible faces, both stances, missing gloves, rotation and recalibration. Hardware accuracy is unverified.
* **3a4455b9** adds the five-step reading path. Browser tests cover both stances, incorrect and correct choices, coaching links, demonstration entry and exit, limited space and unchanged session counts.
* **064de3fa** covers failed first installation, reconnect, partial cache eviction, rejection of different bytes and targeted repair. The test removed two entries. An incompatible response left both absent, then the retry fetched only those two URLs. Offline reload and the existing failed and deferred update checks passed.

## Previous verified runtime

**corner-g72 at 9b6e896f** on `codex/corner-mobile`. The remote still advertised only `main` at `7fcd3884` on the final check. No production deployment.

| Check | Result |
| --- | --- |
| Node v24.22.3 | 171 passed in 37.99 s. Zero failures, cancellations, skipped cases or TODOs. |
| Chromium 156 | All smoke flows passed. The 60 right-edge layout probes covered 15 routes at 320 × 568, 390 × 844, 768 × 1024 and 1024 × 768. Selected sessions also ran at 568 × 320. |
| Shell | 113 files and the root URL, 7,986,987 uncompressed bytes counting both entry URLs. Repeating the generator produced identical SHA-256 hashes for the service worker and offline manifest. Five controlled reads made zero server requests. |
| Startup and hygiene | Five loopback resources matched the checkout byte for byte. All changed JS and MJS files passed `node --check`. The branch passed `git diff --check` against the baseline. |
| Limitations | Browser checks use a synthetic stream, simulated timing, temporary data and a local server. Hardware and coaching accuracy are unverified. No external user data was needed. |

## Baseline and first development pass

| Check | Claude baseline 7fcd3884 | Development runtime b9960044 |
| --- | --- | --- |
| Node v24.22.3 | 133 reported passes in 43.78 s, including an empty settings file | 144 passes in 71.76 s, zero failures, skips, cancellations or TODOs. Settings now has two real cases. |
| Chromium 156, 320 px, local static server | Space started the timer under the age notice. The post-update toast raised a ReferenceError. | Modal controls stayed isolated. Invalid age was rejected. Age 9 applied a 60-second round immediately. Pause and reset released the wake lock. Update toast appeared. |
| Failed offline deployment | A missing icon allowed activation. An unrelated cache disappeared. | During a timer session an injected 503 rejected the update. Old files stayed available. Retry waited until Home and left other scopes and static packs intact. |
| Controlled cache probe | Five server requests | Zero server requests |
| Cold load event | 641 ms in one pre-worker-change sample | 621 ms in the final sample. Run-to-run variation was large. |

The cache probe fetches five shell files with the browser HTTP cache bypassed after service worker control, then counts loopback requests over 500 ms. The service worker now serves those hits from its versioned cache without a background fetch. This result applies to those five reads only. Cold samples are single Chromium navigation timings under variable cloud load. The final Node runs overlapped. Neither timing measures gameplay performance.

The original checkout contained 13,831 tracked files and 150,467,287 bytes of payload by file size. The baseline shell listed 107 URLs including both entry points, totalling 7,922,178 bytes before HTTP compression. Coach MP3s account for 110,178,255 bytes. The optional tracker payload is about 30.6 MB. Neither optional payload is part of the initial shell. The first development pass listed 106 files plus the root URL.

## Changes and evidence

* **6ed44a19** — Stop capture on late permission grants, failed previews and cancellation during worker startup. Five mocked lifecycle tests cover permission refusal, late permission, failed playback, cancellation while waiting for video and cancellation during worker initialisation.
* **dd496872** — A native safety dialog confines input and restores age-dependent views. The timer avoids redundant text writes, clears delayed voice callbacks on pause/reset/exit, releases wake locks, accounts for delayed frames and respects focused controls. Free-pad URLs use the existing round limits. Browser checks exercise the notice, Back, valid and invalid age, Start, Pause, Resume and Reset.
* **067d0b45** — Atomic shell install, cache isolation, versioned reads and deferred activation. An offline reload initially failed when a navigation included a hash. Normalising the shell lookup fixed it. Settings counts only current voice files and requires complete packs. The Node file inventory checks all 13,675 indexed clips. Browser tests download all five tracker files and a sample MP3, keep them through an upgrade, check retry and removal, then start the timer offline.
* **9c9aa3db** — Pending edits flush on hide or page exit. Storage errors offer backup access and prevent automatic reload. A failed restore preserves live data. Browser tests simulate page exit and quota failure, open the recovery link and generate a code. Node tests cover round-trip, corruption, malformed containers and quota failure.
* **b9960044** — Settings explains camera uncertainty and the vendor metrics notice. Camera and TV choices require local opt-in. Old profiles keep their history and switch to Automatic. The browser test exercises cancelling both entry points, opting into TV tracking and returning to Automatic. With networking disabled it also feeds a blank 320 × 240 canvas stream to the actual pose worker, checks inference without calibration and verifies the preview and media tracks close. This does not assess human movement recognition.
* The browser layout check probes Home, Settings, Progress, Timer, Today, Search, Gym, Perfect Form, Shadow & Bag Rounds and Sparring Bots at 320 × 568, 390 × 844, 768 × 1024 and 1024 × 768. All 40 checks passed for right-edge overflow of sampled controls. This does not establish complete visual or accessibility coverage.

## Mobile academy and performance follow-up

* **bd622038** added stationary practice, ten tactical scenarios, three-card review, Passport and incremental round scheduling. The 150-test run passed. The browser completed the study loop, restored a goal after reload, intercepted incompatible direct links, ran a camera-free round under a simulated clock, returned to full space and exercised Escape offline.
* **81ef51a9** added camera disconnect and worker fallback handling. Tests cover cancellation while starting, active revocation, an old frame after restart, failed transfers and delayed poses. An initial browser failure exposed an issue with counting slow but completed inferences. They now count for processing diagnostics while stale landmarks are discarded. The worker accepts only the bundled same-origin WASM loader. Dynamic execution still needs security review.
* **a02b2aba** fixed the footwork planner and mixed logging. A fixed seed (7) reproduced 160 plans moving after the bell, 41 with late calls and 96 with a foot position beyond the selected square before the correction. These categories can overlap. The regression matrix tests 51 individual drills and one mixed pool, both stances, three speeds, four durations and four square sizes. Each of the 4,992 plans must contain a complete repetition. Checks cover timestamps and both foot positions at nine points per movement including a 19 cm sole allowance. A first attempt left the circling in-and-out drill empty. Moving the initial circle inward made room for the backward step. Every case passed. This geometric check cannot detect furniture or accommodate every human stride.
* **dbefedbb** and **962e5a41** improved overhead movement, recovery and moving-jab coordination. Tests check both stances, continuity at guard and the two intended footfalls. The preview has half speed, Previous, Next, Play and Pause. Browser checks include reduced motion, keyboard stepping, rotation, wake lock release on pause, a stop during rest and Back. A scheduled repetition earns a practice mark, with one log entry for the whole session. Previous logs are unchanged.
* **eb2c9cd0** and **adf18e2d** separated technique credit from counts, skipped missed calls when camera coverage is insufficient and expired frozen gestures. Tests include a break in calibration, visibility gaps in either glove and known delay distributions. The last 20–120 frame submission-to-result times supply a median and 95th percentile for Settings on qualifying tracked sessions. Only aggregate timing data accompanies the existing device statistics. Exposure, sensor buffering and drawing delay are excluded. The browser diagnostic display test uses supplied synthetic statistics.
* **9361e0b2** stopped low-level themes from pulling in the entire higher-level drill library. The light flag now survives the Today launcher. Tests cover levels 1 and 2, higher-level recovery, a regular surge, older backups, round-trips and invalid nested IQ and log data.
* **5b531efb** added Catch or hold. Tests cover three catch prompts, three hold prompts, premature input, suspension, keyboard choices, restart and offline persistence of the latest result. The top-down diagram teaches a specific recognition rule. It does not measure real defensive timing.
* **932b816a** stopped skips from adding time or credit for entire unperformed exercises. A synthetic clock covers skipped intervals and each of the eleven conditioning plans with and without equipment. The previous 60% per-exercise heuristic for estimating contacts remains. These are planned estimates. The browser tested touch-style pointer input and keyboard activation, pause, rotation, partial completion, wake locks and Back.

* **9b6e896f** added explicit pulse units. Previously entering 60 bpm could be interpreted as 60 beats in 15 seconds. The browser interrupted and restarted a synthetic count, rejected an invalid count, saved 40 beats as 160 bpm and then saved 60 bpm unchanged on recheck. Age-based thresholds remain as inherited. A number alone cannot establish exercise readiness. No historical readings were changed.

### Measurements

`node tools/bench-rounds.mjs` schedules a seeded eight-round jab session over 112,080 simulated 60 Hz ticks. After one warm-up the median of five samples was 151.51 ms for scanning all calls each tick and 0.54 ms for the cursor. The script checked all 610 calls, in order, for each sample. This measures only scheduling on the cloud CPU. It excludes graphics, audio and camera work.

## Known limits and next tests

1. **Space and technique.** A clear-space reminder cannot detect hazards. Validate the new stationary option on physical phones. Have qualified reviewers check beginner technique, the tactical examples, age/intensity advice and recovery guidance. No sparring AI, pad geometry or VR changes were made here. Check camera integration with Claude before merging the shared player file.
2. **Devices.** On an iPhone, iPad, lower-end Android phone and Android tablet, test portrait and landscape, larger text, VoiceOver or TalkBack, keyboard access, safe areas and installation. Check a cold install and warm launch, then restart in airplane mode. Use a test profile and a separate browser origin.
3. **Camera.** With no contact and ample clearance, test refusal, revocation, closing during permission, poor light, missing joints, both stances and varied clothing. Check the system camera indicator after Back. Compare counts and false alerts with a human observer. Measure frame-time distribution, latency, memory, battery and heat over a session. For a tracker sample, allow calibration, run at least 15 seconds of tracked practice in a clear space, end the session and check Settings under Last camera session. Record the sample size, median, p95, camera size, tracker model, processing delegate and 3D frame rate. Repeat with the same drill and settings when comparing devices. Avoid recording faces and personal profile details. No physical-device or headset results are available.
4. **Interruptions.** During prep, work and rest try app switching, screen locking, audio interruption and returning after a missed bell. OS suspension can prevent timely audio. Already scheduled Web Audio sounds may finish after pausing. Check gym drafts and diary entries after abrupt closure. Multiple tabs can still race on localStorage.
5. **Storage and upgrades.** A failed initial installation needs a successful retry online. Test quota exhaustion, partial downloads and browser eviction. A missing required shell asset blocks an upgrade by design. Legacy unscoped caches can remain until browser eviction. Static pack URLs must change if underlying binaries change.
6. **Privacy and security.** Validate the vendor notice against real network behaviour, review the worker's dynamic script loader and verify vendor provenance and advisories. Check legal and child-safeguarding obligations before release. Backup checks cover format and common structures, not every nested field. Codes lack encryption and authentication. Only import trusted backups. Settings stored on a shared origin are accessible to other code on that origin. Plan isolation before handling sensitive user accounts.
