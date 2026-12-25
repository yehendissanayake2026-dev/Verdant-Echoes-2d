import type { Direction, EnemyDef } from './types';

/**
 * Crisp 16x16 pixel-art actors painted directly on the canvas pixel grid
 * matching the CraftPix dungeon palette and dark #1b1721 ink outlines.
 */

export function drawPlayerSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  facing: Direction,
  walkPhase: number,
  moving: boolean,
  dashing: boolean,
  hitFlash: number,
  shieldActive: boolean,
  time: number
): void {
  const bob = moving ? Math.round(Math.abs(Math.sin(walkPhase * 9)) * -2) : Math.round(Math.sin(time * 3) * 0.6);
  const footSwing = moving ? Math.round(Math.sin(walkPhase * 9) * 2) : 0;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Ground contact shadow
  ctx.fillStyle = 'rgba(15, 12, 22, 0.45)';
  ctx.fillRect(-5, 4, 10, 3);

  // Dash afterimage shimmer
  if (dashing) {
    ctx.globalAlpha = 0.72;
  }

  // Boots
  ctx.fillStyle = '#3a2213';
  ctx.fillRect(-4 + (facing === 'left' || facing === 'right' ? footSwing : 0), 2 + (facing === 'up' || facing === 'down' ? -footSwing * 0.4 : 0), 3, 3);
  ctx.fillRect(1 - (facing === 'left' || facing === 'right' ? footSwing : 0), 2 + (facing === 'up' || facing === 'down' ? footSwing * 0.4 : 0), 3, 3);

  // Cloak / body outline
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#1b2029';
  ctx.fillRect(-5, -5 + bob, 10, 8);

  // Emerald ranger tunic (matches character_panel.png portrait!)
  ctx.fillStyle = hitFlash > 0 ? '#fff6d6' : '#358c5d';
  ctx.fillRect(-4, -4 + bob, 8, 6);
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#53b87e';
  ctx.fillRect(-3, -4 + bob, 6, 3);

  // Leather belt & buckle
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#633c1e';
  ctx.fillRect(-4, 0 + bob, 8, 2);
  ctx.fillStyle = '#e5c15d';
  ctx.fillRect(-1, 0 + bob, 2, 2);

  // Head outline
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#241712';
  ctx.fillRect(-5, -13 + bob, 10, 9);

  // Skin
  ctx.fillStyle = hitFlash > 0 ? '#fff6d6' : '#e6b18a';
  ctx.fillRect(-4, -10 + bob, 8, 5);

  // Dark chestnut hair matching character_panel.png
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#4a332a';
  ctx.fillRect(-4, -12 + bob, 8, 3);
  ctx.fillRect(-5, -11 + bob, 2, 4);
  ctx.fillRect(3, -11 + bob, 2, 4);
  if (facing === 'up') {
    ctx.fillRect(-4, -10 + bob, 8, 5);
  }
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : '#6a4b3f';
  ctx.fillRect(-2, -12 + bob, 4, 1);

  // Bright blue eyes matching character_panel.png
  if (facing !== 'up' && hitFlash <= 0) {
    const ex = facing === 'left' ? -1 : facing === 'right' ? 1 : 0;
    ctx.fillStyle = '#255fb8';
    ctx.fillRect(-3 + ex, -8 + bob, 2, 2);
    ctx.fillRect(1 + ex, -8 + bob, 2, 2);
    ctx.fillStyle = '#b4e4ff';
    ctx.fillRect(-3 + ex, -8 + bob, 1, 1);
    ctx.fillRect(1 + ex, -8 + bob, 1, 1);
  }

  // Sheathed/held pixel blade
  if (facing === 'right' || facing === 'down') {
    ctx.fillStyle = '#212633';
    ctx.fillRect(4, -5 + bob, 3, 6);
    ctx.fillStyle = '#c9d7e8';
    ctx.fillRect(5, -6 + bob, 2, 5);
    ctx.fillStyle = '#c9933c';
    ctx.fillRect(4, -1 + bob, 3, 1);
  } else if (facing === 'left') {
    ctx.fillStyle = '#212633';
    ctx.fillRect(-7, -5 + bob, 3, 6);
    ctx.fillStyle = '#c9d7e8';
    ctx.fillRect(-7, -6 + bob, 2, 5);
    ctx.fillStyle = '#c9933c';
    ctx.fillRect(-7, -1 + bob, 3, 1);
  }

  // Verdant Shield ring aura when active
  if (shieldActive) {
    ctx.strokeStyle = time % 0.16 < 0.08 ? '#72f0aa' : '#3ec77e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -4 + bob, 11 + Math.sin(time * 16) * 0.8, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawEnemySprite(
  ctx: CanvasRenderingContext2D,
  e: EnemyDef,
  px: number,
  py: number,
  time: number
): void {
  ctx.save();
  ctx.translate(Math.round(px), Math.round(py));

  if (e.state === 'ko') {
    const t = Math.max(0, e.koTimer / 0.35);
    ctx.globalAlpha = t;
    ctx.scale(1 + (1 - t) * 0.4, t);
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 12, 22, 0.4)';
  ctx.fillRect(-5, 3, 10, 3);

  const flash = e.hitFlash > 0;
  const windupPulse = e.state === 'windup' && Math.floor(time * 18) % 2 === 0;

  if (e.archetype === 'slime') {
    const hop = Math.abs(Math.sin(e.hopTimer * Math.PI * 2.2));
    const sy = e.state === 'windup' ? 0.72 : 0.9 + hop * 0.22;
    const sx = e.state === 'windup' ? 1.28 : 1.08 - hop * 0.14;
    const lift = e.state === 'chase' ? Math.round(hop * -3) : 0;
    ctx.translate(0, lift);
    ctx.scale(sx, sy);

    ctx.fillStyle = flash ? '#ffffff' : windupPulse ? '#f2ff9e' : '#182b1e';
    ctx.fillRect(-6, -7, 12, 10);
    ctx.fillStyle = flash ? '#fff6d6' : windupPulse ? '#d2f060' : '#409958';
    ctx.fillRect(-5, -6, 10, 8);
    ctx.fillStyle = flash ? '#ffffff' : '#7ae086';
    ctx.fillRect(-4, -5, 5, 3);
    // Cute menacing eyes
    ctx.fillStyle = '#182b1e';
    ctx.fillRect(-3, -2, 2, 2);
    ctx.fillRect(1, -2, 2, 2);
  } else if (e.archetype === 'wisp') {
    const hover = Math.round(Math.sin(time * 5 + e.homeX) * 2.5);
    ctx.translate(0, hover - 4);
    // Outer ember halo
    ctx.fillStyle = windupPulse ? 'rgba(255, 196, 80, 0.55)' : 'rgba(240, 118, 52, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, windupPulse ? 10 : 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = flash ? '#ffffff' : '#3a1516';
    ctx.fillRect(-5, -6, 10, 10);
    ctx.fillStyle = flash ? '#fff6d6' : windupPulse ? '#fff2a6' : '#e8682c';
    ctx.fillRect(-4, -5, 8, 8);
    ctx.fillStyle = flash ? '#ffffff' : '#ffc94d';
    ctx.fillRect(-2, -3, 4, 4);
    // Flame crest
    ctx.fillStyle = '#ff9838';
    ctx.fillRect(-2, -8 - (Math.floor(time * 10) % 2), 4, 3);
    ctx.fillStyle = '#290d11';
    ctx.fillRect(-2, -1, 1, 2);
    ctx.fillRect(1, -1, 1, 2);
  } else {
    // Crypt Stalker (armored skeleton charger)
    const bob = e.state === 'chase' ? Math.round(Math.sin(time * 14) * 1.2) : 0;
    const crouch = e.state === 'windup' ? 2 : 0;
    ctx.fillStyle = flash ? '#ffffff' : '#1b1724';
    ctx.fillRect(-5, -12 + bob + crouch, 10, 14 - crouch);
    // Ribcage / purple mantle
    ctx.fillStyle = flash ? '#fff6d6' : windupPulse ? '#ff6454' : '#6f427d';
    ctx.fillRect(-4, -5 + bob + crouch, 8, 7 - crouch);
    ctx.fillStyle = '#2c1e36';
    ctx.fillRect(-4, 1, 8, 2);
    // Skull
    ctx.fillStyle = flash ? '#ffffff' : '#e4ddd0';
    ctx.fillRect(-4, -11 + bob + crouch, 8, 6);
    // Glowing crimson eyes
    ctx.fillStyle = windupPulse || e.state === 'attack' ? '#ff3333' : '#ff6b4a';
    ctx.fillRect(-3, -8 + bob + crouch, 2, 2);
    ctx.fillRect(1, -8 + bob + crouch, 2, 2);
    // Spear / blade crest
    ctx.fillStyle = '#a9b5cc';
    ctx.fillRect(4, -9 + bob + crouch, 2, 10);
  }

  ctx.restore();

  // Enemy mini health bar (only when damaged and alive)
  if (e.state !== 'ko' && e.hp < e.maxHp) {
    const bw = 14;
    const bx = Math.round(px - bw / 2);
    const by = Math.round(py - 18);
    ctx.fillStyle = '#1b130d';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
    ctx.fillStyle = '#4e1f1f';
    ctx.fillRect(bx, by, bw, 2);
    ctx.fillStyle = '#e04f47';
    ctx.fillRect(bx, by, Math.max(1, Math.round((e.hp / e.maxHp) * bw)), 2);
  }
}

export function drawPickupSprite(
  ctx: CanvasRenderingContext2D,
  kind: 'gold' | 'key' | 'potion' | 'mana' | 'relic',
  x: number,
  y: number,
  time: number,
  bobPhase: number
): void {
  const bob = Math.round(Math.sin(time * 4.2 + bobPhase) * 1.8);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  ctx.fillStyle = 'rgba(15, 12, 22, 0.35)';
  ctx.fillRect(-4, 3, 8, 2);

  if (kind === 'gold') {
    ctx.fillStyle = '#3b240c';
    ctx.fillRect(-3, -3 + bob, 6, 6);
    ctx.fillStyle = '#f2be3d';
    ctx.fillRect(-2, -2 + bob, 4, 4);
    ctx.fillStyle = '#fff0a1';
    ctx.fillRect(-2, -2 + bob, 2, 2);
  } else if (kind === 'key') {
    ctx.fillStyle = '#3b240c';
    ctx.fillRect(-5, -3 + bob, 10, 6);
    ctx.fillStyle = '#f5c242';
    ctx.fillRect(-4, -2 + bob, 3, 4);
    ctx.fillRect(-1, -1 + bob, 5, 2);
    ctx.fillRect(2, 1 + bob, 2, 2);
    ctx.fillStyle = '#fff5b8';
    ctx.fillRect(-3, -1 + bob, 1, 2);
  } else if (kind === 'potion' || kind === 'mana') {
    const body = kind === 'potion' ? '#d94141' : '#3d8be8';
    const shine = kind === 'potion' ? '#ff9d9d' : '#a8d5ff';
    ctx.fillStyle = '#241a29';
    ctx.fillRect(-4, -4 + bob, 8, 8);
    ctx.fillStyle = '#c9b38c';
    ctx.fillRect(-2, -5 + bob, 4, 2);
    ctx.fillStyle = body;
    ctx.fillRect(-3, -2 + bob, 6, 5);
    ctx.fillStyle = shine;
    ctx.fillRect(-2, -1 + bob, 2, 2);
  } else {
    // Verdant Relic (glowing emerald heart crystal!)
    const pulse = 0.5 + 0.5 * Math.sin(time * 5);
    ctx.fillStyle = `rgba(92, 240, 152, ${0.26 + pulse * 0.22})`;
    ctx.beginPath();
    ctx.arc(0, -3 + bob, 10 + pulse * 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#123823';
    ctx.fillRect(-5, -9 + bob, 10, 12);
    ctx.fillStyle = '#2eb86a';
    ctx.fillRect(-4, -8 + bob, 8, 10);
    ctx.fillStyle = '#8affb6';
    ctx.fillRect(-2, -7 + bob, 4, 5);
    ctx.fillStyle = '#effff3';
    ctx.fillRect(-1, -6 + bob, 2, 2);
    ctx.fillStyle = '#e8c454';
    ctx.fillRect(-5, 2 + bob, 10, 2);
  }

  ctx.restore();
}

export function drawSlashArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  progress: number
): void {
  const alpha = Math.max(0, 1 - progress);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y - 3));
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;

  const spread = 1.25;
  const start = -spread * 0.65 + progress * 0.35;
  const end = spread * 0.65 + progress * 0.35;

  ctx.strokeStyle = '#7effb8';
  ctx.lineWidth = 5 * (1 - progress * 0.5);
  ctx.beginPath();
  ctx.arc(0, 0, 16, start, end);
  ctx.stroke();

  ctx.strokeStyle = '#f2fff7';
  ctx.lineWidth = 2.5 * (1 - progress * 0.4);
  ctx.beginPath();
  ctx.arc(0, 0, 17, start + 0.08, end - 0.05);
  ctx.stroke();

  ctx.restore();
}

export function drawBreakable(
  ctx: CanvasRenderingContext2D,
  kind: 'crate' | 'barrel',
  x: number,
  y: number,
  hitFlash: number
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.fillStyle = 'rgba(15,12,22,0.4)';
  ctx.fillRect(-6, 4, 12, 3);

  const flash = hitFlash > 0;
  if (kind === 'crate') {
    ctx.fillStyle = flash ? '#ffffff' : '#2a180d';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.fillStyle = flash ? '#fff6d6' : '#8a5934';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.fillStyle = flash ? '#ffffff' : '#633c1f';
    ctx.fillRect(-5, -1, 10, 2);
    ctx.fillRect(-1, -5, 2, 10);
    ctx.fillStyle = '#ad7549';
    ctx.fillRect(-5, -5, 10, 1);
  } else {
    ctx.fillStyle = flash ? '#ffffff' : '#2a180d';
    ctx.fillRect(-5, -7, 10, 13);
    ctx.fillStyle = flash ? '#fff6d6' : '#7d4f2e';
    ctx.fillRect(-4, -6, 8, 11);
    ctx.fillStyle = '#47566e';
    ctx.fillRect(-4, -4, 8, 2);
    ctx.fillRect(-4, 2, 8, 2);
    ctx.fillStyle = '#9e6840';
    ctx.fillRect(-2, -6, 2, 11);
  }
  ctx.restore();
}

export function drawSpikeTrap(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  state: 'idle' | 'telegraph' | 'active',
  time: number
): void {
  ctx.save();
  ctx.translate(Math.round(px), Math.round(py));

  // Stone plate inset
  ctx.fillStyle = state === 'telegraph' ? '#523438' : '#3a3b4f';
  ctx.fillRect(1, 1, 14, 14);
  ctx.fillStyle = '#252636';
  ctx.fillRect(2, 2, 12, 12);

  const offsets = [
    [4, 4],
    [10, 4],
    [4, 10],
    [10, 10],
  ];

  for (const [ox, oy] of offsets) {
    if (state === 'idle') {
      ctx.fillStyle = '#181826';
      ctx.fillRect(ox - 1, oy - 1, 3, 3);
      ctx.fillStyle = '#6c728a';
      ctx.fillRect(ox, oy, 1, 1);
    } else if (state === 'telegraph') {
      const vib = Math.sin(time * 40) > 0 ? 1 : 0;
      ctx.fillStyle = '#181826';
      ctx.fillRect(ox - 1, oy - 2, 3, 4);
      ctx.fillStyle = vib ? '#ff8b66' : '#a8b5cf';
      ctx.fillRect(ox, oy - 2, 1, 3);
    } else {
      ctx.fillStyle = '#181826';
      ctx.fillRect(ox - 1, oy - 6, 3, 8);
      ctx.fillStyle = '#9aa8c4';
      ctx.fillRect(ox, oy - 6, 1, 7);
      ctx.fillStyle = '#e8f0ff';
      ctx.fillRect(ox, oy - 6, 1, 2);
    }
  }

  ctx.restore();
}

export function drawChestSprite(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  openProgress: number
): void {
  ctx.save();
  ctx.translate(Math.round(px), Math.round(py));
  ctx.fillStyle = 'rgba(15, 12, 22, 0.42)';
  ctx.fillRect(1, 11, 14, 4);

  // Chest body
  ctx.fillStyle = '#24160e';
  ctx.fillRect(1, 3, 14, 11);
  ctx.fillStyle = '#8b5732';
  ctx.fillRect(2, 7, 12, 6);
  ctx.fillStyle = '#5a739c';
  ctx.fillRect(2, 7, 2, 6);
  ctx.fillRect(12, 7, 2, 6);

  if (openProgress > 0.2) {
    // Glowing gold interior
    ctx.fillStyle = '#f2be3d';
    ctx.fillRect(3, 6, 10, 3);
    ctx.fillStyle = '#fff0a1';
    ctx.fillRect(5, 6, 6, 1);
    // Open lid lifted up
    const lift = Math.round(openProgress * 3);
    ctx.fillStyle = '#24160e';
    ctx.fillRect(1, 1 - lift, 14, 5);
    ctx.fillStyle = '#a66b3f';
    ctx.fillRect(2, 2 - lift, 12, 3);
    ctx.fillStyle = '#6c87b5';
    ctx.fillRect(2, 2 - lift, 2, 3);
    ctx.fillRect(12, 2 - lift, 2, 3);
  } else {
    // Closed lid
    ctx.fillStyle = '#a66b3f';
    ctx.fillRect(2, 4, 12, 4);
    ctx.fillStyle = '#6c87b5';
    ctx.fillRect(2, 4, 2, 4);
    ctx.fillRect(12, 4, 2, 4);
    // Brass lock clasp
    ctx.fillStyle = '#f2be3d';
    ctx.fillRect(7, 6, 2, 3);
  }

  ctx.restore();
}

export function drawLeverSprite(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  pulled: boolean
): void {
  ctx.save();
  ctx.translate(Math.round(px), Math.round(py));

  // Stone/iron base
  ctx.fillStyle = '#1b1d29';
  ctx.fillRect(3, 10, 10, 5);
  ctx.fillStyle = '#68748f';
  ctx.fillRect(4, 11, 8, 3);

  // Lever shaft & handle
  ctx.strokeStyle = '#c8d1e0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, 11);
  ctx.lineTo(pulled ? 12 : 4, 4);
  ctx.stroke();

  ctx.fillStyle = pulled ? '#59e08e' : '#e05b4d';
  ctx.fillRect(pulled ? 10 : 2, 2, 4, 4);

  ctx.restore();
}

export function drawGateSprite(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  widthTiles: number,
  heightTiles: number,
  kind: 'lever' | 'key',
  openProgress: number
): void {
  if (openProgress >= 0.99) return;
  const w = widthTiles * 16;
  const h = heightTiles * 16;
  const raised = Math.round(h * openProgress);

  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, w, h);
  ctx.clip();

  ctx.translate(Math.round(px), Math.round(py - raised));
  // Dark frame
  ctx.fillStyle = kind === 'key' ? 'rgba(61, 41, 20, 0.92)' : 'rgba(26, 30, 44, 0.9)';
  ctx.fillRect(0, 0, w, h);

  if (kind === 'lever') {
    // Iron portcullis bars
    for (let x = 2; x < w; x += 5) {
      ctx.fillStyle = '#202638';
      ctx.fillRect(x - 1, 0, 4, h);
      ctx.fillStyle = '#7385a8';
      ctx.fillRect(x, 0, 2, h);
    }
    ctx.fillStyle = '#536280';
    ctx.fillRect(0, Math.floor(h * 0.3), w, 3);
    ctx.fillRect(0, Math.floor(h * 0.68), w, 3);
  } else {
    // Heavy oak vault door with brass keyhole
    ctx.fillStyle = '#704422';
    ctx.fillRect(1, 1, w - 2, h - 2);
    ctx.fillStyle = '#996033';
    for (let x = 3; x < w - 3; x += 5) {
      ctx.fillRect(x, 2, 3, h - 4);
    }
    ctx.fillStyle = '#332010';
    ctx.fillRect(0, 0, w, 2);
    ctx.fillRect(0, h - 2, w, 2);
    // Brass lock plate
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    ctx.fillStyle = '#f2be3d';
    ctx.fillRect(cx - 3, cy - 3, 6, 7);
    ctx.fillStyle = '#29170a';
    ctx.fillRect(cx - 1, cy - 1, 2, 3);
  }

  ctx.restore();
}
