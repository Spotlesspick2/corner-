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

A straight path between the endpoints of a quarter turn follows a chord. Halfway around a 90° turn, a radius of 60.91 cm became 43.07 cm. In the original high guard, the ball of the lead foot also travelled about 2.95 cm as the heel turned. Reconstruct the heel position around the intended contact point, rotate the rear foot around that point and let its height follow a squared sine. This gives zero lift speed at departure and landing. The radius is preserved in the unchanged-stance check. A change of stance still uses its authored endpoints.

Joint positions alone missed a second defect. With the previous fixed ankle angle, the player's actual sole extended about 2.94 cm under the floor in guard. The offline audit now applies the skeleton transforms to the finished boot geometry and compares each lowest point to the requested clearance. In the tested stance, steps, pivots and cross the player stays within 0.1 cm. The check covers vertical contact. Horizontal contact of the full deforming sole, transitions with simultaneous attacks and each athlete's preferred stance still need visual review.

## Rendering and packaging

[MDN WebGL best practices](https://github.com/mdn/content/blob/main/files/en-us/web/api/webgl_api/webgl_best_practices/index.md) informed the resolution ceilings, batching and allocation checks. The colour pass now skips disabled effects. Gym activity is opt-in. Both distant partners share a draw and update at up to 15 Hz only after a healthy rendering sample. Tracking, motion reduction, battery saver and Performance suppress it. The optional activity still adds bag geometry. Check the side and first-person views on a real device before increasing defaults.

The offline core grew from 8,022,149 to 8,038,796 uncompressed bytes across g84–g87. Count each file named in the service worker once, excluding the duplicate root URL. All web runtime files including optional media, tracker and service worker total 150,212,280 bytes. These counts exclude documentation and test inputs. No downloaded footage, new third-party meshes, paid dependencies or hosted inference were added.

In g88 the same 120 core paths total 8,057,439 bytes, an increase of 18,643 uncompressed bytes. The runtime including optional downloads totals 150,230,923 bytes. These figures exclude regenerated model caches and graphics memory.

The g89 adaptive antialiasing change takes the same core to 8,058,159 bytes and the runtime to 150,231,643 bytes. The optional roster audit runs outside the shipped app. See the [fixed-resolution tests](validation.md) for performance and transition costs.

The g91 offline core totals 8,063,911 bytes. With optional downloads the runtime totals 150,237,395 bytes. The measurement utilities and test clips are outside the app.

CORNER is a web app. These figures do not establish the size, signing status or review eligibility of an iOS package. Current Apple guidance could not be retrieved from this network. Before a store submission, verify the actual signed build and per-device download size against [App Store Connect](https://developer.apple.com/help/app-store-connect/reference/app-uploads/maximum-build-file-sizes/) and [review guidelines](https://developer.apple.com/app-store/review/guidelines/). Measure sustained frame pacing, tracking delay, memory and heat in full rounds on both older and current phones and tablets. Validate the motion with a qualified coach before adopting tighter performance or technique thresholds.
