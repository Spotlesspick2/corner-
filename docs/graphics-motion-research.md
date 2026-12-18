# Mobile graphics and padwork study

## What to watch in a replay

In Perfect Form, watch the one-two from the side at quarter speed. Look at the back heel and hips before the hand reaches full extension. The rear glove should still protect the jaw on the jab. The holder gives a little at contact. The lead hand comes home as the rear side turns through. From behind, check that the pad faces the punch. Compare a fast double jab with a head-to-body change. The number must remain legible until the glove comes off the first pad.

The game references supplied four design questions. These are qualitative comparisons. The publisher sites were inaccessible from the development network. No direct frame timing, footage, code or art from those games was used.

| Reference | Question for CORNER | Test in the app |
| --- | --- | --- |
| Creed | Can light separate two moving bodies from the gym? | Compare the warm key and cool edge against the dark canvas and wall from Behind. Check darker skin tones and black kit. |
| The Thrill of the Fight 2 | Can the player read distance without extra visual distractions? | Start with a still gym. Compare Performance with High. Check target visibility and keep the overlay at its own resolution. |
| Undisputed | Do the legs, torso and glove move in sequence? | Watch the turn, step and pivot from Feet. Confirm that a stance change does not drag the planted foot. |
| Fight Night | Can you read a punch, its impact and a counter separately? | Freeze on a hook and compare the hand path, glove return and receiving angle with a straight. Keep scoring independent of render speed. |

## Measuring the contact accent

The [single-sensor dataset](https://github.com/112034564/single-sensor-boxing-dataset/tree/fd3c3bed11f8d9cb3bb9702471e39e088b200e21) documents a glove-mounted Vicon Blue Trident at 100 Hz and an AMTI BP400600 panel. The authors list DOI `10.1109/TIM.2026.3720889`. The calculations below use the files directly. They are independent of the paper's prediction model.

For each trial, subtract the median of the first 20 force samples. Around the largest force sample, count consecutive bins at or above a fraction of the baseline-adjusted peak. Also find the largest magnitude of angular velocity in the 150 ms either side of that peak. Positive offsets are later. Each sample represents 10 ms. Reduce repeat trials to one median per person per punch, then calculate inclusive quartiles across 50 people. This gives each participant the same weight. Three of 6,176 trials failed the window or peak checks.

| Punch | Trials used | Width at 10% (ms) | Width at 20% (ms), median [Q1, Q3] | Width at 50% (ms) | Angular peak offset (ms), median [Q1, Q3] |
| --- | ---: | ---: | ---: | ---: | ---: |
| Left straight | 1,540 | 70 | 50 [40, 67.5] | 30 | −30 [−40, −20] |
| Right straight | 1,519 | 70 | 40 [40, 67.5] | 25 | −30 [−40, −20] |
| Left hook | 1,578 | 50 | 40 [30, 40] | 20 | 0 [−20, 20] |
| Right hook | 1,536 | 50 | 30 [30, 40] | 20 | 5 [−20, 20] |

The threshold matters. A long tail at low force makes the apparent pulse much wider. Fractional bins come from averaging central observations or interpolating quartiles. Do not infer sub-sample measurement accuracy. These are panel pulses. A moving mitt, glove padding and the holder's stance will change the result. Angular velocity includes motion in all three axes. It cannot uniquely identify pronation or linear fist speed. The labels give left and right without establishing lead hand.

### Motion decisions

* A short visual accent preserves the difference between the straight and hook. The authored contact hold is 30 ms for straights and 20 ms for hooks. At 30 fps some holds will fall between draws. The pad cue and impact effect have separate durations. Session timing and scoring still advance on each simulation step.
* Straight glove rotation finishes in the last part of extension, slightly earlier than a hook. The hand still reaches the same authored time. The mitt meets along its outward face normal and moves back on the opposite axis. For an uppercut, the catch moves down and the recoil goes up. Uppercuts were absent from the dataset. Their 30 ms hold is an animation choice.
* Jab, cross, hook and uppercut settle over 200, 220, 240 and 230 ms respectively. These are whole action recovery envelopes informed by the [existing animation notes](animation-research.md). The glove returns before the lower body finishes settling. The panel data cannot measure that return to guard.
* A side-view replay exposed a guard error. On the old high-guard cross the free wrist was 3 cm behind the head centre, and on a body cross it was 21 cm above and 11 cm behind it. The new wrist target uses the final head centre after the lean and knee bend. The anchor is 13 cm to the free side, 9 cm down and 10 cm forward, allowing for the glove above the wrist. These are rig dimensions. A test covers five guards, six punches, two levels and both mirror orientations.
* The holder has at least 240 ms between repeated targets on one mitt. A vertical change greater than 20 cm on that mitt allows 310 ms. These are design limits for readability. The tests check both automatic and live camera scheduling, including that live training does not animate a punch on the player's behalf.
* During pause the hands-up gesture can still use fresh landmarks. Motion detection, guard adaptation and score matching exclude paused frames, including delayed worker responses. An interrupted judgement with no complete observation window is left out. Long pauses still require guard calibration.

## Reading movement in professional bouts

The [clip metrics and analysis code](https://github.com/yarov475/boxing-kinematics-yolov8/tree/748a86599a6df82b275fda3265dae782416dc092) cover three segments each of Bivol–Smith and Kovalev–Ward, with two athlete rows per segment. The code smooths the normalized horizontal coordinate and counts both peaks and troughs with a prominence threshold. The published field `pendulum_freq_hz` therefore represents changes of direction per second. Treating it as complete bounce cycles would roughly double an inferred oscillation rate.

Across the 12 rows the median was 2.523 reversals/s [1.998, 2.985]. The median within-clip torso angle interquartile range was 7.812° [7.052°, 8.590°]. These are correlated observations in a moving broadcast camera with possible occlusion and perspective error. They do not establish a national style or a target cadence. CORNER keeps individual rhythm, fatigue and idle variations. A smooth vertical load curve removes the infinite slope at the bottom of the former fractional-power bounce. This is a continuity fix. The lateral measurements do not determine jump height or vertical frequency.

To reproduce, download the first repository's source ZIP at the linked revision and the second repository’s `boxing_cv/final_scopus_metrics.csv`. Run locally with Python 3. No network request or dataset is included in the game.

```sh
python3 tools/analyse-boxing.py glove.zip final_scopus_metrics.csv
```

## Reading faces and kit in motion

For g88, compare the same pose in His view, Side and Behind, with body labels off. Check the leading eye above the guard and the glove against the target. Pause and drag through the strike. A blink should close from both lids in the rest phase and eye contact should be clear at impact. Replay should give the same face at the same instant. Facial timing and colour choices are artistic approximations. The glove force dataset does not measure breathing or facial muscle movement.

Use a close-up to check waist trim, jaw shape and the edge of the mitt. Then zoom out to playing distance to check contrast and flicker. The initial lightweight hair covered the eyes and the face used overlapping primitives. A single contoured profile now shapes the nose, cheeks and chin. The lightweight body still shows joints in close-up. The detailed model uses a softer transition from cropped hair into the scalp. Compare more hairstyles, build options and headgear on phones before considering the full roster verified.

The glove retains extra geometry around its lettering. One fewer refinement step and a coarser mitt surface move detail into shading. Both hands share the rigid mitt geometries while retaining separate highlight materials. The gym windows, streetscape, painted brick and lamp pools are original canvas graphics. Window light is baked and has no parallax. Performance creates the wall maps at 512 pixels wide. The changes use the existing [MakeHuman base](../assets/mh/LICENSE.md) under CC0 and original code. They add no network requests for new art or third-party services.

## Pivot and shoe checks

The [footwork notes](animation-research.md) call for a turn around the lead forefoot. Use the same reference point for the movement path and the visible boot, 72% of the distance from ankle to toe in the horizontal plane. This fraction belongs to the game rig. The check measures drift within a virtual scene and cannot establish an individual boxer's biomechanics.

A straight path between the endpoints of a quarter turn follows a chord. Halfway around a 90° turn, a radius of 60.91 cm became 43.07 cm. In the original high guard, the ball of the lead foot also travelled about 2.95 cm as the heel turned. Reconstruct the heel position around the intended contact point, rotate the rear foot around that point and let its height follow a smooth arc. This gives zero lift speed at departure and landing. The radius is preserved in the unchanged-stance check. A change of stance still uses its authored endpoints.

Joint positions alone missed a second defect. With the previous fixed ankle angle, the player's actual sole extended about 2.94 cm under the floor in guard. The offline audit now applies the skeleton transforms to the finished boot geometry and compares each lowest point to the requested clearance. In the tested stance, steps, pivots and cross the player stays within 0.1 cm. The check covers vertical contact. Horizontal contact of the full deforming sole, transitions with simultaneous attacks and each athlete's preferred stance still need visual review.

## Stepping punches, switches and recovery

Review the [guard, footwork and kinetic chain notes](animation-research.md). For a rear straight, look for the heel turning out as the rear side drives through. For a check hook, watch for a single turn over the lead forefoot. In a switch, look at both gloves while the shoulders change sides. Details of heel height, timing and central guard are animation choices for this rig. They still need review by a qualified coach.

In the previous animation the ball marker moved 8.32 cm on a standing cross and 6.91 cm on a lead hook. The ankle followed a fixed horizontal target while the toe changed heading. At the end of a sideways step the cross could snap by 5.31 cm as the motion track released the shoe. The updated heel rotates around the ball after step placement. On a check hook the pivot supplies the turn and the lead shoe starts up to 0.15 radians ahead. The knee solver uses a small reach margin and limits additional heel roll to the rig's 11.5 cm range. Check both the foot marker and the lowest skinned vertex because the mesh extends beyond the toe marker.

The upper body used to change sides in a single sample at the middle of a stance switch. Sampling one microsecond either side found a 42.27 cm long-guard wrist jump and a 34.75 cm shoulder jump in the Philly shell. A smooth turn and a temporary high guard remove the abrupt change. This test checks continuity. A coach should assess the path and timing separately.

The pad holder could also start two returns toward the same place. A later movement could be inserted before a previously scheduled step, leaving the earlier start position stored for the later step. Check the full course at each movement boundary, including a double retreat and a check hook after bouncing out. Wait for an existing return to finish, avoid a second follow on the same lunge and give an incoming roll space to start. The player can complete the first retreat before moving the next foot without delaying the incoming one-two.

## Pad range after combinations

The earlier test covered at most two variations per lesson with one start phase and reaction time. A wider run in g95 found 24 out-of-range or oblique approaches among 3,867 scheduled contacts. This was reproducible in g91 too. A slow double roll could send the holder more than 33 cm beyond pad range. The second attack cue started while the first step was still underway. The animation measured from the cue, then advanced from a different place and subtracted both distances when returning. Measure the distance at the start of each step. For a roll to the side, allow the holder to finish squaring up before presenting the next target.

The simultaneous catch-jab from the Philly shell arrived at a steep upward angle. The new path brings the lead glove up earlier when the target is more than 20 cm above the guard. The extra height is capped at 6 cm, reaches zero at the target and does not apply to a body jab. Check wrist travel in the last 30 ms against the pad normal, removing the boxer's foot travel. The expected wrist distance from the pad face at full contact is 9 cm from the glove reach and pad compression in this rig. The course checks now include the original start phase and both speed extremes.

## Boot contrast

For the detailed boots the white tongue and laces had little separation under the gym lights. The worker now shades the tongue, winds a light lace across it, binds the cuff and changes panel colour along the existing shoe profile. Across 14 builds the position, normal, index, joint, weight and sole measurement arrays matched the previous build. The visual check used the full-body view and a close view of a step-cross. Vertex colours limit how sharp the diagonals look at very close range.

## Ground contact and lightweight gloves

Use the step-and-follow exercise to check balance from canvas height. For the high guard, sample 1,001 equally spaced instants from the first root move's start to its end, including both endpoints. Measure toe height above the 0.5 cm marker offset. In g96 both feet cleared the mat together at 259 samples. In g98 at least one forefoot remains down at every sample. Peak clearance changes from 4.20 to 5.88 cm for a 32 cm step in and from 3.00 to 4.20 cm for the step-cross. These heights are animation choices for visibility. The professional bout data above cannot resolve sole clearance.

The separate mesh audit applies `bootClearance` to the default athlete at 41 evenly spaced points in each of the four directions, five guards and two stances. Include ordinary steps, stepping crosses and stepping lead hooks. For all 4,920 samples the maximum error between the actual sole height and its requested clearance was 0.076 cm or less. At least one sole was within 0.1 cm of the mat throughout. Peak height across regular steps ranged from 5.80 to 5.88 cm.

The sole follows a broad quartic arc with zero velocity at both ends. The extra heel pitch peaks on either side of mid-swing. Keep small corrections low and retain the quicker exchange in a switch. The first single-support prototype stretched the rear leg beyond its reach by up to about 1.83 cm in the sampled step-crosses. A smooth bend through the knees on long strides resolved this. The additional bend moves the shoulder as well. Recheck pad approach and distance after any changes to the stride.

For the lightweight gloves, compare the thumb, back of the hand and knuckle directions to the detailed rig in both views. Check each colour panel under rotation. A side-on guard revealed skin breaking through the bottom of a long cuff. The opening now clears the forearm even at the midpoint of a polygon edge. The two gloves share one original 464-triangle geometry per boxer. No external kit art, textures or extra render passes are required.

## Wrist rotation and the first 30 ms of a catch

A vertical guard exposed a problem in both models. The old wrist used the projection of gravity onto the plane perpendicular to the forearm. The projection shrank to zero as the arm came upright. Close to vertical, a second reference could cancel the first one. The problem was visible as a quick turn of the thumb, even though the knuckles followed a smooth path.

To reproduce the comparison, schedule a single pad hit at 1 s for each of five guards, two stances and twelve punch codes. Start the switched stance with a reflected base and keep it throughout the rep. Sample both hand frames every millisecond from 200 ms before impact to 300 ms afterwards. For two adjacent rotations use the arccosine of half the sum of the three corresponding axis dot products minus one half. This captures rotation around the forearm as well as changes in its direction.

The largest 1 ms change in g101 was 36.07° on a peekaboo body jab. Transporting the hand axes from the chest to the forearm by the shortest rotation eliminated the vertical singularity. The next largest change came from the elbow straightening as the hand covered the last few millimetres. The new straight punch curve adds 0.8 u⁴ (1 − u) to the outgoing hand weight. This reaches the same endpoint with zero slope. The largest 1 ms change fell to 5.61° in g102 and to 3.93° after the distance adjustment for hooks and uppercuts in g103. The unit test checks two-millisecond increments and palm direction in both stances. The exercise rig can still supply explicit hand axes.

### Rotation in the glove data

For the same 6,173 accepted trials above, take the mean magnitude of three adjacent angular velocity samples centred on each offset and divide by the trial's largest magnitude within 150 ms of the panel peak. As for the force results, take medians within each participant and then across the 50 participants. The table shows percentages of the local peak. Run the existing analysis command to include windows out to ±120 ms.

| Punch | −60 ms | −30 ms | Peak force | +30 ms | +60 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Left straight | 74.6 | 79.8 | 44.5 | 32.0 | 26.4 |
| Right straight | 71.3 | 78.9 | 44.7 | 36.2 | 27.2 |
| Left hook | 30.4 | 59.5 | 56.8 | 61.8 | 44.3 |
| Right hook | 39.5 | 60.7 | 59.1 | 65.0 | 38.6 |

The high-guard jab and cross now peak in angular speed 34 and 30 ms before their respective pad marks in the unswitched test. The hook data suggest continued movement through contact. A glove sensor also records vibration and recoil, and cannot isolate intentional wrist roll. The panel peak and the animation's catch key serve as approximate timing references. These observations support a timing choice. They do not validate the full trajectory or describe professional technique.

### How much should the pad give?

Watch the rear uppercut from the side. In g101 the unswitched high-guard arm reached about 163° of elbow extension at the pad. The new holder brings the pad closer so the arm reaches about 107°. For the 80 stationary hook and uppercut cases, sample elbow angles every 5 ms for the first 50 ms including the catch. Twelve cases exceeded 155° in g101. The largest angle in g103 was 131.4°. The 49 cm uppercut and 51 cm hook reach targets reflect this rig's segment lengths. These parameters apply to this animation rig alone.

For each regular pad mark at the authored pace and a 0.6 s response setting, project the change in glove-to-mitt wrist separation onto the contact normal. Across 359 lead hooks the median increase at +30 ms fell from 6.71 to 2.71 cm. The glove now moves part of the way with the pad. It releases that offset by +100 ms. The camera-driven hit callback only moves the mitt. A fast uppercut–hook exposed another issue when the coach started leaning for the hook while catching the uppercut. The free hand can signal early but weight transfer waits until the first catch has completed.

Check hooks, simultaneous counters and exchanges against a moving target still need expert review. The measured spacing is a joint-based proxy. It cannot establish how glove padding deforms or the pressure of contact.

### Reproducing the motion checks

Run `node tools/check-punch-motion.mjs`. To compare an older revision, use the same script in a separate checkout. The course pass looks at both hands around each of 1,260 pad hits. Each window covers the 12 frames before and 16 after contact at 60 Hz. Overlapping windows count once per hit. Across the resulting 70,560 hand rotations, the 95th percentile fell from 24.27° in g98 to 20.68° in g105. The largest turn in one interval fell from 82.06° to 45.15°. The script also reports single-shot angular peaks. For hooks those peaks can occur on launch or recovery, so the numbers do not demonstrate a match to the sensor trace.

### Performance portraits and camera position

Compare a paused close-up with Behind during a jab. Turning off both eyes together as the camera moved around the head made the near brow disappear at some angles. In the revised check the camera vector is relative to the rotated skull. A conservative test for each eye leaves the nearer brow visible, and the lip test also takes camera height into account. Retain all features on a transparent actor. A fade or seek can reveal a face without waiting for an animation tick.

The moving graphics probe repeats 30 stage times at 1/60 s spacing from 200 ms before the first jab. Discard the first draw and report the median and 95th percentile. The probe is offline after service worker activation, uses a fixed camera and waits for WebGL completion. Its time includes frame scheduling. The [test log](validation.md) records both the initial slower run and the follow-up. The two original portrait maps take roughly 0.5 MiB for a pair of RGBA textures with mipmaps. No photo or remote service is involved.

### A speaking coach at both quality settings

To distinguish a rendering issue from a missing cue, use the same coach, pose, camera and jaw input in both modes. The detailed coach's facial hair extended into the lip region. Its painted mask and jaw rig had separate vertical references. Fitting both to the same seam keeps lip colour separate from the beard as the mouth opens.

The lightweight coach only responded to breathing. Feed both rigs the existing timed shapes from [the speech track](../js/core/visemes.js). The track blends nearby sounds so a lip closure can override an adjacent vowel. The jaw eases open with a 30 ms time constant and closes over 45 ms. The Performance mouth narrows for rounded sounds and widens for spread vowels. Its seal control suppresses the opening on consonants. Speech suppresses the breathing offset and that offset returns in silence.

Reproduce with Eli's “Catch the jab with the rear glove, keep it close.” Use the envelope and shape string from entry `b466e8f6` in the bundled index. Compare a close-up and an orbit, then fade the coach while the lips are parted. Look for light teeth during silence, detached eyelids and a mismatch between the lip line and beard. Testing the animation track alone cannot measure the audio delay of device speakers or headphones.

## High detail at pad distance

For a ringside view, look for highlights on skin, glove edges and satin against a darker background. At arm’s length the player sees a different part of the equipment. The white thumb, wrinkles where the palm meets the cuff, rim of the target pad and straps on the holder are visible even when the back-of-glove mark is hidden. These observations came from the supplied game references. All new drawings and surface details are original. No reference images, likenesses, logos or extracted game assets ship with CORNER.

[Filament’s material documentation](https://github.com/google/filament/blob/main/docs/Filament.md.html) describes baking small-scale diffuse occlusion into colour. In CORNER, local darkening at the brow, cuff and seams leaves direct highlights free to move. Glove lettering is refined before adding creases. Painting a high-contrast channel earlier in the process cost 5,384 extra triangles in the jab probe. The knuckle taper is clamped at the wrist to keep distant occlusion samples finite. The mitt centre stays light against the darker border for timed cues. Check the same pose with the pad at rest, raised and at contact. Watch for shimmer in seams, the cuff cutting into the wrist or the coach disappearing against the ropes.

## Angled recovery

Measure the ball of each foot in world coordinates, interpolating from ankle to toe by the rig’s ball fraction. Count displacement only across consecutive samples with the toe on the floor. A turn with no fixed forefoot needs two separate steps. A 153 cm return to the next pad position needs more than one weight transfer. Breaking it into four shorter shuffles also gives each landing its own sound. This is a geometric check. The cadence still needs review with a boxing coach.

## Rendering and packaging

[MDN WebGL best practices](https://github.com/mdn/content/blob/main/files/en-us/web/api/webgl_api/webgl_best_practices/index.md) informed the resolution ceilings, batching and allocation checks. The colour pass now skips disabled effects. Gym activity is opt-in. Both distant partners share a draw and update at up to 15 Hz only after a healthy rendering sample. Tracking, motion reduction, battery saver and Performance suppress it. The optional activity still adds bag geometry. Check the side and first-person views on a real device before increasing defaults.

The offline core grew from 8,022,149 to 8,038,796 uncompressed bytes across g84–g87. Count each file named in the service worker once, excluding the duplicate root URL. All web runtime files including optional media, tracker and service worker total 150,212,280 bytes. These counts exclude documentation and test inputs. No downloaded footage, new third-party meshes, paid dependencies or hosted inference were added.

In g88 the same 120 core paths total 8,057,439 bytes, an increase of 18,643 uncompressed bytes. The runtime including optional downloads totals 150,230,923 bytes. These figures exclude regenerated model caches and graphics memory.

The g89 adaptive antialiasing change takes the same core to 8,058,159 bytes and the runtime to 150,231,643 bytes. The optional roster audit runs outside the shipped app. See the [fixed-resolution tests](validation.md) for performance and transition costs.

The g91 offline core totals 8,063,911 bytes. With optional downloads the runtime totals 150,237,395 bytes. The measurement utilities and test clips are outside the app.

The same 120 core paths total 8,066,340 bytes in g92, 8,068,930 in g93, 8,069,557 in g94, 8,070,237 in g95, 8,069,802 in g96, 8,072,737 in g97 and 8,074,031 in g98. The core grew to 8,077,239 bytes in g99. Adding the portrait module brought the count to 121 core paths. These total 8,084,156 bytes in g100, 8,086,623 in g101, 8,087,074 in g102, 8,088,485 in g103, 8,091,263 in g104, 8,092,414 in g105, 8,094,866 in g106 and 8,097,700 in g107. The same paths total 8,099,758 bytes in g108, 8,101,644 in g109, 8,103,849 in g110, 8,111,590 in g111 and 8,112,606 in g112. The latest complete runtime is 150,286,177 bytes including optional assets. The new motion tests and demonstration video are outside that download.

CORNER is a web app. These figures do not establish the size, signing status or review eligibility of an iOS package. Current Apple guidance could not be retrieved from this network. Before a store submission, verify the actual signed build and per-device download size against [App Store Connect](https://developer.apple.com/help/app-store-connect/reference/app-uploads/maximum-build-file-sizes/) and [review guidelines](https://developer.apple.com/app-store/review/guidelines/). Measure sustained frame pacing, tracking delay, memory and heat in full rounds on both older and current phones and tablets. Validate the motion with a qualified coach before adopting tighter performance or technique thresholds.
