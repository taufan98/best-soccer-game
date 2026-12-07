// Coral Bay Cup — keyboard and mouse input.
// Keeps the raw events in one place: the game reads `held` for movement,
// `pressed` for one-shot actions, and mouse clicks with their canvas position.

const KEY_ALIASES = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
  KeyX: 'pass',
  KeyK: 'pass',
  KeyZ: 'shoot',
  KeyJ: 'shoot',
  Space: 'shoot',
  ShiftLeft: 'sprint',
  ShiftRight: 'sprint',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyR: 'restart',
  Enter: 'confirm',
};

export function createInput(canvas) {
  const input = {
    // Keys held down right now, by action name.
    held: {},
    // Actions pressed since the last frame was consumed.
    pressed: {},
    // Latest mouse position in canvas pixels, and clicks since last frame.
    mouse: { x: 0, y: 0, clicks: [] },
    // True while the shoot key is held, for charging a shot.
    shootHeldSeconds: 0,
    shootCharging: false,
    // Seconds the shoot key was held, set once on release; read, then cleared.
    shootReleased: 0,
  };

  function press(action) {
    if (!input.held[action]) input.pressed[action] = true;
    input.held[action] = true;
    if (action === 'shoot') input.shootCharging = true;
  }

  function release(action) {
    input.held[action] = false;
    if (action === 'shoot') {
      input.shootCharging = false;
      // The world reads this edge once, then endFrame clears it.
      input.shootReleased = input.shootHeldSeconds;
    }
  }

  window.addEventListener('keydown', (event) => {
    const action = KEY_ALIASES[event.code];
    if (!action) return;
    if (action === 'shoot' || action === 'up' || action === 'down') event.preventDefault();
    press(action);
  });
  window.addEventListener('keyup', (event) => {
    const action = KEY_ALIASES[event.code];
    if (action) release(action);
  });
  window.addEventListener('blur', () => {
    input.held = {};
    input.shootCharging = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    input.mouse.x = x;
    input.mouse.y = y;
    input.mouse.clicks.push({ x, y, button: event.button });
  });

  return input;
}

/** Movement direction from the held keys, normalised, or null when idle. */
export function moveDirection(input) {
  const x = (input.held.right ? 1 : 0) - (input.held.left ? 1 : 0);
  const y = (input.held.down ? 1 : 0) - (input.held.up ? 1 : 0);
  if (x === 0 && y === 0) return null;
  const length = Math.hypot(x, y);
  return { x: x / length, y: y / length };
}

/** True once for each press; call at the end of a frame to clear the edge. */
export function wasPressed(input, action) {
  return Boolean(input.pressed[action]);
}

/** Clear the per-frame edges and clicks after the game has read them. */
export function endFrame(input, dt) {
  input.pressed = {};
  input.mouse.clicks = [];
  // shootReleased is NOT cleared here: the world consumes it at the top of
  // its next step, so a release that lands between steps is never lost.
  if (input.shootCharging) input.shootHeldSeconds += dt;
  else input.shootHeldSeconds = 0;
}

/** A synthetic key press, for the ?shot= autopilot and for tests. */
export function fakePress(input, action) {
  input.pressed[action] = true;
  input.held[action] = true;
}

export function fakeRelease(input, action) {
  input.held[action] = false;
}
