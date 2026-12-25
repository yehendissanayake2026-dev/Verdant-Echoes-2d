import type { DungeonMapData, TiledTileset } from './types';
import { decodeGid } from './rules';

export interface LoadedDungeonAssets {
  map: DungeonMapData;
  tilesetImages: Map<string, HTMLImageElement>;
  /** Pre-baked static tile canvas at native 16px/tile resolution */
  staticBaseCanvas: HTMLCanvasElement;
  /** Animated tiles positioned across all layers (rendered live each frame) */
  animatedTiles: Array<{
    layerIndex: number;
    opacity: number;
    x: number;
    y: number;
    tileset: TiledTileset;
    localId: number;
    flipH: boolean;
    flipV: boolean;
    flipD: boolean;
    frames: Array<[number, number]>;
    totalDuration: number;
  }>;
  /** Layer list used for light extraction */
  lightPositions: Array<{ x: number; y: number; size: 'small' | 'large' }>;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

export function findTileset(map: DungeonMapData, gid: number): TiledTileset | null {
  for (let i = map.tilesets.length - 1; i >= 0; i--) {
    const ts = map.tilesets[i];
    if (gid >= ts.firstgid && gid < ts.firstgid + ts.tilecount) return ts;
  }
  return null;
}

export function drawTiledTile(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  ts: TiledTileset,
  localId: number,
  destX: number,
  destY: number,
  flipH: boolean,
  flipV: boolean,
  flipD: boolean
): void {
  const tw = ts.tilewidth;
  const th = ts.tileheight;
  const sx = (localId % ts.columns) * tw;
  const sy = Math.floor(localId / ts.columns) * th;

  if (!flipH && !flipV && !flipD) {
    ctx.drawImage(img, sx, sy, tw, th, destX, destY, tw, th);
    return;
  }

  ctx.save();
  ctx.translate(destX + tw / 2, destY + th / 2);
  if (flipD) {
    ctx.transform(0, 1, 1, 0, 0, 0);
  }
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.drawImage(img, sx, sy, tw, th, -tw / 2, -th / 2, tw, th);
  ctx.restore();
}

export async function loadDungeonAssets(): Promise<LoadedDungeonAssets> {
  const res = await fetch('/assets/dungeon/dungeon1.json');
  if (!res.ok) throw new Error('Could not load dungeon1.json');
  const map = (await res.json()) as DungeonMapData;

  const tilesetImages = new Map<string, HTMLImageElement>();
  const uniqueImages = Array.from(new Set(map.tilesets.map((ts) => ts.image)));
  await Promise.all(
    uniqueImages.map(async (filename) => {
      const img = await loadImage(`/assets/dungeon/tiled/${filename}`);
      tilesetImages.set(filename, img);
    })
  );

  // Bake static base canvas at native pixel resolution (width*16 x height*16)
  const staticBaseCanvas = document.createElement('canvas');
  staticBaseCanvas.width = map.width * map.tileSize;
  staticBaseCanvas.height = map.height * map.tileSize;
  const ctx = staticBaseCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Deep slate cavern void behind map
  ctx.fillStyle = '#181722';
  ctx.fillRect(0, 0, staticBaseCanvas.width, staticBaseCanvas.height);

  const animatedTiles: LoadedDungeonAssets['animatedTiles'] = [];
  const lightPositions: LoadedDungeonAssets['lightPositions'] = [];
  const lightSeen = new Set<string>();

  for (let layerIndex = 0; layerIndex < map.layers.length; layerIndex++) {
    const layer = map.layers[layerIndex];
    const isTrapLayer = layer.name === 'traps';

    for (const [tx, ty, rawGid] of layer.tiles) {
      const { gid, flipH, flipV, flipD } = decodeGid(rawGid);
      if (gid === 0) continue;
      const ts = findTileset(map, gid);
      if (!ts) continue;
      const img = tilesetImages.get(ts.image);
      if (!img) continue;
      const localId = gid - ts.firstgid;

      // Record glowing fire light centers from the Lights layer (one per 4x4 cluster)
      if (layer.name === 'Lights') {
        const key = `${Math.floor(tx / 4)},${Math.floor(ty / 4)}`;
        if (!lightSeen.has(key) && (ts.name === 'fire_animation' || ts.name === 'fire_animation2')) {
          lightSeen.add(key);
          lightPositions.push({
            x: tx + 0.5,
            y: ty + 0.5,
            size: ts.name === 'fire_animation' ? 'large' : 'small',
          });
        }
      }

      // Skip baking animated trap layer — our live Trap system controls exact state timing
      if (isTrapLayer) continue;

      const anim = ts.animations[String(localId)];
      if (anim && anim.length > 0) {
        const totalDuration = anim.reduce((sum, [, dur]) => sum + dur, 0);
        animatedTiles.push({
          layerIndex,
          opacity: layer.opacity,
          x: tx * map.tileSize,
          y: ty * map.tileSize,
          tileset: ts,
          localId,
          flipH,
          flipV,
          flipD,
          frames: anim,
          totalDuration: Math.max(100, totalDuration),
        });
      } else {
        ctx.save();
        ctx.globalAlpha = layer.opacity;
        drawTiledTile(
          ctx,
          img,
          ts,
          localId,
          tx * map.tileSize,
          ty * map.tileSize,
          flipH,
          flipV,
          flipD
        );
        ctx.restore();
      }
    }
  }

  return {
    map,
    tilesetImages,
    staticBaseCanvas,
    animatedTiles,
    lightPositions,
  };
}
