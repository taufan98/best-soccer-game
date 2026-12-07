// Coral Bay Cup — ball physics and the pitch's hard edges.
// The ball rolls with friction, bounces off posts and touchlines, and the
// goal mouths are the only openings in the goal lines. This module never
// decides what a restart is — it only reports what crossed which line.

import { BALL, PITCH, PLAYER, clamp } from './config.js';

export function goalMouthTop() {
  return PITCH.y + (PITCH.height - PITCH.goalMouth) / 2;
}

export function goalMouthBottom() {
  return PITCH.y + (PITCH.height + PITCH.goalMouth) / 2;
}

export function goalLineLeft() {
  return PITCH.x;
}

export function goalLineRight() {
  return PITCH.x + PITCH.width;
}

/** Move the ball one step: friction, then wall bounces, then goal checks. */
export function stepBall(ball, dt, onPost) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = Math.pow(BALL.friction, dt * 60);
  ball.vx *= drag;
  ball.vy *= drag;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < BALL.stopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  } else if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
  // Spin follows speed, so the ball visibly rolls faster when it flies.
  ball.spin += (speed / BALL.radius) * dt;
  ball.speed = Math.hypot(ball.vx, ball.vy);

  // Touchlines and goal lines do NOT bounce the ball: it runs out of play
  // and the world module awards a throw-in, corner or goal kick. Only the
  // posts bounce, below.

  // Posts: the two mouth corners on each goal. A hit bounces the ball back
  // and reports itself so the game can play the post sound.
  const posts = [
    { x: goalLineLeft(), y: goalMouthTop() },
    { x: goalLineLeft(), y: goalMouthBottom() },
    { x: goalLineRight(), y: goalMouthTop() },
    { x: goalLineRight(), y: goalMouthBottom() },
  ];
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const d = Math.hypot(dx, dy);
    const min = BALL.radius + 4;
    if (d > 0 && d < min) {
      const nx = dx / d;
      const ny = dy / d;
      ball.x = post.x + nx * min;
      ball.y = post.y + ny * min;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
        ball.vx *= 0.75;
        ball.vy *= 0.75;
        if (onPost) onPost();
      }
    }
  }
}

/**
 * Where the ball is relative to the pitch, once it has crossed a line.
 * Returns null while the ball is in play, else one of:
 * goal-home / goal-away (inside a mouth), throw (over a touchline),
 * corner-home / corner-away (behind a goal line, not a goal), each naming
 * which side the ball crossed and who touched it last.
 */
export function classifyOutOfBounds(ball, lastTouchTeam) {
  const inMouth = ball.y > goalMouthTop() && ball.y < goalMouthBottom();
  if (ball.x < goalLineLeft() - BALL.radius) {
    if (inMouth) return { type: 'goal', scorer: 'away' };
    return { type: 'corner', side: 'left', conceder: lastTouchTeam };
  }
  if (ball.x > goalLineRight() + BALL.radius) {
    if (inMouth) return { type: 'goal', scorer: 'home' };
    return { type: 'corner', side: 'right', conceder: lastTouchTeam };
  }
  if (ball.y < PITCH.y - BALL.radius || ball.y > PITCH.y + PITCH.height + BALL.radius) {
    return { type: 'throw', side: ball.y < PITCH.y ? 'top' : 'bottom', lastTouch: lastTouchTeam };
  }
  return null;
}

/** Keep a player inside the pitch (goalkeepers may step into the goal area). */
export function clampPlayerToPitch(player) {
  const margin = PLAYER.radius;
  player.x = clamp(player.x, PITCH.x - PITCH.goalDepth - margin, PITCH.x + PITCH.width + PITCH.goalDepth + margin);
  player.y = clamp(player.y, PITCH.y + margin, PITCH.y + PITCH.height - margin);
}

/**
 * A player close to a slow-enough ball traps it: the ball sticks to the
 * player's feet and follows them. Returns true when a trap happened.
 */
export function tryTrapBall(ball, player) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 560) return false;
  const d = Math.hypot(ball.x - player.x, ball.y - player.y);
  if (d > PLAYER.trapRadius + BALL.radius) return false;
  ball.owner = player;
  ball.vx = 0;
  ball.vy = 0;
  return true;
}

/** A player with the ball dribbles it just ahead of their facing direction. */
export function dribbleBall(ball, player) {
  const ahead = 20;
  ball.x = player.x + Math.cos(player.facing) * ahead;
  ball.y = player.y + Math.sin(player.facing) * ahead;
  ball.vx = 0;
  ball.vy = 0;
}

/** Kick the ball from a player at an angle, with a speed and a little lift. */
export function kickBall(ball, player, angle, speed) {
  ball.owner = null;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.z = 0;
  ball.zv = speed * 0.12;
  ball.spin += speed * 0.01;
}

/** Ball height for the little arc a shot takes; decays back to the ground. */
export function stepBallHeight(ball, dt) {
  if (ball.z === 0 && ball.zv === 0) return;
  ball.z += ball.zv * dt;
  ball.zv -= 900 * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    ball.zv = 0;
  }
}
