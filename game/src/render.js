// Drawing only: the race state and the current screen in, pixels out. A pseudo-3D
// road: the track's segments are projected from the camera behind the player's car,
// drawn far to near, then the cars and roadside dressing, then the HUD. The 1280x720
// logical view is scaled to fit the window, so no rule here depends on screen size.

import {
  CAMERA_HEIGHT, DRAW_DISTANCE, FIELD_OF_VIEW, LAPS, LANES, PALETTE, ROAD_HALF,
  SEGMENT_LENGTH, VIEW,
} from './config.js';
import { PLAYER_CARS, SILHOUETTE_HATCH, SILHOUETTE_OPEN, SILHOUETTE_WEDGE, SILHOUETTE_WING } from './cars.js';
import { HAIRPIN_MID, SPRITE_FLAG, SPRITE_GANTRY, SPRITE_PYRAMID, SPRITE_TURBINE } from './track.js';
import { PHASE_RACE } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The title screen's car cards, in logical coordinates, for click hit-testing. */
const TITLE_CARDS = { x: 286, y: 268, w: 224, h: 148, gap: 18 };

/** Which car card the logical point (lx, ly) lands on, or -1. */
export function titleCarAt(lx, ly) {
  if (ly < TITLE_CARDS.y || ly > TITLE_CARDS.y + TITLE_CARDS.h) return -1;
  for (let index = 0; index < 3; index += 1) {
    const cx = TITLE_CARDS.x + index * (TITLE_CARDS.w + TITLE_CARDS.gap);
    if (lx >= cx && lx <= cx + TITLE_CARDS.w) return index;
  }
  return -1;
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** A stable hash of two small integers, for speed lines that do not flicker randomly. */
function hash2(a, b) {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

export function createRenderer(canvas, track) {
  const context = canvas.getContext('2d');
  const cameraDepth = 1 / Math.tan(((FIELD_OF_VIEW / 2) * Math.PI) / 180);
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  // The minimap's track outline, computed once: the centreline's x accumulates the
  // same way the road bends, so the map is the track's true shape.
  const mapPoints = [];
  {
    let x = 0;
    let dx = 0;
    for (const segment of track.segments) {
      mapPoints.push({ x, z: segment.index * SEGMENT_LENGTH });
      x += dx;
      dx += segment.curve;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    for (const point of mapPoints) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
    }
    const spanX = Math.max(1, maxX - minX);
    const spanZ = track.trackLength;
    for (const point of mapPoints) {
      point.mapX = (point.x - minX) / spanX;
      point.mapY = point.z / spanZ;
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`.trim());
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.lineTo(x3, y3);
    context.lineTo(x4, y4);
    context.closePath();
    context.fill();
  }

  // ---- projection ----

  function project(point, cameraX, cameraY, cameraZ) {
    point.cameraX = point.worldX - cameraX;
    point.cameraY = point.worldY - cameraY;
    point.cameraZ = point.worldZ - cameraZ;
    point.scale = cameraDepth / point.cameraZ;
    point.screenX = Math.round(VIEW.width / 2 + point.scale * point.cameraX * VIEW.width / 2);
    point.screenY = Math.round(VIEW.height / 2 - point.scale * point.cameraY * VIEW.height / 2);
    point.screenW = Math.round(point.scale * ROAD_HALF * VIEW.width / 2);
  }

  function segmentPoint(segment, which) {
    return {
      worldX: 0,
      worldY: which === 1 ? segment.y1 : segment.y2,
      worldZ: segment.index * SEGMENT_LENGTH,
      cameraX: 0, cameraY: 0, cameraZ: 0, scale: 0, screenX: 0, screenY: 0, screenW: 0,
    };
  }

  // ---- sky and ground ----

  function drawSky(state) {
    const horizon = VIEW.height * 0.5;
    const gradient = context.createLinearGradient(0, 0, 0, horizon);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = gradient;
    context.fillRect(0, 0, VIEW.width, horizon + 2);
    // Sun, low over the flats.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(VIEW.width * 0.78, horizon - 118, 34, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 243, 196, 0.25)';
    context.beginPath();
    context.arc(VIEW.width * 0.78, horizon - 118, 52, 0, Math.PI * 2);
    context.fill();
    // Clouds drift with race time, so a staged shot always draws the same sky.
    context.fillStyle = 'rgba(244, 241, 230, 0.85)';
    for (let index = 0; index < 3; index += 1) {
      const cx = ((index * 430 + state.time * (6 + index * 3)) % (VIEW.width + 320)) - 160;
      const cy = 66 + index * 46;
      context.beginPath();
      context.ellipse(cx, cy, 74, 15, 0, 0, Math.PI * 2);
      context.ellipse(cx + 52, cy + 6, 52, 12, 0, 0, Math.PI * 2);
      context.fill();
    }
    // A dune ridge on the horizon, so the flats end somewhere.
    context.fillStyle = PALETTE.sand;
    context.beginPath();
    context.moveTo(0, horizon + 2);
    for (let x = 0; x <= VIEW.width; x += 32) {
      context.lineTo(x, horizon - 8 - Math.sin(x * 0.004 + 1.2) * 9 - Math.sin(x * 0.011) * 5);
    }
    context.lineTo(VIEW.width, horizon + 2);
    context.closePath();
    context.fill();
  }

  // ---- road ----

  function drawSegment(segment, clipY) {
    const p1 = segment.p1;
    const p2 = segment.p2;
    const y1 = p1.screenY;
    const y2 = p2.screenY;
    if (y2 >= y1 || y1 <= 0) return;
    const salt = segment.index % 2 === 0 ? PALETTE.saltLight : PALETTE.saltDark;
    const road = segment.index % 2 === 0 ? PALETTE.roadLight : PALETTE.roadDark;
    const rumble = Math.floor(segment.index / 3) % 2 === 0 ? PALETTE.rumbleLight : PALETTE.rumbleDark;

    context.save();
    context.beginPath();
    context.rect(0, 0, VIEW.width, clipY);
    context.clip();

    // Salt flat on both sides of the road.
    context.fillStyle = salt;
    context.fillRect(0, y2, VIEW.width, y1 - y2);
    // Rumble strips, then the road itself.
    polygon(p1.screenX - p1.screenW * 1.22, y1, p1.screenX + p1.screenW * 1.22, y1,
      p2.screenX + p2.screenW * 1.22, y2, p2.screenX - p2.screenW * 1.22, y2, rumble);
    polygon(p1.screenX - p1.screenW, y1, p1.screenX + p1.screenW, y1,
      p2.screenX + p2.screenW, y2, p2.screenX - p2.screenW, y2, road);
    // Lane dashes.
    if (segment.index % 6 < 3) {
      const laneW = p1.screenW * 0.025;
      const laneW2 = p2.screenW * 0.025;
      for (const lane of [-1 / 3, 1 / 3]) {
        const lx1 = p1.screenX + p1.screenW * lane;
        const lx2 = p2.screenX + p2.screenW * lane;
        polygon(lx1 - laneW, y1, lx1 + laneW, y1, lx2 + laneW2, y2, lx2 - laneW2, y2, PALETTE.line);
      }
    }
    // The start/finish line: a checkered strip across the road on segment 0.
    if (segment.index === 0) {
      const columns = 10;
      for (let column = 0; column < columns; column += 1) {
        const t0 = column / columns;
        const t1 = (column + 1) / columns;
        const dark = column % 2 === 0;
        polygon(
          lerp(p1.screenX - p1.screenW, p1.screenX + p1.screenW, t0), y1,
          lerp(p1.screenX - p1.screenW, p1.screenX + p1.screenW, t1), y1,
          lerp(p2.screenX - p2.screenW, p2.screenX + p2.screenW, t1), y2,
          lerp(p2.screenX - p2.screenW, p2.screenX + p2.screenW, t0), y2,
          dark ? '#16181c' : '#f4f1e6',
        );
      }
    }
    // Fog: far segments fade into the haze.
    const fog = segment.fog;
    if (fog > 0.01) {
      context.fillStyle = `rgba(232, 217, 176, ${fog.toFixed(3)})`;
      context.fillRect(0, y2, VIEW.width, y1 - y2);
    }
    context.restore();
  }

  // ---- roadside dressing and cars ----

  function drawTurbine(x, y, scale, time, index) {
    const poleH = 150 * scale;
    const poleW = Math.max(1.5, 7 * scale);
    context.fillStyle = '#e8e4da';
    context.fillRect(x - poleW / 2, y - poleH, poleW, poleH);
    const hubX = x;
    const hubY = y - poleH;
    const blade = 62 * scale;
    const angle = time * 1.4 + index * 0.7;
    context.strokeStyle = '#f4f1e6';
    context.lineWidth = Math.max(1.5, 5 * scale);
    context.lineCap = 'round';
    for (let b = 0; b < 3; b += 1) {
      const a = angle + (b * Math.PI * 2) / 3;
      context.beginPath();
      context.moveTo(hubX, hubY);
      context.lineTo(hubX + Math.cos(a) * blade, hubY + Math.sin(a) * blade);
      context.stroke();
    }
    context.fillStyle = '#c9c2ae';
    context.beginPath();
    context.arc(hubX, hubY, Math.max(2, 6 * scale), 0, Math.PI * 2);
    context.fill();
  }

  function drawPyramid(x, y, scale, small) {
    const w = (small ? 90 : 150) * scale;
    const h = (small ? 42 : 72) * scale;
    context.fillStyle = '#f2ecdc';
    context.beginPath();
    context.moveTo(x - w / 2, y);
    context.lineTo(x, y - h);
    context.lineTo(x + w / 2, y);
    context.closePath();
    context.fill();
    context.fillStyle = '#ddd3b8';
    context.beginPath();
    context.moveTo(x, y - h);
    context.lineTo(x + w / 2, y);
    context.lineTo(x + w * 0.08, y);
    context.closePath();
    context.fill();
  }

  function drawFlag(x, y, scale) {
    const poleH = 90 * scale;
    context.strokeStyle = '#3a3f45';
    context.lineWidth = Math.max(1.5, 4 * scale);
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x, y - poleH);
    context.stroke();
    context.fillStyle = '#e5534b';
    context.beginPath();
    context.moveTo(x, y - poleH);
    context.lineTo(x + 34 * scale, y - poleH + 11 * scale);
    context.lineTo(x, y - poleH + 22 * scale);
    context.closePath();
    context.fill();
  }

  function drawGantry(x, yTop, yRoad, width, scale) {
    const postW = Math.max(3, 10 * scale);
    const bannerH = Math.max(6, 64 * scale);
    context.fillStyle = '#22262b';
    context.fillRect(x - width / 2, yTop, postW, yRoad - yTop);
    context.fillRect(x + width / 2 - postW, yTop, postW, yRoad - yTop);
    context.fillStyle = '#101820';
    context.fillRect(x - width / 2, yTop, width, bannerH);
    // Checkered hem under the banner.
    const squares = 12;
    for (let index = 0; index < squares; index += 1) {
      context.fillStyle = index % 2 === 0 ? '#f4f1e6' : '#16181c';
      context.fillRect(x - width / 2 + (width / squares) * index, yTop + bannerH, width / squares, bannerH * 0.45);
    }
    if (width > 130) text('SALTWIND', x, yTop + bannerH * 0.72, Math.max(10, bannerH * 0.55), '#f4f1e6', 'center', '700');
  }

  /** A rear view of one car, drawn at (x, yBottom) with body width `w`. */
  function drawCar(x, yBottom, w, def, opts) {
    const h = w * 0.62;
    const tilt = opts.tilt || 0;
    context.save();
    context.translate(x, yBottom);
    if (tilt !== 0) context.rotate(tilt);
    context.scale(1, 1);
    // Shadow.
    context.fillStyle = 'rgba(20, 18, 12, 0.35)';
    context.beginPath();
    context.ellipse(0, 2, w * 0.52, h * 0.07, 0, 0, Math.PI * 2);
    context.fill();
    // Wheels.
    context.fillStyle = '#16181c';
    context.fillRect(-w * 0.48, -h * 0.22, w * 0.1, h * 0.24);
    context.fillRect(w * 0.38, -h * 0.22, w * 0.1, h * 0.24);
    // Body: a low trapezoid, wider at the road.
    context.fillStyle = def.color;
    context.beginPath();
    context.moveTo(-w * 0.5, 0);
    context.lineTo(-w * 0.42, -h * 0.52);
    context.lineTo(w * 0.42, -h * 0.52);
    context.lineTo(w * 0.5, 0);
    context.closePath();
    context.fill();
    // Cabin, shaped by the silhouette: wedge low and long, hatch tall and boxy, wing
    // wide with a spoiler, open with no roof at all. The shapes are exaggerated so
    // two cars read apart at a glance.
    if (def.silhouette === SILHOUETTE_OPEN) {
      context.fillStyle = def.dark;
      context.fillRect(-w * 0.3, -h * 0.62, w * 0.6, h * 0.14);
      context.fillStyle = def.glass;
      context.fillRect(-w * 0.26, -h * 0.6, w * 0.2, h * 0.12);
      context.fillRect(w * 0.06, -h * 0.6, w * 0.2, h * 0.12);
    } else {
      // Roof in the car's dark shade, with a rear window inset in glass: a cabin
      // painted all glass reads as a black slab when the car is big on screen.
      const cabinH = def.silhouette === SILHOUETTE_WEDGE ? h * 0.22 : def.silhouette === SILHOUETTE_HATCH ? h * 0.5 : h * 0.34;
      const cabinTop = def.silhouette === SILHOUETTE_WEDGE ? 0.18 : def.silhouette === SILHOUETTE_HATCH ? 0.34 : 0.28;
      context.fillStyle = def.dark;
      context.beginPath();
      context.moveTo(-w * 0.36, -h * 0.52);
      context.lineTo(-w * cabinTop, -h * 0.52 - cabinH);
      context.lineTo(w * cabinTop, -h * 0.52 - cabinH);
      context.lineTo(w * 0.36, -h * 0.52);
      context.closePath();
      context.fill();
      context.fillStyle = def.glass;
      context.beginPath();
      context.moveTo(-w * 0.28, -h * 0.54);
      context.lineTo(-w * (cabinTop * 0.72), -h * 0.52 - cabinH * 0.82);
      context.lineTo(w * (cabinTop * 0.72), -h * 0.52 - cabinH * 0.82);
      context.lineTo(w * 0.28, -h * 0.54);
      context.closePath();
      context.fill();
      if (def.silhouette === SILHOUETTE_WING) {
        context.fillStyle = def.dark;
        context.fillRect(-w * 0.46, -h * 0.86, w * 0.92, h * 0.07);
        context.fillRect(-w * 0.4, -h * 0.86, w * 0.05, h * 0.16);
        context.fillRect(w * 0.35, -h * 0.86, w * 0.05, h * 0.16);
      }
    }
    // Tail lights and plate.
    context.fillStyle = '#ff2e2e';
    context.fillRect(-w * 0.4, -h * 0.2, w * 0.16, h * 0.07);
    context.fillRect(w * 0.24, -h * 0.2, w * 0.16, h * 0.07);
    context.fillStyle = '#f4f1e6';
    context.fillRect(-w * 0.1, -h * 0.16, w * 0.2, h * 0.1);
    context.fillStyle = '#16181c';
    text(def.name.slice(0, 1), 0, -h * 0.06, Math.max(6, h * 0.09), '#16181c', 'center', '700');
    context.restore();
  }

  /** Dust kicked up at the player's rear wheels. The player car is drawn at a fixed
      screen spot, so its dust is screen space too: puffs rise from the wheels and fade
      on a fixed cycle of race time, which keeps a staged shot deterministic. World
      dust would sit behind the camera and never be seen. */
  function drawPlayerDust(state) {
    const player = state.player;
    if (!player.drift && !(player.offRoad && player.speed > 0.25 * (SEGMENT_LENGTH / (1 / 60)))) return;
    const baseX = VIEW.width / 2 + (state.lastSteer || 0) * 26;
    const baseY = VIEW.height - 14;
    for (let wheel = 0; wheel < 2; wheel += 1) {
      const wheelX = baseX + (wheel === 0 ? -118 : 118);
      for (let index = 0; index < 5; index += 1) {
        const phase = (state.time * 1.6 + index * 0.21 + wheel * 0.5) % 1;
        const spread = (hash2(index, wheel) - 0.5) * 70;
        const x = wheelX + spread * phase + (player.drift ? -(state.lastSteer || 0) * 60 * phase : 0);
        const y = baseY - 8 - phase * 64;
        const radius = 10 + phase * 30;
        context.fillStyle = `rgba(230, 220, 192, ${(0.6 * (1 - phase)).toFixed(3)})`;
        context.beginPath();
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  // ---- HUD ----

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.-';
    const minutes = Math.floor(seconds / 60);
    const rest = seconds - minutes * 60;
    return `${String(minutes).padStart(2, '0')}:${rest.toFixed(1).padStart(4, '0')}`;
  }

  function drawMinimap(state, x, y, w, h) {
    context.fillStyle = 'rgba(16, 24, 32, 0.78)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = '#2c3a48';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    const pad = 10;
    const px = (point) => x + pad + point.mapX * (w - pad * 2);
    const py = (point) => y + pad + point.mapY * (h - pad * 2);
    context.strokeStyle = '#e9e2cf';
    context.lineWidth = 3;
    context.lineJoin = 'round';
    context.beginPath();
    for (let index = 0; index < mapPoints.length; index += 4) {
      const point = mapPoints[index];
      if (index === 0) context.moveTo(px(point), py(point));
      else context.lineTo(px(point), py(point));
    }
    context.closePath();
    context.stroke();
    // Start line tick.
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(px(mapPoints[0]) - 5, py(mapPoints[0]));
    context.lineTo(px(mapPoints[0]) + 5, py(mapPoints[0]));
    context.stroke();
    // Dots: rivals grey, player gold.
    function dot(car, color, radius) {
      const segment = track.findSegment(car.z);
      const point = mapPoints[segment.index];
      const mx = px(point) + car.x * 4;
      const my = py(point);
      context.fillStyle = color;
      context.beginPath();
      context.arc(mx, my, radius, 0, Math.PI * 2);
      context.fill();
    }
    for (const rival of state.rivals) dot(rival, '#c8ccd2', 3);
    dot(state.player, PALETTE.gold, 4.5);
  }

  function drawHud(state, race) {
    const player = state.player;
    const speedKmh = Math.round((player.speed / (SEGMENT_LENGTH / (1 / 60))) * 320);
    const place = race.position();
    const lap = Math.min(Math.max(player.lap, 1), LAPS);

    // A dim strip behind the top HUD, so the numbers read over sky and clouds alike.
    context.fillStyle = 'rgba(13, 20, 32, 0.42)';
    context.fillRect(0, 0, VIEW.width, 108);

    // Top-left: place and lap, big enough to read at a glance.
    text(`P${place}`, 28, 62, 52, PALETTE.text, 'left', '800');
    text(`/ ${8}`, 102, 62, 26, PALETTE.muted, 'left', '700');
    text(`LAP ${lap}/${LAPS}`, 28, 96, 24, PALETTE.gold, 'left', '700');

    // Top-centre: race time and best lap.
    text(formatTime(state.elapsed), VIEW.width / 2, 48, 30, PALETTE.text, 'center', '700');
    text(`BEST LAP ${formatTime(state.bestLap)}`, VIEW.width / 2, 78, 17, PALETTE.muted, 'center', '700');

    // Top-right: speed with its unit underneath, then the minimap under that.
    text(`${speedKmh}`, VIEW.width - 28, 62, 52, PALETTE.text, 'right', '800');
    text('km/h', VIEW.width - 28, 92, 18, PALETTE.muted, 'right', '700');
    drawMinimap(state, VIEW.width - 218, 104, 190, 118);

    // Bottom-left: car name and mute state, over a dim patch so it reads over the salt.
    context.fillStyle = 'rgba(13, 20, 32, 0.5)';
    context.fillRect(16, VIEW.height - 46, 268, 30);
    text(`${race.playerCar().name.toUpperCase()}  ·  M: sound ${state.muted ? 'off' : 'on'}`, 28, VIEW.height - 24, 16, 'rgba(244, 241, 230, 0.9)', 'left', '600');
  }

  function drawCountdownLights(race) {
    const light = race.countdownLight();
    if (light < 0) return;
    const cy = 150;
    const gap = 64;
    const cx0 = VIEW.width / 2 - gap;
    for (let index = 0; index < 3; index += 1) {
      const lit = light === 0 ? true : index < 4 - light;
      const cx = cx0 + index * gap;
      context.fillStyle = 'rgba(16, 24, 32, 0.85)';
      context.beginPath();
      context.arc(cx, cy, 26, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = light === 0 ? PALETTE.green : lit ? PALETTE.red : '#3a2a28';
      context.beginPath();
      context.arc(cx, cy, 19, 0, Math.PI * 2);
      context.fill();
    }
    if (light === 0) text('GO!', VIEW.width / 2, cy + 84, 54, PALETTE.green, 'center', '800');
  }

  // ---- panels ----

  function drawPanel(x, y, w, h) {
    context.fillStyle = 'rgba(16, 24, 32, 0.88)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }

  function drawTitle(state, race, best) {
    const panelW = 780;
    const panelH = 400;
    const x = (VIEW.width - panelW) / 2;
    const y = (VIEW.height - panelH) / 2 - 20;
    drawPanel(x, y, panelW, panelH);
    text('SALTWIND SPRINT', VIEW.width / 2, y + 62, 52, PALETTE.text, 'center', '800');
    text('3 laps around the salt flats  ·  8 cars  ·  brake early for the Hook', VIEW.width / 2, y + 96, 20, PALETTE.muted, 'center', '600');

    // The three cars, as cards: name, three stat bars, one short line.
    const cardW = 224;
    const cardGap = 18;
    const cardsX = x + (panelW - (cardW * 3 + cardGap * 2)) / 2;
    const cardY = y + 128;
    const cardH = 164;
    const stats = [
      ['SPD', (car) => car.topSpeed],
      ['ACC', (car) => car.accel],
      ['GRIP', (car) => car.grip],
    ];
    for (let index = 0; index < PLAYER_CARS.length; index += 1) {
      const car = PLAYER_CARS[index];
      const cx = cardsX + index * (cardW + cardGap);
      const selected = race.state.playerCarIndex === index;
      context.fillStyle = selected ? 'rgba(242, 201, 76, 0.16)' : 'rgba(44, 58, 72, 0.5)';
      context.fillRect(cx, cardY, cardW, cardH);
      context.strokeStyle = selected ? PALETTE.gold : PALETTE.panelEdge;
      context.lineWidth = selected ? 3 : 1;
      context.strokeRect(cx + 1, cardY + 1, cardW - 2, cardH - 2);
      drawCar(cx + cardW / 2, cardY + 62, 110, car, {});
      text(`${index + 1}  ${car.name}`, cx + cardW / 2, cardY + 92, 19, PALETTE.text, 'center', '700');
      for (let s = 0; s < stats.length; s += 1) {
        const [label, get] = stats[s];
        const value = clamp((get(car) - 0.8) / 0.4, 0, 1);
        const by = cardY + 104 + s * 11;
        text(label, cx + 14, by, 11, PALETTE.muted, 'left', '700');
        context.fillStyle = '#2c3a48';
        context.fillRect(cx + 52, by - 9, 150, 6);
        context.fillStyle = PALETTE.gold;
        context.fillRect(cx + 52, by - 9, 150 * value, 6);
      }
      text(car.blurb, cx + cardW / 2, cardY + cardH - 12, 14, PALETTE.muted, 'center', '600');
    }
    text('Pick a car with 1 / 2 / 3 or a click, then press SPACE to race', VIEW.width / 2, y + 308, 20, PALETTE.gold, 'center', '700');
    text('Steer ← → or A D  ·  throttle W / ↑  ·  brake S / ↓  ·  pause P', VIEW.width / 2, y + 340, 17, PALETTE.muted, 'center', '600');
    const bestLine = best.place > 0
      ? `Best finish: P${best.place} in ${formatTime(best.time)}`
      : 'No finish yet — the Hook is waiting.';
    text(bestLine, VIEW.width / 2, y + 372, 17, PALETTE.muted, 'center', '600');
  }

  function drawPaused() {
    const w = 420;
    const h = 150;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    drawPanel(x, y, w, h);
    text('PAUSED', VIEW.width / 2, y + 62, 40, PALETTE.text, 'center', '800');
    text('Press P to keep racing', VIEW.width / 2, y + 104, 20, PALETTE.muted, 'center', '600');
  }

  function drawResults(state, race) {
    const order = race.finalOrder();
    const place = order.indexOf(state.player) + 1;
    const w = 560;
    const rows = Math.min(5, order.length);
    const h = 150 + rows * 32 + 62;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2 - 10;
    drawPanel(x, y, w, h);
    text(place === 1 ? 'YOU WIN THE SPRINT' : `FINISH — P${place}`, VIEW.width / 2, y + 58, 40, place === 1 ? PALETTE.gold : PALETTE.text, 'center', '800');
    text(`Total ${formatTime(state.player.finishTime)}  ·  Best lap ${formatTime(state.bestLap)}`, VIEW.width / 2, y + 92, 19, PALETTE.muted, 'center', '600');
    context.strokeStyle = PALETTE.panelEdge;
    context.beginPath();
    context.moveTo(x + 40, y + 112);
    context.lineTo(x + w - 40, y + 112);
    context.stroke();
    for (let index = 0; index < rows; index += 1) {
      const car = order[index];
      const isPlayer = car === state.player;
      const rowY = y + 142 + index * 32;
      text(`P${index + 1}`, x + 48, rowY, 20, isPlayer ? PALETTE.gold : PALETTE.text, 'left', '800');
      text(car.def.name, x + 110, rowY, 20, isPlayer ? PALETTE.gold : PALETTE.text, 'left', '700');
      const timeText = car.finished ? formatTime(car.finishTime) : `LAP ${Math.min(Math.max(car.lap, 1), LAPS)}/${LAPS}`;
      text(timeText, x + w - 48, rowY, 20, isPlayer ? PALETTE.gold : PALETTE.muted, 'right', '600');
    }
    text('Press SPACE to race again', VIEW.width / 2, y + h - 24, 20, PALETTE.gold, 'center', '700');
  }

  // ---- the frame ----

  /** Paint one frame: sky, road, dressing, cars, dust, HUD and the screen's panel. */
  function draw(race, screen, best) {
    const state = race.state;
    const player = state.player;

    // Camera shake on a bump.
    let shakeX = 0;
    let shakeY = 0;
    if (state.bumpFlash > 0) {
      shakeX = Math.sin(state.time * 91) * state.bumpFlash * 22;
      shakeY = Math.cos(state.time * 83) * state.bumpFlash * 14;
    }

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0d1420';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    drawSky(state);

    // Project the road ahead, near to far, clipping each segment under the last.
    const position = player.z;
    const baseSegment = track.findSegment(position);
    const basePercent = ((position % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH / SEGMENT_LENGTH;
    const playerSegment = track.findSegment(position);
    const playerPercent = basePercent;
    const playerY = lerp(playerSegment.y1, playerSegment.y2, playerPercent);
    const cameraX = player.x * ROAD_HALF;

    let maxY = VIEW.height;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    const segments = track.segments;
    const total = segments.length;
    for (let n = 0; n < DRAW_DISTANCE; n += 1) {
      const segment = segments[(baseSegment.index + n) % total];
      segment.looped = segment.index < baseSegment.index;
      segment.fog = Math.pow(n / DRAW_DISTANCE, 2) * 0.75;
      segment.clip = maxY;
      if (!segment.p1) {
        segment.p1 = segmentPoint(segment, 1);
        segment.p2 = segmentPoint(segment, 2);
      }
      segment.p1.worldZ = segment.index * SEGMENT_LENGTH;
      segment.p2.worldZ = (segment.index + 1) * SEGMENT_LENGTH;
      // A segment past the start line is measured from a camera one lap back.
      const cameraZ = position - (segment.looped ? track.trackLength : 0);
      project(segment.p1, cameraX - x, playerY + CAMERA_HEIGHT, cameraZ);
      project(segment.p2, cameraX - x - dx, playerY + CAMERA_HEIGHT, cameraZ);
      x += dx;
      dx += segment.curve;
      if (segment.p1.cameraZ <= cameraDepth || segment.p2.screenY >= segment.p1.screenY || segment.p2.screenY >= maxY) continue;
      drawSegment(segment, maxY);
      maxY = segment.p1.screenY;
    }

    // Cars, dressing and dust, far to near, each clipped under the road ahead of it.
    const carsBySegment = new Map();
    for (const rival of state.rivals) {
      const segment = track.findSegment(rival.z);
      if (!carsBySegment.has(segment.index)) carsBySegment.set(segment.index, []);
      carsBySegment.get(segment.index).push(rival);
    }
    for (let n = DRAW_DISTANCE - 1; n >= 0; n -= 1) {
      const segment = segments[(baseSegment.index + n) % total];
      if (!segment.p1 || segment.p1.cameraZ <= cameraDepth) continue;
      const clipY = segment.clip;
      context.save();
      context.beginPath();
      context.rect(0, 0, VIEW.width, clipY);
      context.clip();
      for (const sprite of segment.sprites) {
        const scale = segment.p1.scale;
        const sx = segment.p1.screenX + segment.p1.screenW * sprite.offset;
        const sy = segment.p1.screenY;
        if (sprite.type === SPRITE_TURBINE) drawTurbine(sx, sy, scale, state.time, segment.index);
        else if (sprite.type === SPRITE_PYRAMID) drawPyramid(sx, sy, scale, sprite.small);
        else if (sprite.type === SPRITE_FLAG) drawFlag(sx, sy, scale);
        else if (sprite.type === SPRITE_GANTRY) drawGantry(sx, sy - 620 * scale, sy, segment.p1.screenW * 2, scale);
      }
      const cars = carsBySegment.get(segment.index);
      if (cars) {
        // Nearer cars paint last, so a car never shows through the one in front of it.
        const ordered = [...cars].sort((a, b) => b.z - a.z);
        for (const car of ordered) {
          const percent = ((car.z % SEGMENT_LENGTH) + SEGMENT_LENGTH) % SEGMENT_LENGTH / SEGMENT_LENGTH;
          const scale = lerp(segment.p1.scale, segment.p2.scale, percent);
          const sx = lerp(segment.p1.screenX, segment.p2.screenX, percent) + lerp(segment.p1.screenW, segment.p2.screenW, percent) * car.x;
          const sy = lerp(segment.p1.screenY, segment.p2.screenY, percent);
          const w = lerp(segment.p1.screenW, segment.p2.screenW, percent) * 0.46;
          if (w > 3) drawCar(sx, sy, w, car.def, {});
        }
      }
      context.restore();
    }
    // The player's car, big at the bottom centre, leaning into a drift, with its dust.
    const speedRatio = player.speed / race.topSpeed();
    const steerLean = (state.lastSteer || 0) * 0.05 + (player.drift ? (state.lastSteer || 0) * 0.05 : 0);
    drawPlayerDust(state);
    drawCar(VIEW.width / 2 + (state.lastSteer || 0) * 26, VIEW.height - 14, 300, race.playerCar(), { tilt: steerLean });

    // Speed streaks at the screen edges when flat out.
    if (speedRatio > 0.72 && race.state.phase === PHASE_RACE) {
      const frame = Math.floor(state.time * 60);
      context.strokeStyle = 'rgba(244, 241, 230, 0.5)';
      context.lineWidth = 3;
      for (let index = 0; index < 10; index += 1) {
        const side = index % 2 === 0 ? 0 : 1;
        const rx = side === 0 ? hash2(frame, index) * 90 : VIEW.width - hash2(frame, index) * 90;
        const ry = hash2(index, frame) * VIEW.height;
        const len = 34 + speedRatio * 70;
        context.beginPath();
        context.moveTo(rx, ry);
        context.lineTo(rx, ry + len);
        context.stroke();
      }
    }

    // HUD, countdown lights and the screen's panel.
    if (screen === SCREEN_TITLE) drawTitle(state, race, best);
    else {
      drawHud(state, race);
      drawCountdownLights(race);
      if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawResults(state, race);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
