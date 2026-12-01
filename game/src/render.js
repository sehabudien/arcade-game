// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. The nebula background is painted once to an offscreen canvas, so a
// frame allocates nothing but the transient glow gradients.

import { EMBER, FIELD, FONT, PALETTE } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function padScore(score) {
  return String(Math.max(0, score)).padStart(6, '0');
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, cssWidth: 0, cssHeight: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const comboLabel = cachedLabel('COMBO x');

  // The nebula and stars, painted once from a fixed seed so every run looks the same.
  const background = document.createElement('canvas');
  background.width = FIELD.width;
  background.height = FIELD.height;
  (function paintBackground() {
    const b = background.getContext('2d');
    const grad = b.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, '#0a0f26');
    grad.addColorStop(0.55, PALETTE.backdrop);
    grad.addColorStop(1, '#0d0620');
    b.fillStyle = grad;
    b.fillRect(0, 0, FIELD.width, FIELD.height);
    const rng = createRandom(1337);
    const blobs = [
      { x: 220, y: 150, r: 340, c: 'rgba(38, 60, 140, 0.55)' },
      { x: 1080, y: 560, r: 380, c: 'rgba(88, 26, 110, 0.5)' },
      { x: 980, y: 110, r: 240, c: 'rgba(16, 90, 110, 0.4)' },
    ];
    for (const blob of blobs) {
      const g = b.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r);
      g.addColorStop(0, blob.c);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      b.fillStyle = g;
      b.fillRect(blob.x - blob.r, blob.y - blob.r, blob.r * 2, blob.r * 2);
    }
    for (let i = 0; i < 170; i += 1) {
      const x = rng() * FIELD.width;
      const y = rng() * FIELD.height;
      const r = 0.6 + rng() * 1.5;
      b.fillStyle = rng() < 0.12 ? '#ffd94f' : PALETTE.star;
      b.globalAlpha = 0.25 + rng() * 0.65;
      b.beginPath();
      b.arc(x, y, r, 0, TAU);
      b.fill();
    }
    b.globalAlpha = 1;
  })();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.cssWidth = window.innerWidth;
    view.cssHeight = window.innerHeight;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size, bold) {
    const key = `${size}:${bold ? 1 : 0}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '800' : '500'} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'middle';
    context.fillText(value, x, y);
  }

  /** Convert a point in canvas CSS pixels (mouse) to playfield coordinates. */
  function toField(px, py) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (px * ratio - view.x) / view.scale,
      y: (py * ratio - view.y) / view.scale,
    };
  }

  function drawShip(x, y, angle, size, color, core) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(size, 0);
    context.lineTo(-size * 0.8, size * 0.75);
    context.lineTo(-size * 0.35, 0);
    context.lineTo(-size * 0.8, -size * 0.75);
    context.closePath();
    context.fill();
    context.fillStyle = core;
    context.beginPath();
    context.arc(size * 0.15, 0, size * 0.28, 0, TAU);
    context.fill();
    context.restore();
  }

  function drawEnemy(e, elapsed) {
    const ctx = context;
    ctx.save();
    ctx.translate(e.x, e.y);
    const flash = e.hitFlash > 0;
    if (e.kind === 'drifter') {
      ctx.rotate(elapsed * 1.4 + e.phase);
      ctx.fillStyle = flash ? '#ffffff' : '#ff4fd8';
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU;
        const r = i % 2 === 0 ? e.radius + 5 : e.radius - 4;
        ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3d0a33';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.32, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'weaver') {
      ctx.rotate(Math.atan2(e.vy, e.vx));
      ctx.fillStyle = flash ? '#ffffff' : '#ffb14f';
      ctx.beginPath();
      ctx.moveTo(e.radius + 6, 0);
      ctx.lineTo(-e.radius, e.radius * 0.8);
      ctx.lineTo(-e.radius * 0.4, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.8);
      ctx.closePath();
      ctx.fill();
    } else if (e.kind === 'splitter') {
      ctx.rotate(elapsed * 0.8 + e.phase);
      ctx.fillStyle = flash ? '#ffffff' : '#59d8ff';
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TAU;
        ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * e.radius, Math.sin(a) * e.radius);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0a2a3d';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#b8ecff';
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.16, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'mite') {
      ctx.rotate(Math.atan2(e.vy, e.vx) + Math.PI / 2);
      ctx.fillStyle = flash ? '#ffffff' : '#8fe3ff';
      ctx.beginPath();
      ctx.moveTo(0, -e.radius - 3);
      ctx.lineTo(e.radius, e.radius);
      ctx.lineTo(-e.radius, e.radius);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.rotate(elapsed * 0.5 + e.phase);
      ctx.fillStyle = flash ? '#ffffff' : '#ff4f5e';
      ctx.fillRect(-e.radius, -e.radius, e.radius * 2, e.radius * 2);
      ctx.fillStyle = '#3d0a12';
      ctx.fillRect(-e.radius * 0.55, -e.radius * 0.55, e.radius * 1.1, e.radius * 1.1);
      ctx.fillStyle = '#ffb3ba';
      ctx.fillRect(-e.radius * 0.22, -e.radius * 0.22, e.radius * 0.44, e.radius * 0.44);
    }
    ctx.restore();
    if (e.maxHp > 1 && e.hp < e.maxHp) {
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(e.x - 16, e.y - e.radius - 12, 32, 4);
      ctx.fillStyle = '#ff5b6a';
      ctx.fillRect(e.x - 16, e.y - e.radius - 12, 32 * (e.hp / e.maxHp), 4);
    }
  }

  function drawHud(state) {
    // Score, centred at the top.
    text(scoreLabel(state.score), FIELD.width / 2, 34, 30, PALETTE.gold, 'center', true);
    // Lives, top-left as little ships.
    for (let i = 0; i < state.lives; i += 1) {
      drawShip(34 + i * 30, 34, -Math.PI / 2, 11, PALETTE.player, PALETTE.playerCore);
    }
    // Wave and combo, top-right.
    text(waveLabel(state.wave), FIELD.width - 30, 30, 24, PALETTE.text, 'right', true);
    if (state.combo > 1) {
      text(comboLabel(state.combo), FIELD.width - 30, 60, 20, PALETTE.ember, 'right', true);
      context.fillStyle = 'rgba(255,217,79,0.25)';
      context.fillRect(FIELD.width - 130, 74, 100, 5);
      context.fillStyle = PALETTE.ember;
      context.fillRect(FIELD.width - 130, 74, 100 * Math.max(0, state.comboTimer / 4), 5);
    }
    // Active power-up, under the score.
    const p = state.player;
    let powerText = '';
    let powerLeft = 0;
    if (p.spreadTimer > 0) {
      powerText = 'TRIPLE SHOT';
      powerLeft = p.spreadTimer / 10;
    } else if (p.rapidTimer > 0) {
      powerText = 'RAPID FIRE';
      powerLeft = p.rapidTimer / 8;
    } else if (p.shield) {
      powerText = 'AETHER SHIELD';
      powerLeft = 1;
    }
    if (powerText !== '') {
      text(powerText, FIELD.width / 2, 66, 16, PALETTE.powerup, 'center', true);
      context.fillStyle = 'rgba(125,255,106,0.3)';
      context.fillRect(FIELD.width / 2 - 60, 78, 120, 4);
      context.fillStyle = PALETTE.powerup;
      context.fillRect(FIELD.width / 2 - 60, 78, 120 * Math.max(0, Math.min(1, powerLeft)), 4);
    }
    // Wave banner.
    if (state.bannerTimer > 0 && state.banner !== '') {
      const alpha = Math.min(1, state.bannerTimer);
      context.globalAlpha = alpha;
      text(state.banner, FIELD.width / 2, FIELD.height / 2 - 120, 40, PALETTE.text, 'center', true);
      context.globalAlpha = 1;
    }
    // Bottom hint, small and out of the way.
    text('WASD MOVE  ·  MOUSE AIM  ·  HOLD CLICK TO FIRE  ·  P PAUSE  ·  M MUTE', FIELD.width / 2, FIELD.height - 18, 13, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const lineH = 34;
    const height = 96 + lines.length * lineH + 74;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(4, 7, 18, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent;
    context.lineWidth = 3;
    context.strokeRect(x + 1.5, y + 1.5, width - 3, height - 3);
    text(title, FIELD.width / 2, y + 52, 46, accent, 'center', true);
    lines.forEach((line, i) => {
      text(line.text, FIELD.width / 2, y + 108 + i * lineH, line.size || 22, line.color || PALETTE.text, 'center', Boolean(line.bold));
    });
    text(prompt, FIELD.width / 2, y + height - 38, 19, PALETTE.muted, 'center');
  }

  function draw(state, screen, best) {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) resize();
    const ctx = context;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.sin(state.elapsed * 91) * state.shake) / view.scale : 0;
    const shakeY = state.shake > 0 ? (Math.cos(state.elapsed * 113) * state.shake) / view.scale : 0;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    ctx.drawImage(background, 0, 0);
    // A few twinkling stars over the painted sky.
    for (let i = 0; i < 24; i += 1) {
      const sx = ((i * 397) % FIELD.width) + 20;
      const sy = ((i * 211) % FIELD.height) + 20;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(state.elapsed * 2.4 + i * 1.7);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // The world itself draws on every screen: on the title it is the attract mode,
    // shards drifting behind the panel; on game over it is the frozen final moment.
    {
      // Embers: pulsing gold diamonds.
      for (const m of state.embers) {
        const pulse = 0.75 + 0.25 * Math.sin(m.phase);
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(Math.PI / 4);
        ctx.globalAlpha = 0.55 + 0.35 * pulse;
        ctx.fillStyle = PALETTE.ember;
        const s = EMBER.radius * pulse;
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.fillStyle = '#fff7d6';
        ctx.fillRect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      // Power-ups: green hexagons with a letter.
      for (const u of state.powerups) {
        ctx.save();
        ctx.translate(u.x, u.y);
        ctx.fillStyle = PALETTE.powerup;
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * TAU + Math.PI / 6;
          ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * 16, Math.sin(a) * 16);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#0a2a08';
        ctx.font = font(16, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(u.kind === 'spread' ? '3' : u.kind === 'rapid' ? 'R' : 'S', 0, 1);
        ctx.restore();
      }
      // Enemies.
      for (const e of state.enemies) drawEnemy(e, state.elapsed);
      // Bullets: bright streaks.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of state.bullets) {
        const len = Math.hypot(b.vx, b.vy) || 1;
        const nx = b.vx / len;
        const ny = b.vy / len;
        ctx.strokeStyle = PALETTE.bullet;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(b.x - nx * 12, b.y - ny * 12);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
      // The player ship, blinking while invulnerable.
      const p = state.player;
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
        const blink = p.invulnerable > 0 && Math.floor(state.elapsed * 12) % 2 === 0;
        if (!blink) {
          const flame = 10 + Math.sin(state.elapsed * 40) * 4 + Math.hypot(p.vx, p.vy) * 0.03;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = '#ff9a3d';
          ctx.beginPath();
          ctx.moveTo(-12, 5);
          ctx.lineTo(-12 - flame, 0);
          ctx.lineTo(-12, -5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          if (p.shield) {
            ctx.strokeStyle = 'rgba(125,255,106,0.85)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 24 + Math.sin(state.elapsed * 5) * 2, 0, TAU);
            ctx.stroke();
          }
          drawShip(p.x, p.y, p.angle, 15, PALETTE.player, PALETTE.playerCore);
        }
      }
      // Particles, additively.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const pt of state.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      // Floating score popups.
      for (const pop of state.popups) {
        ctx.globalAlpha = Math.min(1, pop.life);
        text(pop.text, pop.x, pop.y, 17, pop.color, 'center', true);
      }
      ctx.globalAlpha = 1;
    }
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state);
      // Hit flash: a red edge that fades.
      if (state.flash > 0) {
        const g = ctx.createRadialGradient(
          FIELD.width / 2,
          FIELD.height / 2,
          FIELD.height * 0.3,
          FIELD.width / 2,
          FIELD.height / 2,
          FIELD.height * 0.75,
        );
        g.addColorStop(0, 'rgba(255,40,60,0)');
        g.addColorStop(1, `rgba(255,40,60,${(state.flash * 0.55).toFixed(3)})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      }
    }

    if (screen === SCREEN_TITLE) {
      drawPanel('AETHERFALL', [
        { text: 'The last light-ship in a collapsing starfield.', size: 22, color: PALETTE.text },
        { text: 'Blast the void shards. Harvest their embers.', size: 22, color: PALETTE.text },
        { text: 'Graze a shard without touching it and the risk pays.', size: 20, color: PALETTE.muted },
        { text: 'WASD move  ·  MOUSE aim  ·  HOLD CLICK to fire', size: 20, color: PALETTE.player, bold: true },
        { text: `BEST  ${padScore(best)}`, size: 20, color: PALETTE.gold, bold: true },
      ], 'CLICK OR PRESS SPACE TO LAUNCH', PALETTE.player);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', [
        { text: `SCORE  ${padScore(state.score)}`, size: 24, color: PALETTE.gold, bold: true },
        { text: `WAVE  ${state.wave}`, size: 22, color: PALETTE.text },
      ], 'PRESS P OR CLICK TO RESUME', PALETTE.muted);
    } else if (screen === SCREEN_OVER) {
      const lines = [
        { text: `FINAL SCORE  ${padScore(state.score)}`, size: 30, color: PALETTE.gold, bold: true },
        { text: `WAVE REACHED  ${state.wave}`, size: 22, color: PALETTE.text },
        { text: `SHARDS DESTROYED  ${state.kills}`, size: 22, color: PALETTE.text },
        { text: `BEST  ${padScore(best)}`, size: 22, color: PALETTE.muted },
      ];
      if (state.deathReason !== '') {
        lines.splice(1, 0, { text: `Taken down by a ${state.deathReason}`, size: 20, color: PALETTE.danger });
      }
      drawPanel('SIGNAL LOST', lines, 'PRESS R OR CLICK TO FLY AGAIN', PALETTE.danger);
    }
  }

  return { draw, resize, toField, view };
}
