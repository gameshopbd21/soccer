// Rendering: a floodlit rooftop pitch above a night skyline, lantern strings,
// a bouncing crowd, striped mowing, readable kits and a broadcast scoreboard.
// World units are metres; project() maps them onto a slight-perspective pitch.
import { PITCH, TEAMS, VIEW, clamp, lerp, formatClock } from './config.js';
import { playerById } from './world.js';

const CORNERS = { tl: [122, 166], tr: [1158, 166], br: [1216, 658], bl: [64, 658] };
export const MENU_BUTTONS = [
  { id: 'diff0', x: 404, y: 548, w: 138, h: 42, label: '1 · STREET' },
  { id: 'diff1', x: 558, y: 548, w: 164, h: 42, label: '2 · ROOFTOP' },
  { id: 'diff2', x: 738, y: 548, w: 164, h: 42, label: '3 · FLOODLIGHT' },
  { id: 'start', x: 520, y: 606, w: 240, h: 52, label: '▶  KICK OFF' },
];

export function project(x, y, z = 0) {
  const v = clamp(y / PITCH.height, -0.08, 1.08);
  const u = x / PITCH.width;
  const left = lerp(CORNERS.tl[0], CORNERS.bl[0], v);
  const right = lerp(CORNERS.tr[0], CORNERS.br[0], v);
  const sy = lerp(CORNERS.tl[1], CORNERS.bl[1], v);
  const scale = lerp(0.7, 1.22, v);
  return { x: lerp(left, right, u), y: sy - z * 10 * scale, groundY: sy, scale };
}
export function unproject(sx, sy) {
  const v = clamp((sy - CORNERS.tl[1]) / (CORNERS.bl[1] - CORNERS.tl[1]), 0, 1);
  const left = lerp(CORNERS.tl[0], CORNERS.bl[0], v);
  const right = lerp(CORNERS.tr[0], CORNERS.br[0], v);
  return { x: clamp(((sx - left) / (right - left)) * PITCH.width, 0, PITCH.width), y: v * PITCH.height };
}

function seeded(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const rand = seeded(20261207);
const BUILDINGS = Array.from({ length: 34 }, (_, i) => ({
  x: i * 39 - 12, w: 30 + rand() * 26, h: 58 + rand() * 118,
  windows: Array.from({ length: 26 }, () => ({ dx: rand(), dy: rand(), lit: rand() > 0.42 })),
}));
const CROWD = Array.from({ length: 420 }, () => ({
  x: rand() * VIEW.width, row: Math.floor(rand() * 3), phase: rand() * 6.28,
  color: ['#ffd166', '#ff7a1a', '#a78bfa', '#7dd3fc', '#fda4af', '#e7e5e4', '#34d399'][Math.floor(rand() * 7)],
}));
const STARS = Array.from({ length: 110 }, () => ({ x: rand() * VIEW.width, y: rand() * 150, r: 0.6 + rand() * 1.5, tw: rand() * 6.28 }));

export function drawGame(ctx, state, input, aimPoint) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawSky(ctx, state);
  drawCrowdStand(ctx, state);
  drawPitch(ctx, state);
  drawGoals(ctx, state);
  drawAim(ctx, state, input, aimPoint);
  const entities = [...state.players].sort((a, b) => a.y - b.y);
  let ballDrawn = false;
  for (const p of entities) {
    if (!ballDrawn && state.ball.y < p.y) { drawBall(ctx, state); ballDrawn = true; }
    drawPlayer(ctx, state, p);
  }
  if (!ballDrawn) drawBall(ctx, state);
  drawConfetti(ctx, state);
  drawForegroundCrowd(ctx, state);
  drawScoreboard(ctx, state);
  drawHints(ctx, state, input);
  if (state.bannerTimer > 0 && state.phase !== 'menu' && state.phase !== 'fulltime') drawBanner(ctx, state);
  if (state.messageTimer > 0 && state.phase === 'play') drawToast(ctx, state.message);
  if (state.phase === 'menu') drawMenu(ctx, state);
  if (state.phase === 'fulltime') drawFullTime(ctx, state);
  if (state.phase === 'paused') drawPaused(ctx);
}

function drawSky(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, 240);
  g.addColorStop(0, '#070d24'); g.addColorStop(0.55, '#14264d'); g.addColorStop(1, '#2b3a67');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  for (const s of STARS) {
    ctx.globalAlpha = 0.45 + 0.4 * Math.sin(state.time * 1.7 + s.tw);
    ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Moon with a moth-friendly halo.
  const halo = ctx.createRadialGradient(1148, 58, 8, 1148, 58, 92);
  halo.addColorStop(0, 'rgba(254,249,195,.5)'); halo.addColorStop(1, 'rgba(254,249,195,0)');
  ctx.fillStyle = halo; ctx.fillRect(1040, 0, 220, 170);
  ctx.fillStyle = '#fef9c3'; ctx.beginPath(); ctx.arc(1148, 58, 27, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#14264d'; ctx.beginPath(); ctx.arc(1136, 50, 23, 0, 6.29); ctx.fill();
  for (const b of BUILDINGS) {
    ctx.fillStyle = '#0b1530';
    ctx.fillRect(b.x, 178 - b.h, b.w, b.h);
    for (const w of b.windows) {
      if (!w.lit) continue;
      ctx.fillStyle = w.dy > 0.5 ? 'rgba(255,209,102,.85)' : 'rgba(186,230,253,.75)';
      ctx.fillRect(b.x + 3 + w.dx * (b.w - 8), 184 - b.h + w.dy * (b.h - 14), 3.4, 4.6);
    }
  }
  drawLanternStrings(ctx, state);
  drawFloodlight(ctx, 52, 118, 1); drawFloodlight(ctx, 1228, 118, -1);
}

function drawLanternStrings(ctx, state) {
  const strings = [[-20, 26, 430, 8], [400, 4, 860, 20], [830, 16, 1300, 2]];
  for (const [x1, y1, x2, y2] of strings) {
    ctx.strokeStyle = 'rgba(226,232,240,.35)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, x = lerp(x1, x2, t), y = lerp(y1, y2, t) + Math.sin(t * Math.PI) * 34;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = 1; i < 12; i++) {
      const t = i / 12, x = lerp(x1, x2, t), y = lerp(y1, y2, t) + Math.sin(t * Math.PI) * 34 + 9;
      const sway = Math.sin(state.time * 1.4 + i * 1.7) * 2;
      const warm = i % 2 === 0;
      const glow = ctx.createRadialGradient(x + sway, y, 1, x + sway, y, 19);
      glow.addColorStop(0, warm ? 'rgba(255,176,66,.75)' : 'rgba(167,139,250,.7)');
      glow.addColorStop(1, 'rgba(255,176,66,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x + sway, y, 19, 0, 6.29); ctx.fill();
      ctx.fillStyle = warm ? '#ffb042' : '#c4b5fd';
      ctx.beginPath(); ctx.ellipse(x + sway, y, 5.4, 7.4, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath(); ctx.ellipse(x + sway - 1.6, y - 2.2, 1.7, 2.6, 0, 0, 6.29); ctx.fill();
    }
  }
}

function drawFloodlight(ctx, x, y, dir) {
  ctx.strokeStyle = '#334155'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x, y + 74); ctx.lineTo(x + dir * 8, y); ctx.stroke();
  const glow = ctx.createRadialGradient(x + dir * 14, y, 4, x + dir * 14, y, 130);
  glow.addColorStop(0, 'rgba(224,242,254,.5)'); glow.addColorStop(1, 'rgba(224,242,254,0)');
  ctx.fillStyle = glow; ctx.fillRect(x - 130, y - 90, 260, 220);
  ctx.fillStyle = '#1e293b'; roundRect(ctx, x + dir * 14 - 27, y - 17, 54, 34, 7); ctx.fill();
  ctx.fillStyle = '#fefce8';
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
    ctx.beginPath(); ctx.arc(x + dir * 14 - 18 + c * 12, y - 7 + r * 14, 4.4, 0, 6.29); ctx.fill();
  }
}

function drawCrowdStand(ctx, state) {
  ctx.fillStyle = '#101c3a'; ctx.fillRect(0, 138, VIEW.width, 34);
  ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 138, VIEW.width, 3);
  for (const fan of CROWD) {
    const bounce = Math.abs(Math.sin(state.time * (2.2 + state.crowdExcite * 5) + fan.phase)) * (2 + state.crowdExcite * 7);
    const y = 151 + fan.row * 8 - bounce;
    ctx.fillStyle = fan.color;
    ctx.beginPath(); ctx.arc(fan.x, y, 3.1, 0, 6.29); ctx.fill();
    ctx.fillRect(fan.x - 3, y + 2.6, 6, 5);
  }
}

function pitchQuad(ctx, x1, y1, x2, y2, fill) {
  const a = project(x1, y1), b = project(x2, y1), c = project(x2, y2), d = project(x1, y2);
  ctx.fillStyle = fill; ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath(); ctx.fill();
}
function pitchLine(ctx, points, width = 2.6, style = 'rgba(255,255,255,.92)') {
  ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach(([x, y], i) => { const p = project(x, y); i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); });
  ctx.stroke();
}

function drawPitch(ctx, state) {
  // Rooftop apron and safety rail glow around the grass.
  ctx.fillStyle = '#16233f';
  ctx.beginPath();
  ctx.moveTo(38, 150); ctx.lineTo(1242, 150); ctx.lineTo(1272, 690); ctx.lineTo(8, 690); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(125,211,252,.4)'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 14; i++) {
    const x1 = (PITCH.width / 14) * i, x2 = (PITCH.width / 14) * (i + 1);
    pitchQuad(ctx, x1, 0, x2, PITCH.height, i % 2 ? '#1d7a43' : '#239653');
  }
  const sheen = ctx.createLinearGradient(0, 160, 0, 670);
  sheen.addColorStop(0, 'rgba(255,255,255,.10)'); sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,.18)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  const c = [project(0, 0), project(PITCH.width, 0), project(PITCH.width, PITCH.height), project(0, PITCH.height)];
  ctx.moveTo(c[0].x, c[0].y); c.slice(1).forEach((p) => ctx.lineTo(p.x, p.y)); ctx.closePath(); ctx.fill();
  // Markings: boundary, halfway, centre circle, boxes, spots, corners.
  pitchLine(ctx, [[0, 0], [PITCH.width, 0], [PITCH.width, PITCH.height], [0, PITCH.height], [0, 0]], 3.4);
  pitchLine(ctx, [[PITCH.width / 2, 0], [PITCH.width / 2, PITCH.height]]);
  const circle = [];
  for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; circle.push([PITCH.width / 2 + Math.cos(a) * 9.15, PITCH.height / 2 + Math.sin(a) * 9.15]); }
  pitchLine(ctx, circle);
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : PITCH.width, dir = side === 0 ? 1 : -1;
    pitchLine(ctx, [[gx, 15], [gx + dir * PITCH.boxDepth, 15], [gx + dir * PITCH.boxDepth, 53], [gx, 53]]);
    pitchLine(ctx, [[gx, 24.5], [gx + dir * 5.5, 24.5], [gx + dir * 5.5, 43.5], [gx, 43.5]]);
    const spot = project(gx + dir * 11, PITCH.height / 2);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(spot.x, spot.y, 4, 2.4, 0, 0, 6.29); ctx.fill();
    const arc = [];
    for (let i = 0; i <= 18; i++) { const a = -0.95 + (i / 18) * 1.9; arc.push([gx + dir * (11 + Math.cos(a) * 9.15 * (side === 0 ? 1 : 1)), PITCH.height / 2 + Math.sin(a) * 9.15]); }
    pitchLine(ctx, arc.filter(([x]) => side === 0 ? x > PITCH.boxDepth - 0.4 : x < PITCH.width - PITCH.boxDepth + 0.4));
  }
  const centre = project(PITCH.width / 2, PITCH.height / 2);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(centre.x, centre.y, 4.6, 2.8, 0, 0, 6.29); ctx.fill();
  // Centre crest: a lantern over crossed rooftops, painted at halfway.
  ctx.save(); ctx.globalAlpha = 0.2; ctx.translate(centre.x, centre.y); ctx.scale(1, 0.62);
  ctx.strokeStyle = '#fef3c7'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, 17, 23, 0, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(17, 0); ctx.moveTo(0, -23); ctx.lineTo(0, 23); ctx.stroke();
  ctx.restore();
}

function drawGoals(ctx, state) {
  for (const side of [0, 1]) {
    const gx = side === 0 ? 0 : PITCH.width, out = side === 0 ? -PITCH.goalDepth : PITCH.goalDepth;
    const top = PITCH.height / 2 - PITCH.goalWidth / 2, bottom = PITCH.height / 2 + PITCH.goalWidth / 2;
    // Net box.
    const net = [project(gx, top, 3.1), project(gx + out, top, 2.4), project(gx + out, bottom, 2.4), project(gx, bottom, 3.1)];
    ctx.fillStyle = 'rgba(226,232,240,.16)';
    ctx.beginPath(); ctx.moveTo(net[0].x, net[0].y); net.slice(1).forEach((p) => ctx.lineTo(p.x, p.y)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1;
    for (let i = 0; i <= 7; i++) {
      const y = top + (PITCH.goalWidth / 7) * i;
      const a = project(gx, y, 3.1), b = project(gx + out, y, 2.4), g1 = project(gx, y), g2 = project(gx + out, y);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.moveTo(g1.x, g1.y); ctx.lineTo(g2.x, g2.y); ctx.stroke();
    }
    // Posts and bar, team-coloured tape on the defending goal.
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const gy of [top, bottom]) {
      const base = project(gx, gy), topP = project(gx, gy, 3.1);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(topP.x, topP.y); ctx.stroke();
    }
    const barA = project(gx, top, 3.1), barB = project(gx, bottom, 3.1);
    ctx.beginPath(); ctx.moveTo(barA.x, barA.y); ctx.lineTo(barB.x, barB.y); ctx.stroke();
    ctx.strokeStyle = TEAMS[side].kit; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(barA.x, barA.y + 4); ctx.lineTo(barB.x, barB.y + 4); ctx.stroke();
    const mouthA = project(gx, top), mouthB = project(gx, bottom);
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(mouthA.x, mouthA.y); ctx.lineTo(mouthB.x, mouthB.y); ctx.stroke();
    const backA = project(gx + out, top), backB = project(gx + out, bottom);
    ctx.strokeStyle = 'rgba(226,232,240,.65)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(backA.x, backA.y); ctx.lineTo(backB.x, backB.y); ctx.stroke();
  }
}

function drawAim(ctx, state, input, aimPoint) {
  if (state.phase !== 'play' || !aimPoint) return;
  const active = playerById(state, state.activeId);
  const p = project(aimPoint.x, aimPoint.y);
  ctx.strokeStyle = 'rgba(254,240,138,.95)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(p.x, p.y, 10 + Math.sin(state.time * 6) * 1.6, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - 15, p.y); ctx.lineTo(p.x - 5, p.y); ctx.moveTo(p.x + 5, p.y); ctx.lineTo(p.x + 15, p.y);
  ctx.moveTo(p.x, p.y - 15); ctx.lineTo(p.x, p.y - 5); ctx.moveTo(p.x, p.y + 5); ctx.lineTo(p.x, p.y + 15);
  ctx.stroke();
  if (active && state.ball.owner === active.id) {
    const a = project(active.x, active.y);
    ctx.strokeStyle = state.charging ? 'rgba(248,113,113,.85)' : 'rgba(255,255,255,.38)';
    ctx.setLineDash([6, 7]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(a.x, a.y - 14); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawPlayer(ctx, state, p) {
  const team = TEAMS[p.team];
  const pos = project(p.x, p.y);
  const s = pos.scale * 1.24;
  const speed = Math.hypot(p.vx, p.vy);
  const jump = p.celebrating > 0 ? Math.abs(Math.sin(state.time * 9 + p.id)) * 12 : 0;
  const bob = speed > 0.8 ? Math.abs(Math.sin(p.runPhase)) * 2.4 : Math.sin(state.time * 2 + p.id) * 0.7;
  const baseY = pos.y - jump * s;
  ctx.fillStyle = 'rgba(0,0,0,.32)';
  ctx.beginPath(); ctx.ellipse(pos.x, pos.y + 3 * s, 15 * s, 5.2 * s, 0, 0, 6.29); ctx.fill();
  if (p.id === state.activeId && state.phase !== 'menu') {
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(pos.x, pos.y + 3 * s, 20 * s, 7.4 * s, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#fde047';
    const cy = baseY - 58 * s + Math.sin(state.time * 6) * 2;
    ctx.beginPath(); ctx.moveTo(pos.x - 7 * s, cy); ctx.lineTo(pos.x + 7 * s, cy); ctx.lineTo(pos.x, cy + 9 * s); ctx.closePath(); ctx.fill();
  }
  const lean = p.lungeTimer > 0 ? Math.cos(p.face) * 7 : clamp(p.vx * 0.55, -4, 4);
  const dive = p.diveTimer > 0 ? Math.sign(Math.sin(p.face) || 1) * 0.75 : 0;
  ctx.save();
  ctx.translate(pos.x + lean * s, baseY);
  ctx.rotate(dive);
  ctx.scale(s, s);
  const stride = speed > 0.8 ? Math.sin(p.runPhase) * 9 : 0;
  const kick = p.kickTimer > 0 ? Math.sin((0.4 - p.kickTimer) / 0.4 * Math.PI) * 11 : 0;
  // Legs and boots.
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const footX = side * 5 + (side < 0 ? stride : -stride) + (side > 0 ? kick : 0);
    const footY = -2 - Math.abs(side < 0 ? Math.cos(p.runPhase) : Math.sin(p.runPhase)) * (speed > 0.8 ? 3 : 0) - kick * 0.35;
    ctx.strokeStyle = p.skin; ctx.lineWidth = 5.4;
    ctx.beginPath(); ctx.moveTo(side * 4.4, -17 - bob); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.strokeStyle = team.socks; ctx.lineWidth = 5.8;
    ctx.beginPath(); ctx.moveTo(footX * 0.72 + side * 1.2, -8 - bob * 0.5); ctx.lineTo(footX, footY); ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.ellipse(footX + 2.4, footY + 0.6, 5, 2.7, 0, 0, 6.29); ctx.fill();
  }
  // Shorts, torso with a bold sash, arms.
  ctx.fillStyle = team.shorts; roundRect(ctx, -9, -24 - bob, 18, 10, 3); ctx.fill();
  const torso = ctx.createLinearGradient(0, -46, 0, -22);
  torso.addColorStop(0, team.kit); torso.addColorStop(1, team.kitDark);
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.moveTo(-10, -23 - bob); ctx.lineTo(-8.4, -44 - bob); ctx.quadraticCurveTo(0, -48 - bob, 8.4, -44 - bob);
  ctx.lineTo(10, -23 - bob); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = team.trim; ctx.globalAlpha = 0.92;
  ctx.beginPath(); ctx.moveTo(-11, -30 - bob); ctx.lineTo(11, -43 - bob); ctx.lineTo(11, -36 - bob); ctx.lineTo(-11, -23 - bob); ctx.closePath(); ctx.fill();
  ctx.restore();
  const armSwing = p.celebrating > 0 ? -17 : speed > 0.8 ? Math.sin(p.runPhase) * 6 : 2;
  for (const side of [-1, 1]) {
    ctx.strokeStyle = team.kitDark; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(side * 8.6, -42 - bob); ctx.lineTo(side * 13, -34 - bob + (p.celebrating > 0 ? armSwing : side * armSwing * 0.5)); ctx.stroke();
    ctx.strokeStyle = p.skin; ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(side * 13, -34 - bob + (p.celebrating > 0 ? armSwing : side * armSwing * 0.5));
    ctx.lineTo(side * 15, -27 - bob + (p.celebrating > 0 ? armSwing - 6 : side * armSwing)); ctx.stroke();
  }
  ctx.fillStyle = '#fff'; ctx.font = '800 10px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.fillText(String(p.number), 0, -31 - bob);
  // Head and hair.
  ctx.fillStyle = p.skin; ctx.beginPath(); ctx.arc(0, -52 - bob, 7.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = p.hair;
  ctx.beginPath(); ctx.arc(0, -54.6 - bob, 7.7, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(-7.7, -56.5 - bob, 15.4, 3.4);
  if (p.role === 'GK') { ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(-15, -27 - bob, 4.6, 0, 6.29); ctx.arc(15, -27 - bob, 4.6, 0, 6.29); ctx.fill(); }
  ctx.restore();
  if (p.id === state.activeId && state.charging) {
    const w = 58, x = pos.x - w / 2, y = baseY - 76 * s;
    ctx.fillStyle = 'rgba(15,23,42,.82)'; roundRect(ctx, x - 3, y - 13, w + 6, 20, 6); ctx.fill();
    ctx.fillStyle = '#334155'; roundRect(ctx, x, y - 8, w, 8, 4); ctx.fill();
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, '#facc15'); grad.addColorStop(0.7, '#fb923c'); grad.addColorStop(1, '#ef4444');
    ctx.fillStyle = grad; roundRect(ctx, x, y - 8, w * state.charge, 8, 4); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 9px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('SHOT POWER', pos.x, y + 5);
  }
}

function drawBall(ctx, state) {
  const b = state.ball;
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i], p = project(t.x, t.y, t.z);
    ctx.globalAlpha = (i / b.trail.length) * 0.28;
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath(); ctx.arc(p.x, p.y - 7 * p.scale, 5.5 * p.scale, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const ground = project(b.x, b.y);
  const pos = project(b.x, b.y, b.z);
  const r = 8.6 * pos.scale;
  ctx.fillStyle = `rgba(0,0,0,${clamp(0.4 - b.z * 0.045, 0.1, 0.4)})`;
  ctx.beginPath(); ctx.ellipse(ground.x, ground.y + 3, r * (1 - b.z * 0.05), r * 0.34, 0, 0, 6.29); ctx.fill();
  const cy = pos.y - r * 0.82;
  const grad = ctx.createRadialGradient(pos.x - r * 0.35, cy - r * 0.4, r * 0.15, pos.x, cy, r);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.75, '#e2e8f0'); grad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(pos.x, cy, r, 0, 6.29); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(pos.x, cy, r, 0, 6.29); ctx.clip();
  ctx.fillStyle = '#172554';
  for (let i = 0; i < 5; i++) {
    const a = b.spin + (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(pos.x + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72, r * 0.3, 0, 6.29); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(pos.x, cy, r * 0.34, 0, 6.29); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(15,23,42,.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(pos.x, cy, r, 0, 6.29); ctx.stroke();
}

function drawConfetti(ctx, state) {
  for (const c of state.confetti) {
    const p = project(c.x, c.y, c.z);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(c.rot);
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color; ctx.fillRect(-4 * p.scale, -2 * p.scale, 8 * p.scale, 4 * p.scale);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawForegroundCrowd(ctx, state) {
  ctx.fillStyle = 'rgba(5,10,24,.92)'; ctx.fillRect(0, 692, VIEW.width, 28);
  for (let i = 0; i < 46; i++) {
    const x = 14 + i * 28 + ((i * 37) % 11);
    const bounce = Math.abs(Math.sin(state.time * (2 + state.crowdExcite * 6) + i * 1.3)) * (1 + state.crowdExcite * 6);
    ctx.fillStyle = i % 3 ? '#0b1530' : '#1e2a4a';
    ctx.beginPath(); ctx.arc(x, 706 - bounce, 11, Math.PI, 0); ctx.fill();
    if (state.crowdExcite > 0.35) {
      ctx.strokeStyle = '#0b1530'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 9, 704 - bounce); ctx.lineTo(x - 17, 686 - bounce);
      ctx.moveTo(x + 9, 704 - bounce); ctx.lineTo(x + 17, 686 - bounce); ctx.stroke();
    }
  }
}

function drawScoreboard(ctx, state) {
  const w = 452, x = (VIEW.width - w) / 2, y = 14;
  ctx.fillStyle = 'rgba(7,13,32,.88)'; roundRect(ctx, x, y, w, 58, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(253,224,71,.55)'; ctx.lineWidth = 1.6; roundRect(ctx, x, y, w, 58, 14); ctx.stroke();
  ctx.fillStyle = TEAMS[0].kit; roundRect(ctx, x + 10, y + 10, 128, 38, 9); ctx.fill();
  ctx.fillStyle = TEAMS[1].kit; roundRect(ctx, x + w - 138, y + 10, 128, 38, 9); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText('EMBER FOXES', x + 74, y + 35);
  ctx.fillText('MOON MOTHS', x + w - 74, y + 35);
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(`${state.score[0]} — ${state.score[1]}`, VIEW.width / 2, y + 40);
  ctx.fillStyle = 'rgba(7,13,32,.88)'; roundRect(ctx, VIEW.width / 2 - 92, y + 64, 184, 27, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(186,230,253,.5)'; ctx.lineWidth = 1.2; roundRect(ctx, VIEW.width / 2 - 92, y + 64, 184, 27, 9); ctx.stroke();
  ctx.fillStyle = state.goldenGoal ? '#fde047' : '#bae6fd';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.fillText(state.goldenGoal ? '★ GOLDEN GOAL ★' : `CLOCK ${formatClock(state.clock)} / 90:00`, VIEW.width / 2, y + 83);
  ctx.fillStyle = 'rgba(7,13,32,.72)'; roundRect(ctx, 10, 10, 238, 52, 11); ctx.fill();
  roundRect(ctx, VIEW.width - 190, 10, 180, 52, 11); ctx.fill();
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText('🏮 LANTERN LEAGUE', 18, 34);
  ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(219,234,254,.85)';
  ctx.fillText('Rooftop Rumble · 6-a-side', 18, 53);
  ctx.textAlign = 'right';
  ctx.fillText(['STREET', 'ROOFTOP', 'FLOODLIGHT'][state.difficulty], VIEW.width - 18, 34);
  ctx.fillText(state.phase === 'play' ? 'P pause · M mute' : '', VIEW.width - 18, 53);
}

function drawHints(ctx, state, input) {
  if (state.phase === 'menu' || state.phase === 'fulltime') return;
  const active = playerById(state, state.activeId);
  ctx.fillStyle = 'rgba(7,13,32,.78)'; roundRect(ctx, 14, 646, 610, 40, 10); ctx.fill();
  ctx.fillStyle = '#e2e8f0'; ctx.font = '700 13.5px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('WASD move · Mouse aim · Click / J pass · Hold K shoot · L through · Space tackle · Shift sprint · Q switch', 26, 671);
  if (active) {
    const x = 1010, y = 646;
    ctx.fillStyle = 'rgba(7,13,32,.78)'; roundRect(ctx, x, y, 256, 40, 10); ctx.fill();
    ctx.fillStyle = '#e2e8f0'; ctx.font = '800 12px system-ui';
    ctx.fillText(`STAMINA  #${active.number} ${active.role}`, x + 14, y + 17);
    ctx.fillStyle = '#334155'; roundRect(ctx, x + 14, y + 23, 228, 9, 5); ctx.fill();
    ctx.fillStyle = active.stamina > 0.32 ? '#34d399' : '#f87171';
    roundRect(ctx, x + 14, y + 23, 228 * active.stamina, 9, 5); ctx.fill();
  }
}

function drawBanner(ctx, state) {
  const alpha = clamp(state.bannerTimer / 0.45, 0, 1);
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(7,13,32,.72)';
  roundRect(ctx, 290, 252, 700, state.bannerSub ? 118 : 92, 20); ctx.fill();
  ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.4;
  roundRect(ctx, 290, 252, 700, state.bannerSub ? 118 : 92, 20); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText(state.banner, VIEW.width / 2, 316);
  if (state.bannerSub) {
    ctx.font = '700 19px system-ui, sans-serif'; ctx.fillStyle = '#fde68a';
    ctx.fillText(state.bannerSub, VIEW.width / 2, 348);
  }
  ctx.restore();
}
function drawToast(ctx, message) {
  ctx.font = '900 22px system-ui, sans-serif';
  const w = ctx.measureText(message).width + 44;
  ctx.fillStyle = 'rgba(7,13,32,.88)'; roundRect(ctx, (VIEW.width - w) / 2, 108, w, 38, 12); ctx.fill();
  ctx.fillStyle = '#fef08a'; ctx.textAlign = 'center'; ctx.fillText(message, VIEW.width / 2, 134);
}

function drawMenu(ctx, state) {
  ctx.fillStyle = 'rgba(4,8,22,.58)'; ctx.fillRect(0, 92, VIEW.width, VIEW.height - 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047'; ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText('🏮  SIX-A-SIDE UNDER THE LANTERNS  🏮', VIEW.width / 2, 150);
  ctx.fillStyle = '#fff'; ctx.font = '900 76px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(255,122,26,.65)'; ctx.shadowBlur = 26;
  ctx.fillText('LANTERN LEAGUE', VIEW.width / 2, 224);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fdba74'; ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText('— Rooftop Rumble —', VIEW.width / 2, 268);
  ctx.fillStyle = '#e2e8f0'; ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText('Lead the Ember Foxes past the Moon Moths. Shape the move: pass, press,', VIEW.width / 2, 312);
  ctx.fillText('sprint on a stamina budget, and bend a charged shot into the top corner.', VIEW.width / 2, 340);
  const lines = [
    ['WASD / Arrows', 'move'], ['Mouse', 'aim passes & shots'], ['Click / J', 'pass (or call the press)'],
    ['Hold K / Right mouse', 'charge shot, release to strike'], ['L', 'through ball into space'],
    ['Space', 'lunging tackle'], ['Shift', 'sprint (stamina)'], ['Q', 'switch player'],
  ];
  ctx.font = '700 16.5px system-ui, sans-serif';
  lines.forEach(([key, what], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 300 + col * 390, y = 386 + row * 34;
    ctx.textAlign = 'right'; ctx.fillStyle = '#fde047'; ctx.fillText(key, x + 150, y);
    ctx.textAlign = 'left'; ctx.fillStyle = '#e2e8f0'; ctx.fillText(what, x + 164, y);
  });
  for (const b of MENU_BUTTONS) {
    const selected = b.id === `diff${state.difficulty}`;
    ctx.fillStyle = b.id === 'start' ? '#ea580c' : selected ? '#f59e0b' : 'rgba(30,41,59,.92)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    ctx.strokeStyle = selected || b.id === 'start' ? '#fef08a' : 'rgba(148,163,184,.6)'; ctx.lineWidth = 2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = b.id === 'start' ? '900 22px system-ui' : '900 16px system-ui';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 7);
  }
  ctx.fillStyle = 'rgba(226,232,240,.85)'; ctx.font = '700 14px system-ui';
  ctx.fillText('2-minute match shown as 90:00 · level at full time means golden goal · Enter also kicks off', VIEW.width / 2, 694);
}

function drawFullTime(ctx, state) {
  ctx.fillStyle = 'rgba(4,8,22,.62)'; ctx.fillRect(0, 92, VIEW.width, VIEW.height - 92);
  const winner = state.score[0] > state.score[1] ? 0 : 1;
  ctx.fillStyle = 'rgba(10,18,40,.94)'; roundRect(ctx, 250, 150, 780, 440, 24); ctx.fill();
  ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2.6; roundRect(ctx, 250, 150, 780, 440, 24); ctx.stroke();
  drawTrophy(ctx, VIEW.width / 2, 238);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fde047';
  ctx.font = '900 30px system-ui, sans-serif'; ctx.fillText('FULL TIME · 90:00', VIEW.width / 2, 330);
  ctx.fillStyle = '#fff'; ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[0].name}  ${state.score[0]} — ${state.score[1]}  ${TEAMS[1].name}`, VIEW.width / 2, 392);
  ctx.fillStyle = TEAMS[winner].kit; ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(winner === 0 ? '🦊 The Foxes take the rooftop!' : '🦋 The Moths steal the lantern light', VIEW.width / 2, 438);
  const possTotal = Math.max(1, state.possession[0] + state.possession[1]);
  const poss = Math.round((state.possession[0] / possTotal) * 100);
  ctx.fillStyle = '#cbd5e1'; ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText(`Shots ${state.shots[0]}–${state.shots[1]}   ·   Fox possession ${poss}%   ·   Passes ${state.stats.passes}`, VIEW.width / 2, 486);
  ctx.fillText(`Tackles won ${state.stats.tackles}   ·   Keeper saves ${state.stats.saves}`, VIEW.width / 2, 518);
  ctx.fillStyle = '#fde68a'; ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText('Press R or click for a rematch', VIEW.width / 2, 560);
}
function drawTrophy(ctx, x, y) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#facc15';
  ctx.beginPath(); ctx.moveTo(-34, -42); ctx.lineTo(34, -42); ctx.lineTo(27, 2);
  ctx.quadraticCurveTo(0, 24, -27, 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(-42, -24, 17, Math.PI * 0.4, Math.PI * 1.55); ctx.stroke();
  ctx.beginPath(); ctx.arc(42, -24, 17, Math.PI * 1.45, Math.PI * 0.6, true); ctx.stroke();
  ctx.fillRect(-6, 14, 12, 24); ctx.fillRect(-26, 38, 52, 10);
  ctx.fillStyle = '#fff7cc'; ctx.font = '900 26px system-ui'; ctx.textAlign = 'center'; ctx.fillText('★', 0, -8);
  ctx.restore();
}
function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4,8,22,.66)'; ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = '900 56px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 350);
  ctx.font = '700 20px system-ui, sans-serif'; ctx.fillStyle = '#cbd5e1';
  ctx.fillText('P or Esc to resume · R to restart the match', VIEW.width / 2, 392);
}
export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr); ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
}
