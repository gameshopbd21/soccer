// Ball and body physics plus the match rules: dribbling, weighted passes,
// charged rising shots, lunging tackles, stamina, posts, goals, set pieces
// and a clock that always reaches full time (golden goal breaks a tie).
import { PITCH, TUNING, clamp, dist } from './config.js';
import { playerById, nearestOutfield, resetKickoff, placeSetPiece, spawnConfetti, goalCenter } from './world.js';
import { shapeTarget, pressingPlayers, aiCarrierPlan, bestPassTarget } from './ai.js';

const GOAL_TOP = PITCH.height / 2 - PITCH.goalWidth / 2;
const GOAL_BOTTOM = PITCH.height / 2 + PITCH.goalWidth / 2;

export function updateMatch(state, dt, controls, audio) {
  state.time += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  state.crowdExcite = Math.max(0, state.crowdExcite - dt * 0.35);
  updateConfetti(state, dt);
  for (const p of state.players) {
    p.tackleTimer = Math.max(0, p.tackleTimer - dt);
    p.lungeTimer = Math.max(0, p.lungeTimer - dt);
    p.kickTimer = Math.max(0, p.kickTimer - dt);
    p.diveTimer = Math.max(0, p.diveTimer - dt);
    p.celebrating = Math.max(0, p.celebrating - dt);
  }
  if (state.phase === 'goal' || state.phase === 'kickoff') {
    state.phaseTimer = (state.phaseTimer || 0) - dt;
    driftPlayers(state, dt);
    if (state.phase === 'goal') updateLooseBall(state, dt, audio, true);
    if (state.phaseTimer <= 0) {
      if (state.phase === 'goal') {
        if (state.goldenGoal && state.score[0] !== state.score[1]) return finishMatch(state, audio);
        if (state.clock >= state.matchLength && state.score[0] !== state.score[1]) return finishMatch(state, audio);
        resetKickoff(state, 1 - state.lastScorer);
        state.phase = 'kickoff'; state.phaseTimer = 0.85;
        state.banner = 'KICK OFF'; state.bannerSub = ''; state.bannerTimer = 0.8;
      } else { state.phase = 'play'; audio.whistle(1); }
    }
    return;
  }
  if (state.phase !== 'play') return;

  state.clock += dt;
  const owner = state.ball.owner ? playerById(state, state.ball.owner) : null;
  if (owner) state.possession[owner.team] += dt;
  if (state.clock >= state.matchLength && !state.goldenGoal) {
    if (state.score[0] === state.score[1]) {
      state.goldenGoal = true;
      state.banner = 'GOLDEN GOAL'; state.bannerSub = 'Level at 90:00 — next goal wins the rooftop';
      state.bannerTimer = 2.2; audio.whistle(1); audio.swell(0.3, 2.5);
    } else return finishMatch(state, audio);
  }

  releaseKeeperBall(state, audio);
  handleUserActions(state, controls, audio, dt);
  movePlayers(state, dt, controls, audio);
  separatePlayers(state);
  if (state.ball.owner) glueBallToOwner(state, dt);
  else updateLooseBall(state, dt, audio, false);
}

function finishMatch(state, audio) {
  state.phase = 'fulltime';
  state.banner = 'FULL TIME'; state.bannerTimer = 99;
  audio.whistle(3); audio.swell(0.38, 4);
  const winner = state.score[0] > state.score[1] ? 0 : 1;
  for (const p of state.players) if (p.team === winner) p.celebrating = 6;
  spawnConfetti(state, PITCH.width / 2, PITCH.height / 2, winner);
}

function handleUserActions(state, controls, audio, dt) {
  const active = playerById(state, state.activeId);
  if (!active) return;
  if (controls.switchHit) {
    const next = nearestOutfield(state, 0, state.ball.x, state.ball.y, active.id) || active;
    // Cycle to the next-nearest Fox so switching is predictable.
    const sorted = state.players.filter((p) => p.team === 0 && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
    const idx = sorted.findIndex((p) => p.id === active.id);
    state.activeId = (sorted[(idx + 1) % sorted.length] || next).id;
  }
  const now = playerById(state, state.activeId);
  const hasBall = state.ball.owner === now.id;
  if (controls.passHit) {
    if (hasBall) passBall(state, now, controls.aimAngle, false, audio);
    else { state.pressCall = 1.6; state.message = 'Pressing! Second Fox hunts the ball'; state.messageTimer = 1.1; }
  }
  if (controls.throughHit && hasBall) passBall(state, now, controls.aimAngle, true, audio);
  if (controls.shootHeld && hasBall) {
    state.charging = true;
    state.charge = clamp(state.charge + dt / 0.85, 0, 1);
  }
  if (controls.shootReleased) {
    if (hasBall && state.charging) shootBall(state, now, 0.34 + state.charge * 0.66, controls.aimPoint, audio);
    else if (!hasBall) attemptTackle(state, now, audio, 1);
    state.charging = false; state.charge = 0;
  }
  if (controls.tackleHit && !hasBall) attemptTackle(state, now, audio, 1);
  if (!hasBall) { state.charging = false; state.charge = 0; }
}

export function passBall(state, passer, aimAngle, through, audio) {
  const mate = bestPassTarget(state, passer, aimAngle, through);
  if (!mate) return;
  const lead = through ? 1.15 : 0.42;
  const tx = clamp(mate.x + mate.vx * lead + (through ? (passer.team === 0 ? 7 : -7) : 0), 2, PITCH.width - 2);
  const ty = clamp(mate.y + mate.vy * lead, 2, PITCH.height - 2);
  const d = dist(passer.x, passer.y, tx, ty);
  const speed = clamp(d * 1.55, 13, through ? TUNING.throughSpeed + 8 : TUNING.passSpeed + 6);
  strikeBall(state, passer, Math.atan2(ty - passer.y, tx - passer.x), speed, through ? 2.6 : 0.4);
  state.ball.receiverId = mate.id;
  state.ball.passKind = through ? 'through' : 'pass';
  passer.kickTimer = 0.32;
  if (passer.team === 0) { state.activeId = mate.id; state.stats.passes++; }
  audio.pass();
}

export function shootBall(state, shooter, power, aimPoint, audio) {
  const goal = goalCenter(shooter.team);
  const aimY = aimPoint ? clamp(aimPoint.y, GOAL_TOP + 1.1, GOAL_BOTTOM - 1.1)
    : PITCH.height / 2 + (shooter.y < PITCH.height / 2 ? 4.6 : -4.6);
  const angle = Math.atan2(aimY - shooter.y, goal.x - shooter.x);
  strikeBall(state, shooter, angle, TUNING.shotSpeed * (0.55 + power * 0.75), 3.2 + power * 6.4);
  state.ball.receiverId = null; state.ball.passKind = 'shot';
  state.shots[shooter.team]++;
  shooter.kickTimer = 0.4;
  state.crowdExcite = Math.min(1, state.crowdExcite + 0.45);
  audio.kick(power);
}

function strikeBall(state, from, angle, speed, vz) {
  const b = state.ball;
  b.owner = null; b.lastTouch = from.team;
  b.x = from.x + Math.cos(angle) * 1.25; b.y = from.y + Math.sin(angle) * 1.25; b.z = Math.max(b.z, 0.12);
  b.vx = Math.cos(angle) * speed; b.vy = Math.sin(angle) * speed; b.vz = vz;
  b.struckAt = state.time; b.struckBy = from.id;
}

export function attemptTackle(state, tackler, audio, skill) {
  if (tackler.tackleTimer > 0 || tackler.stamina < 0.08) return false;
  tackler.tackleTimer = TUNING.tackleCooldown;
  tackler.lungeTimer = 0.3;
  tackler.stamina = clamp(tackler.stamina - 0.09, 0, 1);
  const b = state.ball;
  const d = dist(tackler.x, tackler.y, b.x, b.y);
  tackler.face = Math.atan2(b.y - tackler.y, b.x - tackler.x);
  tackler.vx += Math.cos(tackler.face) * 6.5;
  tackler.vy += Math.sin(tackler.face) * 6.5;
  audio.tackle();
  const owner = b.owner ? playerById(state, b.owner) : null;
  if (d < TUNING.tackleRange && owner && owner.team !== tackler.team && Math.random() < 0.92 * skill) {
    b.owner = tackler.id; b.lastTouch = tackler.team; b.receiverId = null;
    owner.stamina = clamp(owner.stamina - 0.05, 0, 1);
    if (tackler.team === 0) { state.activeId = tackler.id; state.stats.tackles++; state.message = 'Won it back!'; state.messageTimer = 0.9; }
    audio.swell(0.16, 1);
    return true;
  }
  if (d < TUNING.tackleRange && !owner) {
    b.owner = tackler.id; b.lastTouch = tackler.team;
    if (tackler.team === 0) state.activeId = tackler.id;
    return true;
  }
  return false;
}

function movePlayers(state, dt, controls, audio) {
  const active = playerById(state, state.activeId);
  const owner = state.ball.owner ? playerById(state, state.ball.owner) : null;
  const tune = TUNING.difficulty[state.difficulty];
  state.pressCall = Math.max(0, (state.pressCall || 0) - dt);
  const mothPress = pressingPlayers(state, 1);
  const foxPress = pressingPlayers(state, 0);

  for (const p of state.players) {
    let tx = null, ty = null, speed = TUNING.aiSpeed * p.pace, sprinting = false;
    const isActive = active && p.id === active.id;
    if (isActive) {
      const sprint = controls.sprint && p.stamina > 0.03 && controls.move.active;
      speed = sprint ? TUNING.sprintSpeed : TUNING.playerSpeed;
      if (state.charging) speed *= 0.42;
      sprinting = sprint;
      p.vx = controls.move.x * speed; p.vy = controls.move.y * speed;
      if (controls.move.active) p.face = Math.atan2(controls.move.y, controls.move.x);
      else if (owner?.id === p.id) p.face = Math.atan2(controls.aimPoint.y - p.y, controls.aimPoint.x - p.x);
      integrate(state, p, dt, sprinting);
      continue;
    }
    if (owner && owner.id === p.id && p.team === 1) {
      p.decisionTimer -= dt;
      if (p.decisionTimer <= 0) {
        p.decisionTimer = 0.34 + Math.random() * 0.3;
        const plan = aiCarrierPlan(state, p, state.difficulty);
        if (plan.action === 'shoot') shootBall(state, p, 0.55 + Math.random() * 0.4, null, audio);
        else if (plan.action === 'pass') passBall(state, p, Math.PI + (Math.random() - 0.5) * 1.5, false, audio);
        else if (plan.action === 'through') passBall(state, p, Math.PI + (Math.random() - 0.5) * 0.9, true, audio);
        else { p.targetX = plan.x; p.targetY = plan.y; }
      }
      tx = p.targetX || 8; ty = p.targetY || PITCH.height / 2;
      speed = TUNING.aiSpeed * p.pace * tune.aiPace * 1.02;
      sprinting = dist(p.x, p.y, tx, ty) > 16;
    } else if (p.team === 1 && owner?.team === 0 && mothPress.hunter?.id === p.id) {
      tx = state.ball.x + state.ball.vx * 0.18; ty = state.ball.y + state.ball.vy * 0.18;
      speed = TUNING.aiSpeed * p.pace * tune.aiPace * (0.96 + tune.aiPress * 0.16);
      sprinting = true;
      if (dist(p.x, p.y, state.ball.x, state.ball.y) < 2.35 && Math.random() < tune.aiPress)
        attemptTackle(state, p, audio, 0.48 + tune.aiPress * 0.3);
    } else if (p.team === 1 && owner?.team === 0 && mothPress.screener?.id === p.id) {
      tx = (state.ball.x + PITCH.width) / 2 + 7; ty = (state.ball.y + PITCH.height / 2) / 2;
      speed *= tune.aiPace;
    } else if (p.team === 0 && owner?.team === 1 && state.pressCall > 0 && foxPress.hunter?.id === p.id && p.id !== state.activeId) {
      tx = state.ball.x; ty = state.ball.y; speed = TUNING.aiSpeed * 1.08; sprinting = true;
      if (dist(p.x, p.y, state.ball.x, state.ball.y) < 2.3) attemptTackle(state, p, audio, 0.8);
    } else if (!owner && p.role !== 'GK') {
      const receiver = state.ball.receiverId === p.id;
      const chasers = pressingPlayers(state, p.team);
      if (receiver) { tx = state.ball.x + state.ball.vx * 0.22; ty = state.ball.y + state.ball.vy * 0.22; speed *= 1.08; sprinting = true; }
      else if (chasers.hunter?.id === p.id && state.ball.passKind !== 'shot') { tx = state.ball.x; ty = state.ball.y; }
      else { const s = shapeTarget(state, p); tx = s.x; ty = s.y; }
    } else {
      const s = shapeTarget(state, p); tx = s.x; ty = s.y;
      if (p.team === 1) speed *= tune.aiPace;
    }
    steer(state, p, tx, ty, speed, dt, sprinting);
  }
}

function steer(state, p, tx, ty, speed, dt, sprinting) {
  if (tx === null || tx === undefined) { p.vx *= 0.8; p.vy *= 0.8; integrate(state, p, dt, false); return; }
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  const arrive = clamp(d / 4.5, 0, 1);
  const wantX = d > 0.05 ? (dx / d) * speed * arrive : 0;
  const wantY = d > 0.05 ? (dy / d) * speed * arrive : 0;
  const blend = clamp(dt * 7, 0, 1);
  p.vx += (wantX - p.vx) * blend;
  p.vy += (wantY - p.vy) * blend;
  if (Math.hypot(p.vx, p.vy) > 0.6) p.face = Math.atan2(p.vy, p.vx);
  integrate(state, p, dt, sprinting && d > 6);
}

function integrate(state, p, dt, sprinting) {
  if (sprinting) p.stamina = clamp(p.stamina - TUNING.staminaDrain * dt, 0, 1);
  else p.stamina = clamp(p.stamina + TUNING.staminaRegen * dt * (Math.hypot(p.vx, p.vy) < 2 ? 1.7 : 1), 0, 1);
  if (p.stamina < 0.12) { p.vx *= 0.965; p.vy *= 0.965; }
  p.x = clamp(p.x + p.vx * dt, 0.8, PITCH.width - 0.8);
  p.y = clamp(p.y + p.vy * dt, 0.8, PITCH.height - 0.8);
  p.runPhase += Math.hypot(p.vx, p.vy) * dt * 1.65;
}

function separatePlayers(state) {
  for (let i = 0; i < state.players.length; i++) for (let j = i + 1; j < state.players.length; j++) {
    const a = state.players[i], b = state.players[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 1.55) {
      const push = (1.55 - d) * 0.32, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
    }
  }
}

function glueBallToOwner(state, dt) {
  const owner = playerById(state, state.ball.owner);
  if (!owner) { state.ball.owner = null; return; }
  const speed = Math.hypot(owner.vx, owner.vy);
  const ahead = TUNING.dribbleDistance + speed * 0.045;
  const tx = owner.x + Math.cos(owner.face) * ahead;
  const ty = owner.y + Math.sin(owner.face) * ahead;
  const b = state.ball;
  b.vx = (tx - b.x) / Math.max(dt, 0.001) * 0.55;
  b.vy = (ty - b.y) / Math.max(dt, 0.001) * 0.55;
  b.x += (tx - b.x) * clamp(dt * 15, 0, 1);
  b.y += (ty - b.y) * clamp(dt * 15, 0, 1);
  b.z = Math.max(0, b.z - dt * 9);
  b.spin += speed * dt * 1.4;
  pushTrail(state);
}

function updateLooseBall(state, dt, audio, settled) {
  const b = state.ball;
  b.x += b.vx * dt; b.y += b.vy * dt;
  b.z += b.vz * dt; b.vz -= 21 * dt;
  if (b.z <= 0) { b.z = 0; b.vz = Math.abs(b.vz) > 2.2 ? -b.vz * 0.42 : 0; }
  const friction = Math.exp(-TUNING.ballFriction * dt * (b.z > 0.2 ? 0.35 : 1));
  b.vx *= friction; b.vy *= friction;
  b.spin += Math.hypot(b.vx, b.vy) * dt * 1.5;
  pushTrail(state);
  if (settled) return;
  if (checkPosts(state, audio)) return;
  if (checkGoalOrOut(state, audio)) return;
  tryKeeperSave(state, audio);
  if (!state.ball.owner) tryCapture(state, audio);
}

function pushTrail(state) {
  const b = state.ball;
  b.trail.push({ x: b.x, y: b.y, z: b.z });
  if (b.trail.length > 14) b.trail.shift();
}

function checkPosts(state, audio) {
  const b = state.ball;
  for (const gx of [0, PITCH.width]) for (const gy of [GOAL_TOP, GOAL_BOTTOM]) {
    const d = dist(b.x, b.y, gx, gy);
    if (d < 0.72 && b.z < 3.4) {
      const nx = (b.x - gx) / (d || 1), ny = (b.y - gy) / (d || 1);
      const dot = b.vx * nx + b.vy * ny;
      b.vx = (b.vx - 2 * dot * nx) * 0.72; b.vy = (b.vy - 2 * dot * ny) * 0.72;
      b.x = gx + nx * 0.8; b.y = gy + ny * 0.8;
      state.message = 'OFF THE POST!'; state.messageTimer = 1.4; state.crowdExcite = 1;
      audio.post();
      return true;
    }
  }
  return false;
}

function checkGoalOrOut(state, audio) {
  const b = state.ball;
  const inMouth = b.y > GOAL_TOP && b.y < GOAL_BOTTOM;
  if ((b.x < -0.4 || b.x > PITCH.width + 0.4) && inMouth && b.z < 3.3) {
    const scorer = b.x > PITCH.width ? 0 : 1;
    state.score[scorer]++; state.lastScorer = scorer;
    state.phase = 'goal'; state.phaseTimer = 2.7;
    state.banner = scorer === 0 ? 'GOAL! EMBER FOXES' : 'GOAL! MOON MOTHS';
    state.bannerSub = state.goldenGoal ? 'Golden goal — that settles the rooftop!' : 'The lanterns shake, the rooftop roars';
    state.bannerTimer = 2.6; state.crowdExcite = 1;
    for (const p of state.players) if (p.team === scorer) p.celebrating = 2.6;
    spawnConfetti(state, clamp(b.x, 2, PITCH.width - 2), b.y, scorer);
    b.vx *= 0.22; b.vy *= 0.22; // net swallows it
    audio.goal(); audio.whistle(1);
    return true;
  }
  if (b.y < -0.6 || b.y > PITCH.height + 0.6) {
    placeSetPiece(state, 1 - b.lastTouch, clamp(b.x, 4, PITCH.width - 4), b.y < 0 ? 2.2 : PITCH.height - 2.2, 'THROW-IN');
    audio.whistle(1); return true;
  }
  if (b.x < -0.8 || b.x > PITCH.width + 0.8) {
    const defendingTeam = b.x > PITCH.width ? 1 : 0;
    if (b.lastTouch === defendingTeam) {
      const cx = b.x > PITCH.width ? PITCH.width - 2.4 : 2.4;
      const cy = b.y < PITCH.height / 2 ? 2.4 : PITCH.height - 2.4;
      placeSetPiece(state, 1 - defendingTeam, cx, cy, 'CORNER KICK');
    } else {
      const gx = defendingTeam === 0 ? 9 : PITCH.width - 9;
      placeSetPiece(state, defendingTeam, gx, PITCH.height / 2 + (b.y < PITCH.height / 2 ? -7 : 7), 'GOAL KICK');
    }
    audio.whistle(1); return true;
  }
  return false;
}

function tryKeeperSave(state, audio) {
  const b = state.ball;
  if (b.passKind !== 'shot' || Math.hypot(b.vx, b.vy) < 9) return;
  for (const gk of state.players.filter((p) => p.role === 'GK')) {
    if (gk.team === b.lastTouch) continue;
    const reach = gk.team === 0 ? 2.5 : 2.3 + state.difficulty * 0.35;
    if (dist(gk.x, gk.y, b.x, b.y) < reach && b.z < 3.1) {
      gk.diveTimer = 0.55;
      gk.face = Math.atan2(b.y - gk.y, b.x - gk.x);
      if (Math.hypot(b.vx, b.vy) < 19 || Math.random() < 0.42) {
        b.owner = gk.id; b.lastTouch = gk.team; b.receiverId = null;
        state.message = gk.team === 0 ? 'SAVED! Fox keeper holds it' : 'Saved by the Moth keeper';
        if (gk.team === 0) state.stats.saves++;
        // Keeper rolls it out to a defender a beat later.
        setTimeoutSafe(state, gk);
      } else {
        const away = gk.team === 0 ? 1 : -1;
        b.vx = away * (7 + Math.random() * 6);
        b.vy = (b.y < PITCH.height / 2 ? -1 : 1) * (8 + Math.random() * 7);
        b.vz = 3.5; b.lastTouch = gk.team; b.passKind = 'loose';
        state.message = 'PARRIED! Rebound is live'; state.stats.saves += gk.team === 0 ? 1 : 0;
      }
      state.messageTimer = 1.35; state.crowdExcite = 0.9;
      audio.save();
      return;
    }
  }
}

// No timers in the sim: the keeper's distribution is queued on state and
// released by movePlayers' clock via keeperReleaseAt.
function setTimeoutSafe(state, gk) { state.keeperRelease = { id: gk.id, at: state.time + 0.9 }; }

export function releaseKeeperBall(state, audio) {
  if (!state.keeperRelease || state.time < state.keeperRelease.at) return;
  const gk = playerById(state, state.keeperRelease.id);
  state.keeperRelease = null;
  if (gk && state.ball.owner === gk.id && state.phase === 'play')
    passBall(state, gk, gk.team === 0 ? (Math.random() - 0.5) * 1.1 : Math.PI + (Math.random() - 0.5) * 1.1, false, audio);
}

function tryCapture(state, audio) {
  const b = state.ball;
  const speed = Math.hypot(b.vx, b.vy);
  const age = state.time - (b.struckAt || 0);
  if (age < 0.14) return;
  let best = null, bestD = Infinity;
  for (const p of state.players) {
    if (p.id === b.struckBy && age < 0.45) continue;
    const d = dist(p.x, p.y, b.x, b.y);
    const radius = p.id === b.receiverId ? 2.05 : p.role === 'GK' ? 1.9 : 1.45;
    const catchable = speed < (p.id === b.receiverId ? 30 : 17) && b.z < 2.5;
    if (catchable && d < radius && d < bestD) { best = p; bestD = d; }
  }
  if (best) {
    const wasShot = b.passKind === 'shot';
    b.owner = best.id; b.lastTouch = best.team; b.receiverId = null; b.passKind = null;
    b.vx = best.vx; b.vy = best.vy; b.z = 0; b.vz = 0;
    if (best.team === 0 && best.role !== 'GK') state.activeId = best.id;
    if (best.role === 'GK') setTimeoutSafe(state, best);
    if (wasShot && best.team !== state.ball.lastTouch) audio.swell(0.18, 1.2);
  }
}

function driftPlayers(state, dt) {
  for (const p of state.players) {
    const celebrating = p.celebrating > 0;
    p.vx *= 0.92; p.vy *= 0.92;
    p.x = clamp(p.x + p.vx * dt, 1, PITCH.width - 1);
    p.y = clamp(p.y + p.vy * dt, 1, PITCH.height - 1);
    p.runPhase += dt * (celebrating ? 11 : 2);
    p.stamina = clamp(p.stamina + dt * 0.12, 0, 1);
  }
}

function updateConfetti(state, dt) {
  for (const c of state.confetti) {
    c.life -= dt; c.x += c.vx * dt; c.y += c.vy * dt;
    c.z = Math.max(0, c.z + c.vz * dt); c.rot += c.vr * dt;
    c.vx *= 0.985; c.vy *= 0.985;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0);
}
