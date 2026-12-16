// CONDITIONING CAMP · Soviet school (Uzbek / Kazakh amateur programme style). Editable content: every exercise
// (how, cues, the common mistakes, a harder progression, hard foot contacts) and the 11 fixed sessions. The engine
// (js/core/camp.js) turns a session into a timed plan the coach runs live; demos are in data/exdemos.js.
//
// How the school works: build all-round fitness first (GPP), then turn it into boxing fitness (SPP). Speed,
// reaction and coordination are trained FRESH, with short maximal efforts and full rest, so every rep is at top
// speed: the set stops when speed drops. Lots of coordination and agility, hills and stairs, pulse-controlled
// intervals and a daily diary.
//
// contacts: hard foot contacts (jumps and landings) for the weekly jump budget: perRep, or perSec for timed work.

export const EXERCISES = {
  // ---------- warm-up and mobility (the athlete's own routine) ----------
  jog: { name: 'Easy jog', how: 'Relaxed running pace: you can talk in full sentences.', cues: ['Tall posture, relaxed shoulders.', 'Quiet, light feet.', 'Breathe through the nose if you can.'], mistakes: ['Starting too fast: this is a warm-up, not a race.'], harder: 'Add a few 10-second strides in the last minutes.' },
  jogSpot: { name: 'Jog on the spot', how: 'Light jog in place, arms loose, building to quick feet.', cues: ['On the balls of your feet.', 'Shake the arms out.', 'Build the pace slowly.'], mistakes: ['Flat-footed stomping.'], harder: 'Finish with 10 seconds of fast feet.' },
  skipping: { name: 'Fast skipping', how: 'Basic bounce or boxer skip at a fast, steady rhythm.', cues: ['Wrists turn the rope, not the arms.', 'Two centimetres off the floor.', 'Stay on the balls of your feet.'], mistakes: ['Jumping too high.', 'Big arm circles.'], harder: 'Add double-unders or crossovers (these count as jumps).' },
  ankleRock: { name: 'Knee-to-wall ankle rocks', how: 'Half-kneeling facing a wall, front foot a hand-width away. Drive the knee over the toes to touch the wall, heel down.', cues: ['Heel stays glued to the floor.', 'Knee tracks over the middle toes.', 'Slow in, slow out.'], mistakes: ['Heel lifting.', 'Knee caving inward.'], harder: 'Move the foot a little further from the wall.', sides: true },
  couchStretch: { name: 'Couch stretch', how: 'Back knee on the floor against a wall or sofa, shin up the wall, front foot planted. Squeeze the glute and stand the body tall.', cues: ['Squeeze the back glute.', 'Ribs down, tuck the hips.', 'Breathe out and sink.'], mistakes: ['Arching the lower back.', 'Leaning forward over the front knee.'], harder: 'Bring the torso fully upright and reach the arm overhead.', sides: true },
  threadNeedle: { name: 'Thread the needle', how: 'On hands and knees, reach one arm under the body and along the floor, then open it to the ceiling.', cues: ['Follow the hand with your eyes.', 'Hips stay over the knees.', 'Breathe out as you reach under.'], mistakes: ['Shifting the hips to one side.'], harder: 'Hold the open position for three breaths.', sides: true },
  hamstring: { name: 'Hamstring stretch', how: 'Heel on the floor in front, leg straight, toes up. Hinge forward from the hips with a long back.', cues: ['Flat back, chest forward.', 'Hinge from the hips.', 'Toes pulled up.'], mistakes: ['Rounding the back to reach lower.', 'Bending the front knee.'], harder: 'Heel on a low step.', sides: true },
  pecStretch: { name: 'Doorway pec stretch', how: 'Forearm on the door frame, elbow at shoulder height. Step through and turn gently away.', cues: ['Elbow at shoulder height.', 'Shoulder blade down and back.', 'Gentle: a stretch, not pain.'], mistakes: ['Shrugging the shoulder.', 'Twisting the lower back instead.'], harder: 'Raise the elbow a little higher.', sides: true },
  deepSquat: { name: 'Deep squat hold', how: 'Feet shoulder-width, toes slightly out. Sit all the way down between the heels, chest up, elbows pushing the knees out.', cues: ['Heels down.', 'Chest up, long spine.', 'Elbows push the knees out.'], mistakes: ['Heels lifting.', 'Collapsing the chest.'], harder: 'Shift slowly from side to side at the bottom.' },
  cossack: { name: 'Cossack squat', how: 'Wide stance. Sit down onto one leg, the other straight with toes up; switch sides through the middle.', cues: ['Heel of the bent leg down.', 'Chest up.', 'Slow and controlled.'], mistakes: ['Knee falling inward.', 'Bouncing at the bottom.'], harder: 'Hold a 1 kg dumbbell in front of the chest.', sides: true },
  diagReach: { name: 'Slow diagonal reach', how: 'Standing tall, reach one hand up and across to the opposite side, then sweep it down to the opposite foot.', cues: ['Slow, full range.', 'Rotate through the ribs.', 'Breathe out on the reach down.'], mistakes: ['Rushing it.'], harder: 'Add a lunge step on the reach down.', sides: true },
  // ---------- speed and reaction ----------
  reactStart: { name: 'Reaction start', how: 'Stand in your stance, loose. On the signal, explode into three fast steps forward and finish with a sharp 1-2.', cues: ['Loose before the signal, explode on it.', 'First step short and fast.', 'Hands stay up as you go.'], mistakes: ['Guessing the signal.', 'A big first step that slows you down.'], harder: 'Start from a different position: square, kneeling or facing away.' },
  directionCalls: { name: 'Direction calls', how: 'On each call, move straight away: LEFT, RIGHT, BACK, or PIVOT off the lead foot. Back to the middle between calls.', cues: ['React, then reset.', 'Short, sharp steps.', 'Never cross your feet.'], mistakes: ['Big slow steps.', 'Dropping the hands to move.'], harder: 'Throw a 1-2 after every move.' },
  maxStraights: { name: 'Max-speed straights', how: 'Straight punches, 1-2-1-2, as fast as you can for six seconds. Every punch fully extended, snapped back.', cues: ['Snap, not push.', 'Breathe out on every punch.', 'Fast hands, relaxed shoulders.'], mistakes: ['Short-arming to go faster.', 'Tensing the shoulders.'], harder: 'Hold 1 kg dumbbells, then go without them straight after.' },
  // ---------- speed-strength ----------
  chestPass: { name: 'Med-ball chest pass', how: 'Square to a wall, ball at the chest. Step and throw it into the wall as hard as you can, catch the rebound.', cues: ['Explode from the legs and chest together.', 'Full extension, thumbs down at the end.', 'Reset fully between reps.'], mistakes: ['Throwing with the arms only.', 'Rushing the reps.'], harder: 'From the boxing stance, rear hand driving like a cross.', kit: 'Medicine ball 3–4 kg, solid wall' },
  rotThrow: { name: 'Rotational throw', how: 'Side-on to the wall in your stance. Load the back hip, then turn and throw the ball into the wall like a hook.', cues: ['The hip turns first, the arms last.', 'Pivot the back foot.', 'Throw THROUGH the wall.'], mistakes: ['Arm throw with no hip turn.', 'Bending at the waist.'], harder: 'A heavier ball or a step into the throw.', sides: true, kit: 'Medicine ball 3–4 kg, solid wall' },
  overheadSlam: { name: 'Overhead slam', how: 'Ball overhead on your toes, then slam it into the floor as hard as you can, hinging at the hips.', cues: ['Get tall first.', 'Abs crunch, arms follow.', 'Catch the bounce or pick it up with a flat back.'], mistakes: ['Rounding the back to pick it up.', 'Arms only.'], harder: 'Add a jump at the top (counts as a jump).', kit: 'Slam ball 4–6 kg' },
  boxJump: { name: 'Box jump', how: 'Quarter squat and arm swing, jump onto the box, land softly in a half squat. Step down, never jump down.', cues: ['Land soft and quiet.', 'Knees over the toes.', 'Step down every time.'], mistakes: ['A box so high you land in a deep squat.', 'Jumping down.'], harder: 'From a pause at the bottom (no counter-movement).', contacts: { perRep: 1 }, kit: 'Plyo box 40–60 cm' },
  // ---------- general physical preparation ----------
  pressUp: { name: 'Press-ups', how: 'Hands under the shoulders, body straight from head to heels. Chest to a fist from the floor, then press up.', cues: ['One straight line, head to heels.', 'Elbows at 45 degrees.', 'Full range every rep.'], mistakes: ['Hips sagging.', 'Half reps.'], harder: 'Clap press-ups, or feet raised.' },
  squatJump: { name: 'Squat jumps', how: 'Squat to thighs near parallel, jump straight up, land soft and go straight into the next one.', cues: ['Land quietly.', 'Knees track over the toes.', 'Arms drive the jump.'], mistakes: ['Landing stiff-legged.', 'Knees caving in.'], harder: 'Tuck jumps.', contacts: { perSec: 0.5 } },
  pullUp: { name: 'Pull-ups', how: 'Hang with straight arms, pull the chest to the bar, lower all the way under control.', cues: ['Shoulder blades down first.', 'Chest to the bar.', 'No swinging.'], mistakes: ['Kipping and swinging.', 'Half reps.'], harder: 'Slow three-second lowering.', kit: 'Pull-up bar' },
  burpee: { name: 'Burpees', how: 'Squat, hands down, jump the feet back to a plank, chest to the floor, jump the feet in, jump up.', cues: ['Chest to the floor.', 'Fast feet in.', 'Small jump, land soft.'], mistakes: ['Sagging hips in the plank.'], harder: 'Add a tuck jump.', contacts: { perSec: 0.35 } },
  sitUp: { name: 'Sit-ups', how: 'Knees bent, feet flat. Curl up to sitting, lower slowly back down.', cues: ['Curl up one vertebra at a time.', 'Lower slowly.', 'Breathe out on the way up.'], mistakes: ['Yanking on the neck.'], harder: 'Hold a 1 kg dumbbell at the chest.' },
  lunge: { name: 'Walking lunges', how: 'Long step, back knee to just above the floor, front shin vertical, drive up into the next step.', cues: ['Tall torso.', 'Front knee over the ankle.', 'Push through the front heel.'], mistakes: ['Short steps that push the knee past the toes.'], harder: 'Wear the 2 kg ankle weights or hold 1 kg dumbbells.' },
  stepUp: { name: 'Step-ups', how: 'One foot on a step or box, drive up to standing tall, step down under control. Alternate legs.', cues: ['Push through the top foot.', 'Stand fully tall.', 'Control the step down.'], mistakes: ['Pushing off the bottom foot.'], harder: 'A higher step or ankle weights.', kit: 'Box, bench or stair' },
  plank: { name: 'Plank', how: 'On the forearms and toes, body straight, abs braced.', cues: ['Squeeze the glutes.', 'Brace like you are about to take a body shot.', 'Breathe.'], mistakes: ['Hips too high or sagging.', 'Holding the breath.'], harder: 'Lift one foot, then swap.' },
  // ---------- boxing-specific (bag, shadow, rope) ----------
  bagStraights: { name: 'Bag straights', how: 'Fast 1-2s on the heavy bag, all out, punches turned over.', cues: ['Fast, not just hard.', 'Turn every punch over.', 'Hands back to the face.'], mistakes: ['Pushing the bag instead of snapping.'], harder: 'Double up the jab.', kit: 'Heavy bag' },
  shadowSpeed: { name: 'Shadowboxing at speed', how: 'Combinations at full speed with constant feet: in, out, angles.', cues: ['Fast feet, fast hands.', 'Defend after every combination.', 'Never stay in front.'], mistakes: ['Standing still to punch.'], harder: 'Hold 1 kg dumbbells for the first half.' },
  ropeSlips: { name: 'Slips under the rope', how: 'A rope at shoulder height. Move along it slipping and rolling under it, staying in your stance.', cues: ['Bend the knees, not the waist.', 'Eyes forward the whole time.', 'Hands up.'], mistakes: ['Bending at the waist and looking at the floor.'], harder: 'Throw a punch after every roll.', kit: 'A rope or band at shoulder height' },
  bagHooks: { name: 'Bag hooks', how: 'Lead and rear hooks to the bag, head and body, all out.', cues: ['Turn the hip, not the arm.', 'Elbow at shoulder height on the head hook.', 'Bend the knees for the body.'], mistakes: ['Winding up the hook.'], harder: 'Hook-hook-hook on the same side.', kit: 'Heavy bag' },
  inOut: { name: 'In-and-out footwork', how: 'Bounce in to range and straight back out, fast, staying in your stance.', cues: ['Push off the back foot to go in.', 'Push off the front foot to come out.', 'Same stance width all the time.'], mistakes: ['Crossing or dragging the feet.'], harder: 'Add a jab on the way in.' },
  allOut: { name: 'All-out punches', how: 'Everything left: any punches, full speed, full commitment.', cues: ['Empty the tank.', 'Breathe out on every punch.', 'Hands up when you’re tired.'], mistakes: ['Slapping when tired: keep the fists tight on impact.'], harder: 'Go on the bag.' },
  bagRound: { name: 'Heavy bag at competition pace', how: 'Three minutes at the pace you fight at: jab, move, combinations, angles. Surge for 10 seconds every 30.', cues: ['Fight the bag, don’t just hit it.', 'Move after every combination.', 'Surge when I call it.'], mistakes: ['Standing still and loading up.'], harder: 'Surge for 15 seconds.', kit: 'Heavy bag' },
  maxOutput: { name: 'Max output on the bag', how: 'One minute, as many punches as you can, all clean and turned over.', cues: ['Fast straight punches.', 'Breathe.', 'Keep your shape.'], mistakes: ['Arm-punching with no legs.'], harder: 'Finish each minute with 10 seconds of body shots.', kit: 'Heavy bag' },
  // ---------- coordination and agility ----------
  wallBall: { name: 'Tennis ball against a wall', how: 'Throw a tennis ball against a wall and catch it, alternating hands. Stay in your stance.', cues: ['Watch the ball into the hand.', 'Soft hands.', 'Speed up when it gets easy.'], mistakes: ['Only using the good hand.'], harder: 'Two balls, or close one eye.', kit: 'Tennis ball, wall' },
  juggle: { name: 'Juggling 2 balls', how: 'Two balls in one hand, or one in each hand crossing. Keep it going.', cues: ['Throw to eye height.', 'Eyes on the top of the arc.', 'Relax.'], mistakes: ['Throwing too low and rushing.'], harder: 'Three balls.', kit: '2 tennis balls' },
  dropCatch: { name: 'Drop-and-catch reaction', how: 'Hold a ball out at shoulder height in each hand. On the call, drop that ball and snatch it before it hits the floor.', cues: ['Stay loose.', 'Snatch it, palm down.', 'Eyes forward, not on the ball.'], mistakes: ['Squeezing the ball tight before the call.'], harder: 'Catch it with the other hand.', kit: '2 tennis balls' },
  ladder: { name: 'Speed ladder', how: 'Run the called pattern through the ladder: quick feet, light contacts.', cues: ['Arms move with the feet.', 'Quick, light, quiet.', 'Quality first, then speed.'], mistakes: ['Looking down the whole time.', 'Hitting the rungs.'], harder: 'Finish each run with a 1-2.', kit: 'Speed ladder' },
  forwardRoll: { name: 'Forward roll', how: 'Squat, hands down, tuck the chin to the chest and roll over the back of the shoulders to standing.', cues: ['Chin tucked.', 'Round like a ball.', 'Stand up without the hands.'], mistakes: ['Rolling on the head.'], harder: 'From standing, into a jump.', soft: true },
  backwardRoll: { name: 'Backward roll', how: 'Squat, sit back, hands by the ears, roll over and push with the hands to land on the feet.', cues: ['Hands by the ears, palms up.', 'Stay round.', 'Push the floor away.'], mistakes: ['Rolling over the neck.'], harder: 'Finish in your stance.', soft: true },
  cartwheel: { name: 'Cartwheel', how: 'Hand, hand, foot, foot in a straight line, legs wide over the top.', cues: ['Look at the floor between your hands.', 'Straight line.', 'Legs wide and straight.'], mistakes: ['Bent arms.'], harder: 'One-handed.', sides: true, soft: true },
  handstand: { name: 'Wall handstand hold', how: 'Kick up to a handstand with the heels on the wall, arms locked, body straight.', cues: ['Push the floor away.', 'Squeeze the legs together.', 'Look at the floor between the hands.'], mistakes: ['Banana back.', 'Bent arms.'], harder: 'Chest to the wall (walk the feet up).', soft: true, kit: 'Wall, soft surface' },
  // ---------- running ----------
  hillSprint: { name: 'Hill or stair sprint', how: 'Twenty seconds hard up the hill or stairs, then walk back down to recover.', cues: ['Drive the knees.', 'Pump the arms.', 'Lean into the hill.'], mistakes: ['Over-striding.'], harder: 'Up to ten sprints.' },
  run: { name: 'Cross-country run', how: 'Easy running on grass or trails; faster bursts when I call them.', cues: ['Easy pace, conversational.', 'Light, quick steps.', 'Relax the shoulders.'], mistakes: ['Going too fast in the easy parts.'], harder: 'Longer bursts.' },
  // ---------- the Soviet press circuit (core and neck) ----------
  kneeRaise: { name: 'Hanging knee raises', how: 'Hang from a bar, curl the knees up to the chest, lower slowly. No swinging.', cues: ['Curl the pelvis up.', 'Lower slowly.', 'Quiet body.'], mistakes: ['Swinging.'], harder: 'Straight legs.', kit: 'Pull-up bar' },
  vUp: { name: 'V-ups', how: 'Lying flat, lift arms and legs together to touch the toes, lower under control.', cues: ['Arms and legs together.', 'Lower slowly.', 'Breathe out on the way up.'], mistakes: ['Bending the knees a lot.'], harder: 'Ankle weights.' },
  russianTwist: { name: 'Russian twists (1 kg)', how: 'Sit back with the feet up, turn the dumbbell from hip to hip.', cues: ['Turn the shoulders, not just the arms.', 'Chest up.', 'Feet off the floor.'], mistakes: ['Rounding the back.'], harder: 'Heavier, or slower.', kit: '1 kg dumbbell' },
  backExt: { name: 'Back extensions', how: 'Face down, hands by the ears, lift the chest and legs off the floor, hold, lower.', cues: ['Squeeze the glutes.', 'Long neck, eyes down.', 'Lift, hold, lower.'], mistakes: ['Cranking the neck back.'], harder: 'Arms straight out in front.' },
  sidePlank: { name: 'Side plank', how: 'On one forearm, feet stacked, body in a straight line.', cues: ['Hips high.', 'Straight line.', 'Breathe.'], mistakes: ['Hips sagging.'], harder: 'Lift the top leg.', sides: true },
  neckFront: { name: 'Neck isometric: forward', how: 'Hand on the forehead. Push the head into the hand, the hand pushes back: no movement.', cues: ['Gentle at first.', 'No movement.', 'Breathe.'], mistakes: ['Jerking: build the pressure slowly.'], harder: 'Harder push.' },
  neckBack: { name: 'Neck isometric: back', how: 'Hands behind the head. Push the head back into them: no movement.', cues: ['Chin level.', 'Build the pressure slowly.', 'Breathe.'], mistakes: ['Arching the back.'], harder: 'Harder push.' },
  neckSide: { name: 'Neck isometric: sides', how: 'Hand on the side of the head. Push into it: no movement. Then the other side.', cues: ['Ear toward the shoulder, but don’t move.', 'Shoulders down.', 'Breathe.'], mistakes: ['Shrugging.'], harder: 'Harder push.', sides: true },
  // ---------- no-equipment (home) versions: the same job with nothing but the floor ----------
  plyoPush: { name: 'Explosive press-ups', how: 'Lower under control, then push the floor away so hard your hands leave it. Land soft with bent elbows and reset.', cues: ['Push the floor away.', 'Land soft, elbows bent.', 'Reset fully between reps.'], mistakes: ['Grinding slow reps.', 'Sagging hips.'], harder: 'Add a clap in the air.' },
  rotPower: { name: 'Rotational power turns', how: 'The med-ball throw without the ball. In your stance, load the back hip, then turn through as fast as you can, hands flying across like a hook, and freeze.', cues: ['The hip turns first, the arms last.', 'Pivot the back foot.', 'Freeze at the end.'], mistakes: ['Arms only, hips still.', 'Losing balance at the end.'], harder: 'Step into the turn.', sides: true },
  broadJump: { name: 'Standing broad jumps', how: 'Swing the arms, jump forward as far as you can and stick the landing in a half squat. Walk back and reset.', cues: ['Swing hard, then jump.', 'Stick the landing.', 'Land quietly.'], mistakes: ['Landing with straight legs.', 'Rushing the next rep.'], harder: 'Two jumps in a row.', contacts: { perRep: 1 } },
  pauseJump: { name: 'Pause squat jumps', how: 'Squat to a quarter, hold two seconds, then jump as high as you can. Land soft and stand up. No bounce.', cues: ['Hold, then explode.', 'Land soft and quiet.', 'Knees over the toes.'], mistakes: ['Dipping before the jump.', 'Landing stiff.'], harder: 'Tuck the knees at the top.', contacts: { perRep: 1 } },
  proneY: { name: 'Prone Y-pulls', how: 'Face down, arms forward in a Y. Lift the chest and arms, pull the elbows down to the ribs like a pull-up, reach back out, lower.', cues: ['Squeeze the shoulder blades.', 'Thumbs up.', 'Slow and controlled.'], mistakes: ['Lifting with the neck.', 'Rushing.'], harder: 'Hold the top for three seconds each rep.' },
  reverseLunge: { name: 'Reverse lunges', how: 'Step back into a lunge, back knee just off the floor, drive through the front foot to stand. Alternate legs.', cues: ['Front heel down.', 'Chest up.', 'Drive through the front foot.'], mistakes: ['Front knee caving in.'], harder: 'Pause at the bottom.' },
  ghostSkip: { name: 'Skipping without a rope', how: 'The same rhythm as the rope: small bounces on the balls of the feet, wrists turning an imaginary rope.', cues: ['Turn the wrists.', 'Two centimetres off the floor.', 'Stay light.'], mistakes: ['Jumping too high.', 'Flat feet.'], harder: 'Boxer skip, side to side.' },
  shadowStraights: { name: 'Shadow straights', how: 'Fast 1-2s in the air, all out. Snap every punch back without locking the elbow.', cues: ['Fast, not just hard.', 'Snap back to the face.', 'Don’t lock the elbow.'], mistakes: ['Throwing to full lock (hurts the elbow).'], harder: 'Double up the jab.' },
  shadowHooks: { name: 'Shadow hooks', how: 'Lead and rear hooks, head and body, all out in the air.', cues: ['Turn the hip, not the arm.', 'Elbow at shoulder height.', 'Bend the knees for the body.'], mistakes: ['Winding up the hook.'], harder: 'Hook-hook-hook on the same side.' },
  lineSlips: { name: 'Slips under an imaginary line', how: 'Picture a rope at shoulder height. Move along it slipping and rolling under it, staying in your stance.', cues: ['Bend the knees, not the waist.', 'Eyes forward.', 'Hands up.'], mistakes: ['Bending at the waist.'], harder: 'Punch after every roll.' },
  shadowRound: { name: 'Shadow round at fight pace', how: 'Three minutes at the pace you fight at: jab, move, combinations, angles. Surge for 10 seconds every 30.', cues: ['Fight an opponent, not the air.', 'Move after every combination.', 'Surge when I call it.'], mistakes: ['Standing still.'], harder: 'Surge for 15 seconds.' },
  shadowOutput: { name: 'Max output in the air', how: 'One minute, as many clean punches as you can, snapped back, feet under you.', cues: ['Fast straight punches.', 'Breathe.', 'Keep your shape.'], mistakes: ['Arms only.', 'Locking the elbows.'], harder: 'Finish with 10 seconds of body shots.' },
  crossTaps: { name: 'Cross-body taps', how: 'Lift a knee and touch it with the opposite hand, then the other side. Build the speed while keeping the rhythm.', cues: ['Opposite hand, opposite knee.', 'Stay tall.', 'Speed up when it’s easy.'], mistakes: ['Losing the rhythm.'], harder: 'Change the pattern: two left, one right.' },
  heelTaps: { name: 'Behind-the-back heel taps', how: 'Kick a heel up behind you and touch it with the opposite hand, then the other side. Quick and light.', cues: ['Opposite hand behind.', 'Light on the feet.', 'Keep the rhythm.'], mistakes: ['Looking down.'], harder: 'Front tap, back tap, alternate.' },
  callTouch: { name: 'Call-and-touch reaction', how: 'In your stance. On LEFT or RIGHT, drop and touch the floor with that hand, then straight back to guard.', cues: ['Stay loose.', 'Bend the knees to get down.', 'Back to guard fast.'], mistakes: ['Guessing early.', 'Bending at the waist.'], harder: 'Touch with the other hand.' },
  floorLadder: { name: 'Floor-line ladder', how: 'Use floor tiles, boards or two socks 40 cm apart as the rungs. Run the called pattern with quick, light feet.', cues: ['Arms move with the feet.', 'Quick, light, quiet.', 'Quality first, then speed.'], mistakes: ['Looking down the whole time.'], harder: 'Finish each run with a 1-2.' },
  bearCrawl: { name: 'Bear crawl', how: 'On hands and toes, knees just off the floor. Crawl forward, opposite hand and foot together, back flat.', cues: ['Knees low.', 'Back flat.', 'Opposite hand and foot.'], mistakes: ['Hips high in the air.'], harder: 'Crawl backward too.' },
  crabWalk: { name: 'Crab walk', how: 'Sit, hands behind you, lift the hips. Walk backward on hands and feet, hips up.', cues: ['Hips up.', 'Fingers point back.', 'Small steps.'], mistakes: ['Sitting the hips down.'], harder: 'Lift one leg as you go.' },
  inchworm: { name: 'Inchworms', how: 'Stand, fold forward, walk the hands out to a plank, then walk the feet up to the hands and stand.', cues: ['Legs as straight as you can.', 'Flat plank at the front.', 'Small steps.'], mistakes: ['Sagging hips in the plank.'], harder: 'Add a press-up in the plank.' },
  pikeHold: { name: 'Pike hold', how: 'Hands and feet on the floor, hips high like an upside-down V. Push the floor away, head between the arms.', cues: ['Push the floor away.', 'Heels toward the floor.', 'Breathe.'], mistakes: ['Shrugging the shoulders.'], harder: 'Walk the feet closer to the hands.' },
  lyingKnee: { name: 'Lying knee raises', how: 'On your back, hands by your sides. Curl the knees to the chest, lifting the hips, then lower slowly.', cues: ['Curl the pelvis up.', 'Lower slowly.', 'Lower back on the floor.'], mistakes: ['Swinging the legs.'], harder: 'Straight legs.' },
  twistBW: { name: 'Russian twists (no weight)', how: 'Sit back with the feet up, hands together, turn from hip to hip.', cues: ['Turn the shoulders, not just the arms.', 'Chest up.', 'Feet off the floor.'], mistakes: ['Rounding the back.'], harder: 'Slower, or hold a full water bottle.' },
  airSquat: { name: 'Bodyweight squats', how: 'Feet shoulder-width, sit back and down to a comfortable depth, chest up, stand tall. Smooth and controlled.', cues: ['Chest up.', 'Knees track over the toes.', 'Stand all the way up.'], mistakes: ['Heels lifting.', 'Knees caving in.'], harder: 'A three-second lowering.' },
  mountainClimber: { name: 'Mountain climbers', how: 'Press-up position, hands under the shoulders. Drive one knee toward the chest, then the other, at a steady rhythm.', cues: ['Hips level.', 'Hands under the shoulders.', 'Steady rhythm.'], mistakes: ['Hips high in the air.'], harder: 'Faster, or knee to the opposite elbow.' },
  shadowEasy: { name: 'Easy shadow boxing', how: 'Light, relaxed shadow boxing at talk pace: jab, move, angles, breathe.', cues: ['Relaxed shoulders.', 'Keep the feet moving.', 'You should be able to talk.'], mistakes: ['Going too hard.'], harder: 'Add a step and a pivot after every combination.' },
  sprintSpot: { name: 'Sprint on the spot', how: 'High knees as fast as you can, arms pumping like a sprinter.', cues: ['Knees to hip height.', 'Pump the arms.', 'On the balls of your feet.'], mistakes: ['Leaning back.'], harder: 'Twenty-five seconds.' },
};

// hard foot contacts for one exercise over a set
export function contactsFor(exId, { reps = 0, secs = 0 } = {}) {
  const c = (EXERCISES[exId] || {}).contacts;
  if (!c) return 0;
  return Math.round((c.perRep || 0) * reps + (c.perSec || 0) * secs);
}

export const REACT_CALLS = ['LEFT', 'RIGHT', 'BACK', 'PIVOT'];
export const LADDER_RUNS = ['Two feet in every square.', 'In, in, out, out.', 'Lateral, two feet in.', 'Icky shuffle.', 'Boxer shuffle: in, out.', 'One foot in, fast as you can.'];

// load: 'cns' = speed / speed-strength (only when fresh, 48 h apart), 'hard' = max 2 a week,
// 'easy' = doesn't count. Blocks (see js/core/camp.js for the plan): timed, reps, circuit, react, calls, holds,
// fartlek, game, run. warm/cool: the warm-up and cool-down added around the session.
export const SESSIONS = [
  { id: 'speed', n: 1, title: 'Speed & Reaction', load: 'cns', mins: 25, kit: 'Space for three fast steps',
    blurb: 'Reaction starts, direction calls and max-speed straights. Done fresh, with full rest: every rep at top speed.',
    blocks: [
      { type: 'react', ex: 'reactStart', sets: 2, reps: 6, rest: 45, repRest: 16, wait: [1.2, 4.5] },
      { type: 'calls', ex: 'directionCalls', sets: 3, work: 30, rest: 60, window: [0.6, 1.0] },
      { type: 'timed', ex: 'maxStraights', sets: 8, work: 6, rest: 54, speed: true },
    ] },
  { id: 'power', n: 2, title: 'Speed-Strength', load: 'cns', mins: 30, kit: 'Gym: medicine ball, slam ball, plyo box', where: 'gym',
    blurb: 'Verkhoshansky-style explosive work: low reps, full rest, every rep as fast and hard as you can.',
    blocks: [
      { type: 'reps', ex: 'chestPass', sets: 4, reps: 5, tempo: 3, rest: 90, speed: true },
      { type: 'reps', ex: 'rotThrow', sets: 4, reps: 4, each: true, tempo: 3.2, rest: 90, speed: true },
      { type: 'reps', ex: 'overheadSlam', sets: 3, reps: 5, tempo: 3.4, rest: 90, speed: true },
      { type: 'reps', ex: 'boxJump', sets: 4, reps: 3, tempo: 5, rest: 120, speed: true },
    ] },
  { id: 'gpp', n: 3, title: 'GPP Circuit', load: 'hard', mins: 40, kit: 'Pull-up bar, slam ball, rope, step', phase: 'build',
    blurb: 'General fitness for the building blocks: ten stations, 30 seconds on, 30 off, three rounds.',
    blocks: [
      { type: 'circuit', stations: ['pressUp', 'squatJump', 'pullUp', 'overheadSlam', 'skipping', 'burpee', 'sitUp', 'lunge', 'stepUp', 'plank'], rounds: 3, work: 30, rest: 30, roundRest: 120, pulse: true },
    ] },
  { id: 'precomp', n: 4, title: 'Pre-competition Circuit', load: 'hard', mins: 22, kit: 'Heavy bag, medicine ball, rope', phase: 'sharpen',
    blurb: 'For the last three weeks before a bout: nine stations, 20 seconds flat out, 10 to switch, three rounds.',
    blocks: [
      { type: 'circuit', stations: ['bagStraights', 'shadowSpeed', 'rotThrow', 'ropeSlips', 'skipping', 'squatJump', 'bagHooks', 'inOut', 'allOut'], rounds: 3, work: 20, rest: 10, roundRest: 60, pulse: true },
    ] },
  { id: 'coord', n: 5, title: 'Coordination & Agility', load: 'easy', mins: 30, kit: 'Tennis balls, wall, speed ladder, soft mat',
    blurb: '“Dexterity”: ball skills, reaction catches, the ladder and acrobatics. Skill work, done fresh.',
    blocks: [
      { type: 'timed', ex: 'wallBall', sets: 3, work: 45, rest: 30 },
      { type: 'timed', ex: 'juggle', sets: 3, work: 45, rest: 30 },
      { type: 'react', ex: 'dropCatch', sets: 3, reps: 10, rest: 45, repRest: 4, wait: [0.8, 3], sidesCall: true },
      { type: 'ladder', ex: 'ladder', runs: 6, rest: 30 },
      { type: 'reps', ex: 'forwardRoll', sets: 2, reps: 5, tempo: 4, rest: 45, soft: true },
      { type: 'reps', ex: 'backwardRoll', sets: 2, reps: 5, tempo: 4.5, rest: 45, soft: true },
      { type: 'reps', ex: 'cartwheel', sets: 2, reps: 4, each: true, tempo: 4, rest: 45, soft: true },
      { type: 'timed', ex: 'handstand', sets: 3, work: 20, rest: 40, soft: true },
    ] },
  { id: 'special', n: 6, title: 'Special Endurance Rounds', load: 'hard', mins: 26, kit: 'Heavy bag',
    blurb: 'Boxing-specific fitness: three bag rounds at competition pace with surges, then six minutes of max output.',
    blocks: [
      { type: 'timed', ex: 'bagRound', sets: 3, work: 180, rest: 60, surge: true, pulse: true },
      { type: 'timed', ex: 'maxOutput', sets: 6, work: 60, rest: 60, pulse: true },
    ] },
  { id: 'hills', n: 7, title: 'Hills or Stairs', load: 'hard', mins: 34, audio: true, kit: 'A hill or a long staircase', where: 'outdoors',
    blurb: 'Mountain-camp style. Audio only: put the phone in your pocket. Easy jog, eight sprints up, walk down, easy jog.',
    warm: 'none', cool: 'static',
    blocks: [
      { type: 'timed', ex: 'jog', sets: 1, work: 600, talk: true },
      { type: 'timed', ex: 'hillSprint', sets: 8, work: 20, rest: 90, walk: true },
      { type: 'timed', ex: 'jog', sets: 1, work: 600, talk: true },
    ] },
  { id: 'fartlek', n: 8, title: 'Cross-Country Fartlek', load: 'easy', mins: 28, audio: true, kit: 'Grass, trails or a park', where: 'outdoors',
    blurb: 'Audio only. 28 minutes easy, with six 30-second bursts called at random times.',
    warm: 'none', cool: 'static',
    blocks: [{ type: 'fartlek', ex: 'run', mins: 28, bursts: 6, burst: 30 }] },
  { id: 'core', n: 9, title: 'Soviet Press Circuit', load: 'easy', mins: 16, kit: 'Pull-up bar, 1 kg dumbbell, mat',
    blurb: 'Core and neck: six exercises, 30 seconds each, three rounds. Then neck isometrics.',
    blocks: [
      { type: 'circuit', stations: ['kneeRaise', 'vUp', 'russianTwist', 'backExt', 'plank', 'sidePlank'], rounds: 3, work: 30, rest: 15, roundRest: 60 },
      { type: 'holds', list: [['neckFront', 15], ['neckBack', 15], ['neckSide', 15, 'l'], ['neckSide', 15, 'r']], rest: 10 },
    ] },
  { id: 'game', n: 10, title: 'Sports-Game Day', load: 'easy', mins: 45, kit: 'A football or basketball and some friends', where: 'outdoors',
    blurb: 'Forty-five minutes of football or basketball: coordination and aerobic base. A timer and a log.',
    warm: 'none', cool: 'none',
    blocks: [{ type: 'game', mins: 45 }] },
  { id: 'recovery', n: 11, title: 'Recovery & Mobility', load: 'easy', mins: 15, kit: 'Mat, wall, a door frame',
    blurb: 'Your full mobility routine with demos: slow, easy holds. Good on a rest day or after club.',
    warm: 'none', cool: 'none',
    blocks: [{ type: 'holds', list: [['ankleRock', 40, 'l'], ['ankleRock', 40, 'r'], ['couchStretch', 60, 'l'], ['couchStretch', 60, 'r'], ['threadNeedle', 40, 'l'], ['threadNeedle', 40, 'r'], ['hamstring', 45, 'l'], ['hamstring', 45, 'r'], ['pecStretch', 40, 'l'], ['pecStretch', 40, 'r'], ['deepSquat', 60], ['cossack', 45], ['diagReach', 30, 'l'], ['diagReach', 30, 'r']], rest: 8 }] },
];

// NO EQUIPMENT (a tick box in the camp): every exercise that needs kit swaps for a bodyweight one that does the
// same job, so every session can be done at home with nothing. A wall, a door frame and the floor count as home.
export const HOME_SWAP = {
  chestPass: 'plyoPush', rotThrow: 'rotPower', overheadSlam: 'broadJump', boxJump: 'pauseJump',
  pullUp: 'proneY', stepUp: 'reverseLunge', skipping: 'ghostSkip',
  bagStraights: 'shadowStraights', bagHooks: 'shadowHooks', ropeSlips: 'lineSlips', bagRound: 'shadowRound', maxOutput: 'shadowOutput',
  wallBall: 'crossTaps', juggle: 'heelTaps', dropCatch: 'callTouch', ladder: 'floorLadder',
  forwardRoll: 'bearCrawl', backwardRoll: 'crabWalk', cartwheel: 'inchworm', handstand: 'pikeHold',
  kneeRaise: 'lyingKnee', russianTwist: 'twistBW',
};
// what each session needs with the box ticked, and the sessions that change shape (the outdoor ones)
export const HOME = {
  speed: { kit: 'Nothing: space for three fast steps' },
  power: { kit: 'Nothing: a clear space and a soft landing spot', where: null },
  gpp: { kit: 'Nothing' },
  precomp: { kit: 'Nothing' },
  coord: { kit: 'Nothing: floor lines or two socks for the ladder', blurb: '“Dexterity” at home: crossing taps, reaction touches, a floor-line ladder and crawling patterns. Skill work, done fresh.' },
  special: { kit: 'Nothing', blurb: 'Boxing-specific fitness at home: three shadow rounds at competition pace with surges, then six minutes of max output.' },
  hills: { title: 'Sprints on the Spot', kit: 'Nothing: room to run on the spot', where: null, audio: false, blurb: 'The hill session indoors: easy shadow boxing, eight all-out sprints on the spot with a full walking rest, easy shadow boxing.',
    blocks: [
      { type: 'timed', ex: 'shadowEasy', sets: 1, work: 600, talk: true },
      { type: 'timed', ex: 'sprintSpot', sets: 8, work: 20, rest: 90, walk: true },
      { type: 'timed', ex: 'shadowEasy', sets: 1, work: 600, talk: true },
    ] },
  fartlek: { title: 'Shadow Fartlek', kit: 'Nothing', where: null, audio: false, blurb: 'Fartlek indoors: 28 minutes of easy shadow boxing, with six 30-second bursts called at random times.',
    blocks: [{ type: 'fartlek', ex: 'shadowEasy', mins: 28, bursts: 6, burst: 30 }] },
  game: { title: 'Easy Shadow Day', kit: 'Nothing', where: null, warm: null, cool: null, blurb: 'No game at home, so the same aerobic base another way: three ten-minute rounds of easy shadow boxing and footwork at talk pace.',
    blocks: [{ type: 'timed', ex: 'shadowEasy', sets: 3, work: 600, rest: 90, talk: true }] },
  core: { kit: 'Nothing: a towel or carpet for the floor work' },
  recovery: { kit: 'A wall and a door frame' },
};
// the session as it runs with no equipment: swapped exercises, and the home shape where there is one
export function homeSession(s) {
  const h = HOME[s.id] || {};
  const sw = (id) => HOME_SWAP[id] || id;
  const blocks = (h.blocks || s.blocks).map((b) => {
    const o = { ...b };
    if (o.ex) {
      o.ex = sw(o.ex);
      const e = EXERCISES[o.ex] || {};
      if (o.each && !e.sides) delete o.each;
      if (o.soft && !e.soft) delete o.soft;
      if (o.sidesCall) o.setLine = 'Stance. Set.';
    }
    if (o.stations) o.stations = o.stations.map(sw);
    if (o.list) o.list = o.list.map(([id, ...r]) => [sw(id), ...r]);
    return o;
  });
  const out = { ...s, ...h, blocks, home: true };
  for (const k of Object.keys(h)) if (h[k] === null) delete out[k];
  return out;
}
export const homeEx = (id) => HOME_SWAP[id] || id;

// the athlete's routine: dynamic before, static holds after
export const WARM_UP = { title: 'Warm-up', list: [['jogSpot', 90], ['ankleRock', 30], ['diagReach', 30], ['threadNeedle', 30], ['cossack', 40], ['deepSquat', 30], ['skipping', 60]], rest: 5 };
export const COOL_DOWN = { title: 'Cool-down', list: [['couchStretch', 45, 'l'], ['couchStretch', 45, 'r'], ['hamstring', 40, 'l'], ['hamstring', 40, 'r'], ['pecStretch', 30, 'l'], ['pecStretch', 30, 'r'], ['deepSquat', 45]], rest: 6 };

export const SAFETY = {
  general: ['Warm up first: it is built into every session.', 'Stop if you feel dizzy or have chest pain.', 'Drink water.'],
  soft: 'Acrobatics only on a soft surface: a mat, grass or a crash pad.',
  audio: 'Audio only: the phone can stay in your pocket. Run somewhere safe, with your eyes on the ground ahead.',
  cns: 'Done fresh: not after a hard session, and at least 48 hours after the last speed session.',
};

// the coach's lines (Ilyas: strict, precise, obsessed with speed and perfect reps)
export const CAMP_TALK = {
  go: 'Go!', keep: 'Keep going!', stop: 'Stop.', rest: 'Rest.', ready: 'Get ready.', time: 'Time!',
  fullRest: 'FULL rest, next rep must be your fastest.',
  speedDrop: 'Speed has dropped. We stop the set here. Quality, not quantity.',
  walkBack: 'Walk back. Breathe.', walkDown: 'Walk down. Recover fully.', walkAround: 'Walk around. Recover fully.',
  surge: 'Surge! Ten seconds!', surgeOff: 'Back to fight pace.',
  burst: 'Burst! Thirty seconds, fast!', burstOff: 'Ease off. Easy pace.',
  pulse: 'Pulse check. Find your pulse.', pulseGo: 'Count.', pulseStop: 'Stop. Type the number.',
  pulseHigh: 'Still above one twenty. Walk, breathe, we wait.', pulseOk: 'Good. You are ready.',
  // the same for the lower limits of the older age bands (data/age.js pulseLimit)
  pulseHighAt: { 100: 'Still above one hundred. Walk, breathe, we wait.', 105: 'Still above one hundred and five. Walk, breathe, we wait.',
    110: 'Still above one hundred and ten. Walk, breathe, we wait.', 115: 'Still above one hundred and fifteen. Walk, breathe, we wait.' },
  done: 'Session done. Good work. Drink some water.',
  soft: 'Soft surface only for this.',
  warm: 'Warm-up. Easy, then building.', cool: 'Cool-down. Slow holds, breathe out into each one.',
  ten: 'Ten seconds!', half: 'Halfway.', last30: 'Thirty seconds, finish strong!', last: 'Last one!',
  side: { l: 'Left side.', r: 'Right side.' },
  halfTime: 'Half-time. Drink some water.',
};
export const NUM_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
