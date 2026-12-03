// The circuit: a loop of road segments around the salt flats. Each segment carries the
// curve the road bends with and the height it sits at; the renderer projects them, the
// race reads the curve ahead to brake and to shove the car outward. The shape is fixed,
// so every seed races the same track.
//
// Sections are (enter, hold, leave) segment counts with a curve and a height change:
// the curve eases in, holds, then eases out, and the height climbs or falls the same way.
// Curve sign: positive bends the road right, negative left.

import { SEGMENT_LENGTH } from './config.js';

export const SPRITE_TURBINE = 'turbine';
export const SPRITE_PYRAMID = 'pyramid';
export const SPRITE_FLAG = 'flag';
export const SPRITE_GANTRY = 'gantry';

/** The hairpin's middle segment, so shots and the HUD can find the corner that matters. */
export const HAIRPIN_MID = 711;

/**
 * Build the track from its sections. `random` only places roadside dressing, so the
 * racing line itself never changes between seeds.
 */
export function createTrack(random) {
  const segments = [];

  function lastY() {
    return segments.length === 0 ? 0 : segments[segments.length - 1].y2;
  }

  function addSegment(curve, y1, y2) {
    const index = segments.length;
    segments.push({ index, curve, y1, y2, sprites: [] });
  }

  function easeIn(start, end, t) {
    return start + (end - start) * t * t;
  }

  function easeInOut(start, end, t) {
    return start + (end - start) * (-Math.cos(t * Math.PI) / 2 + 0.5);
  }

  function addRoad(enter, hold, leave, curve, dy) {
    const startY = lastY();
    const endY = startY + dy;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n += 1) {
      addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total), easeInOut(startY, endY, (n + 1) / total));
    }
    for (let n = 0; n < hold; n += 1) {
      addSegment(curve, easeInOut(startY, endY, (enter + n) / total), easeInOut(startY, endY, (enter + n + 1) / total));
    }
    for (let n = 0; n < leave; n += 1) {
      addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total), easeInOut(startY, endY, (enter + hold + n + 1) / total));
    }
  }

  function addStraight(length) {
    addRoad(length, 0, 0, 0, 0);
  }

  // Start/finish straight, wide and flat: the gantry stands over segment 0.
  addStraight(110);
  // Dune Bend, a gentle right that opens the lap.
  addRoad(36, 54, 36, 2, 0);
  addStraight(40);
  // Salt Rise: a long left sweeper climbing the only hill on the lap.
  addRoad(48, 66, 30, -3, 900);
  addStraight(30);
  // The Esses: a right-left pair that punishes late braking.
  addRoad(24, 30, 24, 4, -450);
  addRoad(24, 30, 24, -4, -450);
  addStraight(36);
  // Salt Hook, the hairpin: brake early or the salt eats your speed.
  addRoad(30, 78, 30, 5, 0);
  addStraight(48);
  // Turbine Chicane, a quick left-right past the wind farm.
  addRoad(18, 24, 18, -3, 0);
  addRoad(18, 24, 18, 3, 0);
  // Back straight, the fastest part of the lap.
  addStraight(132);
  // Last Turn, a left that feeds the start straight.
  addRoad(36, 42, 36, -2, 0);

  const trackLength = segments.length * SEGMENT_LENGTH;

  // Roadside dressing, placed by the seeded random so the same seed draws the same lap.
  function placeSprites() {
    segments[0].sprites.push({ type: SPRITE_GANTRY, offset: 0 });
    for (let index = 8; index < segments.length; index += 1) {
      const roll = random();
      if (index % 22 === 0) {
        segments[index].sprites.push({ type: SPRITE_TURBINE, offset: index % 44 === 0 ? -1.9 : 1.9 });
      } else if (roll < 0.10) {
        segments[index].sprites.push({ type: SPRITE_PYRAMID, offset: roll < 0.05 ? -2.4 - random() : 2.4 + random() });
      } else if (roll < 0.14) {
        segments[index].sprites.push({ type: SPRITE_PYRAMID, offset: roll < 0.12 ? -1.7 : 1.7, small: true });
      }
    }
    // Flags mark the hairpin's entry and exit.
    for (const index of [HAIRPIN_MID - 18, HAIRPIN_MID + 18]) {
      segments[index].sprites.push({ type: SPRITE_FLAG, offset: -1.45 });
      segments[index].sprites.push({ type: SPRITE_FLAG, offset: 1.45 });
    }
  }
  placeSprites();

  function findSegment(z) {
    const wrapped = ((z % trackLength) + trackLength) % trackLength;
    return segments[Math.floor(wrapped / SEGMENT_LENGTH) % segments.length];
  }

  /** Total curve over the next `count` segments from `z`: what the driver brakes for. */
  function curveAhead(z, count) {
    const base = findSegment(z);
    let total = 0;
    for (let n = 0; n < count; n += 1) total += segments[(base.index + n) % segments.length].curve;
    return total;
  }

  return { segments, trackLength, findSegment, curveAhead };
}
