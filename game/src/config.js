// Every tuning number and colour in one place. The view is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const LAPS = 3;

/** Cars on the grid, player included. */
export const FIELD_CARS = 8;

/** One road segment, in world units, and how many are drawn ahead. */
export const SEGMENT_LENGTH = 200;
export const DRAW_DISTANCE = 160;

/** Road half-width in world units; the car sits at x in [-1, 1] across it. */
export const ROAD_HALF = 2100;
export const LANES = 3;

/** Camera: height above the road, field of view in degrees. */
export const CAMERA_HEIGHT = 1080;
export const FIELD_OF_VIEW = 100;

/** Player physics, in world units per second. */
export const DRIVE = {
  /** Top speed: one segment per step. */
  maxSpeed: SEGMENT_LENGTH / STEP,
  /** Full-throttle acceleration. */
  accel: SEGMENT_LENGTH / STEP / 4.5,
  /** Braking. */
  braking: -SEGMENT_LENGTH / STEP / 1.1,
  /** Coasting drag. */
  decel: -SEGMENT_LENGTH / STEP / 6,
  /** Drag off the road. */
  offRoadDecel: -SEGMENT_LENGTH / STEP / 1.4,
  /** Top speed allowed off the road. */
  offRoadLimit: SEGMENT_LENGTH / STEP / 3.2,
  /** How hard a corner shoves the car outward (per unit of curve). Full lock holds a
      curve of 5, so the hairpin is hard but possible; lesser corners need less. */
  centrifugal: 0.18,
  /** Steering rate at full speed. */
  steerRate: 2.1,
};

/** Rubber-band: how much a rival's pace bends toward the player, per metre of gap.
    Kept gentle, so the pack stays close without every rival finishing on the same
    tenth of a second. */
export const RUBBER_BAND = { maxBoost: 0.05, maxDrag: 0.045, scaleMetres: 30000 };

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'saltwind-sprint.best';

export const PALETTE = {
  skyTop: '#274b73',
  skyMid: '#7fa8c9',
  skyLow: '#e8d9b0',
  sun: '#fff3c4',
  saltLight: '#e9e2cf',
  saltDark: '#e3dbc7',
  sand: '#cbb98a',
  roadLight: '#5b6068',
  roadDark: '#565b63',
  rumbleLight: '#e8e4da',
  rumbleDark: '#b03a2e',
  line: '#f2ede0',
  edge: '#8a7f63',
  panel: '#101820',
  panelEdge: '#2c3a48',
  text: '#f4f1e6',
  muted: '#aeb9c2',
  gold: '#f2c94c',
  red: '#e5534b',
  green: '#58b368',
  dust: '#e6dcc0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
