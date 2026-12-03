// The screenshot scenes behind ?shot=start|play|drift|end. Each one plays the real rules
// forward from a fresh race for a fixed number of steps, steered by an autopilot that
// brakes for corners and holds a line, so the frame is what a short game really looks
// like and the same seed always gives the same frame.

import { DRIVE, STEP } from './config.js';
import { HAIRPIN_MID } from './track.js';
import { GRID_OFFSET, PHASE_FINISHED } from './race.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SEGMENT_LENGTH = 200;
const PLAY_SECONDS = 42;
const END_LIMIT_SECONDS = 600;

/** How far ahead, in segments, the autopilot reads the road when it brakes. */
const BRAKE_LOOKAHEAD = 12;

/** Steer toward the line the corner ahead wants, braking when the bend is sharp. */
function autopilotInput(race) {
  const state = race.state;
  const player = state.player;
  const curveSum = state.track.curveAhead(player.z, BRAKE_LOOKAHEAD);
  const curveNow = state.track.findSegment(player.z).curve;
  const targetX = Math.max(-0.6, Math.min(0.6, -curveSum * 0.03));
  // Feed the corner forward: holding a bend needs steering into it, not just toward a line.
  let steer = (targetX - player.x) * 2.5 + curveNow * DRIVE.centrifugal;
  steer = Math.max(-1, Math.min(1, steer));
  // Brake for the bend ahead, not for the bend under the car: the sharpest curve in
  // the next few segments sets the speed. A curve of 5 wants about 70% speed, a curve
  // of 3 about 88% — braking early is what carries speed out of the corner.
  let sharpest = 0;
  const base = state.track.findSegment(player.z);
  for (let n = 0; n < 8; n += 1) {
    sharpest = Math.max(sharpest, Math.abs(state.track.segments[(base.index + n) % state.track.segments.length].curve));
  }
  const targetRatio = Math.max(0.55, Math.min(1, 1.15 - sharpest * 0.09));
  const speedRatio = player.speed / race.topSpeed();
  const brake = speedRatio > targetRatio;
  return { steer, throttle: !brake, brake };
}

function driveFor(race, seconds, until) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    race.step(STEP, autopilotInput(race));
    if (until && until(race)) break;
  }
}

function debugOf(race) {
  const state = race.state;
  const player = state.player;
  return {
    phase: state.phase,
    lap: player.lap,
    position: race.position(),
    elapsed: Number(state.elapsed.toFixed(2)),
    speedKmh: Math.round((player.speed / (SEGMENT_LENGTH / STEP)) * 320),
    finished: player.finished,
  };
}

/**
 * Set `race` to the named scene (start, play, drift or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, race) {
  race.reset(0);
  if (name !== 'play' && name !== 'drift' && name !== 'end') {
    // Title over the grid: the cars lined up, the gantry ahead.
    return { screen: SCREEN_TITLE, best: 0, debug: debugOf(race) };
  }
  race.startCountdown();
  if (name === 'play') {
    driveFor(race, PLAY_SECONDS, (r) => r.state.phase === PHASE_FINISHED);
    return { screen: SCREEN_PLAY, best: 0, debug: debugOf(race) };
  }
  if (name === 'drift') {
    // Drive to the Salt Hook, then hold a hard right steer through it: the tail steps
    // out, dust kicks up, and the frame shows the drift. Progress counts from the grid,
    // so the Hook sits one grid offset past its distance from the start line.
    const hookAt = GRID_OFFSET + HAIRPIN_MID * SEGMENT_LENGTH - 400;
    driveFor(race, 120, (r) => race.progress(r.state.player) >= hookAt);
    for (let index = 0; index < 70; index += 1) {
      race.step(STEP, { steer: 1, throttle: true, brake: false });
    }
    return { screen: SCREEN_PLAY, best: 0, debug: debugOf(race) };
  }
  driveFor(race, END_LIMIT_SECONDS, (r) => r.state.phase === PHASE_FINISHED);
  return { screen: race.state.phase === PHASE_FINISHED ? SCREEN_OVER : SCREEN_PLAY, best: 0, debug: debugOf(race) };
}
