// Coral Bay Cup — everything the eye sees, drawn on one canvas.
// The pitch, the goals and nets, the crowd, the players and the ball, the
// scoreboard and clock, and every screen (title, pause, goal, full time).

import { BALL, CROWD, PITCH, PLAYER, TEAMS } from './config.js';
import { goalMouthBottom, goalMouthTop } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FULLTIME = 'fulltime';

const SAND = '#e8c98f';
const SAND_DARK = '#d9b878';
const GRASS_A = '#3da35a';
const GRASS_B = '#35944f';
const LINE = 'rgba(255,255,255,0.9)';

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The sand around the pitch and the striped grass inside it. */
export function drawPitch(ctx) {
  ctx.fillStyle = SAND;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  // Mowed stripes, alternating light and dark green.
  const stripes = 11;
  const stripeWidth = PITCH.width / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? GRASS_A : GRASS_B;
    ctx.fillRect(PITCH.x + i * stripeWidth, PITCH.y, stripeWidth + 1, PITCH.height);
  }
  // A darker border where the sand meets the grass.
  ctx.strokeStyle = SAND_DARK;
  ctx.lineWidth = 6;
  ctx.strokeRect(PITCH.x - 3, PITCH.y - 3, PITCH.width + 6, PITCH.height + 6);

  ctx.strokeStyle = LINE;
  ctx.lineWidth = PITCH.lineWidth;
  // Touchlines and halfway line.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
  ctx.stroke();
  // Centre circle and spot.
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = LINE;
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const left of [true, false]) {
    const x = left ? PITCH.x : PITCH.x + PITCH.width - 150;
    ctx.strokeRect(x, PITCH.y + 130, 150, PITCH.height - 260);
    const sx = left ? PITCH.x : PITCH.x + PITCH.width - 62;
    ctx.strokeRect(sx, PITCH.y + 205, 62, PITCH.height - 410);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(left ? PITCH.x + 108 : PITCH.x + PITCH.width - 108, PITCH.y + PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, start] of [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
    [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 18, start, start + Math.PI / 2);
    ctx.stroke();
  }
}

/** A goal with a net: white posts, mesh lines, depth behind the line. */
export function drawGoal(ctx, left) {
  const x = left ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.width;
  const top = goalMouthTop();
  const bottom = goalMouthBottom();
  // Net: a pale mesh behind the mouth.
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(Math.min(x, left ? PITCH.x : PITCH.x + PITCH.width), top, PITCH.goalDepth, bottom - top);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let ny = top; ny <= bottom; ny += 12) {
    ctx.beginPath();
    ctx.moveTo(left ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.width, ny);
    ctx.lineTo(left ? PITCH.x : PITCH.x + PITCH.width + PITCH.goalDepth, ny);
    ctx.stroke();
  }
  for (let nx = 0; nx <= PITCH.goalDepth; nx += 10) {
    ctx.beginPath();
    ctx.moveTo((left ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.width) + nx, top);
    ctx.lineTo((left ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.width) + nx, bottom);
    ctx.stroke();
  }
  // Posts and crossbar, thick white.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(left ? PITCH.x : PITCH.x + PITCH.width, top);
  ctx.lineTo(left ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.width + PITCH.goalDepth, top);
  ctx.lineTo(left ? PITCH.x - PITCH.goalDepth : PITCH.x + PITCH.width + PITCH.goalDepth, bottom);
  ctx.lineTo(left ? PITCH.x : PITCH.x + PITCH.width, bottom);
  ctx.stroke();
}

/** The crowd: coloured dots that hop when the excitement is up. */
export function drawCrowd(ctx, world, time) {
  for (const dot of world.crowd) {
    const bounce = world.crowdExcite > 0
      ? Math.abs(Math.sin(time * 7 + dot.phase)) * CROWD.jumpHeight * world.crowdExcite
      : Math.sin(time * 1.5 + dot.phase) * 1.5;
    ctx.fillStyle = dot.colour;
    ctx.beginPath();
    ctx.arc(dot.x, dot.baseY - bounce, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawShadow(ctx, x, y, radius, height) {
  const shrink = 1 - Math.min(0.5, height / 160);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y, radius * shrink, radius * 0.45 * shrink, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** One player: shadow, kit, shorts, number, and the control ring. */
export function drawPlayer(ctx, player, isControlled, time) {
  drawShadow(ctx, player.x, player.y + 12, PLAYER.radius, 0);
  const team = player.teamDef;
  const bob = player.moving ? Math.sin(time * 14 + player.number) * 1.5 : 0;
  const cy = player.y + bob;
  // Legs.
  ctx.fillStyle = team.shorts === '#ffffff' ? '#f2f2f2' : team.shorts;
  ctx.fillRect(player.x - 9, cy + 2, 7, 12);
  ctx.fillRect(player.x + 2, cy + 2, 7, 12);
  // Shirt.
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(player.x, cy, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(player.x, cy, PLAYER.radius - 1, 0, Math.PI * 2);
  ctx.stroke();
  // Head.
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(player.x, cy - 4, 7, 0, Math.PI * 2);
  ctx.fill();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, cy + 3);
  // Goalkeepers wear a bright sash so they read at a glance.
  if (player.role === 'gk') {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(player.x - 10, cy - 10);
    ctx.lineTo(player.x + 10, cy + 10);
    ctx.stroke();
  }
  // The ring under the player you drive.
  if (isControlled) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 14, 20, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - 26);
    ctx.lineTo(player.x - 6, player.y - 34);
    ctx.lineTo(player.x + 6, player.y - 34);
    ctx.closePath();
    ctx.fill();
  }
}

/** The ball: a white sphere with black patches that spin as it rolls. */
export function drawBall(ctx, ball) {
  const lift = ball.z * 0.6;
  drawShadow(ctx, ball.x, ball.y + 8, BALL.radius, ball.z);
  const by = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Patches rotate with the spin so speed reads.
  for (let i = 0; i < 3; i += 1) {
    const a = ball.spin + (i * Math.PI * 2) / 3;
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 4.5, by + Math.sin(a) * 4.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // A trail when it flies.
  if (ball.speed > 420) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / ball.speed) * 26, by - (ball.vy / ball.speed) * 26);
    ctx.lineTo(ball.x, by);
    ctx.stroke();
  }
}

/** Scoreboard, clock, stamina bar and the restart message. */
export function drawHud(ctx, world, input) {
  const cx = ctx.canvas.width / 2;
  // Scoreboard pill.
  ctx.fillStyle = 'rgba(10,20,30,0.85)';
  roundRect(ctx, cx - 210, 10, 420, 46, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${TEAMS.home.short}  ${world.score.home} — ${world.score.away}  ${TEAMS.away.short}`, cx, 26);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(formatClock(world.clockSeconds), cx, 45);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS.home.name, cx - 200, 30);
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS.away.name, cx + 200, 30);
  ctx.textAlign = 'center';

  // Stamina bar for the player you drive.
  const me = world.controlled;
  if (me && world.phase === 'play') {
    const barW = 180;
    const bx = cx - barW / 2;
    const by = ctx.canvas.height - 48;
    ctx.fillStyle = 'rgba(10,20,30,0.7)';
    roundRect(ctx, bx - 6, by - 6, barW + 12, 20, 8);
    ctx.fill();
    ctx.fillStyle = '#222222';
    ctx.fillRect(bx, by, barW, 8);
    ctx.fillStyle = me.stamina > 30 ? '#7ee787' : '#ffb454';
    ctx.fillRect(bx, by, barW * (me.stamina / PLAYER.staminaMax), 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px sans-serif';
    ctx.fillText('STAMINA — hold Shift to sprint', cx, by + 22);
  }

  // Shot charge meter while the shoot key is held.
  if (input && input.shootCharging && world.ball.owner === me) {
    const power = Math.min(1, input.shootHeldSeconds);
    const bw = 120;
    ctx.fillStyle = 'rgba(10,20,30,0.75)';
    roundRect(ctx, me.x - bw / 2 - 4, me.y - 62, bw + 8, 14, 7);
    ctx.fill();
    ctx.fillStyle = power > 0.66 ? '#ff6b5e' : power > 0.33 ? '#ffd166' : '#7ee787';
    ctx.fillRect(me.x - bw / 2, me.y - 58, bw * power, 6);
  }

  // Restart message (throw-in, corner, goal kick).
  if (world.messageSeconds > 0 && world.message) {
    ctx.fillStyle = 'rgba(10,20,30,0.75)';
    const w = ctx.measureText(world.message).width + 32;
    roundRect(ctx, cx - w / 2, 66, w, 30, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(world.message, cx, 82);
  }
}

/** The GOAL! banner with the scorer's colours. */
export function drawGoalBanner(ctx, world) {
  const cx = ctx.canvas.width / 2;
  const cy = 300;
  const team = TEAMS[world.goalScorer];
  ctx.save();
  ctx.globalAlpha = Math.min(1, world.phaseSeconds * 3);
  ctx.fillStyle = team.shirt;
  roundRect(ctx, cx - 260, cy - 52, 520, 104, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  roundRect(ctx, cx - 260, cy - 52, 520, 104, 18);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', cx, cy - 8);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`${team.name}  —  ${world.score.home} : ${world.score.away}`, cx, cy + 32);
  ctx.restore();
}

/** Title screen: the game name, the teams, the controls, Start. */
export function drawTitle(ctx, world) {
  const cx = ctx.canvas.width / 2;
  ctx.fillStyle = 'rgba(8,24,32,0.55)';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CORAL BAY CUP', cx, 170);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('Street soccer on the sand — five a side, two minutes, one cup.', cx, 208);
  // The two kits, facing off.
  drawKitPreview(ctx, cx - 170, 280, TEAMS.home);
  drawKitPreview(ctx, cx + 170, 280, TEAMS.away);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('VS', cx, 288);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const lines = [
    'Move: WASD or Arrow keys    •    Pass: X or K    •    Shoot: hold Z, J or Space, release to strike',
    'Sprint: Shift (drains stamina)    •    Click a teammate to pass to them',
    'Pause: P or Esc    •    Mute: M    •    Restart: R    •    First to the final whistle wins',
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, 380 + i * 28));
  // Start button.
  ctx.fillStyle = '#ff6b5e';
  roundRect(ctx, cx - 130, 480, 260, 62, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  roundRect(ctx, cx - 130, 480, 260, 62, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('START MATCH', cx, 512);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('or press Enter', cx, 566);
}

function drawKitPreview(ctx, x, y, team) {
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(x, y, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(team.short, x, y + 52);
}

/** Pause overlay. */
export function drawPaused(ctx) {
  const cx = ctx.canvas.width / 2;
  ctx.fillStyle = 'rgba(8,24,32,0.6)';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', cx, 330);
  ctx.font = '18px sans-serif';
  ctx.fillText('P or Esc to resume  •  R to restart  •  M to mute', cx, 380);
}

/** Full-time screen: the result, the score, the match stats, Restart. */
export function drawFullTime(ctx, world) {
  const cx = ctx.canvas.width / 2;
  ctx.fillStyle = 'rgba(8,24,32,0.62)';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const title = world.result === 'win' ? 'YOU WIN THE CUP!' : world.result === 'lose' ? 'EMBERS TAKE IT' : 'A DRAW ON THE SAND';
  ctx.fillStyle = world.result === 'win' ? '#ffd166' : '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, cx, 180);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`${TEAMS.home.name}  ${world.score.home} — ${world.score.away}  ${TEAMS.away.name}`, cx, 250);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const rows = [
    ['Shots', world.stats.home.shots, world.stats.away.shots],
    ['Goals', world.stats.home.goals, world.stats.away.goals],
    ['Passes', world.stats.home.passes, world.stats.away.passes],
  ];
  ctx.fillText('FULL TIME', cx, 300);
  rows.forEach(([label, home, away], i) => {
    ctx.fillText(`${home}   ${label}   ${away}`, cx, 340 + i * 30);
  });
  ctx.fillStyle = '#ff6b5e';
  roundRect(ctx, cx - 130, 460, 260, 56, 14);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  roundRect(ctx, cx - 130, 460, 260, 56, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('PLAY AGAIN (R)', cx, 489);
}

/** Confetti over a win: coloured flecks falling from the top. */
export function drawConfetti(ctx, world, time) {
  if (world.result !== 'win') return;
  const random = world.confettiRandom || 0;
  void random;
  for (let i = 0; i < 90; i += 1) {
    const seed = i * 37.7;
    const x = (Math.sin(seed) * 0.5 + 0.5) * ctx.canvas.width;
    const fall = ((time * 90 + seed * 13) % (ctx.canvas.height + 40)) - 20;
    const sway = Math.sin(time * 2 + seed) * 24;
    const colours = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b'];
    ctx.fillStyle = colours[i % colours.length];
    ctx.fillRect(x + sway, fall, 8, 5);
  }
}

/** The whole frame: pitch, crowd, goals, players, ball, HUD, overlays. */
export function drawFrame(ctx, world, input, time) {
  ctx.save();
  if (world.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawPitch(ctx);
  drawCrowd(ctx, world, time);
  drawGoal(ctx, true);
  drawGoal(ctx, false);
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const player of sorted) {
    drawPlayer(ctx, player, player === world.controlled && world.phase === 'play', time);
  }
  drawBall(ctx, world.ball);
  ctx.restore();

  drawHud(ctx, world, input);
  if (world.phase === 'goal') drawGoalBanner(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'paused') drawPaused(ctx);
  if (world.phase === 'fulltime') {
    drawConfetti(ctx, world, time);
    drawFullTime(ctx, world);
  }
}
