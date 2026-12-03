// The cars: three the player can pick, each playing differently, and seven rivals,
// each told apart by silhouette and colour. Handling is three numbers per car:
// top speed, acceleration and grip (how much of a corner's shove the tyres resist).

export const SILHOUETTE_WEDGE = 'wedge';
export const SILHOUETTE_HATCH = 'hatch';
export const SILHOUETTE_WING = 'wing';
export const SILHOUETTE_OPEN = 'open';

/** The player's three choices: pick on the title screen with 1, 2, 3 or a click. */
export const PLAYER_CARS = [
  {
    id: 'fox',
    name: 'Dune Fox',
    blurb: 'Balanced all-rounder.',
    color: '#e8823a',
    dark: '#9c4f16',
    glass: '#1c2733',
    silhouette: SILHOUETTE_HATCH,
    topSpeed: 1.0,
    accel: 1.05,
    grip: 1.0,
  },
  {
    id: 'rocket',
    name: 'Salt Rocket',
    blurb: 'Fastest on the straights.',
    color: '#d8443c',
    dark: '#7e1f1a',
    glass: '#241a1c',
    silhouette: SILHOUETTE_WEDGE,
    topSpeed: 1.07,
    accel: 0.86,
    grip: 0.92,
  },
  {
    id: 'gull',
    name: 'Gullwing',
    blurb: 'Grips the corners hard.',
    color: '#3f8fd2',
    dark: '#1e4d78',
    glass: '#16242e',
    silhouette: SILHOUETTE_WING,
    topSpeed: 0.95,
    accel: 1.0,
    grip: 1.18,
  },
];

/** The seven rivals, in grid order behind the player. */
export const RIVAL_CARS = [
  { name: 'Mira', color: '#f2c94c', dark: '#8a6d1d', glass: '#26221a', silhouette: SILHOUETTE_WEDGE, pace: 0.985 },
  { name: 'Kestrel', color: '#58b368', dark: '#2c5c36', glass: '#16241a', silhouette: SILHOUETTE_HATCH, pace: 0.975 },
  { name: 'Brine', color: '#e6e2d6', dark: '#7a7568', glass: '#22262b', silhouette: SILHOUETTE_WING, pace: 0.965 },
  { name: 'Tern', color: '#9b6dd6', dark: '#4d2f7d', glass: '#221a2e', silhouette: SILHOUETTE_OPEN, pace: 0.955 },
  { name: 'Dune', color: '#e5534b', dark: '#7e1f1a', glass: '#241a1c', silhouette: SILHOUETTE_HATCH, pace: 0.945 },
  { name: 'Flats', color: '#37b8a6', dark: '#1d5c53', glass: '#142624', silhouette: SILHOUETTE_WEDGE, pace: 0.935 },
  { name: 'Zephyr', color: '#e87ab0', dark: '#7d3357', glass: '#2b1822', silhouette: SILHOUETTE_OPEN, pace: 0.925 },
];

/** A rival's pace bends with the gap to the player so the pack stays close all race. */
export function rubberBandPace(gapMetres, basePace, band) {
  // gap > 0: the rival is behind the player, so it speeds up; gap < 0: it eases off.
  const bend = Math.max(-band.maxDrag, Math.min(band.maxBoost, gapMetres / band.scaleMetres));
  return basePace * (1 + bend);
}
