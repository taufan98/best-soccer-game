// Coral Bay Cup — the brains of the eleven players you do not control.
// Every AI player thinks in the same terms: where the ball is, which goal
// it attacks, and which teammate is best placed to receive it.

import { PITCH, PLAYER, TEAMS, angleTo, clamp, distance } from './config.js';
import { goalLineLeft, goalLineRight, goalMouthBottom, goalMouthTop } from './physics.js';

// These helpers take a team key ('home' | 'away') and look the team up:
// player.team is the key, player.teamDef is the full team record.
function attackGoalX(teamKey) {
  return TEAMS[teamKey].attacksRight ? goalLineRight() : goalLineLeft();
}

function ownGoalX(teamKey) {
  return TEAMS[teamKey].attacksRight ? goalLineLeft() : goalLineRight();
}

function ownGoalCentre(teamKey) {
  return { x: ownGoalX(teamKey), y: PITCH.y + PITCH.height / 2 };
}

/** The nearest outfield teammate to a point, used for passing choices. */
export function nearestTeammate(player, teammates, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const mate of teammates) {
    if (mate === player || mate.role === 'gk') continue;
    const d = distance(mate.x, mate.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = mate;
    }
  }
  return best;
}

/** Pick a pass target: the teammate furthest upfield who is not marked. */
export function choosePassTarget(carrier, teammates, opponents) {
  const forward = carrier.teamDef.attacksRight ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === carrier || mate.role === 'gk') continue;
    const progress = (mate.x - carrier.x) * forward;
    let nearestOpponent = Infinity;
    for (const opp of opponents) {
      nearestOpponent = Math.min(nearestOpponent, distance(mate.x, mate.y, opp.x, opp.y));
    }
    const score = progress * 1.2 + Math.min(nearestOpponent, 220) - distance(carrier.x, carrier.y, mate.x, mate.y) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** A goalkeeper shuffles along the mouth, tracking the ball's angle. */
export function goalkeeperTarget(gk, ball) {
  const centre = ownGoalCentre(gk.team);
  const mouthCentre = PITCH.y + PITCH.height / 2;
  // Stand a step off the line, shifted toward the ball's height.
  const shift = clamp((ball.y - mouthCentre) * 0.28, -52, 52);
  const line = TEAMS[gk.team].attacksRight ? centre.x + 14 : centre.x - 14;
  return { x: line, y: mouthCentre + shift };
}

/**
 * Where an outfield player without the ball should stand: a home spot that
 * shifts with the ball, plus a push upfield when their team has it.
 */
export function supportSpot(player, ball, hasBall) {
  const home = player.homeSpot;
  const forward = player.teamDef.attacksRight ? 1 : -1;
  const ballPull = 0.22;
  const push = hasBall ? 55 : 0;
  return {
    x: clamp(home.x + (ball.x - home.x) * ballPull + push * forward, PITCH.x + 30, PITCH.x + PITCH.width - 30),
    y: clamp(home.y + (ball.y - home.y) * ballPull, PITCH.y + 30, PITCH.y + PITCH.height - 30),
  };
}

/** Move a player toward a point at a speed, facing the way they travel. */
export function moveToward(player, target, speed, dt) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return;
  const step = Math.min(d, speed * dt);
  player.x += (dx / d) * step;
  player.y += (dy / d) * step;
  player.facing = Math.atan2(dy, dx);
}

/**
 * One AI decision tick for a single player. `controlled` is the player the
 * human drives (AI leaves them alone); `ballCarrier` is whoever has the ball.
 * Returns an action the world should carry out, or null.
 */
export function aiDecide(player, world, controlled, ballCarrier, dt) {
  if (player === controlled) return null;
  const { ball } = world;
  const myTeam = player.team;
  const opponents = world.players.filter((p) => p.team !== myTeam);
  const teammates = world.players.filter((p) => p.team === myTeam);
  const myTeamHasBall = ballCarrier && ballCarrier.team === myTeam;
  const iHaveBall = ballCarrier === player;

  if (player.role === 'gk') {
    // A loose ball flying at our goal: dive for the intercept, full sprint.
    const goal = ownGoalCentre(player.team);
    const goalDist = distance(ball.x, ball.y, goal.x, goal.y);
    const towardGoal = ball.owner === null && Math.hypot(ball.vx, ball.vy) > 240
      && ((TEAMS[player.team].attacksRight && ball.vx < 0) || (!TEAMS[player.team].attacksRight && ball.vx > 0));
    if (towardGoal && goalDist < 320) {
      moveToward(player, { x: ball.x, y: ball.y }, PLAYER.sprintSpeed, dt);
      return null;
    }
    const target = goalkeeperTarget(player, ball);
    moveToward(player, target, PLAYER.walkSpeed * 0.85, dt);
    // A keeper with the ball at their feet clears it upfield after a beat.
    if (iHaveBall && world.time - player.ballSince > 0.9) {
      const forward = myTeam.attacksRight ? 0 : Math.PI;
      const up = world.random() < 0.5 ? -0.5 : 0.5;
      return { kind: 'shoot', angle: forward + up, power: 0.85 };
    }
    return null;
  }

  if (iHaveBall) {
    const goal = { x: attackGoalX(myTeam), y: PITCH.y + PITCH.height / 2 };
    const goalDist = distance(player.x, player.y, goal.x, goal.y);
    const nearestOpp = opponents.reduce((best, o) => Math.min(best, distance(player.x, player.y, o.x, o.y)), Infinity);
    // Close to goal with a lane: shoot. Pressed hard: pass. Else dribble up.
    if (goalDist < 320 && nearestOpp > 55) {
      const aim = Math.atan2(goal.y + (world.random() - 0.5) * 90 - player.y, goal.x - player.x);
      return { kind: 'shoot', angle: aim, power: 0.9 };
    }
    if (nearestOpp < 46) {
      const target = choosePassTarget(player, teammates, opponents);
      if (target) return { kind: 'pass', target };
    }
    const dribbleAngle = angleTo(player.x, player.y, goal.x, goal.y);
    moveToward(player, { x: player.x + Math.cos(dribbleAngle) * 60, y: player.y + Math.sin(dribbleAngle) * 60 }, PLAYER.walkSpeed * 0.9, dt);
    return null;
  }

  if (myTeamHasBall) {
    // Support the carrier: spread out and push upfield.
    const spot = supportSpot(player, ball, true);
    moveToward(player, spot, PLAYER.walkSpeed * 0.8, dt);
    return null;
  }

  // Defending: the closest outfielder presses the carrier, the rest mark
  // the nearest opponent or fall back toward their own goal.
  const outfield = teammates.filter((p) => p.role !== 'gk');
  const presser = outfield.reduce((best, p) => (distance(p.x, p.y, ball.x, ball.y) < distance(best.x, best.y, ball.x, ball.y) ? p : best), outfield[0]);
  if (player === presser && ballCarrier) {
    moveToward(player, { x: ball.x, y: ball.y }, PLAYER.walkSpeed * 1.02, dt);
    return null;
  }
  if (ballCarrier) {
    // Mark the opponent nearest to *this* defender, not to the carrier:
    // marking the carrier's nearest man piles every defender onto one spot.
    const mark = nearestTeammate(player, opponents, player.x, player.y);
    if (mark && player !== presser) {
      // Sit between the marked man and our goal, offset to our own lane so
      // two defenders never stand on exactly the same point.
      const goal = ownGoalCentre(myTeam);
      const lane = (player.number - 3) * 26;
      const tx = mark.x + (goal.x - mark.x) * 0.25;
      const ty = mark.y + (goal.y - mark.y) * 0.25 + lane;
      moveToward(player, { x: tx, y: ty }, PLAYER.walkSpeed * 0.9, dt);
      return null;
    }
  }
  const spot = supportSpot(player, ball, false);
  moveToward(player, spot, PLAYER.walkSpeed * 0.8, dt);
  return null;
}
