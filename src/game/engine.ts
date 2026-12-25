import { SoundEngine } from './audio';
import { drawTiledTile, loadDungeonAssets, type LoadedDungeonAssets } from './dungeonAssets';
import {
  drawBreakable,
  drawChestSprite,
  drawEnemySprite,
  drawGateSprite,
  drawLeverSprite,
  drawPickupSprite,
  drawPlayerSprite,
  drawSlashArc,
  drawSpikeTrap,
} from './pixelSprites';
import {
  buildCollisionGrid,
  computeEnemyDecision,
  computeMeleeHit,
  computeScore,
  computeVictoryStars,
  createEnemyStats,
  directionToAngle,
  evaluateTrapPhase,
  resolveCircleGridCollision,
  vectorToDirection,
  type CollisionGrid,
} from './rules';
import type {
  BreakableDef,
  ChestDef,
  Direction,
  DoorDef,
  EnemyArchetype,
  EnemyDef,
  GamePhase,
  HudSnapshot,
  LeverDef,
  LightSourceDef,
  PickupDef,
  ProjectileDef,
  PromptInfo,
  SpikeTrapDef,
} from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

const MAX_PARTICLES = 180;
const MAX_PROJECTILES = 36;
const MAX_FLOATING_TEXT = 24;
const BEST_SCORE_KEY = 'verdant_echoes_best_score_v1';

export class DungeonGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private sound = new SoundEngine();

  private assets: LoadedDungeonAssets | null = null;
  private grid: CollisionGrid | null = null;
  private rafId: number | null = null;
  private lastTs = 0;
  private simTime = 0;
  private globalTime = 0;
  private hitstopTimer = 0;
  private hudEmitTimer = 0;
  private minimapTimer = 0;
  private lastHudSignature = '';
  private resizeObserver: ResizeObserver | null = null;
  private viewportW = 1280;
  private viewportH = 720;
  private zoom = 3;
  private warmGlowCanvas: HTMLCanvasElement;
  private emeraldGlowCanvas: HTMLCanvasElement;
  private vignetteTitleCanvas: HTMLCanvasElement | null = null;
  private vignettePlayCanvas: HTMLCanvasElement | null = null;

  private phase: GamePhase = 'title';
  private showMinimap = true;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private pendingOutcome: 'victory' | 'defeat' | null = null;
  private outcomeDelayTimer = 0;

  // Player state (coordinates in tile units)
  private player = {
    x: 25.5,
    y: 6.5,
    vx: 0,
    vy: 0,
    radius: 0.3,
    facing: 'left' as Direction,
    walkPhase: 0,
    stepTimer: 0,
    hp: 100,
    maxHp: 100,
    hpGhost: 100,
    mana: 60,
    maxMana: 60,
    stamina: 100,
    maxStamina: 100,
    gold: 0,
    keys: 0,
    totalKeys: 3,
    potions: 2,
    hasRelic: false,
    damageTaken: 0,
    hitFlash: 0,
    invulnTimer: 0,
    // Action timers
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: -1,
    dashDirY: 0,
    slashTimer: 0,
    slashDuration: 0.2,
    slashCooldown: 0,
    slashAngle: Math.PI,
    slashHitIds: new Set<string>(),
    shieldTimer: 0,
    shieldCooldown: 0,
    // Input buffering
    slashBuffer: 0,
    dashBuffer: 0,
  };

  private camX = 22;
  private camY = 7;
  private trauma = 0;
  private bestScore = 0;
  private elapsedSec = 0;
  private defeatedCount = 0;

  // World entities
  private doors: DoorDef[] = [];
  private levers: LeverDef[] = [];
  private chests: ChestDef[] = [];
  private pickups: PickupDef[] = [];
  private breakables: BreakableDef[] = [];
  private traps: SpikeTrapDef[] = [];
  private enemies: EnemyDef[] = [];
  private lights: LightSourceDef[] = [];
  private activePrompt: PromptInfo | null = null;

  // Pools
  private particles: Particle[] = [];
  private particleCursor = 0;
  private projectiles: ProjectileDef[] = [];
  private floatingTexts: FloatingText[] = [];

  // Input state
  private keysHeld = new Set<string>();
  private keyJustPressed = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private pointerScreenX = 0;
  private pointerScreenY = 0;
  private pointerActive = false;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (hud: HudSnapshot) => void) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.onHudUpdate = onHudUpdate;
    this.warmGlowCanvas = this.createGlowSprite(128, '255, 178, 76', '224, 118, 38');
    this.emeraldGlowCanvas = this.createGlowSprite(128, '92, 240, 152', '42, 168, 98');

    try {
      const saved = window.localStorage.getItem(BEST_SCORE_KEY);
      if (saved) this.bestScore = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      this.bestScore = 0;
    }

    // Pre-allocate object pools
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 2,
        color: '#ffffff',
        gravity: 0,
      });
    }
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 0.16,
        damage: 12,
        life: 0,
        maxLife: 1,
        fromPlayer: false,
        color: '#ff9038',
      });
    }
    for (let i = 0; i < MAX_FLOATING_TEXT; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -18,
        text: '',
        color: '#ffffff',
        life: 0,
        maxLife: 1,
      });
    }

    this.bindEvents();
    this.handleResize();
    this.setPhase('title');

    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    void loadDungeonAssets()
      .then((assets) => {
        this.assets = assets;
        this.grid = buildCollisionGrid(assets.map);
        this.lights = assets.lightPositions.map((lp, idx) => ({
          x: lp.x,
          y: lp.y,
          radius: lp.size === 'large' ? 3.2 : 2.3,
          flickerPhase: idx * 1.73,
          intensity: lp.size === 'large' ? 0.16 : 0.11,
          tint: 'warm',
        }));
        this.resetWorldEntities();
        if (autostart) {
          this.startGame();
        } else {
          this.emitHud(true);
        }
      })
      .catch((err) => {
        console.error('Dungeon asset load error:', err);
      });

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public setMinimapCanvas(el: HTMLCanvasElement | null): void {
    this.minimapCanvas = el;
  }

  public destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.viewportW = w;
    this.viewportH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    this.zoom = w < 640 ? 2.5 : w < 1024 ? 3 : 3.4;
    this.vignetteTitleCanvas = this.createVignetteCanvas(w, h, 0.68);
    this.vignettePlayCanvas = this.createVignetteCanvas(w, h, 0.42);
  }

  private createGlowSprite(size: number, innerRgb: string, midRgb: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gctx = c.getContext('2d')!;
    const r = size / 2;
    const grad = gctx.createRadialGradient(r, r, 2, r, r, r);
    grad.addColorStop(0, `rgba(${innerRgb}, 1)`);
    grad.addColorStop(0.55, `rgba(${midRgb}, 0.35)`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
    return c;
  }

  private createVignetteCanvas(w: number, h: number, edgeAlpha: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const vctx = c.getContext('2d')!;
    const grad = vctx.createRadialGradient(
      w / 2,
      h / 2,
      Math.min(w, h) * 0.34,
      w / 2,
      h / 2,
      Math.max(w, h) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(12,11,18,${edgeAlpha})`);
    vctx.fillStyle = grad;
    vctx.fillRect(0, 0, w, h);
    return c;
  }

  private clearInputs = (): void => {
    this.keysHeld.clear();
    this.keyJustPressed.clear();
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.pointerActive = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) this.clearInputs();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      code === 'Tab'
    ) {
      e.preventDefault();
    }

    this.sound.unlock();

    if (!e.repeat) {
      this.keyJustPressed.add(code);
    }
    this.keysHeld.add(code);

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if (code === 'Tab' && !e.repeat && this.phase === 'playing') {
      this.toggleMinimap();
      return;
    }

    if ((code === 'KeyP' || code === 'Escape') && !e.repeat) {
      if (this.phase === 'playing') this.setPhase('paused');
      else if (this.phase === 'paused') this.setPhase('playing');
      return;
    }

    if (code === 'KeyR' && !e.repeat && (this.phase === 'playing' || this.phase === 'paused')) {
      this.restartGame();
      return;
    }

    if (this.phase === 'playing' && !e.repeat) {
      if (code === 'KeyJ' || code === 'Digit1') {
        this.player.slashBuffer = 0.14;
      } else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Digit2') {
        this.player.dashBuffer = 0.14;
      } else if (code === 'KeyQ' || code === 'Digit3') {
        this.activateShield();
      } else if (code === 'KeyF' || code === 'Digit4') {
        this.usePotion();
      } else if (code === 'KeyE' || code === 'Digit5') {
        this.tryInteract();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerScreenX = e.clientX - rect.left;
    this.pointerScreenY = e.clientY - rect.top;
    this.pointerActive = true;
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    if (e.button === 0) {
      const rect = this.canvas.getBoundingClientRect();
      this.pointerScreenX = e.clientX - rect.left;
      this.pointerScreenY = e.clientY - rect.top;
      this.pointerActive = true;
      const world = this.screenToWorld(this.pointerScreenX, this.pointerScreenY);
      const dx = world.x - this.player.x;
      const dy = world.y - this.player.y;
      if (Math.hypot(dx, dy) > 0.12) {
        this.player.facing = vectorToDirection(dx, dy, this.player.facing);
        this.player.slashAngle = Math.atan2(dy, dx);
      }
      this.player.slashBuffer = 0.14;
    }
  };

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const pxPerTile = 16 * this.zoom;
    return {
      x: this.camX + (sx - this.viewportW / 2) / pxPerTile,
      y: this.camY + (sy - this.viewportH / 2) / pxPerTile,
    };
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    const bodyState =
      next === 'victory' || next === 'defeat' ? 'gameover' : next;
    document.body.dataset.state = bodyState;
    if (next === 'playing') {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      this.clearInputs();
    }
    this.emitHud(true);
  }

  public startGame(): void {
    this.sound.unlock();
    this.resetWorldEntities();
    this.setPhase('playing');
    this.showBanner('Find 3 keys to unlock the Relic Vault');
  }

  public restartGame(): void {
    this.sound.unlock();
    this.resetWorldEntities();
    this.setPhase('playing');
    this.showBanner('Floor I · The Verdant Crypt');
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.setPhase('playing');
    }
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
    }
  }

  public returnToTitle(): void {
    this.resetWorldEntities();
    this.setPhase('title');
  }

  public toggleMute(): void {
    this.sound.toggleMute();
    this.emitHud(true);
  }

  public toggleMinimap(): void {
    this.showMinimap = !this.showMinimap;
    this.emitHud(true);
  }

  public setVirtualMove(x: number, y: number): void {
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.virtualMoveX = x / mag;
      this.virtualMoveY = y / mag;
    } else {
      this.virtualMoveX = x;
      this.virtualMoveY = y;
    }
  }

  public triggerAction(action: 'slash' | 'dash' | 'shield' | 'potion' | 'interact'): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    if (action === 'slash') this.player.slashBuffer = 0.14;
    else if (action === 'dash') this.player.dashBuffer = 0.14;
    else if (action === 'shield') this.activateShield();
    else if (action === 'potion') this.usePotion();
    else if (action === 'interact') this.tryInteract();
  }

  private showBanner(text: string): void {
    this.bannerText = text;
    this.bannerTimer = 2.8;
    this.emitHud(true);
  }

  private resetWorldEntities(): void {
    this.elapsedSec = 0;
    this.defeatedCount = 0;
    this.pendingOutcome = null;
    this.outcomeDelayTimer = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.activePrompt = null;

    this.player.x = 25.5;
    this.player.y = 6.5;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facing = 'left';
    this.player.walkPhase = 0;
    this.player.hp = 100;
    this.player.hpGhost = 100;
    this.player.mana = 60;
    this.player.stamina = 100;
    this.player.gold = 0;
    this.player.keys = 0;
    this.player.totalKeys = 3;
    this.player.potions = 2;
    this.player.hasRelic = false;
    this.player.damageTaken = 0;
    this.player.hitFlash = 0;
    this.player.invulnTimer = 1.8;
    this.player.dashTimer = 0;
    this.player.dashCooldown = 0;
    this.player.slashTimer = 0;
    this.player.slashCooldown = 0;
    this.player.slashHitIds.clear();
    this.player.shieldTimer = 0;
    this.player.shieldCooldown = 0;
    this.player.slashBuffer = 0;
    this.player.dashBuffer = 0;

    this.camX = this.player.x;
    this.camY = this.player.y;

    for (const p of this.particles) p.active = false;
    for (const pr of this.projectiles) pr.active = false;
    for (const ft of this.floatingTexts) ft.active = false;

    this.doors = [
      {
        id: 'gate-west',
        tileX: 9,
        tileY: 10,
        width: 1,
        height: 1,
        kind: 'lever',
        linkedLeverId: 'lever-west',
        isOpen: false,
        openProgress: 0,
        label: 'West Iron Gate',
      },
      {
        id: 'gate-vault',
        tileX: 34,
        tileY: 4,
        width: 2,
        height: 1,
        kind: 'key',
        isOpen: false,
        openProgress: 0,
        label: 'Relic Vault Door (3 Keys)',
      },
    ];

    this.levers = [
      {
        id: 'lever-west',
        tileX: 11,
        tileY: 9,
        targetDoorId: 'gate-west',
        pulled: false,
        label: 'Gate Lever',
      },
    ];

    this.chests = [
      { id: 'chest-hall', tileX: 17, tileY: 6, opened: false, openProgress: 0, gold: 45, containsPotion: true, label: 'Hall Chest' },
      { id: 'chest-west', tileX: 2, tileY: 8, opened: false, openProgress: 0, gold: 65, containsPotion: true, label: 'Armory Chest' },
      { id: 'chest-south', tileX: 19, tileY: 15, opened: false, openProgress: 0, gold: 55, label: 'Cistern Chest' },
      { id: 'chest-vault', tileX: 35, tileY: 6, opened: false, openProgress: 0, gold: 120, label: 'Vault Chest' },
    ];

    this.pickups = [
      { id: 'key-1', x: 5.5, y: 7.5, kind: 'key', value: 1, collected: false, bobPhase: 0.4 },
      { id: 'key-2', x: 14.5, y: 7.5, kind: 'key', value: 1, collected: false, bobPhase: 1.5 },
      { id: 'key-3', x: 27.5, y: 4.5, kind: 'key', value: 1, collected: false, bobPhase: 2.6 },
      { id: 'relic', x: 34.5, y: 5.5, kind: 'relic', value: 1, collected: false, bobPhase: 0 },
      { id: 'gold-1', x: 23.5, y: 5.5, kind: 'gold', value: 15, collected: false, bobPhase: 0.2 },
      { id: 'gold-2', x: 21.5, y: 5.5, kind: 'gold', value: 15, collected: false, bobPhase: 1.0 },
      { id: 'gold-3', x: 16.5, y: 8.5, kind: 'gold', value: 20, collected: false, bobPhase: 2.1 },
      { id: 'gold-4', x: 3.5, y: 7.5, kind: 'gold', value: 25, collected: false, bobPhase: 0.7 },
      { id: 'gold-5', x: 28.5, y: 6.5, kind: 'gold', value: 20, collected: false, bobPhase: 1.8 },
      { id: 'gold-6', x: 20.5, y: 16.5, kind: 'gold', value: 25, collected: false, bobPhase: 2.9 },
      { id: 'gold-7', x: 33.5, y: 6.5, kind: 'gold', value: 30, collected: false, bobPhase: 1.2 },
      { id: 'pot-1', x: 22.5, y: 6.5, kind: 'potion', value: 1, collected: false, bobPhase: 0.5 },
      { id: 'pot-2', x: 1.5, y: 10.5, kind: 'potion', value: 1, collected: false, bobPhase: 1.9 },
      { id: 'pot-3', x: 30.5, y: 2.5, kind: 'potion', value: 1, collected: false, bobPhase: 2.5 },
      { id: 'mana-1', x: 19.5, y: 5.5, kind: 'mana', value: 30, collected: false, bobPhase: 1.3 },
    ];

    this.breakables = [
      { id: 'b-1', tileX: 24, tileY: 5, x: 24.5, y: 5.5, kind: 'barrel', broken: false, hp: 1, hitFlash: 0 },
      { id: 'b-2', tileX: 26, tileY: 7, x: 26.5, y: 7.5, kind: 'crate', broken: false, hp: 1, hitFlash: 0 },
      { id: 'b-3', tileX: 17, tileY: 8, x: 17.5, y: 8.5, kind: 'barrel', broken: false, hp: 1, hitFlash: 0 },
      { id: 'b-4', tileX: 12, tileY: 7, x: 12.5, y: 7.5, kind: 'crate', broken: false, hp: 1, hitFlash: 0 },
      { id: 'b-5', tileX: 7, tileY: 8, x: 7.5, y: 8.5, kind: 'crate', broken: false, hp: 1, hitFlash: 0 },
      { id: 'b-6', tileX: 20, tileY: 14, x: 20.5, y: 14.5, kind: 'barrel', broken: false, hp: 1, hitFlash: 0 },
      { id: 'b-7', tileX: 30, tileY: 1, x: 30.5, y: 1.5, kind: 'crate', broken: false, hp: 1, hitFlash: 0 },
    ];

    // Build live spike traps directly from the real Dungeon1.tmx traps layer!
    this.traps = [];
    const trapLayer = this.assets?.map.layers.find((l) => l.name === 'traps');
    if (trapLayer) {
      trapLayer.tiles.forEach(([tx, ty], i) => {
        if (this.grid && this.grid.walkable[ty * this.grid.width + tx]) {
          this.traps.push({
            id: `trap-${i}`,
            tileX: tx,
            tileY: ty,
            phaseOffset: (tx * 0.45 + ty * 0.32) % 3.6,
            cycleDuration: 3.6,
            state: 'idle',
          });
        }
      });
    }

    const spawnEnemy = (id: string, archetype: EnemyArchetype, tx: number, ty: number): EnemyDef => {
      const s = createEnemyStats(archetype);
      return {
        id,
        archetype,
        x: tx + 0.5,
        y: ty + 0.5,
        vx: 0,
        vy: 0,
        radius: s.radius,
        hp: s.hp,
        maxHp: s.hp,
        speed: s.speed,
        damage: s.damage,
        facing: 'down',
        state: 'idle',
        stateTimer: 0,
        cooldownTimer: 0.4 + Math.random() * 0.6,
        hopTimer: Math.random(),
        hitFlash: 0,
        koTimer: 0,
        homeX: tx + 0.5,
        homeY: ty + 0.5,
        targetAngle: 0,
        hasToken: false,
      };
    };

    this.enemies = [
      spawnEnemy('e-slime-1', 'slime', 18, 6),
      spawnEnemy('e-slime-2', 'slime', 17, 9),
      spawnEnemy('e-slime-3', 'slime', 6, 9),
      spawnEnemy('e-wisp-1', 'wisp', 20, 14),
      spawnEnemy('e-wisp-2', 'wisp', 31, 1),
      spawnEnemy('e-stalker-1', 'stalker', 14, 10),
      spawnEnemy('e-stalker-2', 'stalker', 3, 10),
    ];

    this.emitHud(true);
  }

  private isTileBlocked = (tx: number, ty: number): boolean => {
    if (!this.grid) return true;
    if (tx < 0 || ty < 0 || tx >= this.grid.width || ty >= this.grid.height) return true;
    if (!this.grid.walkable[ty * this.grid.width + tx]) return true;
    for (const d of this.doors) {
      if (!d.isOpen && tx >= d.tileX && tx < d.tileX + d.width && ty >= d.tileY && ty < d.tileY + d.height) {
        return true;
      }
    }
    return false;
  };

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speed = 2.6,
    size = 2,
    gravity = 0
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const mag = speed * (0.4 + Math.random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * mag;
      p.vy = Math.sin(angle) * mag;
      p.life = 0.28 + Math.random() * 0.28;
      p.maxLife = p.life;
      p.size = size;
      p.color = color;
      p.gravity = gravity;
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const ft = this.floatingTexts.find((f) => !f.active) ?? this.floatingTexts[0];
    ft.active = true;
    ft.x = x;
    ft.y = y - 0.55;
    ft.vy = -1.2;
    ft.text = text;
    ft.color = color;
    ft.life = 0.9;
    ft.maxLife = 0.9;
  }

  private spawnProjectile(
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    fromPlayer: boolean,
    color: string
  ): void {
    const pr = this.projectiles.find((p) => !p.active);
    if (!pr) return;
    pr.active = true;
    pr.x = x;
    pr.y = y;
    pr.vx = Math.cos(angle) * speed;
    pr.vy = Math.sin(angle) * speed;
    pr.radius = 0.17;
    pr.damage = damage;
    pr.life = 2.4;
    pr.maxLife = 2.4;
    pr.fromPlayer = fromPlayer;
    pr.color = color;
  }

  private startSlash(): void {
    const p = this.player;
    p.slashTimer = p.slashDuration;
    p.slashCooldown = 0.29;
    p.slashHitIds.clear();
    if (!this.pointerActive) {
      p.slashAngle = directionToAngle(p.facing);
    } else {
      // Keep arrow/WASD facing responsive if user moved recently
      p.slashAngle = directionToAngle(p.facing);
    }
    this.sound.playSlash();
  }

  private startDash(moveX: number, moveY: number): void {
    const p = this.player;
    if (p.stamina < 24 || p.dashCooldown > 0) return;
    p.stamina = Math.max(0, p.stamina - 24);
    p.dashTimer = 0.16;
    p.dashCooldown = 0.52;
    p.invulnTimer = Math.max(p.invulnTimer, 0.22);
    if (Math.hypot(moveX, moveY) > 0.1) {
      p.dashDirX = moveX;
      p.dashDirY = moveY;
    } else {
      const a = directionToAngle(p.facing);
      p.dashDirX = Math.cos(a);
      p.dashDirY = Math.sin(a);
    }
    this.spawnParticles(p.x, p.y + 0.1, 7, '#a5f0c5', 2.2, 2);
    this.sound.playDash();
  }

  private activateShield(): void {
    const p = this.player;
    if (p.shieldCooldown > 0 || p.mana < 20) return;
    p.mana -= 20;
    p.shieldTimer = 1.8;
    p.shieldCooldown = 4.2;
    this.spawnParticles(p.x, p.y, 12, '#69f0a4', 2.8, 2);
    this.sound.playShield();
    this.spawnFloatingText(p.x, p.y, 'GUARD', '#7effb8');
  }

  private usePotion(): void {
    const p = this.player;
    if (p.potions <= 0 || p.hp >= p.maxHp) return;
    p.potions -= 1;
    const heal = 40;
    p.hp = Math.min(p.maxHp, p.hp + heal);
    p.hpGhost = Math.max(p.hpGhost, p.hp);
    this.spawnParticles(p.x, p.y, 14, '#ff7373', 2.0, 2);
    this.spawnFloatingText(p.x, p.y, `+${heal} HP`, '#ff9c9c');
    this.sound.playPickup('potion');
    this.emitHud(true);
  }

  private tryInteract(): void {
    const p = this.player;

    // 1. Levers
    for (const lever of this.levers) {
      if (lever.pulled) continue;
      if (Math.hypot(p.x - (lever.tileX + 0.5), p.y - (lever.tileY + 0.5)) <= 1.65) {
        lever.pulled = true;
        const door = this.doors.find((d) => d.id === lever.targetDoorId);
        if (door) door.isOpen = true;
        this.trauma = Math.min(1, this.trauma + 0.42);
        this.sound.playLever();
        this.spawnParticles(lever.tileX + 0.5, lever.tileY + 0.5, 10, '#69f0a4', 2.4, 2);
        this.spawnFloatingText(lever.tileX + 0.5, lever.tileY + 0.3, 'GATE OPEN', '#7effb8');
        this.showBanner('West Iron Gate raised!');
        return;
      }
    }

    // 2. Treasure chests
    for (const chest of this.chests) {
      if (chest.opened) continue;
      if (Math.hypot(p.x - (chest.tileX + 0.5), p.y - (chest.tileY + 0.5)) <= 1.55) {
        chest.opened = true;
        p.gold += chest.gold;
        if (chest.containsPotion) p.potions += 1;
        this.sound.playChestOpen();
        this.spawnParticles(chest.tileX + 0.5, chest.tileY + 0.4, 18, '#f5c242', 3.1, 2, 2.5);
        this.spawnFloatingText(
          chest.tileX + 0.5,
          chest.tileY + 0.2,
          chest.containsPotion ? `+${chest.gold}G +POTION` : `+${chest.gold}G`,
          '#ffe680'
        );
        this.emitHud(true);
        return;
      }
    }

    // 3. Key Vault Door
    for (const door of this.doors) {
      if (door.isOpen || door.kind !== 'key') continue;
      const cx = door.tileX + door.width / 2;
      const cy = door.tileY + door.height / 2;
      if (Math.hypot(p.x - cx, p.y - cy) <= 1.95) {
        if (p.keys >= p.totalKeys) {
          door.isOpen = true;
          this.trauma = Math.min(1, this.trauma + 0.5);
          this.sound.playLever();
          this.spawnParticles(cx, cy, 20, '#f5c242', 3.0, 2);
          this.showBanner('Vault unlocked — claim the Verdant Relic!');
        } else {
          this.sound.playEnemyTelegraph();
          this.spawnFloatingText(cx, cy, `NEED ${p.totalKeys - p.keys} KEY`, '#ffd280');
        }
        return;
      }
    }
  }

  private damagePlayer(amount: number, sourceX: number, sourceY: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.pendingOutcome) return;

    let dmg = amount;
    if (p.shieldTimer > 0) {
      dmg = Math.max(1, Math.round(amount * 0.25));
      this.spawnParticles(p.x, p.y, 10, '#7effb8', 3.0, 2);
      this.spawnFloatingText(p.x, p.y, `BLOCKED`, '#7effb8');
      this.sound.playShield();
    } else {
      this.sound.playPlayerHurt();
      this.spawnParticles(p.x, p.y, 12, '#ff6859', 2.8, 2);
      this.spawnFloatingText(p.x, p.y, `-${dmg}`, '#ff8a80');
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
      this.trauma = Math.min(1, this.trauma + 0.55);
    }

    p.hp = Math.max(0, p.hp - dmg);
    p.damageTaken += dmg;
    p.hitFlash = 0.14;
    p.invulnTimer = 0.65;

    // Knockback
    const dx = p.x - sourceX;
    const dy = p.y - sourceY;
    const len = Math.hypot(dx, dy) || 1;
    const res = resolveCircleGridCollision(
      p.x + (dx / len) * 0.35,
      p.y + (dy / len) * 0.35,
      p.radius,
      this.isTileBlocked
    );
    p.x = res.x;
    p.y = res.y;

    if (p.hp <= 0) {
      this.pendingOutcome = 'defeat';
      this.outcomeDelayTimer = 0.55;
      this.sound.playDefeat();
      this.spawnParticles(p.x, p.y, 26, '#ff6859', 3.5, 2, 1.8);
    }
    this.emitHud(true);
  }

  private finalizeOutcome(outcome: 'victory' | 'defeat'): void {
    const score = this.currentScore();
    if (score > this.bestScore) {
      this.bestScore = score;
      try {
        window.localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // Ignore storage failure
      }
    }
    this.setPhase(outcome);
  }

  private currentScore(): number {
    return computeScore({
      gold: this.player.gold,
      enemiesDefeated: this.defeatedCount,
      chestsOpened: this.chests.filter((c) => c.opened).length,
      leversPulled: this.levers.filter((l) => l.pulled).length,
      hasRelic: this.player.hasRelic,
      damageTaken: this.player.damageTaken,
    });
  }

  private loop = (ts: number): void => {
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.globalTime += dt;

    if (this.assets && this.grid) {
      if (this.phase === 'title') {
        // Smooth live camera tour clamped strictly inside dungeon bounds
        this.camX = 19.0 + Math.sin(this.globalTime * 0.19) * 4.5;
        this.camY = 8.4 + Math.cos(this.globalTime * 0.14) * 1.6;
      } else if (this.phase === 'playing') {
        this.updatePlaying(dt);
      }
      this.clampCamera();
      this.render();
      this.minimapTimer -= dt;
      if (this.minimapTimer <= 0) {
        this.minimapTimer = 0.1;
        this.renderMinimap();
      }
    } else {
      this.ctx.fillStyle = '#181722';
      this.ctx.fillRect(0, 0, this.viewportW, this.viewportH);
    }

    this.keyJustPressed.clear();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private clampCamera(): void {
    if (!this.assets) return;
    const halfTilesW = this.viewportW / (2 * this.zoom * 16);
    const halfTilesH = this.viewportH / (2 * this.zoom * 16);
    const maxW = this.assets.map.width;
    const maxH = this.assets.map.height;
    if (halfTilesW * 2 >= maxW) {
      this.camX = maxW / 2;
    } else {
      this.camX = Math.max(halfTilesW, Math.min(maxW - halfTilesW, this.camX));
    }
    if (halfTilesH * 2 >= maxH) {
      this.camY = maxH / 2;
    } else {
      this.camY = Math.max(halfTilesH, Math.min(maxH - halfTilesH, this.camY));
    }
  }

  private updatePlaying(dt: number): void {
    // Camera shake & flash decay even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    if (this.player.hitFlash > 0) this.player.hitFlash = Math.max(0, this.player.hitFlash - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerText = null;
    }

    // Delayed outcome beat (victory/defeat pause for dramatic polish)
    if (this.pendingOutcome) {
      this.updateParticles(dt);
      this.updateFloatingText(dt);
      this.outcomeDelayTimer -= dt;
      if (this.outcomeDelayTimer <= 0) {
        const out = this.pendingOutcome;
        this.pendingOutcome = null;
        this.finalizeOutcome(out);
      }
      return;
    }

    // Sim-level hitstop freeze on heavy hits
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.simTime += dt;
    this.elapsedSec += dt;

    const p = this.player;
    p.mana = Math.min(p.maxMana, p.mana + dt * 3.8);
    p.stamina = Math.min(p.maxStamina, p.stamina + dt * 22);
    p.hpGhost += (p.hp - p.hpGhost) * Math.min(1, dt * 4.5);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    if (p.slashCooldown > 0) p.slashCooldown = Math.max(0, p.slashCooldown - dt);
    if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    if (p.shieldCooldown > 0) p.shieldCooldown = Math.max(0, p.shieldCooldown - dt);
    if (p.slashBuffer > 0) p.slashBuffer = Math.max(0, p.slashBuffer - dt);
    if (p.dashBuffer > 0) p.dashBuffer = Math.max(0, p.dashBuffer - dt);

    // Movement vector (keyboard + virtual mobile joystick merged)
    let mx = this.virtualMoveX;
    let my = this.virtualMoveY;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) mx -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) mx += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) my -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) my += 1;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    if (p.dashBuffer > 0 && p.dashCooldown <= 0 && p.stamina >= 24) {
      p.dashBuffer = 0;
      this.startDash(mx, my);
    }

    if (p.slashBuffer > 0 && p.slashCooldown <= 0 && p.slashTimer <= 0) {
      p.slashBuffer = 0;
      this.startSlash();
    }

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      const dashSpeed = 10.2;
      const res = resolveCircleGridCollision(
        p.x + p.dashDirX * dashSpeed * dt,
        p.y + p.dashDirY * dashSpeed * dt,
        p.radius,
        this.isTileBlocked
      );
      p.x = res.x;
      p.y = res.y;
    } else if (mag > 0) {
      const moveSpeed = 4.6;
      const res = resolveCircleGridCollision(
        p.x + mx * moveSpeed * dt,
        p.y + my * moveSpeed * dt,
        p.radius,
        this.isTileBlocked
      );
      p.x = res.x;
      p.y = res.y;
      p.facing = vectorToDirection(mx, my, p.facing);
      p.walkPhase += dt * (moveSpeed / 3.8);
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.28;
        this.sound.playFootstep();
        this.spawnParticles(p.x, p.y + 0.25, 1, 'rgba(200,190,175,0.45)', 0.5, 2);
      }
    }

    // Active slash hitbox
    if (p.slashTimer > 0) {
      p.slashTimer = Math.max(0, p.slashTimer - dt);
      this.evaluatePlayerSlashHits();
    }

    // Doors & chests animation
    for (const d of this.doors) {
      const target = d.isOpen ? 1 : 0;
      d.openProgress += (target - d.openProgress) * Math.min(1, dt * 6);
    }
    for (const c of this.chests) {
      if (c.opened && c.openProgress < 1) {
        c.openProgress = Math.min(1, c.openProgress + dt * 4.5);
      }
    }

    // Spike traps cycle & damage
    for (const trap of this.traps) {
      trap.state = evaluateTrapPhase(this.simTime, trap.phaseOffset, trap.cycleDuration);
      if (trap.state === 'active') {
        const dx = Math.abs(p.x - (trap.tileX + 0.5));
        const dy = Math.abs(p.y - (trap.tileY + 0.5));
        if (dx < 0.42 && dy < 0.42) {
          this.damagePlayer(14, trap.tileX + 0.5, trap.tileY + 0.5);
        }
      }
    }

    // Breakables flash
    for (const b of this.breakables) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
    }

    // Pickups collection
    for (const item of this.pickups) {
      if (item.collected) continue;
      if (Math.hypot(p.x - item.x, p.y - item.y) < 0.62) {
        item.collected = true;
        this.sound.playPickup(item.kind);
        if (item.kind === 'gold') {
          p.gold += item.value;
          this.spawnParticles(item.x, item.y, 7, '#f5c242', 2.2, 2);
          this.spawnFloatingText(item.x, item.y, `+${item.value}G`, '#ffe680');
        } else if (item.kind === 'key') {
          p.keys += 1;
          this.spawnParticles(item.x, item.y, 12, '#ffe066', 2.6, 2);
          this.spawnFloatingText(item.x, item.y, `KEY ${p.keys}/${p.totalKeys}`, '#ffe680');
          if (p.keys >= p.totalKeys) {
            this.showBanner('All 3 keys found! Open the NE Vault Door!');
          }
        } else if (item.kind === 'potion') {
          p.potions += 1;
          this.spawnParticles(item.x, item.y, 8, '#ff7373', 2.2, 2);
          this.spawnFloatingText(item.x, item.y, '+1 POTION', '#ff9c9c');
        } else if (item.kind === 'mana') {
          p.mana = Math.min(p.maxMana, p.mana + item.value);
          this.spawnParticles(item.x, item.y, 8, '#66b2ff', 2.2, 2);
          this.spawnFloatingText(item.x, item.y, `+${item.value} MP`, '#9ad1ff');
        } else if (item.kind === 'relic') {
          p.hasRelic = true;
          this.spawnParticles(item.x, item.y, 32, '#7effb8', 3.6, 2, -0.5);
          this.sound.playVictory();
          this.pendingOutcome = 'victory';
          this.outcomeDelayTimer = 0.65;
          this.showBanner('Verdant Relic Recovered!');
        }
        this.emitHud(true);
      }
    }

    // Update enemies with attack token cap
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateFloatingText(dt);

    // Determine nearest contextual interaction prompt
    this.activePrompt = this.findNearestPrompt();

    // Smooth damped camera tracking player
    const damp = 1 - Math.exp(-8.5 * dt);
    this.camX += (p.x - this.camX) * damp;
    this.camY += (p.y - this.camY) * damp;

    // Throttled HUD updates (avoid 60Hz React churn)
    this.hudEmitTimer -= dt;
    if (this.hudEmitTimer <= 0) {
      this.hudEmitTimer = 0.08;
      this.emitHud(false);
    }
  }

  private evaluatePlayerSlashHits(): void {
    const p = this.player;
    const reach = 1.48;
    const halfArc = Math.PI * 0.48;

    for (const e of this.enemies) {
      if (e.state === 'ko' || p.slashHitIds.has(e.id)) continue;
      if (computeMeleeHit(p.x, p.y, p.slashAngle, e.x, e.y, e.radius, reach, halfArc)) {
        p.slashHitIds.add(e.id);
        const dmg = 22;
        e.hp -= dmg;
        e.hitFlash = 0.14;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        const kb = resolveCircleGridCollision(
          e.x + (dx / len) * 0.42,
          e.y + (dy / len) * 0.42,
          e.radius,
          this.isTileBlocked
        );
        e.x = kb.x;
        e.y = kb.y;
        this.spawnFloatingText(e.x, e.y, `-${dmg}`, '#fff5c4');

        if (e.hp <= 0) {
          e.state = 'ko';
          e.koTimer = 0.35;
          e.hasToken = false;
          this.defeatedCount += 1;
          this.hitstopTimer = 0.055;
          this.trauma = Math.min(1, this.trauma + 0.38);
          this.sound.playEnemyKo();
          this.spawnParticles(
            e.x,
            e.y,
            18,
            e.archetype === 'wisp' ? '#ff9d3b' : e.archetype === 'slime' ? '#6be687' : '#d7c6f5',
            3.0,
            2
          );
          // Drop gold!
          this.pickups.push({
            id: `drop-${e.id}`,
            x: e.x,
            y: e.y,
            kind: 'gold',
            value: e.archetype === 'stalker' ? 30 : 15,
            collected: false,
            bobPhase: Math.random() * 3,
          });
        } else {
          this.hitstopTimer = 0.032;
          this.trauma = Math.min(1, this.trauma + 0.2);
          this.sound.playHitEnemy(false);
          this.spawnParticles(e.x, e.y, 9, '#fff1b8', 2.4, 2);
        }
      }
    }

    // Breakable crates/barrels
    for (const b of this.breakables) {
      if (b.broken || p.slashHitIds.has(b.id)) continue;
      if (computeMeleeHit(p.x, p.y, p.slashAngle, b.x, b.y, 0.38, reach, halfArc)) {
        p.slashHitIds.add(b.id);
        b.broken = true;
        this.sound.playCrateBreak();
        this.spawnParticles(b.x, b.y, 12, '#a36e42', 2.6, 2, 2.2);
        if (Math.random() < 0.72) {
          this.pickups.push({
            id: `loot-${b.id}`,
            x: b.x,
            y: b.y,
            kind: Math.random() < 0.25 ? 'mana' : 'gold',
            value: Math.random() < 0.25 ? 20 : 10,
            collected: false,
            bobPhase: 0.4,
          });
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    let activeTokens = this.enemies.filter((e) => e.state !== 'ko' && e.hasToken).length;

    for (const e of this.enemies) {
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.state === 'ko') {
        e.koTimer = Math.max(0, e.koTimer - dt);
        continue;
      }

      e.hopTimer += dt;
      if (e.cooldownTimer > 0) e.cooldownTimer = Math.max(0, e.cooldownTimer - dt);

      if (e.state === 'windup') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          if (e.archetype === 'wisp') {
            this.spawnProjectile(e.x, e.y, e.targetAngle, 5.1, e.damage, false, '#ff8e38');
            this.sound.playSlash();
            e.state = 'recover';
            e.stateTimer = 0.42;
            e.cooldownTimer = 2.0;
            e.hasToken = false;
            activeTokens = Math.max(0, activeTokens - 1);
          } else {
            e.state = 'attack';
            e.stateTimer = e.archetype === 'stalker' ? 0.34 : 0.22;
            e.vx = Math.cos(e.targetAngle) * (e.archetype === 'stalker' ? 7.8 : 4.9);
            e.vy = Math.sin(e.targetAngle) * (e.archetype === 'stalker' ? 7.8 : 4.9);
          }
        }
        continue;
      }

      if (e.state === 'attack') {
        e.stateTimer -= dt;
        const res = resolveCircleGridCollision(
          e.x + e.vx * dt,
          e.y + e.vy * dt,
          e.radius,
          this.isTileBlocked
        );
        e.x = res.x;
        e.y = res.y;
        if (Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius + 0.08) {
          this.damagePlayer(e.damage, e.x, e.y);
        }
        if (e.stateTimer <= 0 || res.collided) {
          e.state = 'recover';
          e.stateTimer = 0.48;
          e.cooldownTimer = e.archetype === 'stalker' ? 1.85 : 1.35;
          e.hasToken = false;
          activeTokens = Math.max(0, activeTokens - 1);
        }
        continue;
      }

      if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
        continue;
      }

      const decision = computeEnemyDecision(e, p.x, p.y, activeTokens);
      if (decision.startWindup) {
        e.state = 'windup';
        e.stateTimer = e.archetype === 'stalker' ? 0.58 : e.archetype === 'wisp' ? 0.52 : 0.36;
        e.targetAngle = decision.chargeDirAngle ?? Math.atan2(p.y - e.y, p.x - e.x);
        if (!e.hasToken) {
          e.hasToken = true;
          activeTokens++;
        }
        this.sound.playEnemyTelegraph();
        continue;
      }

      e.state = decision.nextState;
      const res = resolveCircleGridCollision(
        e.x + decision.vx * dt,
        e.y + decision.vy * dt,
        e.radius,
        this.isTileBlocked
      );
      e.x = res.x;
      e.y = res.y;
      if (Math.hypot(decision.vx, decision.vy) > 0.1) {
        e.facing = vectorToDirection(decision.vx, decision.vy, e.facing);
      }

      // Soft contact bump
      if (Math.hypot(p.x - e.x, p.y - e.y) < p.radius + e.radius) {
        this.damagePlayer(Math.round(e.damage * 0.7), e.x, e.y);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (!pr.active) continue;
      pr.life -= dt;
      if (pr.life <= 0) {
        pr.active = false;
        continue;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (this.isTileBlocked(Math.floor(pr.x), Math.floor(pr.y))) {
        this.spawnParticles(pr.x, pr.y, 6, pr.color, 1.8, 2);
        pr.active = false;
        continue;
      }
      if (!pr.fromPlayer && Math.hypot(p.x - pr.x, p.y - pr.y) < p.radius + pr.radius) {
        this.damagePlayer(pr.damage, pr.x, pr.y);
        pr.active = false;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  private updateFloatingText(dt: number): void {
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
    }
  }

  private findNearestPrompt(): PromptInfo | null {
    const p = this.player;
    for (const lever of this.levers) {
      if (!lever.pulled && Math.hypot(p.x - (lever.tileX + 0.5), p.y - (lever.tileY + 0.5)) <= 1.65) {
        return { text: 'Pull Lever', key: 'E', worldX: lever.tileX + 0.5, worldY: lever.tileY - 0.1 };
      }
    }
    for (const chest of this.chests) {
      if (!chest.opened && Math.hypot(p.x - (chest.tileX + 0.5), p.y - (chest.tileY + 0.5)) <= 1.55) {
        return { text: 'Open Chest', key: 'E', worldX: chest.tileX + 0.5, worldY: chest.tileY - 0.1 };
      }
    }
    for (const door of this.doors) {
      if (!door.isOpen && door.kind === 'key') {
        const cx = door.tileX + door.width / 2;
        const cy = door.tileY + door.height / 2;
        if (Math.hypot(p.x - cx, p.y - cy) <= 1.95) {
          return {
            text: p.keys >= p.totalKeys ? 'Unlock Vault' : `Locked (${p.keys}/${p.totalKeys} Keys)`,
            key: 'E',
            worldX: cx,
            worldY: cy - 0.65,
          };
        }
      }
    }
    return null;
  }

  private render(): void {
    const ctx = this.ctx;
    const assets = this.assets;
    if (!assets) return;

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#181722';
    ctx.fillRect(0, 0, this.viewportW, this.viewportH);

    // Decaying trauma^2 camera shake
    const shakeAmt = this.trauma * this.trauma * 7;
    const shakeX = (Math.random() * 2 - 1) * shakeAmt;
    const shakeY = (Math.random() * 2 - 1) * shakeAmt;

    const tilePx = 16;
    ctx.save();
    ctx.translate(
      Math.round(this.viewportW / 2 + shakeX),
      Math.round(this.viewportH / 2 + shakeY)
    );
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.camX * tilePx), -Math.round(this.camY * tilePx));

    // 1. Pre-baked static Dungeon1.tmx layers
    ctx.drawImage(assets.staticBaseCanvas, 0, 0);

    // 2. Animated Tiled layers (viewport-culled for 60fps!)
    const halfViewW = this.viewportW / (2 * this.zoom) + 24;
    const halfViewH = this.viewportH / (2 * this.zoom) + 24;
    const camCenterPxX = this.camX * tilePx;
    const camCenterPxY = this.camY * tilePx;
    const ms = this.globalTime * 1000;
    for (const at of assets.animatedTiles) {
      if (
        at.x + 16 < camCenterPxX - halfViewW ||
        at.x > camCenterPxX + halfViewW ||
        at.y + 16 < camCenterPxY - halfViewH ||
        at.y > camCenterPxY + halfViewH
      ) {
        continue;
      }
      const img = assets.tilesetImages.get(at.tileset.image);
      if (!img) continue;
      let t = ms % at.totalDuration;
      let frameLocal = at.localId;
      for (const [fid, dur] of at.frames) {
        if (t < dur) {
          frameLocal = fid;
          break;
        }
        t -= dur;
      }
      if (at.opacity < 0.99) {
        ctx.save();
        ctx.globalAlpha = at.opacity;
        drawTiledTile(ctx, img, at.tileset, frameLocal, at.x, at.y, at.flipH, at.flipV, at.flipD);
        ctx.restore();
      } else {
        drawTiledTile(ctx, img, at.tileset, frameLocal, at.x, at.y, at.flipH, at.flipV, at.flipD);
      }
    }

    // 3. Live timed spike traps
    for (const trap of this.traps) {
      drawSpikeTrap(ctx, trap.tileX * 16, trap.tileY * 16, trap.state, this.globalTime);
    }

    // 4. Doors & gates
    for (const d of this.doors) {
      drawGateSprite(ctx, d.tileX * 16, d.tileY * 16, d.width, d.height, d.kind, d.openProgress);
    }

    // 5. Levers & Chests
    for (const lever of this.levers) {
      drawLeverSprite(ctx, lever.tileX * 16, lever.tileY * 16, lever.pulled);
    }
    for (const chest of this.chests) {
      drawChestSprite(ctx, chest.tileX * 16, chest.tileY * 16, chest.openProgress);
    }

    // 6. Pickups
    for (const item of this.pickups) {
      if (item.collected) continue;
      drawPickupSprite(ctx, item.kind, item.x * 16, item.y * 16, this.globalTime, item.bobPhase);
    }

    // 7. Enemy attack telegraph ground lines (before actors!)
    for (const e of this.enemies) {
      if (e.state === 'windup' && e.archetype === 'stalker') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 82, 72, 0.72)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(e.x * 16, e.y * 16);
        ctx.lineTo(
          (e.x + Math.cos(e.targetAngle) * 3.1) * 16,
          (e.y + Math.sin(e.targetAngle) * 3.1) * 16
        );
        ctx.stroke();
        ctx.restore();
      } else if (e.state === 'windup' && e.archetype === 'wisp') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 190, 74, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(e.x * 16, e.y * 16 - 3, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 8. Y-sorted actors (breakables, enemies, player)
    const drawList: Array<{ y: number; fn: () => void }> = [];

    for (const b of this.breakables) {
      if (b.broken) continue;
      drawList.push({
        y: b.y,
        fn: () => drawBreakable(ctx, b.kind, b.x * 16, b.y * 16, b.hitFlash),
      });
    }

    for (const e of this.enemies) {
      if (e.state === 'ko' && e.koTimer <= 0) continue;
      drawList.push({
        y: e.y,
        fn: () => drawEnemySprite(ctx, e, e.x * 16, e.y * 16, this.globalTime),
      });
    }

    if (this.phase !== 'title') {
      const p = this.player;
      const moving =
        Math.hypot(this.virtualMoveX, this.virtualMoveY) > 0.1 ||
        this.keysHeld.has('KeyA') ||
        this.keysHeld.has('KeyD') ||
        this.keysHeld.has('KeyW') ||
        this.keysHeld.has('KeyS') ||
        this.keysHeld.has('ArrowLeft') ||
        this.keysHeld.has('ArrowRight') ||
        this.keysHeld.has('ArrowUp') ||
        this.keysHeld.has('ArrowDown');
      drawList.push({
        y: p.y,
        fn: () => {
          drawPlayerSprite(
            ctx,
            p.x * 16,
            p.y * 16,
            p.facing,
            p.walkPhase,
            moving,
            p.dashTimer > 0,
            p.hitFlash,
            p.shieldTimer > 0,
            this.globalTime
          );
          if (p.slashTimer > 0) {
            drawSlashArc(
              ctx,
              p.x * 16,
              p.y * 16,
              p.slashAngle,
              1 - p.slashTimer / p.slashDuration
            );
          }
        },
      });
    }

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.fn();

    // 9. Projectiles
    for (const pr of this.projectiles) {
      if (!pr.active) continue;
      ctx.fillStyle = 'rgba(255, 130, 40, 0.35)';
      ctx.beginPath();
      ctx.arc(pr.x * 16, pr.y * 16, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x * 16, pr.y * 16, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff8c4';
      ctx.fillRect(Math.round(pr.x * 16) - 1, Math.round(pr.y * 16) - 1, 2, 2);
    }

    // 10. Pooled particles
    for (const pt of this.particles) {
      if (!pt.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x * 16 - pt.size / 2), Math.round(pt.y * 16 - pt.size / 2), pt.size, pt.size);
      ctx.restore();
    }

    // 11. Warm flickering torch/brazier glow pools (stamped cached sprite!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const light of this.lights) {
      const lx = light.x * 16;
      const ly = light.y * 16;
      const flick = 1 + Math.sin(this.globalTime * 7.5 + light.flickerPhase) * 0.07;
      const r = light.radius * 16 * flick;
      if (
        lx + r < camCenterPxX - halfViewW ||
        lx - r > camCenterPxX + halfViewW ||
        ly + r < camCenterPxY - halfViewH ||
        ly - r > camCenterPxY + halfViewH
      ) {
        continue;
      }
      ctx.globalAlpha = light.intensity;
      ctx.drawImage(this.warmGlowCanvas, lx - r, ly - r, r * 2, r * 2);
    }
    // Relic emerald halo
    if (!this.player.hasRelic) {
      const rx = 34.5 * 16;
      const ry = 5.5 * 16;
      ctx.globalAlpha = 0.34;
      ctx.drawImage(this.emeraldGlowCanvas, rx - 54, ry - 54, 108, 108);
    }
    ctx.restore();

    // 12. World-space [E] interact badge
    if (this.phase === 'playing' && this.activePrompt) {
      const { worldX, worldY, key } = this.activePrompt;
      const bx = Math.round(worldX * 16);
      const by = Math.round(worldY * 16 - 10 + Math.sin(this.globalTime * 6) * 1.5);
      ctx.fillStyle = '#29180d';
      ctx.fillRect(bx - 7, by - 7, 14, 12);
      ctx.fillStyle = '#e6d5ad';
      ctx.fillRect(bx - 6, by - 6, 12, 10);
      ctx.fillStyle = '#2c1b0e';
      ctx.font = 'bold 7px Silkscreen, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(key, bx, by - 0.5);
    }

    // 13. Floating combat/loot text
    ctx.font = 'bold 7px Silkscreen, monospace';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = '#140f0c';
      ctx.fillText(ft.text, Math.round(ft.x * 16) + 1, Math.round(ft.y * 16) + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x * 16), Math.round(ft.y * 16));
      ctx.restore();
    }

    ctx.restore();

    // Subtle cached atmospheric vignette + low-HP crimson edge cue
    const vc = this.phase === 'title' ? this.vignetteTitleCanvas : this.vignettePlayCanvas;
    if (vc) ctx.drawImage(vc, 0, 0);

    if (this.phase === 'playing' && this.player.hp <= 30) {
      const pulse = 0.14 + 0.08 * Math.sin(this.globalTime * 6);
      ctx.fillStyle = `rgba(190, 32, 32, ${pulse * 0.45})`;
      ctx.fillRect(0, 0, this.viewportW, this.viewportH);
    }
  }

  private renderMinimap(): void {
    const mc = this.minimapCanvas;
    if (!mc || !this.grid || !this.showMinimap || this.phase !== 'playing') return;
    const ctx = mc.getContext('2d');
    if (!ctx) return;
    const s = 3; // 3px per tile => 114 x 84
    if (mc.width !== this.grid.width * s || mc.height !== this.grid.height * s) {
      mc.width = this.grid.width * s;
      mc.height = this.grid.height * s;
    }

    ctx.fillStyle = '#18151f';
    ctx.fillRect(0, 0, mc.width, mc.height);

    for (let y = 0; y < this.grid.height; y++) {
      for (let x = 0; x < this.grid.width; x++) {
        const idx = y * this.grid.width + x;
        if (this.grid.walkable[idx]) {
          ctx.fillStyle = '#6c738a';
          ctx.fillRect(x * s, y * s, s, s);
        } else if (this.grid.water[idx]) {
          ctx.fillStyle = '#2d6ea3';
          ctx.fillRect(x * s, y * s, s, s);
        }
      }
    }

    // Closed doors
    for (const d of this.doors) {
      if (!d.isOpen) {
        ctx.fillStyle = d.kind === 'key' ? '#e8b941' : '#8a9bbf';
        ctx.fillRect(d.tileX * s, d.tileY * s, d.width * s, d.height * s);
      }
    }
    // Unopened chests
    for (const c of this.chests) {
      if (!c.opened) {
        ctx.fillStyle = '#e09a38';
        ctx.fillRect(c.tileX * s, c.tileY * s, s, s);
      }
    }
    // Keys & Relic
    for (const item of this.pickups) {
      if (item.collected) continue;
      if (item.kind === 'key') {
        ctx.fillStyle = '#ffe66d';
        ctx.fillRect(Math.floor(item.x) * s, Math.floor(item.y) * s, s, s);
      } else if (item.kind === 'relic') {
        ctx.fillStyle = '#6bffad';
        ctx.fillRect(Math.floor(item.x) * s - 1, Math.floor(item.y) * s - 1, s + 2, s + 2);
      }
    }
    // Enemies
    for (const e of this.enemies) {
      if (e.state === 'ko') continue;
      ctx.fillStyle = '#eb5449';
      ctx.fillRect(Math.floor(e.x) * s, Math.floor(e.y) * s, s, s);
    }
    // Player
    ctx.fillStyle = '#53ff96';
    ctx.fillRect(Math.floor(this.player.x) * s - 1, Math.floor(this.player.y) * s - 1, s + 1, s + 1);
  }

  private emitHud(force: boolean): void {
    const score = this.currentScore();
    const leversPulled = this.levers.filter((l) => l.pulled).length;
    const chestsOpened = this.chests.filter((c) => c.opened).length;
    const objectiveText = this.player.hasRelic
      ? 'Verdant Relic Recovered'
      : this.player.keys >= this.player.totalKeys
      ? 'Unlock the NE Vault Door'
      : `Find Keys (${this.player.keys}/${this.player.totalKeys}) · Pull Lever`;

    const hp = Math.round(this.player.hp);
    const hpGhost = Math.round(this.player.hpGhost);
    const mana = Math.round(this.player.mana);
    const stamina = Math.round(this.player.stamina);
    const interactPrompt = this.activePrompt ? `${this.activePrompt.text} [${this.activePrompt.key}]` : null;
    const shieldCd = Math.round(Math.min(1, this.player.shieldCooldown / 4.2) * 20) / 20;
    const dashCd = Math.round(Math.min(1, this.player.dashCooldown / 0.52) * 20) / 20;
    const slashCd = Math.round(Math.min(1, this.player.slashCooldown / 0.29) * 20) / 20;

    const sig = [
      this.phase,
      hp,
      hpGhost,
      mana,
      stamina,
      this.player.gold,
      this.player.keys,
      this.player.potions,
      chestsOpened,
      leversPulled,
      this.defeatedCount,
      this.player.hasRelic,
      score,
      Math.floor(this.elapsedSec),
      this.sound.isMuted(),
      this.showMinimap,
      this.player.shieldTimer > 0,
      shieldCd,
      dashCd,
      slashCd,
      this.bannerText ?? '',
      interactPrompt ?? '',
    ].join('|');

    if (!force && sig === this.lastHudSignature) return;
    this.lastHudSignature = sig;

    this.onHudUpdate({
      phase: this.phase,
      hp,
      maxHp: this.player.maxHp,
      hpGhost,
      mana,
      maxMana: this.player.maxMana,
      stamina,
      maxStamina: this.player.maxStamina,
      gold: this.player.gold,
      keys: this.player.keys,
      totalKeys: this.player.totalKeys,
      potions: this.player.potions,
      chestsOpened,
      totalChests: this.chests.length,
      leversPulled,
      totalLevers: this.levers.length,
      enemiesDefeated: this.defeatedCount,
      totalEnemies: this.enemies.length,
      hasRelic: this.player.hasRelic,
      score,
      bestScore: Math.max(this.bestScore, score),
      elapsedSec: this.elapsedSec,
      damageTaken: this.player.damageTaken,
      stars: computeVictoryStars({
        elapsedSec: this.elapsedSec,
        damageTaken: this.player.damageTaken,
        chestsOpened,
        totalChests: this.chests.length,
      }),
      muted: this.sound.isMuted(),
      showMinimap: this.showMinimap,
      shieldActive: this.player.shieldTimer > 0,
      shieldCooldownRatio: shieldCd,
      dashCooldownRatio: dashCd,
      slashCooldownRatio: slashCd,
      bannerText: this.bannerText,
      interactPrompt,
      objectiveText,
    });
  }
}
