import type { Direction, DungeonMapData, EnemyArchetype, EnemyDef } from './types';

export const FLIP_H = 0x80000000;
export const FLIP_V = 0x40000000;
export const FLIP_D = 0x20000000;
export const GID_MASK = 0x1fffffff;

export function decodeGid(rawGid: number): {
  gid: number;
  flipH: boolean;
  flipV: boolean;
  flipD: boolean;
} {
  const u = rawGid >>> 0;
  return {
    gid: u & GID_MASK,
    flipH: (u & FLIP_H) !== 0,
    flipV: (u & FLIP_V) !== 0,
    flipD: (u & FLIP_D) !== 0,
  };
}

/**
 * Handcrafted archway openings that join the rooms inside Dungeon1.tmx
 * (where Tiled drew a visual archway/doorway on the Walls layer).
 */
export const DUNGEON1_ARCH_OPENINGS: ReadonlyArray<[number, number]> = [
  // West chamber <-> Central crossroads (arched stone corridor at y=10, x=9)
  [9, 10],
  // Upper-east arched doorway connecting balcony (34,1) -> NE Vault (34,5)
  [34, 2],
  [34, 3],
  [34, 4],
  [35, 2],
  [35, 3],
  [35, 4],
  // Small decorative corner gaps widened for smooth movement
  [21, 13],
  [22, 13],
];

export interface CollisionGrid {
  width: number;
  height: number;
  walkable: boolean[];
  water: boolean[];
}

export function buildCollisionGrid(
  map: DungeonMapData,
  archOpenings: ReadonlyArray<[number, number]> = DUNGEON1_ARCH_OPENINGS
): CollisionGrid {
  const { width, height } = map;
  const size = width * height;
  const floor = new Array<boolean>(size).fill(false);
  const wall = new Array<boolean>(size).fill(false);
  const water = new Array<boolean>(size).fill(false);

  const idx = (x: number, y: number) => y * width + x;

  for (const layer of map.layers) {
    if (
      layer.name === 'Floor' ||
      layer.name === 'Floor_darker_surface' ||
      layer.name === 'Floor2_pool' ||
      layer.name === 'Floor2_darker_surface'
    ) {
      for (const [x, y] of layer.tiles) {
        if (x >= 0 && x < width && y >= 0 && y < height) floor[idx(x, y)] = true;
      }
    } else if (layer.name === 'Walls') {
      for (const [x, y] of layer.tiles) {
        if (x >= 0 && x < width && y >= 0 && y < height) wall[idx(x, y)] = true;
      }
    } else if (layer.name === 'water_floor3') {
      for (const [x, y] of layer.tiles) {
        if (x >= 0 && x < width && y >= 0 && y < height) water[idx(x, y)] = true;
      }
    }
  }

  const walkable = new Array<boolean>(size).fill(false);
  for (let i = 0; i < size; i++) {
    walkable[i] = floor[i] && !wall[i] && !water[i];
  }

  for (const [x, y] of archOpenings) {
    if (x >= 0 && x < width && y >= 0 && y < height) {
      walkable[idx(x, y)] = true;
      water[idx(x, y)] = false;
    }
  }

  // Forbid walking off the extreme outer 0-edge top rows except the open upper gallery (x=29..36)
  for (let x = 0; x < width; x++) {
    if (x < 29 || x > 36) walkable[idx(x, 0)] = false;
  }

  return { width, height, walkable, water };
}

export function findReachableTiles(
  walkable: readonly boolean[],
  width: number,
  height: number,
  startX: number,
  startY: number
): Set<string> {
  const visited = new Set<string>();
  const startIdx = startY * width + startX;
  if (startX < 0 || startY < 0 || startX >= width || startY >= height || !walkable[startIdx]) {
    return visited;
  }
  const queue: Array<[number, number]> = [[startX, startY]];
  visited.add(`${startX},${startY}`);
  while (queue.length > 0) {
    const [cx, cy] = queue.shift()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const key = `${nx},${ny}`;
      if (!visited.has(key) && walkable[ny * width + nx]) {
        visited.add(key);
        queue.push([nx, ny]);
      }
    }
  }
  return visited;
}

/**
 * Slides a circular body (center x,y in tile units) smoothly against blocked grid tiles.
 */
export function resolveCircleGridCollision(
  x: number,
  y: number,
  radius: number,
  isBlocked: (tx: number, ty: number) => boolean
): { x: number; y: number; collided: boolean } {
  let rx = x;
  let ry = y;
  let collided = false;

  const minTx = Math.floor(rx - radius - 1);
  const maxTx = Math.floor(rx + radius + 1);
  const minTy = Math.floor(ry - radius - 1);
  const maxTy = Math.floor(ry + radius + 1);

  for (let pass = 0; pass < 2; pass++) {
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!isBlocked(tx, ty)) continue;
        const closestX = Math.max(tx, Math.min(rx, tx + 1));
        const closestY = Math.max(ty, Math.min(ry, ty + 1));
        const dx = rx - closestX;
        const dy = ry - closestY;
        const distSq = dx * dx + dy * dy;
        if (distSq < radius * radius) {
          collided = true;
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = radius - dist;
            rx += (dx / dist) * overlap;
            ry += (dy / dist) * overlap;
          } else {
            // Center embedded inside tile — push toward nearest edge
            const dLeft = Math.abs(rx - tx);
            const dRight = Math.abs(tx + 1 - rx);
            const dTop = Math.abs(ry - ty);
            const dBottom = Math.abs(ty + 1 - ry);
            const m = Math.min(dLeft, dRight, dTop, dBottom);
            if (m === dLeft) rx = tx - radius;
            else if (m === dRight) rx = tx + 1 + radius;
            else if (m === dTop) ry = ty - radius;
            else ry = ty + 1 + radius;
          }
        }
      }
    }
  }

  return { x: rx, y: ry, collided };
}

export function directionToAngle(dir: Direction): number {
  switch (dir) {
    case 'right':
      return 0;
    case 'down':
      return Math.PI / 2;
    case 'left':
      return Math.PI;
    case 'up':
      return -Math.PI / 2;
  }
}

export function vectorToDirection(dx: number, dy: number, fallback: Direction = 'down'): Direction {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return fallback;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'down' : 'up';
}

export function computeJoystickVector(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.14
): { x: number; y: number; knobX: number; knobY: number } {
  const safeMax = Math.max(1, maxRadius);
  const dist = Math.hypot(dx, dy);
  if (dist < 0.001) return { x: 0, y: 0, knobX: 0, knobY: 0 };
  const clampedDist = Math.min(dist, safeMax);
  const nx = dx / dist;
  const ny = dy / dist;
  const norm = clampedDist / safeMax;
  const knobX = nx * clampedDist;
  const knobY = ny * clampedDist;
  if (norm < deadzone) {
    return { x: 0, y: 0, knobX, knobY };
  }
  const scaled = (norm - deadzone) / (1 - deadzone);
  return {
    x: nx * scaled,
    y: ny * scaled,
    knobX,
    knobY,
  };
}

export function normalizeAngleDiff(a: number, b: number): number {
  let diff = a - b;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export function computeMeleeHit(
  originX: number,
  originY: number,
  attackAngle: number,
  targetX: number,
  targetY: number,
  targetRadius: number,
  reach: number,
  halfArcRad: number
): boolean {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const dist = Math.hypot(dx, dy);
  if (dist > reach + targetRadius) return false;
  if (dist < targetRadius * 0.85) return true;
  const angleToTarget = Math.atan2(dy, dx);
  return Math.abs(normalizeAngleDiff(angleToTarget, attackAngle)) <= halfArcRad;
}

export function evaluateTrapPhase(
  elapsedSec: number,
  phaseOffset: number,
  cycleDuration: number
): 'idle' | 'telegraph' | 'active' {
  const t = ((elapsedSec + phaseOffset) % cycleDuration + cycleDuration) % cycleDuration;
  const ratio = t / cycleDuration;
  if (ratio < 0.56) return 'idle';
  if (ratio < 0.78) return 'telegraph';
  return 'active';
}

export const MAX_ATTACK_TOKENS = 3;

export interface EnemyDecision {
  vx: number;
  vy: number;
  nextState: EnemyDef['state'];
  startWindup: boolean;
  fireProjectile: boolean;
  chargeDirAngle?: number;
}

/**
 * Pure decision function supporting 3 distinct enemy archetypes:
 * - slime: hopper/chaser that closes distance in rhythmic hops
 * - wisp: kiter/ranged that maintains ~3.2-4.8 tile spacing and telegraphs ember bolts
 * - stalker: line-of-sight charger that telegraphs a dash line before lunging
 */
export function computeEnemyDecision(
  enemy: Pick<
    EnemyDef,
    'archetype' | 'x' | 'y' | 'speed' | 'state' | 'stateTimer' | 'cooldownTimer' | 'hopTimer' | 'hasToken'
  >,
  playerX: number,
  playerY: number,
  activeTokenCount: number
): EnemyDecision {
  const dx = playerX - enemy.x;
  const dy = playerY - enemy.y;
  const dist = Math.hypot(dx, dy);
  const nx = dist > 0.001 ? dx / dist : 1;
  const ny = dist > 0.001 ? dy / dist : 0;
  const angle = Math.atan2(ny, nx);

  const canClaimToken = enemy.hasToken || activeTokenCount < MAX_ATTACK_TOKENS;

  if (enemy.archetype === 'slime') {
    if (dist > 8.5) {
      return { vx: 0, vy: 0, nextState: 'idle', startWindup: false, fireProjectile: false };
    }
    if (enemy.state === 'windup') {
      return { vx: 0, vy: 0, nextState: 'windup', startWindup: false, fireProjectile: false };
    }
    if (dist < 1.35 && enemy.cooldownTimer <= 0 && canClaimToken) {
      return {
        vx: 0,
        vy: 0,
        nextState: 'windup',
        startWindup: true,
        fireProjectile: false,
        chargeDirAngle: angle,
      };
    }
    const hopBoost = Math.sin(enemy.hopTimer * Math.PI * 2.2) > 0.15 ? 1.45 : 0.45;
    return {
      vx: nx * enemy.speed * hopBoost,
      vy: ny * enemy.speed * hopBoost,
      nextState: 'chase',
      startWindup: false,
      fireProjectile: false,
    };
  }

  if (enemy.archetype === 'wisp') {
    if (dist > 9.5) {
      return { vx: 0, vy: 0, nextState: 'idle', startWindup: false, fireProjectile: false };
    }
    if (enemy.state === 'windup') {
      return { vx: 0, vy: 0, nextState: 'windup', startWindup: false, fireProjectile: false };
    }
    if (dist < 6.5 && dist > 1.8 && enemy.cooldownTimer <= 0 && canClaimToken) {
      return {
        vx: 0,
        vy: 0,
        nextState: 'windup',
        startWindup: true,
        fireProjectile: false,
        chargeDirAngle: angle,
      };
    }
    // Keep ideal kiting ring around 3.6 - 5.0 tiles
    if (dist < 3.4) {
      return {
        vx: -nx * enemy.speed,
        vy: -ny * enemy.speed,
        nextState: 'chase',
        startWindup: false,
        fireProjectile: false,
      };
    }
    if (dist > 5.0) {
      return {
        vx: nx * enemy.speed,
        vy: ny * enemy.speed,
        nextState: 'chase',
        startWindup: false,
        fireProjectile: false,
      };
    }
    // Strafe tangentially around the player
    return {
      vx: -ny * enemy.speed * 0.72,
      vy: nx * enemy.speed * 0.72,
      nextState: 'chase',
      startWindup: false,
      fireProjectile: false,
    };
  }

  // stalker: line-of-sight charger
  if (dist > 9.0) {
    return { vx: 0, vy: 0, nextState: 'idle', startWindup: false, fireProjectile: false };
  }
  if (enemy.state === 'windup' || enemy.state === 'attack' || enemy.state === 'recover') {
    return { vx: 0, vy: 0, nextState: enemy.state, startWindup: false, fireProjectile: false };
  }
  if (dist < 4.9 && dist > 1.1 && enemy.cooldownTimer <= 0 && canClaimToken) {
    return {
      vx: 0,
      vy: 0,
      nextState: 'windup',
      startWindup: true,
      fireProjectile: false,
      chargeDirAngle: angle,
    };
  }
  return {
    vx: nx * enemy.speed * 0.85,
    vy: ny * enemy.speed * 0.85,
    nextState: 'chase',
    startWindup: false,
    fireProjectile: false,
  };
}

export function createEnemyStats(archetype: EnemyArchetype): {
  hp: number;
  speed: number;
  damage: number;
  radius: number;
} {
  switch (archetype) {
    case 'slime':
      return { hp: 40, speed: 1.85, damage: 12, radius: 0.34 };
    case 'wisp':
      return { hp: 32, speed: 1.55, damage: 14, radius: 0.3 };
    case 'stalker':
      return { hp: 58, speed: 1.7, damage: 20, radius: 0.36 };
  }
}

export function computeScore(params: {
  gold: number;
  enemiesDefeated: number;
  chestsOpened: number;
  leversPulled: number;
  hasRelic: boolean;
  damageTaken: number;
}): number {
  const raw =
    params.gold * 10 +
    params.enemiesDefeated * 120 +
    params.chestsOpened * 180 +
    params.leversPulled * 100 +
    (params.hasRelic ? 500 : 0) -
    params.damageTaken * 2;
  return Math.max(0, Math.round(raw));
}

export function computeVictoryStars(params: {
  elapsedSec: number;
  damageTaken: number;
  chestsOpened: number;
  totalChests: number;
}): number {
  let stars = 1;
  if (params.damageTaken <= 40 || params.elapsedSec <= 120) stars = 2;
  if (params.chestsOpened >= params.totalChests && params.damageTaken <= 35) stars = 3;
  return stars;
}
