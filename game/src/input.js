// Keyboard and pointer input. Held keys give steering, throttle and brake; one-shot
// presses (start, pause, car choice) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CAR_1 = 4;
export const ACTION_CAR_2 = 8;
export const ACTION_CAR_3 = 16;
export const ACTION_MUTE = 32;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const THROTTLE = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let left = false;
  let right = false;
  let throttle = false;
  let brake = false;
  let actions = 0;

  function clearHeld() {
    left = false;
    right = false;
    throttle = false;
    brake = false;
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (THROTTLE.has(event.code)) throttle = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'Digit1' || event.code === 'Numpad1') {
      if (!event.repeat) actions |= ACTION_CAR_1;
    } else if (event.code === 'Digit2' || event.code === 'Numpad2') {
      if (!event.repeat) actions |= ACTION_CAR_2;
    } else if (event.code === 'Digit3' || event.code === 'Numpad3') {
      if (!event.repeat) actions |= ACTION_CAR_3;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (THROTTLE.has(event.code)) throttle = false;
    else if (BRAKE.has(event.code)) brake = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', clearHeld);
  target.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    // Remember where the click landed so the title screen can pick a car by it.
    target.__clicked = true;
    target.__clickX = event.clientX;
    target.__clickY = event.clientY;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    steer() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    throttle() {
      return throttle;
    },
    brake() {
      return brake;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
