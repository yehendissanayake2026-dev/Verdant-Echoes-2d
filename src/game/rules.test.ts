import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { DungeonMapData } from './types';
import {
  buildCollisionGrid,
  computeEnemyDecision,
  computeJoystickVector,
  computeMeleeHit,
  computeScore,
  computeVictoryStars,
  decodeGid,
  evaluateTrapPhase,
  findReachableTiles,
  resolveCircleGridCollision,
} from './rules';

test('decodeGid strips horizontal/vertical flip bits cleanly', () => {
  const raw = (0x80000000 | 5700) >>> 0;
  const decoded = decodeGid(raw);
  assert.equal(decoded.gid, 5700);
  assert.equal(decoded.flipH, true);
  assert.equal(decoded.flipV, false);
});

test('resolveCircleGridCollision slides along wall without clipping', () => {
  const blocked = (tx: number, ty: number) => tx >= 5;
  const res = resolveCircleGridCollision(4.85, 3.5, 0.35, blocked);
  assert.equal(res.collided, true);
  assert.ok(res.x <= 4.651);
  assert.equal(res.y, 3.5);
});

test('computeMeleeHit detects targets inside forward arc and misses behind', () => {
  assert.equal(computeMeleeHit(5, 5, 0, 6.1, 5.1, 0.3, 1.35, Math.PI * 0.42), true);
  assert.equal(computeMeleeHit(5, 5, 0, 3.8, 5.0, 0.3, 1.35, Math.PI * 0.42), false);
  assert.equal(computeMeleeHit(5, 5, 0, 8.0, 5.0, 0.3, 1.35, Math.PI * 0.42), false);
});

test('evaluateTrapPhase cycles through idle -> telegraph -> active', () => {
  assert.equal(evaluateTrapPhase(0.2, 0, 4), 'idle');
  assert.equal(evaluateTrapPhase(2.6, 0, 4), 'telegraph');
  assert.equal(evaluateTrapPhase(3.6, 0, 4), 'active');
});

test('enemy archetypes implement distinct movement policies and honor attack token cap', () => {
  const slime = computeEnemyDecision(
    {
      archetype: 'slime',
      x: 0,
      y: 0,
      speed: 2,
      state: 'chase',
      stateTimer: 0,
      cooldownTimer: 0,
      hopTimer: 0.2,
      hasToken: false,
    },
    3,
    0,
    0
  );
  assert.ok(slime.vx > 0, 'slime chases toward player');

  const wispClose = computeEnemyDecision(
    {
      archetype: 'wisp',
      x: 0,
      y: 0,
      speed: 2,
      state: 'chase',
      stateTimer: 0,
      cooldownTimer: 1,
      hopTimer: 0,
      hasToken: false,
    },
    2,
    0,
    0
  );
  assert.ok(wispClose.vx < 0, 'wisp retreats when player gets too close');

  const stalkerBlocked = computeEnemyDecision(
    {
      archetype: 'stalker',
      x: 0,
      y: 0,
      speed: 2,
      state: 'chase',
      stateTimer: 0,
      cooldownTimer: 0,
      hopTimer: 0,
      hasToken: false,
    },
    3,
    0,
    3
  );
  assert.equal(stalkerBlocked.startWindup, false, 'respects MAX_ATTACK_TOKENS=3');
});

test('scoring and star rating reward relic, chests, and low damage', () => {
  const score = computeScore({
    gold: 120,
    enemiesDefeated: 4,
    chestsOpened: 3,
    leversPulled: 2,
    hasRelic: true,
    damageTaken: 10,
  });
  assert.equal(score, 1200 + 480 + 540 + 200 + 500 - 20);
  assert.equal(computeVictoryStars({ elapsedSec: 65, damageTaken: 20, chestsOpened: 4, totalChests: 4 }), 3);
  assert.equal(computeVictoryStars({ elapsedSec: 90, damageTaken: 30, chestsOpened: 2, totalChests: 4 }), 2);
  assert.equal(computeVictoryStars({ elapsedSec: 200, damageTaken: 90, chestsOpened: 1, totalChests: 4 }), 1);
});

test('Dungeon1.json builds a connected walkable dungeon covering spawn, west chamber, and NE vault', () => {
  const jsonPath = path.resolve(process.cwd(), 'public/assets/dungeon/dungeon1.json');
  const map = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as DungeonMapData;
  const grid = buildCollisionGrid(map);
  const reachable = findReachableTiles(grid.walkable, grid.width, grid.height, 25, 6);

  assert.ok(reachable.size >= 200, `Expected >=200 reachable tiles, got ${reachable.size}`);
  // Spawn chamber (open)
  assert.ok(reachable.has('25,6'));
  // Central crossroads
  assert.ok(reachable.has('15,7'));
  // West chamber connected via archway (9,10)
  assert.ok(reachable.has('4,9'));
  // South passage
  assert.ok(reachable.has('19,15'));
  // North-East vault nook
  assert.ok(reachable.has('34,5'));
});

test('computeJoystickVector applies deadzone and clamps magnitude to 1', () => {
  const dead = computeJoystickVector(3, 2, 44, 0.14);
  assert.equal(dead.x, 0);
  assert.equal(dead.y, 0);

  const clamped = computeJoystickVector(100, 0, 44, 0.14);
  assert.equal(clamped.x, 1);
  assert.equal(clamped.y, 0);
  assert.equal(clamped.knobX, 44);
  assert.equal(clamped.knobY, 0);

  const diag = computeJoystickVector(44, 44, 44, 0.14);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.y) - 1) < 0.001);
  assert.ok(Math.abs(Math.hypot(diag.knobX, diag.knobY) - 44) < 0.001);
});
