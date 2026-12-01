// The screenshot scenes behind ?shot=title|play|action|over. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (chase the nearest ember, flee anything too close, aim at the nearest
// shard and fire when it is in range), so the frame is what a real game looks like
// and the same seed always gives the same frame. The end scene's pilot never fires
// and reacts slowly, so it is caught out as a hurried player is.

import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 5;
const PLAY_SECONDS = 26;
const ACTION_SECONDS = 42;
const END_LIMIT_SECONDS = 600;
const IDLE = { move: { x: 0, y: 0 }, aimAngle: -Math.PI / 2, firing: false };

function nearest(list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    const dx = item.x - x;
    const dy = item.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best === null ? null : { item: best, dist: Math.sqrt(bestD) };
}

/** The autopilot's input for one step: where to fly, where to aim, whether to fire. */
function autopilot(state, fire, sluggish, stepIndex) {
  const p = state.player;
  const enemy = nearest(state.enemies, p.x, p.y);
  const ember = nearest(state.embers, p.x, p.y);
  // Chase a close ember; otherwise hold a slow orbit around the centre, so the
  // shards converge on the ship and the frame stays busy instead of empty.
  const orbitAngle = state.elapsed * 0.25;
  let tx = FIELD.width / 2 + Math.cos(orbitAngle) * 190;
  let ty = FIELD.height / 2 + Math.sin(orbitAngle) * 190;
  if (ember !== null && ember.dist < 380) {
    tx = ember.item.x;
    ty = ember.item.y;
  }
  if (sluggish && stepIndex % 45 !== 0) {
    // A slow pilot keeps its last heading: it reacts, but late.
    tx = p.x + Math.cos(p.angle) * 40;
    ty = p.y + Math.sin(p.angle) * 40;
  }
  if (enemy !== null && enemy.dist < 110) {
    tx = p.x - (enemy.item.x - p.x);
    ty = p.y - (enemy.item.y - p.y);
  }
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const move = d < 12 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d };
  let aimAngle = p.angle;
  if (enemy !== null) {
    const e = enemy.item;
    const flight = enemy.dist / PLAYER.bulletSpeed;
    aimAngle = Math.atan2(e.y + e.vy * flight - p.y, e.x + e.vx * flight - p.x);
  }
  return { move, aimAngle, firing: fire && enemy !== null && enemy.dist < 560 };
}

/** The autopilot, exported for the headless rules simulation in arcade-work/sim.mjs. */
export function autopilotForTest(state, fire, sluggish, stepIndex) {
  return autopilot(state, fire, sluggish, stepIndex);
}

/**
 * Set `world` to the named scene (title, play, action or over; any other name is
 * title) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world, seconds) {
  world.reset();
  if (name !== 'play' && name !== 'action' && name !== 'over') {
    for (let index = 0; index < TITLE_SECONDS / STEP; index += 1) world.step(STEP, IDLE, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const fire = name !== 'over';
  const sluggish = name === 'over';
  const limit = name === 'over' ? END_LIMIT_SECONDS : seconds;
  let stepIndex = 0;
  for (let index = 0; index < limit / STEP; index += 1) {
    stepIndex = index;
    if (world.step(STEP, autopilot(world.state, fire, sluggish, stepIndex), false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
