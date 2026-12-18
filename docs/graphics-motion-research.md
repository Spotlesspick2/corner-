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

## Rendering and packaging

[MDN WebGL best practices](https://github.com/mdn/content/blob/main/files/en-us/web/api/webgl_api/webgl_best_practices/index.md) informed the resolution ceilings, batching and allocation checks. The colour pass now skips disabled effects. Gym activity is opt-in. Both distant partners share a draw and update at up to 15 Hz only after a healthy rendering sample. Tracking, motion reduction, battery saver and Performance suppress it. The optional activity still adds bag geometry. Check the side and first-person views on a real device before increasing defaults.

The offline core grew from 8,022,149 to 8,038,796 uncompressed bytes across g84–g87. Count each file named in the service worker once, excluding the duplicate root URL. All web runtime files including optional media, tracker and service worker total 150,212,280 bytes. These counts exclude documentation and test inputs. No downloaded footage, new third-party meshes, paid dependencies or hosted inference were added.

In g88 the same 120 core paths total 8,057,439 bytes, an increase of 18,643 uncompressed bytes. The runtime including optional downloads totals 150,230,923 bytes. These figures exclude regenerated model caches and graphics memory.

The g89 adaptive antialiasing change takes the same core to 8,058,159 bytes and the runtime to 150,231,643 bytes. The optional roster audit runs outside the shipped app. See the [fixed-resolution tests](validation.md) for performance and transition costs.

The g91 offline core totals 8,063,911 bytes. With optional downloads the runtime totals 150,237,395 bytes. The measurement utilities and test clips are outside the app.

The same 120 core paths total 8,066,340 bytes in g92, 8,068,930 in g93, 8,069,557 in g94, 8,070,237 in g95, 8,069,802 in g96, 8,072,737 in g97 and 8,074,031 in g98. The latest complete runtime is 150,247,515 bytes including optional assets. The new motion tests and demonstration video are outside that download.

CORNER is a web app. These figures do not establish the size, signing status or review eligibility of an iOS package. Current Apple guidance could not be retrieved from this network. Before a store submission, verify the actual signed build and per-device download size against [App Store Connect](https://developer.apple.com/help/app-store-connect/reference/app-uploads/maximum-build-file-sizes/) and [review guidelines](https://developer.apple.com/app-store/review/guidelines/). Measure sustained frame pacing, tracking delay, memory and heat in full rounds on both older and current phones and tablets. Validate the motion with a qualified coach before adopting tighter performance or technique thresholds.
