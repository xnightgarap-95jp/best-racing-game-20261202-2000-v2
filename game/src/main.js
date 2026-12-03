// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and results.
//
// ?seed=N fixes the race. ?shot=start|play|drift|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import {
  ACTION_CAR_1, ACTION_CAR_2, ACTION_CAR_3, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  EVENT_BUMP, EVENT_FINISH, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, PHASE_TITLE,
  createRace,
} from './race.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, titleCarAt } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = createTrack(random);
const race = createRace(track, random);
const renderer = createRenderer(canvas, track);
const audio = createAudio();

function readBest() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BEST_KEY) ?? 'null');
    if (parsed && Number.isInteger(parsed.place) && Number.isFinite(parsed.time)) return parsed;
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
  return { place: 0, time: 0 };
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // See above.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, { place: 0, time: 0 });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__debug = scene.debug;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let lastLight = -1;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    race.reset(race.state.playerCarIndex);
    race.startCountdown();
    screen = SCREEN_PLAY;
    lastLight = -1;
    accumulator = 0;
    announce('Race starting. Three, two, one, go.');
  }

  function finishRace() {
    screen = SCREEN_OVER;
    const order = race.finalOrder();
    const place = order.indexOf(race.state.player) + 1;
    if (best.place === 0 || place < best.place || (place === best.place && race.state.player.finishTime < best.time)) {
      best = { place, time: race.state.player.finishTime };
      saveBest(best);
    }
    audio.finishBeep();
    announce(`Finished P${place}. Press Space to race again.`);
  }

  function pickCar(index) {
    if (screen !== SCREEN_TITLE) return;
    race.reset(index);
    announce(`Picked ${race.playerCar().name}.`);
  }

  function clickCar(clientX, clientY) {
    if (screen !== SCREEN_TITLE) return -1;
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    const ox = (window.innerWidth - 1280 * scale) / 2;
    const oy = (window.innerHeight - 720 * scale) / 2;
    const lx = (clientX - ox) / scale;
    const ly = (clientY - oy) / scale;
    const index = titleCarAt(lx, ly);
    if (index >= 0) pickCar(index);
    return index;
  }

  function handleActions() {
    const actions = input.takeActions();
    // A pointer click is one confirm: on the title it picks a car when it lands on
    // one, and only starts the race when it lands elsewhere.
    const clicked = canvas.__clicked === true;
    canvas.__clicked = false;
    if (actions & ACTION_MUTE) {
      race.state.muted = audio.toggleMute();
      return;
    }
    if (actions & ACTION_CAR_1) pickCar(0);
    if (actions & ACTION_CAR_2) pickCar(1);
    if (actions & ACTION_CAR_3) pickCar(2);
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE) {
        if (!clicked || clickCar(canvas.__clickX ?? -1, canvas.__clickY ?? -1) < 0) startRace();
      } else if (screen === SCREEN_OVER) startRace();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const phase = race.state.phase;
    if (phase === PHASE_TITLE) {
      race.step(STEP, { steer: 0, throttle: false, brake: false });
      return;
    }
    const light = race.countdownLight();
    if (light !== lastLight) {
      if (light >= 0) audio.countBeep(light);
      lastLight = light;
    }
    const events = race.step(STEP, {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
    });
    const speedRatio = race.state.player.speed / race.topSpeed();
    audio.update(speedRatio, race.state.player.drift, race.state.player.offRoad);
    if (events & EVENT_FINISH) finishRace();
    else if (events & EVENT_BUMP) announce('Bump.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // The results screen keeps its world rolling behind the panel.
    if (screen === SCREEN_OVER) race.step(STEP, { steer: 0, throttle: false, brake: false });
    renderer.draw(race, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the race run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Saltwind Sprint. Pick a car, then press Space to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
