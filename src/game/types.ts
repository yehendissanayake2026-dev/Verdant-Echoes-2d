export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'defeat';

export type Direction = 'down' | 'up' | 'left' | 'right';

export interface TiledTileset {
  firstgid: number;
  name: string;
  tilewidth: number;
  tileheight: number;
  tilecount: number;
  columns: number;
  image: string;
  imageWidth: number;
  imageHeight: number;
  animations: Record<string, Array<[number, number]>>;
}

export interface TiledLayer {
  id: number;
  name: string;
  opacity: number;
  tiles: Array<[number, number, number]>; // [x, y, rawGid]
}

export interface DungeonMapData {
  tileSize: number;
  width: number;
  height: number;
  tilesets: TiledTileset[];
  layers: TiledLayer[];
}

export interface DoorDef {
  id: string;
  tileX: number;
  tileY: number;
  width: number;
  height: number;
  kind: 'lever' | 'key';
  linkedLeverId?: string;
  isOpen: boolean;
  openProgress: number; // 0 = closed, 1 = open
  label: string;
}

export interface LeverDef {
  id: string;
  tileX: number;
  tileY: number;
  targetDoorId: string;
  pulled: boolean;
  label: string;
}

export interface ChestDef {
  id: string;
  tileX: number;
  tileY: number;
  opened: boolean;
  openProgress: number;
  gold: number;
  containsPotion?: boolean;
  containsKey?: boolean;
  label: string;
}

export interface PickupDef {
  id: string;
  x: number;
  y: number;
  kind: 'gold' | 'key' | 'potion' | 'mana' | 'relic';
  value: number;
  collected: boolean;
  bobPhase: number;
}

export interface BreakableDef {
  id: string;
  tileX: number;
  tileY: number;
  x: number;
  y: number;
  kind: 'crate' | 'barrel';
  broken: boolean;
  hp: number;
  hitFlash: number;
}

export interface SpikeTrapDef {
  id: string;
  tileX: number;
  tileY: number;
  phaseOffset: number;
  cycleDuration: number;
  state: 'idle' | 'telegraph' | 'active';
}

export type EnemyArchetype = 'slime' | 'wisp' | 'stalker';

export interface EnemyDef {
  id: string;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  facing: Direction;
  state: 'idle' | 'chase' | 'windup' | 'attack' | 'recover' | 'ko';
  stateTimer: number;
  cooldownTimer: number;
  hopTimer: number;
  hitFlash: number;
  koTimer: number;
  homeX: number;
  homeY: number;
  targetAngle: number;
  hasToken: boolean;
}

export interface ProjectileDef {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  maxLife: number;
  fromPlayer: boolean;
  color: string;
}

export interface LightSourceDef {
  x: number;
  y: number;
  radius: number;
  flickerPhase: number;
  intensity: number;
  tint: 'warm' | 'emerald' | 'blue';
}

export interface PromptInfo {
  text: string;
  key: string;
  worldX: number;
  worldY: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  hpGhost: number;
  mana: number;
  maxMana: number;
  stamina: number;
  maxStamina: number;
  gold: number;
  keys: number;
  totalKeys: number;
  potions: number;
  chestsOpened: number;
  totalChests: number;
  leversPulled: number;
  totalLevers: number;
  enemiesDefeated: number;
  totalEnemies: number;
  hasRelic: boolean;
  score: number;
  bestScore: number;
  elapsedSec: number;
  damageTaken: number;
  stars: number;
  muted: boolean;
  showMinimap: boolean;
  shieldActive: boolean;
  shieldCooldownRatio: number;
  dashCooldownRatio: number;
  slashCooldownRatio: number;
  bannerText: string | null;
  interactPrompt: string | null;
  objectiveText: string;
}
