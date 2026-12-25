import React from 'react';

export interface SpriteRect {
  src: string;
  sheetW: number;
  sheetH: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const ICONS = { src: '/assets/ui/Icons.png', sheetW: 96, sheetH: 304 };
const CHAR_PANEL = { src: '/assets/ui/character_panel.png', sheetW: 192, sheetH: 160 };

export const UI_SPRITES = {
  portraitFrame: { ...CHAR_PANEL, x: 2, y: 2, w: 84, h: 30 },
  skull: { ...ICONS, x: 3, y: 2, w: 11, h: 11 },
  chest: { ...ICONS, x: 34, y: 3, w: 12, h: 11 },
  key: { ...ICONS, x: 66, y: 5, w: 12, h: 8 },
  coin: { ...ICONS, x: 19, y: 147, w: 10, h: 10 },
  leaf: { ...ICONS, x: 67, y: 82, w: 10, h: 12 },
  potionRed: { ...ICONS, x: 51, y: 274, w: 9, h: 12 },
  soundOn: { ...ICONS, x: 1, y: 35, w: 13, h: 11 },
  soundOff: { ...ICONS, x: 84, y: 19, w: 7, h: 11 },
  pause: { ...ICONS, x: 36, y: 35, w: 9, h: 11 },
  play: { ...ICONS, x: 20, y: 35, w: 9, h: 11 },
  skillSlash: { ...ICONS, x: 1, y: 289, w: 14, h: 14 },
  skillDash: { ...ICONS, x: 17, y: 289, w: 14, h: 14 },
  skillShield: { ...ICONS, x: 33, y: 289, w: 14, h: 14 },
  skillRelic: { ...ICONS, x: 49, y: 289, w: 14, h: 14 },
} satisfies Record<string, SpriteRect>;

interface SpriteSliceProps {
  sprite: SpriteRect;
  scale?: number;
  className?: string;
  alt?: string;
}

export const SpriteSlice: React.FC<SpriteSliceProps> = ({
  sprite,
  scale = 2,
  className = '',
  alt = '',
}) => {
  return (
    <span
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={`inline-block shrink-0 pixel-art ${className}`}
      style={{
        width: sprite.w * scale,
        height: sprite.h * scale,
        backgroundImage: `url(${sprite.src})`,
        backgroundSize: `${sprite.sheetW * scale}px ${sprite.sheetH * scale}px`,
        backgroundPosition: `${-sprite.x * scale}px ${-sprite.y * scale}px`,
        backgroundRepeat: 'no-repeat',
      }}
    />
  );
};
