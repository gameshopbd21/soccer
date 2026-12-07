// Team shape and decisions: teammates stretch into channels and make runs,
// opponents press the carrier and screen passing lanes, keepers track and dive.
import { PITCH, TUNING, clamp, dist } from './config.js';
import { homePosition, goalCenter, playerById } from './world.js';

export function shapeTarget(state, player) {
  const ball = state.ball;
  const home = homePosition(player);
  const attack = player.team === 0 ? 1 : -1;
  const weHaveBall = ball.owner !== null && playerById(state, ball.owner)?.team === player.team;
  if (player.role === 'GK') {
    const lineX = player.team === 0 ? 3.4 : PITCH.width - 3.4;
    const ballDepth = player.team === 0 ? ball.x : PITCH.width - ball.x;
    const stepOut = clamp((26 - ballDepth) / 26, 0, 1) * 4.5;
    return { x: lineX + attack * stepOut, y: clamp(PITCH.height / 2 + (ball.y - PITCH.height / 2) * 0.52, 22, 46) };
  }
  // The whole block slides toward the ball; with possession it pushes up,
  // without it drops and squeezes the middle.
  const slideX = (ball.x - PITCH.width / 2) * (weHaveBall ? 0.34 : 0.26);
  const slideY = (ball.y - PITCH.height / 2) * 0.22;
  let x = home.x + slideX + (weHaveBall ? attack * 7 : -attack * 3);
  let y = home.y + slideY;
  if (weHaveBall && player.role !== 'DF') {
    // Wide runs: hold a channel so a pass can find grass, not a marker.
    const channel = player.slot % 2 === 0 ? 12 : PITCH.height - 12;
    y = y * 0.55 + channel * 0.45;
    if (player.role === 'ST') x += attack * 9;
  }
  if (!weHaveBall && player.role === 'MF') y = y * 0.7 + (PITCH.height / 2) * 0.3;
  return { x: clamp(x, 3, PITCH.width - 3), y: clamp(y, 3, PITCH.height - 3) };
}

export function pressingPlayers(state, team) {
  // Nearest opponent hunts the ball, second man screens the obvious lane.
  const sorted = state.players
    .filter((p) => p.team === team && p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
  return { hunter: sorted[0] || null, screener: sorted[1] || null };
}

export function aiCarrierPlan(state, carrier, difficulty) {
  const goal = goalCenter(carrier.team);
  const goalDist = dist(carrier.x, carrier.y, goal.x, goal.y);
  const pressure = nearestOpponentDistance(state, carrier);
  const tune = TUNING.difficulty[difficulty];
  if (goalDist < 27 && Math.abs(carrier.y - PITCH.height / 2) < 20 && Math.random() < 0.75 * tune.aiShoot + 0.2)
    return { action: 'shoot' };
  if (pressure < 5.2 && Math.random() < 0.82) return { action: 'pass' };
  if (goalDist < 42 && pressure > 8 && Math.random() < 0.3) return { action: 'through' };
  // Dribble: head for goal, veering away from the closest marker.
  const marker = nearestOpponent(state, carrier);
  let tx = goal.x, ty = PITCH.height / 2 + (carrier.y - PITCH.height / 2) * 0.35;
  if (marker && pressure < 9) ty += carrier.y < marker.y ? -11 : 11;
  return { action: 'dribble', x: tx, y: clamp(ty, 5, PITCH.height - 5) };
}

export function bestPassTarget(state, passer, aimAngle, through = false) {
  let best = null, bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== passer.team || mate.id === passer.id || mate.role === 'GK') continue;
    const d = dist(passer.x, passer.y, mate.x, mate.y);
    const ang = Math.atan2(mate.y - passer.y, mate.x - passer.x);
    let diff = Math.abs(((ang - aimAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const openness = nearestOpponentDistance(state, mate);
    const forward = (mate.x - passer.x) * (passer.team === 0 ? 1 : -1);
    const score = -diff * 34 - d * 0.32 + Math.min(openness, 14) * 0.9 + forward * (through ? 0.55 : 0.22);
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

export function nearestOpponent(state, player) {
  let best = null, bestD = Infinity;
  for (const p of state.players) {
    if (p.team === player.team) continue;
    const d = dist(p.x, p.y, player.x, player.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}
export function nearestOpponentDistance(state, player) {
  const o = nearestOpponent(state, player);
  return o ? dist(o.x, o.y, player.x, player.y) : 99;
}
