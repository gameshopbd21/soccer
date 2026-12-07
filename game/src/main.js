// Entry point: canvas setup, the game loop, menu / pause / rematch flow,
// control mapping, and staged ?shot= scenes used for the entry screenshots
// (each is the real game rendered in a browser, frozen at a match moment).
import { VIEW, PITCH } from './config.js';
import { Input } from './input.js';
import { CrowdAudio } from './audio.js';
import { createMatch, resetKickoff, spawnConfetti, playerById } from './world.js';
import { updateMatch } from './physics.js';
import { drawGame, unproject, MENU_BUTTONS } from './render.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width; canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');
const input = new Input(canvas, VIEW);
const audio = new CrowdAudio();
input.onAnyKey = () => audio.unlock();

let state = createMatch(1);
let shootWasHeld = false;
let lastMouse = { x: input.mouse.x, y: input.mouse.y, at: 0 };
const shotMode = new URLSearchParams(location.search).get('shot');
if (shotMode) stageShot(shotMode);

function startMatch() {
  const difficulty = state.difficulty;
  state = createMatch(difficulty);
  resetKickoff(state, 0);
  state.phase = 'kickoff'; state.phaseTimer = 0.9;
  state.banner = 'KICK OFF'; state.bannerSub = 'Ember Foxes vs Moon Moths — first to shape the move';
  state.bannerTimer = 0.9;
  audio.unlock(); audio.whistle(1); audio.swell(0.22, 1.8);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, Math.max(0.001, (now - (frame.last || now)) / 1000));
  frame.last = now;
  if (!shotMode) tick(dt);
  const aimPoint = unproject(input.mouse.x, input.mouse.y);
  drawGame(ctx, state, input, shotMode ? stagedAim() : aimPoint);
  input.endFrame();
}
requestAnimationFrame(frame);

function tick(dt) {
  if (input.hit('m')) { audio.unlock(); state.message = audio.toggleMute() ? 'Sound off' : 'Sound on'; state.messageTimer = 1; }
  if (state.phase === 'menu') {
    if (input.hit('1')) state.difficulty = 0;
    if (input.hit('2')) state.difficulty = 1;
    if (input.hit('3')) state.difficulty = 2;
    if (input.mouse.clicked) {
      for (const b of MENU_BUTTONS) {
        if (input.mouse.x >= b.x && input.mouse.x <= b.x + b.w && input.mouse.y >= b.y && input.mouse.y <= b.y + b.h) {
          if (b.id === 'start') startMatch();
          else state.difficulty = Number(b.id.slice(4));
        }
      }
    }
    if (input.hit('enter', ' ')) startMatch();
    state.time += dt;
    return;
  }
  if (state.phase === 'fulltime') {
    state.time += dt;
    if (input.hit('r', 'enter') || input.mouse.clicked) startMatch();
    return;
  }
  if (input.hit('p', 'escape')) {
    if (state.phase === 'paused') state.phase = state.phaseBeforePause;
    else { state.phaseBeforePause = state.phase; state.phase = 'paused'; }
  }
  if (state.phase === 'paused') { if (input.hit('r')) startMatch(); return; }
  if (input.hit('r')) { startMatch(); return; }

  const move = input.moveVector();
  const aimPoint = unproject(input.mouse.x, input.mouse.y);
  if (input.mouse.x !== lastMouse.x || input.mouse.y !== lastMouse.y)
    lastMouse = { x: input.mouse.x, y: input.mouse.y, at: state.time };
  const active = playerById(state, state.activeId);
  const mouseFresh = state.time - lastMouse.at < 3;
  const aimAngle = move.active && !mouseFresh
    ? Math.atan2(move.y, move.x)
    : active ? Math.atan2(aimPoint.y - active.y, aimPoint.x - active.x) : 0;
  const shootHeld = input.down('k', 'x') || input.mouse.rightDown;
  const controls = {
    move, aimPoint, aimAngle,
    sprint: input.down('shift'),
    passHit: input.hit('j', 'z') || input.mouse.clicked,
    throughHit: input.hit('l', 'c'),
    shootHeld,
    shootReleased: shootWasHeld && !shootHeld,
    tackleHit: input.hit(' '),
    switchHit: input.hit('q', 'e'),
  };
  shootWasHeld = shootHeld;
  updateMatch(state, dt, controls, audio);
}

function place(team, slot, x, y, face = 0) {
  const p = state.players.find((q) => q.team === team && q.slot === slot);
  p.x = x; p.y = y; p.face = face; p.vx = 0; p.vy = 0;
  return p;
}
function stagedAim() {
  if (shotMode === 'attack') return { x: PITCH.width - 1, y: 28.5 };
  return { x: 96, y: 25 };
}

function stageShot(mode) {
  state = createMatch(1);
  state.phase = 'play';
  // A readable spread for every shot: both goals, both teams, ball, clock.
  const fox = [[4, 34], [26, 17], [28, 51], [52, 20], [68, 31], [80, 42]];
  const moth = [[101, 34], [82, 18], [84, 52], [63, 47], [58, 24], [38, 36]];
  fox.forEach(([x, y], i) => place(0, i, x, y, 0.15));
  moth.forEach(([x, y], i) => place(1, i, x, y, Math.PI));
  state.stats = { passes: 14, tackles: 5, saves: 3 };
  state.shots = [7, 5]; state.possession = [58, 42];
  if (mode === 'cover') {
    state.score = [2, 1]; state.clock = (67.4 / 90) * state.matchLength;
    const carrier = place(0, 4, 68, 31, -0.12);
    state.ball.owner = carrier.id; state.activeId = carrier.id;
    state.ball.x = 69.6; state.ball.y = 30.8;
    state.message = 'Foxes break through the middle!'; state.messageTimer = 9;
  } else if (mode === 'attack') {
    state.score = [1, 1]; state.clock = (81.17 / 90) * state.matchLength;
    const striker = place(0, 5, 85, 39, -0.28);
    place(1, 0, 100.5, 31, Math.PI).diveTimer = 0.4;
    place(1, 1, 88, 27, Math.PI); place(1, 2, 90, 50, Math.PI);
    place(0, 3, 70, 22, 0); place(0, 4, 74, 48, 0);
    state.ball.owner = striker.id; state.activeId = striker.id;
    state.ball.x = 86.5; state.ball.y = 38.6;
    state.charging = true; state.charge = 0.74;
    striker.stamina = 0.58;
    state.message = 'Top corner or nothing — release to strike!'; state.messageTimer = 9;
  } else if (mode === 'goal') {
    state.score = [3, 1]; state.clock = (88.5 / 90) * state.matchLength;
    state.phase = 'goal'; state.phaseTimer = 99;
    state.banner = 'GOAL! EMBER FOXES';
    state.bannerSub = 'The lanterns shake, the rooftop roars';
    state.bannerTimer = 99; state.crowdExcite = 1;
    const scorer = place(0, 5, 92, 30, -0.4);
    scorer.celebrating = 9;
    state.players.forEach((p) => { if (p.team === 0) p.celebrating = 9; });
    state.activeId = scorer.id;
    state.ball.owner = null; state.ball.x = 106.4; state.ball.y = 29.5; state.ball.z = 1.6;
    spawnConfetti(state, 99, 34, 0);
    state.confetti.forEach((c) => { c.life = 9; });
  } else if (mode === 'fulltime') {
    state.score = [3, 1]; state.clock = state.matchLength;
    state.phase = 'fulltime'; state.crowdExcite = 1;
    state.players.forEach((p) => { if (p.team === 0) p.celebrating = 9; });
    state.ball.owner = null; state.ball.x = 52.5; state.ball.y = 34;
    spawnConfetti(state, 52, 34, 0);
    state.confetti.forEach((c) => { c.life = 9; });
  }
}
