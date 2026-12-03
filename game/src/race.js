// The race itself: grid, countdown, driving, rivals, laps and the finish. No drawing
// and no browser in here: step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the race knowing about screens or sound.

import { DRIVE, FIELD_CARS, LAPS, RUBBER_BAND, SEGMENT_LENGTH, STEP } from './config.js';
import { PLAYER_CARS, RIVAL_CARS, rubberBandPace } from './cars.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BUMP = 4;

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

/** Grid slots, back to front: the player starts last and fights through the field.
    Rows sit 1000 units apart, so the nearest car ahead still reads as a car: closer
    than that a rival projects wider than the screen and only a sliver of it shows. */
const GRID_Z_GAP = 1000;
const GRID_LANES = [-0.55, 0.55, -0.55, 0.55, -0.55, 0.55, -0.55, 0.55];

/** How far behind the start line the last grid slot sits: progress counts from the grid. */
export const GRID_OFFSET = GRID_Z_GAP * (FIELD_CARS - 1);

/** How far ahead a rival looks when it picks its corner speed. */
const RIVAL_LOOKAHEAD = 14;

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function progressOf(car, trackLength) {
  if (car.finished) return 1e9 - car.finishTime;
  // Distance covered since the green light. The grid sits behind the start line, so
  // raw z would credit the cars at the back with a lap they never drove; the lap
  // counts line crossings from the grid, so lap * length + z - grid slot is the truth.
  return car.lap * trackLength + car.z - car.startZ;
}

export function createRace(track, random) {
  const state = {
    track,
    phase: PHASE_TITLE,
    time: 0,
    elapsed: 0,
    countdown: 0,
    goFlash: 0,
    playerCarIndex: 0,
    player: null,
    rivals: [],
    lapStart: 0,
    bestLap: 0,
    bumpFlash: 0,
  };

  function makeCar(def, slot) {
    return {
      def,
      // Grid slots sit just behind the start line, wrapping to the lap's last stretch.
      z: (track.trackLength - slot * GRID_Z_GAP) % track.trackLength,
      startZ: (track.trackLength - slot * GRID_Z_GAP) % track.trackLength,
      x: GRID_LANES[slot],
      lane: GRID_LANES[slot],
      speed: 0,
      // Laps count line crossings from the grid: 0 on the grid, 1 past the line,
      // and the race ends on the 4th crossing, three full laps from the line.
      lap: 0,
      finished: false,
      finishTime: 0,
      wobble: random() * Math.PI * 2,
      drift: false,
    };
  }

  function reset(playerCarIndex) {
    state.playerCarIndex = playerCarIndex;
    state.phase = PHASE_TITLE;
    state.time = 0;
    state.elapsed = 0;
    state.countdown = 0;
    state.goFlash = 0;
    state.lapStart = 0;
    state.bestLap = 0;
    state.bumpFlash = 0;
    const playerDef = PLAYER_CARS[playerCarIndex];
    state.player = makeCar(playerDef, FIELD_CARS - 1);
    state.player.isPlayer = true;
    // The player starts in the middle of the road, so no rival sits directly ahead
    // of the camera: the grid reads as two rows flanking the player, not one car
    // filling the screen behind the title panel.
    state.player.x = 0;
    state.player.lane = 0;
    state.rivals = RIVAL_CARS.map((def, index) => makeCar(def, index));
  }

  function startCountdown() {
    state.phase = PHASE_COUNTDOWN;
    state.countdown = 3.0;
    state.elapsed = 0;
    state.lapStart = 0;
  }

  /** The light the countdown shows: 3, 2, 1, 0 for GO, -1 when there is none. */
  function countdownLight() {
    if (state.phase === PHASE_COUNTDOWN) return Math.max(1, Math.ceil(state.countdown));
    if (state.phase === PHASE_RACE && state.goFlash > 0) return 0;
    return -1;
  }

  function playerCar() {
    return PLAYER_CARS[state.playerCarIndex];
  }

  function topSpeed() {
    return DRIVE.maxSpeed * playerCar().topSpeed;
  }

  function stepPlayer(dt, input) {
    const player = state.player;
    const car = playerCar();
    const segment = track.findSegment(player.z);
    const max = topSpeed();
    const speedRatio = player.speed / max;

    // Steering: full lock at any speed, but the car only turns as fast as it travels.
    const steer = input.steer;
    player.x += dt * DRIVE.steerRate * speedRatio * steer;

    // The corner shoves the car outward; grip and early braking are what hold the line.
    player.x -= dt * DRIVE.steerRate * speedRatio * segment.curve * DRIVE.centrifugal / car.grip;

    // Drifting: hard steering at speed steps the tail out and scrubs a little speed.
    // The renderer draws the dust at the car's wheels; the flag here is what it reads.
    player.drift = Math.abs(steer) >= 0.7 && speedRatio > 0.55;
    if (player.drift) {
      player.x += steer * dt * 0.55 * speedRatio;
      player.speed += -max * 0.04 * dt;
    }

    if (input.throttle) player.speed += DRIVE.accel * car.accel * dt;
    else if (input.brake) player.speed += DRIVE.braking * dt;
    else player.speed += DRIVE.decel * dt;

    const offRoad = Math.abs(player.x) > 1;
    if (offRoad) {
      // The salt drags the car down to its off-road limit, but never to a stop: the
      // throttle still pulls it back up to that limit, so a mistake costs time, not the race.
      if (player.speed > DRIVE.offRoadLimit) {
        player.speed += DRIVE.offRoadDecel * dt;
        if (player.speed < DRIVE.offRoadLimit) player.speed = DRIVE.offRoadLimit;
      }
    }
    player.offRoad = offRoad;

    player.speed = clamp(player.speed, 0, offRoad ? DRIVE.offRoadLimit : max);
    player.z += player.speed * dt;

    if (player.z >= track.trackLength) {
      player.z -= track.trackLength;
      player.lap += 1;
      // The first crossing only starts lap 1; a lap time counts line to line.
      if (player.lap >= 2) {
        const lapTime = state.elapsed - state.lapStart;
        if (state.bestLap === 0 || lapTime < state.bestLap) state.bestLap = lapTime;
      }
      state.lapStart = state.elapsed;
      if (player.lap > LAPS) {
        player.finished = true;
        player.finishTime = state.elapsed;
        state.phase = PHASE_FINISHED;
        return EVENT_FINISH;
      }
      return EVENT_LAP;
    }
    return 0;
  }

  function stepRival(dt, rival) {
    const max = DRIVE.maxSpeed;
    // The sharpest bend ahead sets the corner speed, the same rule the autopilot uses:
    // a curve of 5 wants about 70% speed, a curve of 3 about 88%.
    const base = track.findSegment(rival.z);
    let sharpest = 0;
    for (let n = 0; n < 10; n += 1) {
      sharpest = Math.max(sharpest, Math.abs(track.segments[(base.index + n) % track.segments.length].curve));
    }
    const cornerFactor = Math.max(0.55, Math.min(1, 1.15 - sharpest * 0.09));
    const gap = progressOf(state.player, track.trackLength) - progressOf(rival, track.trackLength);
    const pace = rubberBandPace(gap, rival.def.pace, RUBBER_BAND);
    const target = max * pace * cornerFactor;
    if (rival.speed < target) rival.speed = Math.min(target, rival.speed + DRIVE.accel * 0.9 * dt);
    else rival.speed = Math.max(target, rival.speed + DRIVE.braking * 0.5 * dt);

    // Hold a lane, wobble a little, and give the player room when alongside.
    const player = state.player;
    let targetX = rival.lane + Math.sin(state.time * 0.6 + rival.wobble) * 0.22;
    if (Math.abs(rival.z - player.z) < 500 && Math.abs(rival.x - player.x) < 0.5) {
      targetX += rival.x < player.x ? -0.35 : 0.35;
    }
    targetX = clamp(targetX, -0.85, 0.85);
    rival.x += clamp(targetX - rival.x, -dt * 0.9, dt * 0.9);

    rival.z += rival.speed * dt;
    if (rival.z >= track.trackLength) {
      rival.z -= track.trackLength;
      rival.lap += 1;
      if (rival.lap > LAPS && !rival.finished) {
        rival.finished = true;
        rival.finishTime = state.elapsed;
      }
    }
  }

  function stepCollisions() {
    const player = state.player;
    for (const rival of state.rivals) {
      const dz = Math.abs(rival.z - player.z);
      const wrapped = Math.min(dz, track.trackLength - dz);
      if (wrapped < 130 && Math.abs(rival.x - player.x) < 0.45 && !rival.finished) {
        player.speed = Math.min(player.speed, rival.speed * 0.9);
        player.x += player.x < rival.x ? -0.12 : 0.12;
        player.x = clamp(player.x, -1.6, 1.6);
        rival.speed *= 0.97;
        state.bumpFlash = 0.25;
        return EVENT_BUMP;
      }
    }
    return 0;
  }

  /** Player's place, 1 to 8, by race progress (a finished car ranks by finish time). */
  function position() {
    const mine = progressOf(state.player, track.trackLength);
    let place = 1;
    for (const rival of state.rivals) {
      if (progressOf(rival, track.trackLength) > mine) place += 1;
    }
    return place;
  }

  /** Final order once the race is over: finish time, then progress. */
  function finalOrder() {
    const all = [state.player, ...state.rivals];
    return [...all].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return progressOf(b, track.trackLength) - progressOf(a, track.trackLength);
    });
  }

  /** One fixed step. `input` is { steer: -1..1, throttle, brake }; it only drives while racing. */
  function step(dt, input) {
    let events = 0;
    state.time += dt;
    state.lastSteer = input.steer;
    if (state.bumpFlash > 0) state.bumpFlash = Math.max(0, state.bumpFlash - dt);
    if (state.goFlash > 0) state.goFlash = Math.max(0, state.goFlash - dt);

    if (state.phase === PHASE_TITLE) return 0;

    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        state.goFlash = 0.8;
      }
      return 0;
    }

    if (state.phase === PHASE_RACE) state.elapsed += dt;

    if (state.phase === PHASE_RACE) events |= stepPlayer(dt, input);
    else {
      // After the finish the cars roll on and slow down behind the results.
      const player = state.player;
      player.speed = Math.max(0, player.speed + DRIVE.decel * 2 * dt);
      player.z += player.speed * dt;
      if (player.z >= track.trackLength) player.z -= track.trackLength;
    }
    for (const rival of state.rivals) {
      if (state.phase === PHASE_RACE) stepRival(dt, rival);
      else {
        rival.speed = Math.max(0, rival.speed + DRIVE.decel * 2 * dt);
        rival.z += rival.speed * dt;
        if (rival.z >= track.trackLength) rival.z -= track.trackLength;
      }
    }
    if (state.phase === PHASE_RACE) events |= stepCollisions();
    return events;
  }

  reset(0);
  return {
    state, reset, startCountdown, countdownLight, step, position, finalOrder,
    playerCar, topSpeed,
    /** Distance a car has covered since the green light. */
    progress(car) {
      return progressOf(car, track.trackLength);
    },
  };
}

/** Seconds a step lasts, re-exported for callers that stage shots. */
export { STEP };
