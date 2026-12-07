// Coral Bay Cup — the entry point: canvas, loop, menus and the debug handle.
// Wires input, audio, world and render together and runs the 60 Hz loop.
// The ?shot= scenes run before the first frame, so a screenshot URL opens
// straight onto its scene.

import { VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput, endFrame, wasPressed } from './input.js';
import { applyShotFromUrl } from './shots.js';
import { drawFrame } from './render.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_PAUSED, PHASE_PLAY, PHASE_TITLE, createWorld, scoreGoal, startMatch, updateWorld } from './world.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const seedParam = Number.parseInt(new URLSearchParams(window.location.search).get('seed') || '1', 10) || 1;
const world = createWorld(seedParam);
const input = createInput(canvas);
const audio = createAudio();

// The shot scene (if any) drives the real match before the first frame.
const shot = applyShotFromUrl(world, audio);

// Clickable buttons: Start on the title screen, Play Again at full time.
const START_BUTTON = { x: 510, y: 480, w: 260, h: 62 };
const AGAIN_BUTTON = { x: 510, y: 460, w: 260, h: 56 };

function inside(button, x, y) {
  return x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h;
}

function handleMenuClicks() {
  for (const click of input.mouse.clicks) {
    if (world.phase === PHASE_TITLE && inside(START_BUTTON, click.x, click.y)) {
      audio.unlock();
      audio.blip();
      startMatch(world, audio);
    } else if (world.phase === PHASE_FULLTIME && inside(AGAIN_BUTTON, click.x, click.y)) {
      audio.blip();
      startMatch(world, audio);
    }
  }
}

function handleKeys() {
  if (wasPressed(input, 'confirm')) {
    if (world.phase === PHASE_TITLE) {
      audio.unlock();
      audio.blip();
      startMatch(world, audio);
    } else if (world.phase === PHASE_FULLTIME) {
      audio.blip();
      startMatch(world, audio);
    }
  }
  if (wasPressed(input, 'pause')) {
    if (world.phase === PHASE_PLAY) {
      world.phaseBeforePause = PHASE_PLAY;
      world.phase = PHASE_PAUSED;
      audio.blip();
    } else if (world.phase === PHASE_PAUSED) {
      world.phase = world.phaseBeforePause;
      audio.blip();
    }
  }
  if (wasPressed(input, 'mute')) {
    const muted = audio.toggleMute();
    world.message = muted ? 'Sound off' : 'Sound on';
    world.messageSeconds = 1.2;
  }
  if (wasPressed(input, 'restart')) {
    if (world.phase === PHASE_PLAY || world.phase === PHASE_PAUSED || world.phase === PHASE_FULLTIME || world.phase === PHASE_GOAL) {
      audio.blip();
      startMatch(world, audio);
    }
  }
}

// Exposed for the play-test driver: the live world, and helpers that force
// real game events through the same code the player triggers.
window.__game = {
  world,
  input,
  audio,
  shot,
  state: world,
  phase: () => world.phase,
  score: () => ({ ...world.score }),
  clock: () => world.clockSeconds,
  start: () => startMatch(world, audio),
  // Force a real goal through the same code a crossed line triggers.
  forceGoal: (team) => scoreGoal(world, team, audio),
  // Jump the clock forward by real update steps (used by the test driver).
  fastForward: (seconds) => {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i += 1) updateWorld(world, input, audio, 1 / 60);
  },
};

let lastTime = performance.now();
let accumulated = 0;
const STEP = 1 / 60;

function frame(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  accumulated += dt;
  // Fixed-step updates keep physics identical at any display rate.
  while (accumulated >= STEP) {
    handleMenuClicks();
    handleKeys();
    if (world.phase === PHASE_PLAY || world.phase === PHASE_GOAL) {
      updateWorld(world, input, audio, STEP);
    } else if (world.phase === PHASE_FULLTIME) {
      world.phaseSeconds += STEP;
      world.time += STEP;
      if (world.crowdExcite > 0) world.crowdExcite = Math.max(0, world.crowdExcite - STEP * 0.25);
    } else {
      world.time += STEP;
    }
    endFrame(input, STEP);
    accumulated -= STEP;
  }
  drawFrame(ctx, world, input, world.time);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
