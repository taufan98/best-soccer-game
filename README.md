# Coral Bay Cup

An original 5v5 street-soccer game built for the make.fun best soccer game
bounty. Coral Bay FC (teal) takes on the Ember Rovers (orange-red) on a
sandy beach pitch, in front of a crowd that jumps out of its seats when the
ball crosses the line.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and
visit http://localhost:8080). No network, no libraries, no build step — the
game is plain HTML, CSS-free canvas drawing and ES modules under `game/`,
with all sound synthesised in WebAudio.

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Move the active player (ringed, nearest to the ball) |
| X or K | Pass to the best-placed teammate |
| Z, J or Space (hold, release) | Shoot — hold longer for a harder strike |
| Shift | Sprint (drains the stamina bar) |
| Mouse click on a teammate | Pass straight to them |
| P or Esc | Pause |
| M | Mute |
| R | Restart the match |
| Enter | Start / play again |

## The match

- Kick-off, then a 2:00 clock counting down. Most goals when the whistle
  blows takes the cup.
- Goals trigger a celebration banner, a cheering crowd, confetti on a win,
  and a kick-off reset.
- Throw-ins, corners and goal kicks on out-of-bounds, by the simple rule:
  the team that did not touch it last takes the restart.
- The away team presses the ball carrier, marks your runners and dives for
  shots; your teammates make supporting runs and your goalkeeper tracks the
  ball along the line.
- Full time shows the score, shots, goals and passes, with a Play Again
  button.

## Files

- `game/index.html` — the page, one canvas.
- `game/src/config.js` — pitch, teams, physics and match constants.
- `game/src/input.js` — keyboard and mouse state.
- `game/src/audio.js` — synthesised WebAudio sounds (kick, whistle, cheer).
- `game/src/physics.js` — ball movement, posts, goal detection, restarts.
- `game/src/ai.js` — pressing, marking, goalkeeping, supporting runs.
- `game/src/world.js` — match state, kick-offs, the clock, goals, stats.
- `game/src/render.js` — pitch, goals, crowd, players, ball, HUD, screens.
- `game/src/shots.js` — the `?shot=` scenes behind the screenshots.
- `game/src/main.js` — the game loop and menu wiring.

## Screenshots

`1-start.jpg` title screen, `2-play.jpg` mid-match at 1–0, `3-goal.jpg`
the goal celebration at 2–1, `4-end.jpg` the full-time screen. All four are
real renders of the game's own code, taken in headless Chromium at 1280×720.
