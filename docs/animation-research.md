# Animation research notes (numbers used by the animation code)

Sources: biomechanics papers (DOIs given) and coaching guides. Coaching figures are conventions, not measurements.

## Focus mitts (orthodox boxer, orthodox holder)
- Mirror school (most common): jab / lead hook / lead uppercut -> holder's RIGHT mitt; cross / rear hook / rear uppercut -> holder's LEFT mitt. Hooks follow from geometry whatever school. Body shots: same mitt as the head version, lowered to the ribs, hook mitt turned in.
- Straights: about forehead height, just outside the holder's head, 5-10 cm (some say ~30 cm) in front, angled in 10-20 deg (some 45 deg). 1-2 mitt centres about 35-45 cm apart (shoulder / chest width).
- Hooks: mitt turned in ~80-90 deg (almost perpendicular to his body), eye height (head) or rib height (body), 10-15 cm in front of the shoulders, near the centre line.
- Uppercuts: palm to the floor, tilted up 10-30 deg, chin to chest height.
- Meet the punch: push 2-5 cm into it in the last ~80 ms, then give 3-6 cm over ~0.1 s, snap back. Never pull away.
- Holder stance: staggered, mirrored, elbows tucked. Sets range by stepping, not by reaching. Straights fed at medium range, hooks/uppercuts within arm's length. Usual distance with nobody attacking: 1-1.5 m.
- Angles: holder side-steps after a combination so the boxer must re-angle. Return fire: high left hook to duck, a right after the jab, a left hook after the 1-2.
- Check hook: the holder advances, the boxer pivots on the lead foot (rear foot swings 45-90 deg), the hook lands on the holder's right mitt, and the holder walks past the boxer's old spot.

## Guards and stance
- High guard: gloves at the cheekbones/temples, 0-5 cm in front of the face, 3-8 cm gap, eyes visible over/through; elbows in front of the short ribs; chin down.
- Philly shell: lead arm across the torso at rib/abdomen height, fist under the rear elbow; rear glove on the chin; lead shoulder up, chin behind it; more bladed, slight lean back.
- Long guard: lead arm out framing, rear hand at the chin. Hands-low: lead at the waist, rear at the chin.
- Feet 45-60 cm apart; weight 50/50 to 60/40; front toe ~15 deg in, rear ~45 deg, rear heel up. Knees ~35-40 deg flexed at impact.
- Bounce: ~0.8-0.9 Hz, 1-5 cm.

## Punch timing and chain (experienced boxers)
- Guard to contact: jab 117 ms, cross 111, rear hook 91, uppercut 71; retraction 170-260 ms. Whole-body (from knee load): jab ~0.44 s, cross ~0.67 s. Hooks ~34% slower overall than straights.
- Peak fist speed: jab ~6.8 m/s, cross 7.3-8.5, hook 11-12, uppercut 10-11. Speed peaks 8-21 ms before contact.
- Sequence: hip -> shoulder -> elbow -> wrist. Pelvis starts forward while the trunk is still loaded back; trunk starts at ~70% of punch time and peaks at impact.
- Trunk rotation range: jab 43 deg, cross 73 deg. Elbow at impact: cross 113 deg, hook 117, uppercut 100. Hook: upper arm raised to ~90 deg.
- Centre of mass on a cross: ~12 cm forward, 6-9 cm sideways, 4-5 cm vertical.
- Foot load at impact (lead/rear): cross 61/39, hook 59/41, uppercut 50/50. Cross: rear heel up, toes turn ~45 deg.
- Head flexed 21-24 deg at impact. Jab: lead shoulder rolls up over the chin, rear hand stays at the chin, head not past the lead foot.

## Defence and footwork
- Defensive movements: centre of mass moves 23-26 cm at 1.1-1.3 m/s, each move ~0.17-0.23 s.
- Slip: head 5-10 cm off line, knees bent, torso turns, slight pivot on the rear foot.
- Roll: bend at the knees; the head drops ~20-30 cm on a U path to the outside; a small step on each roll.
- Catch/parry: rear hand travels 7.5-12.5 cm with ~90 deg wrist turn, straight back to guard.
- Steps: step-and-drag 5-8 cm per small step; pivots 45-90 deg. L-step: lead foot back, side, forward, pivot. Pace: ~1.4-1.55 actions per second.

## Reaction and scale
- Simple visual reaction: boxers ~220 ms; a rear straight in reply ~310 ms (390 ms when tired). Choice reaction to a step: use 300-400 ms plus movement time.
- 16 oz glove ~30 x 16 x 12 cm (about head width; ~1.3x chin-to-crown). Mitts 25-33 x 17.5-20 x 5 cm.
- Head: 19.7 cm long, 15.2 cm wide, ~22 cm chin-to-crown. Shoulders: 41.6 cm (bones), 51 cm (deltoids). Reach ~1.04 x height.

Key papers: doi 10.3390/s21237882 (phase durations), 10.3389/fspor.2020.598861 (elite vs junior kinematics), 10.3389/fspor.2024.1441470 (CoM, chain), 10.1186/s13102-026-01738-1 (jab/cross trunk), 10.1186/s13102-026-01693-x (defence), 10.3390/sports6020045 (reaction).

## Checked in the engine (Dec 2026)

Measured with the real (MakeHuman) body, head offset from the guard at impact, high guard:
slip 15-20 cm across and 10 cm down; roll 21 cm down and 14-20 cm across on a U path; pull 24-27 cm back;
shoulder roll 17 cm back behind the lead shoulder. Each reaches 30%->peak in 0.10-0.16 s (whole move
~0.2 s). Footwork: steps 32 cm (side-steps 38) in 0.32-0.40 s, pivots 57-90 deg, lead foot first going
forward and rear first going back (step-and-drag). tests/defence.test.js keeps the defence ranges.
