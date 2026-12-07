// Coral Bay Cup — the match itself: state, kickoffs, restarts, the clock.
// World owns every fact about a match in progress; render only draws it,
// and main only feeds it input and time.

import { BALL, CROWD, FORMATION, MATCH, PITCH, PLAYER, TEAMS, clamp, mulberry32 } from './config.js';
import { aiDecide, choosePassTarget, moveToward, nearestTeammate } from './ai.js';
import { classifyOutOfBounds, dribbleBall, goalLineLeft, goalLineRight, goalMouthBottom, goalMouthTop, kickBall, stepBall, stepBallHeight, tryTrapBall } from './physics.js';
import { moveDirection } from './input.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_PAUSED = 'paused';
export const PHASE_FULLTIME = 'fulltime';

/** A fresh match: teams on their kickoff spots, clock at 2:00, nobody scored. */
export function createWorld(seed = 1) {
  const world = {
    seed,
    random: mulberry32(seed),
    phase: PHASE_TITLE,
    phaseBeforePause: PHASE_PLAY,
    phaseSeconds: 0,
    clockSeconds: MATCH.durationSeconds,
    score: { home: 0, away: 0 },
    stats: {
      home: { shots: 0, goals: 0, passes: 0 },
      away: { shots: 0, goals: 0, passes: 0 },
    },
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, zv: 0, spin: 0, speed: 0, owner: null },
    players: [],
    controlled: null,
    lastTouchTeam: 'home',
    kickoffTeam: 'home',
    restart: null, // { kind: 'kickoff'|'throw'|'corner'|'goalkick', team, x, y }
    restartSeconds: 0,
    goalScorer: null,
    goalBannerSeconds: 0,
    crowdExcite: 0,
    crowd: buildCrowd(seed),
    shake: 0,
    result: null, // 'win' | 'draw' | 'lose' once the whistle blows
    message: '',
    messageSeconds: 0,
    time: 0,
  };
  buildPlayers(world);
  resetForKickoff(world, 'home');
  return world;
}

/** The crowd dots ringing the pitch, laid out once from the seed. */
export function buildCrowd(seed) {
  const random = mulberry32(seed * 7919 + 13);
  const dots = [];
  const gap = CROWD.gap;
  // Top and bottom stands.
  for (let x = PITCH.x - 60; x <= PITCH.x + PITCH.width + 60; x += gap) {
    for (const row of [0, 1]) {
      dots.push({ x: x + (random() - 0.5) * 10, y: PITCH.y - 34 - row * 22, baseY: PITCH.y - 34 - row * 22, phase: random() * Math.PI * 2, colour: pickCrowdColour(random) });
      dots.push({ x: x + (random() - 0.5) * 10, y: PITCH.y + PITCH.height + 34 + row * 22, baseY: PITCH.y + PITCH.height + 34 + row * 22, phase: random() * Math.PI * 2, colour: pickCrowdColour(random) });
    }
  }
  // End stands, behind each goal.
  for (let y = PITCH.y + 20; y <= PITCH.y + PITCH.height - 20; y += gap) {
    for (const row of [0, 1]) {
      dots.push({ x: PITCH.x - 44 - row * 22, y: y + (random() - 0.5) * 10, baseY: y + (random() - 0.5) * 10, phase: random() * Math.PI * 2, colour: pickCrowdColour(random) });
      dots.push({ x: PITCH.x + PITCH.width + 44 + row * 22, y: y + (random() - 0.5) * 10, baseY: y + (random() - 0.5) * 10, phase: random() * Math.PI * 2, colour: pickCrowdColour(random) });
    }
  }
  return dots;
}

function pickCrowdColour(random) {
  const palette = ['#f2f2f2', '#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#c77dff', '#8ac926'];
  return palette[Math.floor(random() * palette.length)];
}

function buildPlayers(world) {
  world.players = [];
  for (const teamKey of ['home', 'away']) {
    const team = TEAMS[teamKey];
    FORMATION[teamKey].forEach((spot, index) => {
      const player = {
        id: `${teamKey}-${index}`,
        team: teamKey,
        teamDef: team,
        role: spot.role,
        number: index + 1,
        x: 0,
        y: 0,
        homeSpot: { x: PITCH.x + spot.x * PITCH.width, y: PITCH.y + spot.y * PITCH.height },
        facing: team.attacksRight ? 0 : Math.PI,
        stamina: PLAYER.staminaMax,
        kickCooldown: 0,
        ballSince: -10,
        moving: false,
      };
      world.players.push(player);
    });
  }
}

/** Line both teams up for a kickoff, the named team taking the ball. */
export function resetForKickoff(world, kickingTeam) {
  world.kickoffTeam = kickingTeam;
  for (const player of world.players) {
    player.x = player.homeSpot.x;
    player.y = player.homeSpot.y;
    player.facing = player.teamDef.attacksRight ? 0 : Math.PI;
    player.stamina = PLAYER.staminaMax;
    player.kickCooldown = 0;
  }
  // The kicking team's nearest forward starts with the ball at the spot.
  const forwards = world.players.filter((p) => p.team === kickingTeam && p.role === 'fw');
  const kicker = forwards.reduce((best, p) => (Math.abs(p.y - (PITCH.y + PITCH.height / 2)) < Math.abs(best.y - (PITCH.y + PITCH.height / 2)) ? p : best), forwards[0]);
  world.ball.x = PITCH.x + PITCH.width / 2;
  world.ball.y = PITCH.y + PITCH.height / 2;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.zv = 0;
  world.ball.owner = kicker;
  world.ball.speed = 0;
  kicker.x = world.ball.x - (kicker.teamDef.attacksRight ? 24 : -24);
  kicker.y = world.ball.y;
  kicker.ballSince = world.time;
  world.lastTouchTeam = kickingTeam;
  world.restart = { kind: 'kickoff', team: kickingTeam, x: world.ball.x, y: world.ball.y };
  world.restartSeconds = MATCH.kickoffPauseSeconds;
  pickControlled(world);
}

/** The human drives the home outfielder nearest the ball. */
export function pickControlled(world) {
  const outfield = world.players.filter((p) => p.team === 'home' && p.role !== 'gk');
  let best = outfield[0];
  let bestD = Infinity;
  for (const p of outfield) {
    const d = Math.hypot(p.x - world.ball.x, p.y - world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  world.controlled = best;
}

/** Start the match from the title screen. */
export function startMatch(world, audio) {
  world.phase = PHASE_PLAY;
  world.phaseSeconds = 0;
  world.clockSeconds = MATCH.durationSeconds;
  world.score = { home: 0, away: 0 };
  world.stats = {
    home: { shots: 0, goals: 0, passes: 0 },
    away: { shots: 0, goals: 0, passes: 0 },
  };
  world.result = null;
  resetForKickoff(world, 'home');
  if (audio) audio.whistle();
}

/** A goal: the score, the banner, the crowd and the shake all fire at once. */
export function scoreGoal(world, scorerTeam, audio) {
  world.score[scorerTeam] += 1;
  world.stats[scorerTeam].goals += 1;
  world.goalScorer = scorerTeam;
  world.phase = PHASE_GOAL;
  world.phaseSeconds = 0;
  world.goalBannerSeconds = MATCH.goalCelebrationSeconds;
  world.crowdExcite = 1;
  world.shake = 6;
  world.ball.owner = null;
  world.ball.vx = 0;
  world.ball.vy = 0;
  if (audio) audio.cheer();
}

/** The final whistle: work out the result and freeze the match. */
export function finishMatch(world, audio) {
  world.phase = PHASE_FULLTIME;
  world.phaseSeconds = 0;
  world.clockSeconds = 0;
  world.result = world.score.home > world.score.away ? 'win' : world.score.home < world.score.away ? 'lose' : 'draw';
  world.crowdExcite = world.result === 'win' ? 1 : 0.4;
  if (audio) audio.whistle(true);
}

/** Place the ball and a taker for a throw-in, corner or goal kick. */
export function setupRestart(world, kind, team, x, y) {
  const taker = nearestOutfielder(world, team, x, y);
  world.ball.x = clamp(x, PITCH.x, PITCH.x + PITCH.width);
  world.ball.y = clamp(y, PITCH.y, PITCH.y + PITCH.height);
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.zv = 0;
  world.ball.owner = taker;
  taker.x = world.ball.x + (team === 'home' ? -22 : 22);
  taker.y = world.ball.y;
  taker.ballSince = world.time;
  world.lastTouchTeam = team;
  world.restart = { kind, team, x: world.ball.x, y: world.ball.y };
  world.restartSeconds = MATCH.restartSettleSeconds;
  world.message = restartLabel(kind, team);
  world.messageSeconds = 1.6;
  pickControlled(world);
}

function nearestOutfielder(world, team, x, y) {
  const outfield = world.players.filter((p) => p.team === team && p.role !== 'gk');
  let best = outfield[0];
  let bestD = Infinity;
  for (const p of outfield) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function restartLabel(kind, team) {
  const name = TEAMS[team].name;
  if (kind === 'throw') return `Throw-in — ${name}`;
  if (kind === 'corner') return `Corner — ${name}`;
  if (kind === 'goalkick') return `Goal kick — ${name}`;
  return `Kick-off — ${name}`;
}

function otherTeam(team) {
  return team === 'home' ? 'away' : 'home';
}

/** What the world does with a ball that left the pitch. */
export function handleOutOfBounds(world, out, audio) {
  if (out.type === 'goal') {
    scoreGoal(world, out.scorer, audio);
    return;
  }
  if (out.type === 'throw') {
    const team = otherTeam(out.lastTouch);
    const x = clamp(world.ball.x, PITCH.x + 10, PITCH.x + PITCH.width - 10);
    const y = out.side === 'top' ? PITCH.y + 4 : PITCH.y + PITCH.height - 4;
    setupRestart(world, 'throw', team, x, y);
    return;
  }
  // Corner or goal kick: behind a goal line, outside the mouth.
  const concededBy = out.conceder;
  const attacking = otherTeam(concededBy);
  const goalX = out.side === 'left' ? goalLineLeft() : goalLineRight();
  if (concededBy === (out.side === 'left' ? 'home' : 'away')) {
    // The defending team touched it last: corner to the attackers.
    const cornerY = world.ball.y < PITCH.y + PITCH.height / 2 ? PITCH.y + 6 : PITCH.y + PITCH.height - 6;
    setupRestart(world, 'corner', attacking, goalX, cornerY);
  } else {
    // The attackers touched it last: goal kick to the defenders.
    const gk = world.players.find((p) => p.team === (out.side === 'left' ? 'home' : 'away') && p.role === 'gk');
    setupRestart(world, 'goalkick', gk.team, gk.x + (gk.teamDef.attacksRight ? 60 : -60), PITCH.y + PITCH.height / 2);
  }
}

/** Pass to a teammate: the ball travels, control follows the receiver. */
export function doPass(world, passer, target, audio) {
  if (!target || passer.kickCooldown > 0) return false;
  const angle = Math.atan2(target.y - passer.y, target.x - passer.x);
  const dist = Math.hypot(target.x - passer.x, target.y - passer.y);
  const speed = clamp(BALL.passSpeed * (0.7 + dist / 600), 320, 640);
  kickBall(world.ball, passer, angle, speed);
  passer.kickCooldown = PLAYER.kickCooldownSeconds;
  // The kicker cannot re-trap their own pass for a beat, or the ball
  // sticks straight back to their feet.
  world.ball.noTrapPlayer = passer;
  world.ball.noTrapUntil = world.time + 0.35;
  // Nobody traps a ball in the first blink after a kick: a defender standing
  // on the carrier would otherwise swallow every pass before it travels.
  world.ball.clearUntil = world.time + 0.12;
  world.lastTouchTeam = passer.team;
  world.stats[passer.team].passes += 1;
  world.pendingReceiver = target;
  if (passer.team === 'home') world.controlled = target;
  if (audio) audio.kick(0.7);
  return true;
}

/** Shoot toward the opponent's goal, power 0..1 from the charge. */
export function doShoot(world, shooter, power, audio) {
  if (shooter.kickCooldown > 0) return false;
  const goalX = shooter.teamDef.attacksRight ? goalLineRight() : goalLineLeft();
  const mouthCentre = PITCH.y + PITCH.height / 2;
  const aimY = mouthCentre + (world.random() - 0.5) * 110;
  const angle = Math.atan2(aimY - shooter.y, goalX - shooter.x);
  const speed = BALL.shotSpeed * (0.55 + 0.45 * power);
  kickBall(world.ball, shooter, angle, speed);
  shooter.kickCooldown = PLAYER.kickCooldownSeconds;
  world.ball.noTrapPlayer = shooter;
  world.ball.noTrapUntil = world.time + 0.35;
  world.ball.clearUntil = world.time + 0.12;
  world.lastTouchTeam = shooter.team;
  world.stats[shooter.team].shots += 1;
  world.shake = Math.max(world.shake, 3 * power);
  if (audio) audio.kick(1);
  return true;
}

/** The main step: input, AI, ball, restarts, clock. Called at 60 Hz. */
export function updateWorld(world, input, audio, dt) {
  world.time += dt;
  world.phaseSeconds += dt;
  if (world.crowdExcite > 0) world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.25);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 14);
  if (world.messageSeconds > 0) world.messageSeconds -= dt;
  if (world.restartSeconds > 0) world.restartSeconds -= dt;

  if (world.phase === PHASE_GOAL) {
    world.goalBannerSeconds -= dt;
    if (world.goalBannerSeconds <= 0) {
      resetForKickoff(world, otherTeam(world.goalScorer));
      world.phase = PHASE_PLAY;
      world.phaseSeconds = 0;
    }
    return;
  }
  if (world.phase !== PHASE_PLAY) return;

  // The clock runs only while the ball is live.
  if (world.restartSeconds <= 0) {
    world.clockSeconds -= dt;
    if (world.clockSeconds <= 0) {
      finishMatch(world, audio);
      return;
    }
  }

  const ball = world.ball;
  const carrier = ball.owner;

  // --- The human's player ---
  const me = world.controlled;
  // Consume a shot release now, so a key-up between steps is never lost.
  const shotCharge = input.shootReleased;
  input.shootReleased = 0;
  if (me) {
    const dir = moveDirection(input);
    const sprinting = Boolean(input.held.sprint) && dir && me.stamina > 1;
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (dir) {
      me.x += dir.x * speed * dt;
      me.y += dir.y * speed * dt;
      me.facing = Math.atan2(dir.y, dir.x);
      me.moving = true;
      if (sprinting) me.stamina = Math.max(0, me.stamina - PLAYER.staminaDrainPerSecond * dt);
    } else {
      me.moving = false;
    }
    if (!sprinting) me.stamina = Math.min(PLAYER.staminaMax, me.stamina + PLAYER.staminaRefillPerSecond * dt);

    // Mouse click on a teammate passes straight to them.
    for (const click of input.mouse.clicks) {
      const mate = world.players.find((p) => p.team === 'home' && p !== me && Math.hypot(p.x - click.x, p.y - click.y) < 34);
      if (mate && carrier === me) doPass(world, me, mate, audio);
    }
    if (carrier === me) {
      if (input.pressed.pass) {
        const target = choosePassTarget(me, world.players.filter((p) => p.team === 'home'), world.players.filter((p) => p.team === 'away'));
        doPass(world, me, target, audio);
      }
      if (shotCharge > 0) {
        const power = clamp(0.35 + shotCharge * 0.7, 0.35, 1);
        doShoot(world, me, power, audio);
      }
    }
  }

  // --- Everyone else thinks ---
  for (const player of world.players) {
    if (player === me) continue;
    const action = aiDecide(player, world, me, ball.owner, dt);
    if (action && ball.owner === player) {
      if (action.kind === 'pass') doPass(world, player, action.target, audio);
      if (action.kind === 'shoot') doShoot(world, player, action.power, audio);
    }
    if (player !== me && player.stamina < PLAYER.staminaMax) {
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRefillPerSecond * dt);
    }
  }

  for (const player of world.players) {
    if (player.kickCooldown > 0) player.kickCooldown -= dt;
    // Keep players on the pitch; goalkeepers may use the goal area.
    const minX = player.role === 'gk' ? PITCH.x - PITCH.goalDepth - 6 : PITCH.x + 4;
    const maxX = player.role === 'gk' ? PITCH.x + PITCH.width + PITCH.goalDepth + 6 : PITCH.x + PITCH.width - 4;
    player.x = clamp(player.x, minX, maxX);
    player.y = clamp(player.y, PITCH.y + 6, PITCH.y + PITCH.height - 6);
  }

  // --- The ball ---
  if (ball.owner) {
    dribbleBall(ball, ball.owner);
    stepBallHeight(ball, dt);
  } else {
    stepBall(ball, dt, () => {
      if (audio) audio.post();
    });
    stepBallHeight(ball, dt);
    // A loose ball is trapped by the first player close enough to it.
    let trapped = false;
    for (const player of world.players) {
      if (world.time < ball.clearUntil) break;
      if (player === ball.noTrapPlayer && world.time < ball.noTrapUntil) continue;
      if (tryTrapBall(ball, player)) {
        player.ballSince = world.time;
        world.lastTouchTeam = player.team;
        if (world.pendingReceiver === player) world.pendingReceiver = null;
        if (player.team === 'home' && player.role !== 'gk') world.controlled = player;
        trapped = true;
        break;
      }
    }
    if (!trapped && world.pendingReceiver) {
      // The intended receiver missed it; control falls to the nearest home man.
      if (Math.hypot(ball.vx, ball.vy) < 120) {
        world.pendingReceiver = null;
        pickControlled(world);
      }
    }
    if (!ball.owner) {
      const out = classifyOutOfBounds(ball, world.lastTouchTeam);
      if (out) handleOutOfBounds(world, out, audio);
    }
  }

  // The ball never sits on a player it just left: a fresh kick clears them.
  if (!ball.owner) pickControlledIfLoose(world);
}

function pickControlledIfLoose(world) {
  if (world.ball.owner) return;
  if (world.controlled && world.controlled.role === 'gk') pickControlled(world);
}
