// Lantern League: Rooftop Rumble — shared constants for the rooftop pitch,
// the two original clubs, and match tuning. No other file hard-codes these.
export const PITCH = { width: 105, height: 68, goalWidth: 14, goalDepth: 3.2, boxDepth: 16, boxWidth: 38 };
export const MATCH_SECONDS = 120;          // real seconds, shown as a 90-minute clock
export const VIEW = { width: 1280, height: 720 };

export const TEAMS = [
  {
    id: 'ember', name: 'EMBER FOXES', short: 'FOX', attackDir: 1,
    kit: '#ff7a1a', kitDark: '#c94e00', trim: '#fff3e0', shorts: '#173a4d', socks: '#ff7a1a',
    glow: 'rgba(255,138,42,.55)',
  },
  {
    id: 'moth', name: 'MOON MOTHS', short: 'MTH', attackDir: -1,
    kit: '#8b5cf6', kitDark: '#5b34c4', trim: '#d9f99d', shorts: '#241243', socks: '#a78bfa',
    glow: 'rgba(167,139,250,.55)',
  },
];

// 6-a-side: keeper, two defenders, two midfielders, one striker.
// home is in team-local coordinates (x toward the goal they attack).
export const FORMATION = [
  { role: 'GK',  number: 1,  home: [4, 34],   pace: 0.82 },
  { role: 'DF',  number: 4,  home: [24, 18],  pace: 0.94 },
  { role: 'DF',  number: 5,  home: [24, 50],  pace: 0.94 },
  { role: 'MF',  number: 8,  home: [44, 22],  pace: 1.0 },
  { role: 'MF',  number: 10, home: [44, 46],  pace: 1.02 },
  { role: 'ST',  number: 9,  home: [66, 34],  pace: 1.06 },
];

export const SKIN_TONES = ['#f2c79b', '#d99a63', '#a96a3f', '#7c4a2d', '#f7d7b5', '#c47f4e'];
export const HAIR_COLORS = ['#1d140d', '#3a2413', '#6b4423', '#101820', '#8a5a2b', '#2b2b3a'];

export const TUNING = {
  playerSpeed: 8.2, sprintSpeed: 11.4, aiSpeed: 7.6,
  ballFriction: 0.62, dribbleDistance: 1.35,
  passSpeed: 26, throughSpeed: 20, shotSpeed: 34,
  tackleRange: 2.5, tackleCooldown: 0.85, stealWindow: 0.32,
  staminaDrain: 0.34, staminaRegen: 0.16,
  difficulty: [
    { name: 'STREET', aiPace: 0.86, aiPress: 0.55, aiShoot: 0.5 },
    { name: 'ROOFTOP', aiPace: 0.97, aiPress: 0.68, aiShoot: 0.72 },
    { name: 'FLOODLIGHT', aiPace: 1.12, aiPress: 1.15, aiShoot: 1.0 },
  ],
};

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
export function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }
export function formatClock(matchSeconds) {
  const scaled = clamp(matchSeconds / MATCH_SECONDS, 0, 1) * 90 * 60;
  const m = Math.floor(scaled / 60), s = Math.floor(scaled % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
