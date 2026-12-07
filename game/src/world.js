// Match state: players, ball, score, clock and phase. Pure data plus the
// resets (kick-off, set pieces, full time) that put everyone back in shape.
import { PITCH, FORMATION, SKIN_TONES, HAIR_COLORS, MATCH_SECONDS, clamp } from './config.js';

let nextId = 1;
export function makePlayer(teamIndex, slot, seed) {
  const spec = FORMATION[slot];
  return {
    id: nextId++, team: teamIndex, slot, role: spec.role, number: spec.number,
    x: 0, y: 0, vx: 0, vy: 0, homeX: 0, homeY: 0, pace: spec.pace,
    face: teamIndex === 0 ? 0 : Math.PI, runPhase: seed * 6.28,
    stamina: 1, tackleTimer: 0, lungeTimer: 0, kickTimer: 0, diveTimer: 0,
    decisionTimer: Math.random() * 0.4, targetX: 0, targetY: 0,
    skin: SKIN_TONES[(slot + teamIndex * 3) % SKIN_TONES.length],
    hair: HAIR_COLORS[(slot * 2 + teamIndex) % HAIR_COLORS.length],
    celebrating: 0,
  };
}

export function homePosition(player) {
  const spec = FORMATION[player.slot];
  const x = player.team === 0 ? spec.home[0] : PITCH.width - spec.home[0];
  return { x, y: spec.home[1] };
}

export function createMatch(difficulty = 1) {
  nextId = 1;
  const players = [];
  for (let team = 0; team < 2; team++)
    for (let slot = 0; slot < FORMATION.length; slot++) players.push(makePlayer(team, slot, slot + team * 7));
  const state = {
    phase: 'menu',           // menu | kickoff | play | goal | setpiece | fulltime | paused
    phaseBeforePause: 'play',
    difficulty,
    players,
    ball: { x: PITCH.width / 2, y: PITCH.height / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: 0, spin: 0, trail: [] },
    score: [0, 0], shots: [0, 0], possession: [0, 0],
    clock: 0, matchLength: MATCH_SECONDS, goldenGoal: false,
    activeId: null, charge: 0, charging: false,
    banner: '', bannerSub: '', bannerTimer: 0,
    confetti: [], message: '', messageTimer: 0,
    kickoffTeam: 0, lastScorer: null, time: 0, crowdExcite: 0,
    stats: { passes: 0, tackles: 0, saves: 0 },
  };
  resetKickoff(state, 0);
  return state;
}

export function playerById(state, id) { return state.players.find((p) => p.id === id) || null; }
export function teamPlayers(state, team) { return state.players.filter((p) => p.team === team); }
export function goalCenter(teamAttacking) {
  // The goal a team attacks: Ember (team 0) attacks the right-hand goal.
  return { x: teamAttacking === 0 ? PITCH.width : 0, y: PITCH.height / 2 };
}

export function resetKickoff(state, teamWithBall) {
  for (const p of state.players) {
    const home = homePosition(p);
    p.x = home.x; p.y = home.y; p.homeX = home.x; p.homeY = home.y;
    p.vx = 0; p.vy = 0; p.tackleTimer = 0; p.lungeTimer = 0; p.diveTimer = 0;
    p.face = p.team === 0 ? 0 : Math.PI;
  }
  const taker = teamPlayers(state, teamWithBall).find((p) => p.role === 'ST');
  taker.x = PITCH.width / 2 + (teamWithBall === 0 ? -1.2 : 1.2);
  taker.y = PITCH.height / 2;
  state.ball.x = PITCH.width / 2; state.ball.y = PITCH.height / 2; state.ball.z = 0;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
  state.ball.owner = taker.id; state.ball.lastTouch = teamWithBall; state.ball.trail = [];
  state.activeId = teamWithBall === 0 ? taker.id : nearestOutfield(state, 0, state.ball.x, state.ball.y)?.id;
  state.charge = 0; state.charging = false;
}

export function nearestOutfield(state, team, x, y, excludeId = null) {
  let best = null, bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.role === 'GK' || p.id === excludeId) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function placeSetPiece(state, team, x, y, label) {
  const taker = nearestOutfield(state, team, x, y);
  if (!taker) return;
  taker.x = clamp(x, 1, PITCH.width - 1); taker.y = clamp(y, 1, PITCH.height - 1);
  state.ball.x = taker.x; state.ball.y = taker.y; state.ball.z = 0;
  state.ball.vx = 0; state.ball.vy = 0; state.ball.vz = 0;
  state.ball.owner = taker.id; state.ball.lastTouch = team; state.ball.trail = [];
  if (team === 0) state.activeId = taker.id;
  state.banner = label; state.bannerSub = team === 0 ? 'Ember Foxes ball — pass or dribble' : 'Moon Moths ball — press them!';
  state.bannerTimer = 1.15;
}

export function spawnConfetti(state, x, y, team) {
  const colors = team === 0 ? ['#ff7a1a', '#ffd166', '#fff3e0', '#2dd4bf'] : ['#a78bfa', '#d9f99d', '#f0abfc', '#fff3e0'];
  for (let i = 0; i < 130; i++) {
    state.confetti.push({
      x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 18,
      vx: (Math.random() - 0.5) * 9, vy: (Math.random() - 0.5) * 7,
      z: 4 + Math.random() * 7, vz: -1 - Math.random() * 2.4,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 9,
      color: colors[i % colors.length], life: 2.6 + Math.random(),
    });
  }
}
