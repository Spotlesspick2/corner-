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

## Pad holding as built (Dec 2026 pass)
- Mapping in the app: head punches use the crossover the user asked for (jab / lead hook -> holder's LEFT mitt,
  the pad on the boxer's right as he sees it; cross / rear hook -> holder's RIGHT mitt). Body shots stay on their own side.
- Holder guard ~140 cm high, chest width apart, elbows in: straights fed at shoulder-to-forehead height just
  outside the head (11-15 cm off centre, 36-40 cm in front), hooks turned in at 143 cm, 40 cm in front.
  The mitts no longer sit in front of the holder's face (face hidden 40% of the time before, 6% after; the rest is
  the through-the-guard drills). Sources: pressbooks.cuny.edu/homefitness/chapter/punch-mitts-and-focus-pads/,
  fitness.edu.au ("Get focused: improve your boxing pad holding technique"), blog.ringside.com/?p=745.
- After a pivot/angle call the holder squares up to the new angle first (~0.4 s turn) and the next feed waits
  ~0.3 s after that; end-of-rep reset brings him back to range so he never ends up inside the boxer.

## Sparring activity (what the bots aim for)
- Elite male amateurs: ~20 punches/min, ~1.4 actions/s, ~47 vertical hip movements (bounces/dips) per minute
  (doi:10.1123/ijspp.2013-0474). Elite women: ~16 punches/min, ~63 vertical movements/min (doi:10.1123/ijspp.2014-0133).
- Dunn et al. 2017 (doi:10.1371/journal.pone.0188675): ~77-80 punches per 3-min round, ~30 defensive actions per
  round; round 1 ~57 s bouncing and ~64 s stepping; bounce falls and the guard drops more in later rounds,
  clinching rises; winners are more accurate, volume alone does not predict the winner.
- Bot targets (punches/min at Olympic tier): Cuban counter-puncher 20, volume puncher 36, outboxer 18,
  counter-puncher 18, pressure inside fighter 32, shoulder-roll 16, all-rounder 25. Tiers scale the rate
  (beginner x0.5, club x0.7, national x0.88, Olympic x1, champion x1.08) and the foot speed (1.15 -> 0.8 of a step's time).
  No bot goes longer than ~3-9 s without throwing (shorter for busier styles).
- Pressure fighters walk forward behind a bob-and-weave rhythm and cut the ring with lateral steps that mirror
  the opponent (expertboxing.com/how-to-cut-off-the-ring, evolve-mma.com/blog/how-to-improve-ring-generalship-for-boxing/).
  Nobody stays on the ropes: a bot pinned there jabs or feints, then pivots/turns out toward the most open ring.

## Rhythm between punches (track.js RHYTHMS)
Bounce on the balls of the feet is small and relaxed (expertboxing.com/boxing-bounce-step-footwork-technique),
done in spells rather than constantly, and fades with fatigue (~35% smaller, hands ~4 cm lower by the late rounds).
Measured vertical movements/min at a 0.9 cm threshold: standard 41, holder 40, Cuban holder 76, Cuban 71,
Soviet 36, outboxer 71, pressure 53 (plus a 4 cm side-to-side weave), volume 42, counter 34 (in-out rock),
shoulder-roll 14 (a slow rock behind the lead shoulder instead of a bounce).

## Whole-body head movement (rig.js bodyShift, g20)
Slips, weaves and dips come from the legs and hips, not the neck: knees bend, hips shift, the torso tilts and the
guard rides with the face (evolve-mma.com/blog/how-to-bob-and-weave-in-boxing-step-by-step-guide/,
en.wikipedia.org/wiki/Bob_and_weave, titleboxing.com/news/boxing-terms-bob-weave, expertboxing.com/how-to-slip-punches,
evolve-mma.com/blog/mastering-upper-body-movement-in-boxing-for-better-defense-and-rhythm/,
evolve-mma.com/blog/beginners-guide-to-the-peekaboo-style/). bodyShift(dx, dy, dz) splits a head move into
hip ~40%, spine tilt, shoulder dip and guard ~90%. The weave follows a U under the punch.
You always watch him: during rolls and slips the gloves keep beside the face (guardRides) and in first person a
glove that drifts onto the line from the eyes to his head is eased just off it (render3d clearSight).

## What winners do (spar.js defence and movement weights)
- Women's world finals 2023 (Martusciello 2025, doi:10.3390/jfmk10030350): winners defend more with the feet
  (shift back 23% vs 17%, pivot 5.6% vs 0.9%), losers parry more (9.7% vs 3.6%); counters follow shifting back
  ~40% and trunk slips ~60% of the time; winners land more rear hooks and uppercuts.
- Chen 2026 (doi:10.1371/journal.pone.0359509): winners have better accuracy (~30%), defensive success, ring-centre
  control and output. Slimani 2017 review (doi:10.1519/JSC.0000000000001643): triple combinations and block-and-counter
  sequences favour winning.
- So better bots step and pivot more, parry less, counter off their defence, and take an angle after combinations
  (evolve-mma.com/blog/how-to-create-and-use-angles-in-boxing/, evolve-mma.com/blog/mastering-the-l-step-in-boxing-how-to-move-like-a-pro/,
  expertboxing.com/basic-boxing-footwork-strategy). His defence chance by level: 0.28/0.46/0.58/0.68/0.76.

## Champion craft: feints, draws, stance switches (g21)
- Feints should look like the start of the real punch (same shoulder, hip and knee), draw a reaction, and the real
  shot goes where the reaction opened: jab feint -> cross or under to the body; body feint (a level change) -> head;
  rear-shoulder twitch -> lead hook or jab; foot stamp -> jab; head feint -> counter. Top boxers feint a lot, double up,
  and use feints to cover a step to an angle; a counter-puncher drops his lead hand to draw a jab and counters it
  (evolve-mma.com/blog/10-essential-boxing-feints-and-how-to-use-them/, evolve-mma.com/blog/5-feints-to-add-to-your-boxing-arsenal/,
  expertboxing.com/5-feints-for-boxing-tricks). These are coaching sources, not measured studies.
- Switch-hitting: a stance change forces the opponent to recalculate range, angles and counters; it is done at
  distance (never in the pocket) because a fighter caught mid-switch is exposed (evolve-mma.com/blog/can-you-switch-stances-in-boxing/,
  boxrope.com/blogs/boxing/switch-hitter-study-guide).
- As built (champion): bots feint ~4-10 times a minute, my Automatic-mode boxer ~3-7 (a feint then the shot it set
  up, feints on the move, and the occasional draw); a feint that gets a reaction makes the next shot ~45% likelier to
  land. Two characters switch stance at the higher levels, about once a minute, from range, with a short shuffle step.

## First person (render3d renderFP)
The camera sits at the eyes (5 cm back from the face; the old 12 cm put my own shoulder in a corner
of the picture), my own body fades within 16 cm of the camera, and only a fifth of the head's roll reaches the
horizon (the eyes counter-roll). Peek-a-boo gloves sit on the cheekbones so his eyes stay visible; fighters' eyes
turn up through the brows (up to ~20 degrees) to stay on you with the chin down.
