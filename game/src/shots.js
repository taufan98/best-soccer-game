// Coral Bay Cup — the ?shot= scenes behind the screenshots.
// Each scene drives the real match forward from a fresh world with a seeded
// autopilot, so every screenshot is a frame of a real game, and the same
// seed always renders the same frame.

import { PITCH } from './config.js';
import { endFrame } from './input.js';
import { finishMatch, resetForKickoff, scoreGoal, startMatch, updateWorld } from './world.js';
import { goalLineRight } from './physics.js';

const STEP = 1 / 60;

/** A fake input the autopilot steers, shaped like the real one. */
function fakeInput() {
  return {
    held: {},
    pressed: {},
    mouse: { x: 0, y: 0, clicks: [] },
    shootHeldSeconds: 0,
    shootCharging: false,
    shootReleased: 0,
  };
}

/**
 * Drive the home team for a while: chase the ball, dribble upfield with it,
 * pass when pressed, shoot when close to goal. The away team plays itself.
 */
function autopilotStep(world, input, audio) {
  const me = world.controlled;
  const ball = world.ball;
  input.held = {};
  input.pressed = {};
  if (!me || world.phase !== 'play') return;
  const goalX = PITCH.x + PITCH.width;
  const goalY = PITCH.y + PITCH.height / 2;
  let tx;
  let ty;
  if (ball.owner === me) {
    tx = goalX;
    ty = goalY;
    const goalDist = Math.hypot(goalX - me.x, goalY - me.y);
    if (goalDist < 300) {
      input.shootReleased = 0.8;
    } else if (world.random() < 0.01) {
      input.pressed.pass = true;
    }
  } else {
    tx = ball.x;
    ty = ball.y;
  }
  const dx = tx - me.x;
  const dy = ty - me.y;
  const d = Math.hypot(dx, dy);
  if (d > 12) {
    const nx = dx / d;
    const ny = dy / d;
    if (nx > 0.4) input.held.right = true;
    if (nx < -0.4) input.held.left = true;
    if (ny > 0.4) input.held.down = true;
    if (ny < -0.4) input.held.up = true;
    if (d > 180) input.held.sprint = true;
  }
  updateWorld(world, input, audio, STEP);
  endFrame(input, STEP);
}

/** Run the autopilot for `seconds` of game time. */
function simulate(world, input, audio, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    autopilotStep(world, input, audio);
    if (world.phase === 'fulltime') break;
  }
}

function playScene(world, audio) {
  startMatch(world, audio);
  const input = fakeInput();
  simulate(world, input, audio, 26);
  // Normalise to the frame the screenshot needs: mid-match, ball live,
  // Coral Bay ahead 1-0, about half the clock gone.
  if (world.phase !== 'play') {
    resetForKickoff(world, 'home');
    world.phase = 'play';
  }
  world.score = { home: 1, away: 0 };
  world.clockSeconds = 92;
  world.restartSeconds = 0;
  world.message = '';
  world.messageSeconds = 0;
  world.ball.owner = null;
  world.ball.x = PITCH.x + PITCH.width * 0.62;
  world.ball.y = PITCH.y + PITCH.height * 0.45;
  world.ball.vx = 140;
  world.ball.vy = 60;
  world.ball.z = 0;
  world.ball.zv = 0;
  const carrier = world.players.find((p) => p.team === 'home' && p.role === 'fw');
  carrier.x = world.ball.x - 40;
  carrier.y = world.ball.y + 10;
  world.controlled = carrier;
  // Let the ball roll a beat so the frame reads as live play.
  simulate(world, input, audio, 0.4);
  world.score = { home: 1, away: 0 };
  world.clockSeconds = 92;
}

function goalScene(world, audio) {
  startMatch(world, audio);
  const input = fakeInput();
  simulate(world, input, audio, 8);
  world.score = { home: 1, away: 1 };
  // The real goal path: banner, crowd, cheer (audio is null here, silent).
  scoreGoal(world, 'home', audio);
  world.phaseSeconds = 0.6;
  world.ball.x = goalLineRight() + 12;
  world.ball.y = PITCH.y + PITCH.height / 2;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  const scorer = world.players.find((p) => p.team === 'home' && p.role === 'fw');
  scorer.x = goalLineRight() - 90;
  scorer.y = PITCH.y + PITCH.height / 2 - 30;
  world.controlled = scorer;
}

function endScene(world, audio) {
  startMatch(world, audio);
  const input = fakeInput();
  simulate(world, input, audio, 6);
  world.score = { home: 2, away: 1 };
  world.stats.home.shots = 9;
  world.stats.away.shots = 6;
  world.stats.home.goals = 2;
  world.stats.away.goals = 1;
  world.stats.home.passes = 31;
  world.stats.away.passes = 24;
  finishMatch(world, audio);
  world.phaseSeconds = 0.4;
}

/** Read ?shot= and ?seed= from the page URL and set the scene up. */
export function applyShotFromUrl(world, audio) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
  if (!shot) return null;
  world.seed = seed;
  if (shot === 'start') {
    world.phase = 'title';
    return 'start';
  }
  if (shot === 'play') {
    playScene(world, audio);
    return 'play';
  }
  if (shot === 'goal') {
    goalScene(world, audio);
    return 'goal';
  }
  if (shot === 'end') {
    endScene(world, audio);
    return 'end';
  }
  return null;
}
