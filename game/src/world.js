// The game's rules and state, with no drawing and no browser in it: the ship, its
// bullets, the void enemies, embers, power-ups, particles, waves, score, lives and
// the combo. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react (sound, announcements) without the world knowing about
// screens or sound. Nothing here reads the clock or Math.random: every roll comes
// from the seeded generator the world was given.

import { BULLET, EMBER, ENEMY, FIELD, LIVES, PLAYER, POWERUP, STEP, wavePlan } from './config.js';

export const KIND_DRIFTER = 'drifter';
export const KIND_WEAVER = 'weaver';
export const KIND_SPLITTER = 'splitter';
export const KIND_MITE = 'mite';
export const KIND_BULWARK = 'bulwark';

export const EVENT_SHOOT = 1;
export const EVENT_KILL = 2;
export const EVENT_PICKUP = 4;
export const EVENT_NEARMISS = 8;
export const EVENT_POWERUP = 16;
export const EVENT_HIT = 32;
export const EVENT_WAVE = 64;
export const EVENT_OVER = 128;

const TAU = Math.PI * 2;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function createWorld(random) {
  const state = {
    player: {
      x: FIELD.width / 2,
      y: FIELD.height / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      invulnerable: 0,
      fireTimer: 0,
      spreadTimer: 0,
      rapidTimer: 0,
      shield: false,
    },
    bullets: [],
    enemies: [],
    embers: [],
    particles: [],
    popups: [],
    powerups: [],
    score: 0,
    lives: LIVES,
    wave: 1,
    waveState: 'spawning',
    spawnQueue: [],
    spawnTimer: 0,
    breakTimer: 0,
    combo: 0,
    comboTimer: 0,
    shake: 0,
    flash: 0,
    banner: '',
    bannerTimer: 0,
    deathReason: '',
    elapsed: 0,
    kills: 0,
    nearMisses: 0,
    shotsFired: 0,
  };

  function reset() {
    const p = state.player;
    p.x = FIELD.width / 2;
    p.y = FIELD.height / 2;
    p.vx = 0;
    p.vy = 0;
    p.angle = -Math.PI / 2;
    p.invulnerable = 0;
    p.fireTimer = 0;
    p.spreadTimer = 0;
    p.rapidTimer = 0;
    p.shield = false;
    state.bullets.length = 0;
    state.enemies.length = 0;
    state.embers.length = 0;
    state.particles.length = 0;
    state.popups.length = 0;
    state.powerups.length = 0;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.waveState = 'spawning';
    state.spawnQueue = [];
    state.spawnTimer = 0.8;
    state.breakTimer = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.shake = 0;
    state.flash = 0;
    state.banner = 'WAVE 1';
    state.bannerTimer = 2;
    state.deathReason = '';
    state.elapsed = 0;
    state.kills = 0;
    state.nearMisses = 0;
    state.shotsFired = 0;
    startWave(1);
  }

  /** Fill the spawn queue for a wave from its plan: kinds shuffled, bulwarks last. */
  function startWave(wave) {
    const plan = wavePlan(wave);
    const queue = [];
    for (let i = 0; i < plan.budget; i += 1) {
      const kind = plan.kinds[Math.floor(random() * plan.kinds.length)];
      queue.push(kind);
    }
    queue.sort((a, b) => (a === KIND_BULWARK ? 1 : 0) - (b === KIND_BULWARK ? 1 : 0));
    state.spawnQueue = queue;
    state.spawnTimer = 0.5;
    state.waveState = 'spawning';
  }

  function spawnEnemy(kind) {
    const def = ENEMY[kind];
    const plan = wavePlan(state.wave);
    const margin = 40;
    const side = Math.floor(random() * 4);
    let x;
    let y;
    if (side === 0) {
      x = random() * FIELD.width;
      y = -margin;
    } else if (side === 1) {
      x = FIELD.width + margin;
      y = random() * FIELD.height;
    } else if (side === 2) {
      x = random() * FIELD.width;
      y = FIELD.height + margin;
    } else {
      x = -margin;
      y = random() * FIELD.height;
    }
    const p = state.player;
    if (dist2(x, y, p.x, p.y) < 260 * 260) {
      x = FIELD.width - x;
      y = FIELD.height - y;
    }
    const angle = Math.atan2(p.y - y, p.x - x);
    state.enemies.push({
      kind,
      x,
      y,
      vx: Math.cos(angle) * def.speed * plan.speed,
      vy: Math.sin(angle) * def.speed * plan.speed,
      hp: def.hp,
      maxHp: def.hp,
      radius: def.radius,
      speed: def.speed * plan.speed,
      phase: random() * TAU,
      hitFlash: 0,
      nearMissed: false,
    });
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= 240) return;
      const angle = random() * TAU;
      const v = speed * (0.3 + random() * 0.7);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: 0.4 + random() * 0.4,
        maxLife: 0.8,
        size: 2 + random() * 3,
        color,
      });
    }
  }

  function popup(x, y, text, color) {
    state.popups.push({ x, y, text, color, life: 1.1 });
  }

  function dropEmbers(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * TAU;
      state.embers.push({
        x,
        y,
        vx: Math.cos(angle) * 60,
        vy: Math.sin(angle) * 60,
        life: EMBER.life,
        phase: random() * TAU,
      });
    }
  }

  function dropPowerup(x, y) {
    const kinds = ['spread', 'rapid', 'shield'];
    const kind = kinds[Math.floor(random() * kinds.length)];
    state.powerups.push({ kind, x, y, vx: 0, vy: 24, life: 9 });
  }

  function killEnemy(enemy, index) {
    const def = ENEMY[enemy.kind];
    state.enemies.splice(index, 1);
    state.kills += 1;
    state.score += def.points;
    burst(enemy.x, enemy.y, defColor(enemy.kind), enemy.kind === KIND_BULWARK ? 26 : 14, 260);
    popup(enemy.x, enemy.y - 18, `+${def.points}`, '#ffffff');
    dropEmbers(enemy.x, enemy.y, enemy.kind === KIND_BULWARK ? 3 : enemy.kind === KIND_SPLITTER ? 2 : 1);
    if (enemy.kind === KIND_SPLITTER) {
      for (let i = 0; i < 2; i += 1) {
        const angle = random() * TAU;
        state.enemies.push({
          kind: KIND_MITE,
          x: enemy.x + Math.cos(angle) * 14,
          y: enemy.y + Math.sin(angle) * 14,
          vx: Math.cos(angle) * ENEMY.mite.speed,
          vy: Math.sin(angle) * ENEMY.mite.speed,
          hp: 1,
          maxHp: 1,
          radius: ENEMY.mite.radius,
          speed: ENEMY.mite.speed,
          phase: random() * TAU,
          hitFlash: 0,
          nearMissed: false,
        });
      }
    }
    if (random() < 0.08) dropPowerup(enemy.x, enemy.y);
  }

  function defColor(kind) {
    if (kind === KIND_DRIFTER) return '#ff4fd8';
    if (kind === KIND_WEAVER) return '#ffb14f';
    if (kind === KIND_SPLITTER) return '#59d8ff';
    if (kind === KIND_MITE) return '#8fe3ff';
    return '#ff4f5e';
  }

  function hurtPlayer(kind) {
    const p = state.player;
    state.combo = 0;
    state.comboTimer = 0;
    state.shake = 14;
    state.flash = 0.55;
    state.deathReason = ENEMY[kind].name;
    burst(p.x, p.y, '#ff5b6a', 22, 320);
    if (p.shield) {
      p.shield = false;
      popup(p.x, p.y - 26, 'SHIELD DOWN', '#7dff6a');
      return 0;
    }
    state.lives -= 1;
    p.invulnerable = PLAYER.invulnerable;
    p.vx = -p.vx * 0.6;
    p.vy = -p.vy * 0.6;
    if (state.lives <= 0) return EVENT_OVER;
    return EVENT_HIT;
  }

  function stepPlayer(dt, input) {
    const p = state.player;
    p.vx += input.move.x * PLAYER.accel * dt;
    p.vy += input.move.y * PLAYER.accel * dt;
    const drag = Math.max(0, 1 - PLAYER.drag * dt);
    p.vx *= drag;
    p.vy *= drag;
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > PLAYER.maxSpeed) {
      p.vx = (p.vx / speed) * PLAYER.maxSpeed;
      p.vy = (p.vy / speed) * PLAYER.maxSpeed;
    }
    p.x = Math.min(FIELD.width - PLAYER.radius, Math.max(PLAYER.radius, p.x + p.vx * dt));
    p.y = Math.min(FIELD.height - PLAYER.radius, Math.max(PLAYER.radius, p.y + p.vy * dt));
    p.angle = input.aimAngle;
    if (p.invulnerable > 0) p.invulnerable -= dt;
    if (p.spreadTimer > 0) p.spreadTimer -= dt;
    if (p.rapidTimer > 0) p.rapidTimer -= dt;
    p.fireTimer -= dt;
    if (input.firing && p.fireTimer <= 0) {
      const interval = PLAYER.fireInterval * (p.rapidTimer > 0 ? 0.5 : 1);
      p.fireTimer = interval;
      const angles = p.spreadTimer > 0 ? [-0.22, 0, 0.22] : [0];
      for (const off of angles) {
        const a = p.angle + off;
        state.bullets.push({
          x: p.x + Math.cos(a) * (PLAYER.radius + 6),
          y: p.y + Math.sin(a) * (PLAYER.radius + 6),
          vx: Math.cos(a) * PLAYER.bulletSpeed + p.vx * 0.4,
          vy: Math.sin(a) * PLAYER.bulletSpeed + p.vy * 0.4,
          life: BULLET.life,
        });
      }
      state.shotsFired += 1;
      return EVENT_SHOOT;
    }
    return 0;
  }

  function stepEnemies(dt) {
    const p = state.player;
    for (const e of state.enemies) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      let steer = 1;
      if (e.kind === KIND_WEAVER) {
        e.phase += dt * 5;
        const px = -dy / d;
        const py = dx / d;
        const wobble = Math.sin(e.phase) * 0.8;
        e.vx += ((dx / d) * e.speed + px * wobble * e.speed - e.vx) * dt * 2.4;
        e.vy += ((dy / d) * e.speed + py * wobble * e.speed - e.vy) * dt * 2.4;
      } else {
        e.vx += ((dx / d) * e.speed - e.vx) * dt * 1.8;
        e.vy += ((dy / d) * e.speed - e.vy) * dt * 1.8;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      const near = d < PLAYER.radius + e.radius + 22;
      if (near && !e.nearMissed) {
        e.nearMissed = true;
      } else if (d > PLAYER.radius + e.radius + 70) {
        e.nearMissed = false;
      }
    }
    // Light separation so enemies do not stack on one point.
    const list = state.enemies;
    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i];
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        const min = a.radius + b.radius;
        if (d2 > 0.01 && d2 < min * min) {
          const d = Math.sqrt(d2);
          const push = ((min - d) / d) * 0.5;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }
  }

  function stepBullets(dt) {
    let events = 0;
    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const b = state.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        state.bullets.splice(i, 1);
        continue;
      }
      for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
        const e = state.enemies[j];
        const rr = e.radius + BULLET.radius;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          state.bullets.splice(i, 1);
          e.hp -= BULLET.damage;
          e.hitFlash = 0.09;
          burst(b.x, b.y, '#b8fff4', 3, 120);
          if (e.hp <= 0) {
            killEnemy(e, j);
            events |= EVENT_KILL;
          }
          break;
        }
      }
    }
    return events;
  }

  function stepPickups(dt) {
    const p = state.player;
    let events = 0;
    for (let i = state.embers.length - 1; i >= 0; i -= 1) {
      const m = state.embers[i];
      m.life -= dt;
      m.phase += dt * 3;
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const d = Math.hypot(dx, dy);
      if (d < EMBER.magnet && d > 1) {
        const pull = 420 * (1 - d / EMBER.magnet) + 120;
        m.vx += (dx / d) * pull * dt;
        m.vy += (dy / d) * pull * dt;
      }
      m.vx *= Math.max(0, 1 - 2 * dt);
      m.vy *= Math.max(0, 1 - 2 * dt);
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.life <= 0) {
        state.embers.splice(i, 1);
        continue;
      }
      if (d < PLAYER.radius + EMBER.radius + 6) {
        state.embers.splice(i, 1);
        const gained = EMBER.value * Math.max(1, state.combo);
        state.score += gained;
        state.combo = Math.min(EMBER.comboMax, state.combo + 1);
        state.comboTimer = 4;
        popup(m.x, m.y - 12, `+${gained}`, '#ffd94f');
        burst(m.x, m.y, '#ffd94f', 5, 140);
        events |= EVENT_PICKUP;
      }
    }
    for (let i = state.powerups.length - 1; i >= 0; i -= 1) {
      const u = state.powerups[i];
      u.life -= dt;
      u.y += u.vy * dt;
      if (u.life <= 0 || u.y > FIELD.height + 20) {
        state.powerups.splice(i, 1);
        continue;
      }
      const d = Math.hypot(p.x - u.x, p.y - u.y);
      if (d < PLAYER.radius + 16) {
        state.powerups.splice(i, 1);
        if (u.kind === 'spread') p.spreadTimer = POWERUP.spread.seconds;
        else if (u.kind === 'rapid') p.rapidTimer = POWERUP.rapid.seconds;
        else p.shield = true;
        popup(p.x, p.y - 26, POWERUP[u.kind].label, '#7dff6a');
        events |= EVENT_POWERUP;
      }
    }
    return events;
  }

  function stepCollisions() {
    const p = state.player;
    let events = 0;
    if (p.invulnerable > 0) return 0;
    for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
      const e = state.enemies[i];
      const rr = PLAYER.radius + e.radius - 3;
      if (dist2(p.x, p.y, e.x, e.y) < rr * rr) {
        state.enemies.splice(i, 1);
        burst(e.x, e.y, defColor(e.kind), 16, 280);
        const result = hurtPlayer(e.kind);
        if (result === EVENT_OVER) {
          events |= EVENT_OVER;
          return events;
        }
        events |= EVENT_HIT;
        return events;
      }
    }
    return events;
  }

  function stepNearMiss() {
    const p = state.player;
    let events = 0;
    for (const e of state.enemies) {
      if (e.nearMissed && !e.counted) {
        const d = Math.hypot(p.x - e.x, p.y - e.y);
        if (d < PLAYER.radius + e.radius + 22 && d > PLAYER.radius + e.radius - 3) {
          e.counted = true;
          const gained = 10 * Math.max(1, state.combo);
          state.score += gained;
          state.nearMisses += 1;
          popup(p.x, p.y - 30, `CLOSE +${gained}`, '#ffb14f');
          events |= EVENT_NEARMISS;
        }
      } else if (!e.nearMissed) {
        e.counted = false;
      }
    }
    return events;
  }

  function stepWaves(dt) {
    if (state.waveState === 'spawning') {
      if (state.spawnQueue.length > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          state.spawnTimer = wavePlan(state.wave).interval;
          spawnEnemy(state.spawnQueue.shift());
        }
      } else if (state.enemies.length === 0) {
        const bonus = 100 * state.wave;
        state.score += bonus;
        state.wave += 1;
        state.waveState = 'break';
        state.breakTimer = 2.5;
        state.banner = `WAVE ${state.wave - 1} CLEARED  +${bonus}`;
        state.bannerTimer = 2.5;
        return EVENT_WAVE;
      }
    } else if (state.waveState === 'break') {
      state.breakTimer -= dt;
      if (state.breakTimer <= 0) {
        state.banner = `WAVE ${state.wave}`;
        state.bannerTimer = 2;
        startWave(state.wave);
      }
    }
    return 0;
  }

  function stepParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.max(0, 1 - 2.4 * dt);
      pt.vy *= Math.max(0, 1 - 2.4 * dt);
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const pop = state.popups[i];
      pop.life -= dt;
      pop.y -= 34 * dt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }
  }

  function stepAttract(dt) {
    state.elapsed += dt;
    if (state.spawnTimer > 0) {
      state.spawnTimer -= dt;
    } else {
      state.spawnTimer = 0.9;
      const kinds = [KIND_DRIFTER, KIND_WEAVER, KIND_SPLITTER];
      spawnEnemy(kinds[Math.floor(random() * kinds.length)]);
      if (state.enemies.length > 14) state.enemies.shift();
    }
    for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
      const e = state.enemies[i];
      e.x += e.vx * dt * 0.4;
      e.y += e.vy * dt * 0.4;
      if (e.x < -60 || e.x > FIELD.width + 60 || e.y < -60 || e.y > FIELD.height + 60) state.enemies.splice(i, 1);
    }
    stepParticles(dt);
  }

  function step(dt, input, attract) {
    if (attract) {
      stepAttract(dt);
      return 0;
    }
    state.elapsed += dt;
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.6);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }
    let events = 0;
    events |= stepPlayer(dt, input);
    stepEnemies(dt);
    events |= stepBullets(dt);
    events |= stepPickups(dt);
    events |= stepNearMiss();
    events |= stepCollisions();
    if (events & EVENT_OVER) return events;
    events |= stepWaves(dt);
    stepParticles(dt);
    return events;
  }

  return { state, reset, step };
}
