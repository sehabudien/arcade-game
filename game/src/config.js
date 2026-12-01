// Every tuning number and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on
// the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 14,
  accel: 2600,
  maxSpeed: 380,
  drag: 3.2,
  fireInterval: 0.16,
  bulletSpeed: 780,
  invulnerable: 1.6,
};

export const BULLET = { radius: 4, life: 0.9, damage: 1 };

export const LIVES = 3;

export const EMBER = {
  radius: 8,
  life: 7,
  magnet: 110,
  value: 5,
  comboMax: 8,
};

/** Enemy kinds, each with its own shape, speed, health and points. */
export const ENEMY = {
  drifter: { radius: 16, speed: 95, hp: 1, points: 10, name: 'VOID DRIFTER' },
  weaver: { radius: 13, speed: 210, hp: 1, points: 20, name: 'VOID WEAVER' },
  splitter: { radius: 20, speed: 70, hp: 2, points: 30, name: 'VOID SPLITTER' },
  mite: { radius: 9, speed: 260, hp: 1, points: 5, name: 'VOID MITE' },
  bulwark: { radius: 26, speed: 48, hp: 4, points: 50, name: 'VOID BULWARK' },
};

/** A wave's shape: how many enemies, how fast they arrive, and which kinds appear. */
export function wavePlan(wave) {
  const budget = 6 + wave * 3;
  const interval = Math.max(0.28, 1.15 - wave * 0.07);
  const speed = 1 + (wave - 1) * 0.06;
  const kinds = ['drifter'];
  if (wave >= 2) kinds.push('weaver');
  if (wave >= 3) kinds.push('splitter');
  if (wave >= 4) kinds.push('bulwark');
  return { budget, interval, speed, kinds };
}

export const POWERUP = {
  spread: { seconds: 10, label: 'TRIPLE SHOT' },
  rapid: { seconds: 8, label: 'RAPID FIRE' },
  shield: { label: 'AETHER SHIELD' },
};

export const PALETTE = {
  backdrop: '#070b1a',
  nebula1: '#141b3d',
  nebula2: '#2a1040',
  star: '#cdd8ff',
  player: '#4ff2e4',
  playerCore: '#eafffb',
  bullet: '#b8fff4',
  drifter: '#ff4fd8',
  weaver: '#ffb14f',
  splitter: '#59d8ff',
  mite: '#8fe3ff',
  bulwark: '#ff4f5e',
  ember: '#ffd94f',
  powerup: '#7dff6a',
  panel: '#10182e',
  panelLine: '#2a3a63',
  text: '#eef1f5',
  muted: '#93a0bd',
  danger: '#ff5b6a',
  gold: '#ffd94f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'aetherfall.best';
