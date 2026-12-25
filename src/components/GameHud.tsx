import React from 'react';
import { Gamepad2, Map as MapIcon, RotateCcw } from 'lucide-react';
import type { HudSnapshot } from '../game/types';
import { MobileControls } from './MobileControls';
import { SpriteSlice, UI_SPRITES } from './SpriteSlice';

interface GameHudProps {
  hud: HudSnapshot;
  minimapRef: React.RefObject<HTMLCanvasElement | null>;
  showTouchControls: boolean;
  onToggleTouchControls: () => void;
  onVirtualMove: (x: number, y: number) => void;
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onToggleMute: () => void;
  onToggleMinimap: () => void;
  onPause: () => void;
  onAction: (action: 'slash' | 'dash' | 'shield' | 'potion' | 'interact') => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  minimapRef,
  showTouchControls,
  onToggleTouchControls,
  onVirtualMove,
  onStart,
  onResume,
  onRestart,
  onTitle,
  onToggleMute,
  onToggleMinimap,
  onPause,
  onAction,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const hpGhostPct = Math.max(0, Math.min(100, (hud.hpGhost / hud.maxHp) * 100));
  const manaPct = Math.max(0, Math.min(100, (hud.mana / hud.maxMana) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / hud.maxStamina) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between overflow-hidden">
      {/* ─── TITLE SCREEN ─── */}
      {hud.phase === 'title' && (
        <div
          className="pointer-events-auto flex h-full w-full flex-col items-center justify-between px-6 py-8 sm:py-12"
          style={{
            background:
              'radial-gradient(ellipse 56% 48% at 50% 48%, rgba(16,13,22,0.72) 0%, rgba(16,13,22,0.34) 62%, rgba(16,13,22,0.12) 100%)',
          }}
        >
          <div className="h-4" />

          <div className="flex flex-col items-center gap-6 text-center">
            {/* Bespoke SVG Verdant Emblem + Title Lockup */}
            <div className="flex flex-col items-center gap-3">
              <svg
                width="74"
                height="74"
                viewBox="0 0 24 24"
                className="pixel-art drop-shadow-[0_4px_0_rgba(14,10,18,0.92)]"
                aria-hidden="true"
              >
                <path
                  d="M12 2L19 7L17 17L12 22L7 17L5 7L12 2Z"
                  fill="#193324"
                  stroke="#f5c242"
                  strokeWidth="1.5"
                />
                <path d="M12 5L16.5 8.5L15 15.5L12 19L9 15.5L7.5 8.5L12 5Z" fill="#359e62" />
                <path d="M12 6.5L14.5 9L12 16.5L9.5 9L12 6.5Z" fill="#8dffb8" />
                <rect x="11" y="7" width="2" height="3" fill="#ffffff" />
              </svg>

              <h1
                className="pixel-outline font-pixel-display text-[clamp(2.1rem,5.4vw,3.9rem)] font-bold leading-none tracking-wider text-[#f8f0da]"
                style={{ textWrap: 'balance' }}
              >
                Verdant Echoes
              </h1>

              <p className="pixel-outline font-pixel-body text-[clamp(1.25rem,2.1vw,1.65rem)] tracking-wider text-[#d9e8cf]">
                The Sunken Keep
              </p>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="pixel-btn-green cursor-pointer px-9 py-3.5 text-sm font-bold uppercase tracking-wider sm:text-base whitespace-nowrap"
            >
              Start Expedition
            </button>
          </div>

          {/* Flat borderless bottom control hint line */}
          <p className="pixel-outline font-pixel-body text-base tracking-wide text-[#f0e8d2] sm:text-lg">
            WASD Move · J / Click Attack · Space Dash · Q Guard · E Interact · F Potion · P Pause
          </p>
        </div>
      )}

      {/* ─── PLAYING HUD ─── */}
      {hud.phase === 'playing' && (
        <>
          {/* TOP BAR (2 compact perimeter corner clusters) */}
          <div className="flex w-full items-start justify-between gap-3 p-3 sm:p-4">
            {/* Top-Left: Authentic CraftPix character_panel.png + Live Bars */}
            <div className="flex flex-col items-start gap-1">
              <div className="h-[67px] w-[186px] shrink-0 sm:h-[90px] sm:w-[252px]">
                <div className="relative h-[90px] w-[252px] origin-top-left scale-[0.74] sm:scale-100">
                  <SpriteSlice sprite={UI_SPRITES.portraitFrame} scale={3} />
                  {/* Live HP bar (inside top recessed slot of character_panel) */}
                  <div
                    className="absolute overflow-hidden bg-[#2b1512]"
                    style={{ left: 87, top: 21, width: 147, height: 9 }}
                  >
                    <div
                      className="h-full bg-[#ffd08a] transition-all duration-150"
                      style={{ width: `${hpGhostPct}%` }}
                    />
                    <div
                      className="absolute inset-y-0 left-0 bg-[#d94136] transition-all duration-75"
                      style={{ width: `${hpPct}%` }}
                    />
                    <div className="absolute inset-x-0 top-0 h-[2px] bg-[#ff8f80]/70" />
                  </div>
                  {/* Live Mana bar */}
                  <div
                    className="absolute overflow-hidden bg-[#122036]"
                    style={{ left: 87, top: 42, width: 132, height: 9 }}
                  >
                    <div
                      className="h-full bg-[#2e8ae6] transition-all duration-75"
                      style={{ width: `${manaPct}%` }}
                    />
                    <div className="absolute inset-x-0 top-0 h-[2px] bg-[#8cc8ff]/70" />
                  </div>
                  {/* Live Stamina bar */}
                  <div
                    className="absolute overflow-hidden bg-[#152b1a]"
                    style={{ left: 87, top: 63, width: 117, height: 9 }}
                  >
                    <div
                      className="h-full bg-[#3ca858] transition-all duration-75"
                      style={{ width: `${stamPct}%` }}
                    />
                    <div className="absolute inset-x-0 top-0 h-[2px] bg-[#8be09f]/70" />
                  </div>
                </div>
              </div>

              <div className="pixel-outline flex items-center gap-2 pl-2 text-[11px] tabular-nums text-[#f4ecd8]">
                <span className="font-bold text-[#ff9f96]">
                  HP {hud.hp}/{hud.maxHp}
                </span>
                <span aria-hidden="true" className="hidden text-[#9e9482] sm:inline">
                  ·
                </span>
                <span className="hidden text-[#a5f0c5] sm:inline">{hud.objectiveText}</span>
              </div>
            </div>

            {/* Top-Right: Loot/Progress Counters + Square Utility Controls */}
            <div className="flex flex-col items-end gap-2">
              <div className="pixel-panel-wood flex items-center gap-3 px-3 py-1.5 text-xs tabular-nums text-[#f7eed6] sm:gap-4">
                <div className="flex items-center gap-1.5" title="Gold">
                  <SpriteSlice sprite={UI_SPRITES.coin} scale={1.7} />
                  <span>{hud.gold}</span>
                </div>
                <div className="flex items-center gap-1.5" title="Keys">
                  <SpriteSlice sprite={UI_SPRITES.key} scale={1.7} />
                  <span>
                    {hud.keys}/{hud.totalKeys}
                  </span>
                </div>
                <div className="hidden items-center gap-1.5 sm:flex" title="Chests">
                  <SpriteSlice sprite={UI_SPRITES.chest} scale={1.5} />
                  <span>
                    {hud.chestsOpened}/{hud.totalChests}
                  </span>
                </div>
                <div className="hidden items-center gap-1.5 sm:flex" title="Enemies defeated">
                  <SpriteSlice sprite={UI_SPRITES.skull} scale={1.5} />
                  <span>
                    {hud.enemiesDefeated}/{hud.totalEnemies}
                  </span>
                </div>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={showTouchControls ? 'Hide touch controls' : 'Show touch controls'}
                  title="Touch Controls"
                  onClick={(e) => {
                    onToggleTouchControls();
                    e.currentTarget.blur();
                  }}
                  className={`hidden h-9 w-9 cursor-pointer items-center justify-center md:flex ${
                    showTouchControls ? 'pixel-btn-green' : 'pixel-btn-wood'
                  }`}
                >
                  <Gamepad2 className="h-4 w-4 text-[#f7eed6]" strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={hud.showMinimap ? 'Hide minimap' : 'Show minimap'}
                  title="Map (Tab)"
                  onClick={(e) => {
                    onToggleMinimap();
                    e.currentTarget.blur();
                  }}
                  className="pixel-btn-wood hidden h-9 w-9 cursor-pointer items-center justify-center md:flex"
                >
                  <MapIcon className="h-4 w-4 text-[#f7eed6]" strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                  title="Mute (M)"
                  onClick={(e) => {
                    onToggleMute();
                    e.currentTarget.blur();
                  }}
                  className="pixel-btn-wood flex h-9 w-9 cursor-pointer items-center justify-center"
                >
                  <SpriteSlice
                    sprite={hud.muted ? UI_SPRITES.soundOff : UI_SPRITES.soundOn}
                    scale={1.8}
                  />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Restart dungeon"
                  title="Restart (R)"
                  onClick={(e) => {
                    onRestart();
                    e.currentTarget.blur();
                  }}
                  className="pixel-btn-wood flex h-9 w-9 cursor-pointer items-center justify-center"
                >
                  <RotateCcw className="h-4 w-4 text-[#f7eed6]" strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Pause game"
                  title="Pause (P / Esc)"
                  onClick={(e) => {
                    onPause();
                    e.currentTarget.blur();
                  }}
                  className="pixel-btn-wood flex h-9 w-9 cursor-pointer items-center justify-center"
                >
                  <SpriteSlice sprite={UI_SPRITES.pause} scale={1.7} />
                </button>
              </div>
            </div>
          </div>

          {/* TRANSIENT TOP-CENTER EVENT BANNER (below top HUD on mobile, centered top on desktop) */}
          <div className="pointer-events-none absolute inset-x-0 top-[104px] flex justify-center px-4 sm:top-4">
            {hud.bannerText && (
              <div className="pixel-panel-wood max-w-[92vw] px-3.5 py-1.5 text-center text-[10px] tracking-wide text-[#f7eed6] sm:text-xs">
                {hud.bannerText}
              </div>
            )}
          </div>

          {/* BOTTOM BAR: Mobile Touch Controls (auto on <md or toggled on desktop) + Desktop Hotbar + Minimap */}
          <div className="relative flex w-full flex-col items-center justify-end">
            {/* Mobile controls shown on phones (<md) OR when toggled on desktop */}
            <div className={showTouchControls ? 'w-full' : 'w-full md:hidden'}>
              <MobileControls hud={hud} onMove={onVirtualMove} onAction={onAction} />
            </div>

            {/* Desktop Action Panel (hidden on mobile or when touch controls active) */}
            <div
              className={`relative w-full items-end justify-center p-3 sm:p-4 ${
                showTouchControls ? 'hidden' : 'hidden md:flex'
              }`}
            >
              <div className="pointer-events-auto flex flex-col items-center gap-1.5">
                {hud.interactPrompt && (
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      onAction('interact');
                      e.currentTarget.blur();
                    }}
                    className="pixel-btn-green cursor-pointer px-3.5 py-1 text-xs font-bold whitespace-nowrap"
                  >
                    {hud.interactPrompt}
                  </button>
                )}

                <div className="pixel-panel-wood flex items-center gap-1.5 p-1.5 sm:gap-2 sm:p-2">
                  <ActionSlot
                    hotkey="J"
                    label="Slash"
                    cooldownRatio={hud.slashCooldownRatio}
                    onClick={() => onAction('slash')}
                  >
                    <SpriteSlice sprite={UI_SPRITES.skillSlash} scale={2.2} />
                  </ActionSlot>

                  <ActionSlot
                    hotkey="Spc"
                    label="Dash"
                    cooldownRatio={hud.dashCooldownRatio}
                    onClick={() => onAction('dash')}
                  >
                    <SpriteSlice sprite={UI_SPRITES.skillDash} scale={2.2} />
                  </ActionSlot>

                  <ActionSlot
                    hotkey="Q"
                    label="Guard"
                    active={hud.shieldActive}
                    cooldownRatio={hud.shieldCooldownRatio}
                    onClick={() => onAction('shield')}
                  >
                    <SpriteSlice sprite={UI_SPRITES.skillShield} scale={2.2} />
                  </ActionSlot>

                  <ActionSlot
                    hotkey="F"
                    label="Heal"
                    count={hud.potions}
                    disabled={hud.potions <= 0}
                    onClick={() => onAction('potion')}
                  >
                    <SpriteSlice sprite={UI_SPRITES.potionRed} scale={2.4} />
                  </ActionSlot>

                  <ActionSlot
                    hotkey="E"
                    label="Use"
                    active={Boolean(hud.interactPrompt)}
                    onClick={() => onAction('interact')}
                  >
                    <SpriteSlice sprite={UI_SPRITES.key} scale={2.1} />
                  </ActionSlot>
                </div>
              </div>
            </div>

            {/* Bottom-Right Minimap (desktop only) */}
            {hud.showMinimap && !showTouchControls && (
              <div className="pixel-panel-wood absolute bottom-3 right-3 hidden overflow-hidden p-1 md:block sm:bottom-4 sm:right-4">
                <canvas
                  ref={minimapRef}
                  data-testid="minimap-canvas"
                  className="pixel-art block h-[112px] w-[152px]"
                  aria-label="Dungeon minimap"
                />
              </div>
            )}
          </div>
        </>
      )}

      {/* ─── PAUSE MODAL ─── */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto flex h-full w-full items-center justify-center bg-[#0f0c14]/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-title"
            className="pixel-panel flex w-full max-w-[360px] flex-col items-center gap-5 px-7 py-6 text-[#3b2514]"
          >
            <h2 id="pause-title" className="font-pixel-display text-2xl font-bold tracking-wide">
              Paused
            </h2>

            <div className="grid w-full grid-cols-3 gap-2 text-center text-xs tabular-nums">
              <StatTile label="Gold" value={String(hud.gold)} />
              <StatTile label="Keys" value={`${hud.keys}/${hud.totalKeys}`} />
              <StatTile label="Time" value={formatTime(hud.elapsedSec)} />
            </div>

            <div className="flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="pixel-btn-green w-full cursor-pointer py-2.5 text-sm font-bold uppercase whitespace-nowrap"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="pixel-btn-wood w-full cursor-pointer py-2.5 text-sm font-bold uppercase whitespace-nowrap"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="pixel-btn-wood w-full cursor-pointer py-2 text-xs font-bold uppercase whitespace-nowrap"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── VICTORY / DEFEAT MODAL (matched to Win_loose.png) ─── */}
      {(hud.phase === 'victory' || hud.phase === 'defeat') && (
        <div className="pointer-events-auto flex h-full w-full items-center justify-center bg-[#0f0c14]/68 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="outcome-title"
            className="pixel-panel flex w-full max-w-[400px] flex-col items-center gap-4 px-7 py-6 text-[#3b2514]"
          >
            {hud.phase === 'victory' ? (
              <div className="flex items-end gap-2" aria-label={`${hud.stars} out of 3 stars`}>
                {[1, 2, 3].map((idx) => (
                  <svg
                    key={idx}
                    width={idx === 2 ? 44 : 34}
                    height={idx === 2 ? 44 : 34}
                    viewBox="0 0 24 24"
                    className="pixel-art"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 2L15 8.5L22 9.5L17 14.5L18.2 21.5L12 18L5.8 21.5L7 14.5L2 9.5L9 8.5L12 2Z"
                      fill={idx <= hud.stars ? '#f2ae38' : '#a8967a'}
                      stroke="#4a2e16"
                      strokeWidth="1.6"
                    />
                  </svg>
                ))}
              </div>
            ) : (
              <svg width="48" height="48" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M6 4L12 10L18 4L20 6L14 12L20 18L18 20L12 14L6 20L4 18L10 12L4 6L6 4Z"
                  fill="#57637a"
                  stroke="#222733"
                  strokeWidth="1.5"
                />
              </svg>
            )}

            <h2
              id="outcome-title"
              className="font-pixel-display text-2xl font-bold uppercase tracking-wide"
            >
              {hud.phase === 'victory' ? 'Dungeon Cleared' : 'Fallen in the Crypt'}
            </h2>

            <div className="grid w-full grid-cols-3 gap-2 text-center tabular-nums">
              <StatTile label="Score" value={String(hud.score)} />
              <StatTile label="Best" value={String(hud.bestScore)} />
              <StatTile label="Time" value={formatTime(hud.elapsedSec)} />
              <StatTile label="Gold" value={String(hud.gold)} />
              <StatTile label="Chests" value={`${hud.chestsOpened}/${hud.totalChests}`} />
              <StatTile label="Slain" value={`${hud.enemiesDefeated}/${hud.totalEnemies}`} />
            </div>

            <div className="flex w-full gap-2.5 pt-1">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="pixel-btn-green flex-1 cursor-pointer py-2.5 text-sm font-bold uppercase whitespace-nowrap"
              >
                {hud.phase === 'victory' ? 'Play Again' : 'Try Again'}
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="pixel-btn-wood cursor-pointer px-4 py-2.5 text-xs font-bold uppercase whitespace-nowrap"
              >
                Title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface ActionSlotProps {
  hotkey: string;
  label: string;
  count?: number;
  active?: boolean;
  disabled?: boolean;
  cooldownRatio?: number;
  onClick: () => void;
  children: React.ReactNode;
}

const ActionSlot: React.FC<ActionSlotProps> = ({
  hotkey,
  label,
  count,
  active = false,
  disabled = false,
  cooldownRatio = 0,
  onClick,
  children,
}) => (
  <button
    type="button"
    tabIndex={-1}
    aria-label={`${label} (${hotkey})`}
    title={`${label} [${hotkey}]`}
    disabled={disabled}
    onClick={(e) => {
      onClick();
      e.currentTarget.blur();
    }}
    className={`relative flex h-12 w-12 cursor-pointer flex-col items-center justify-center border-2 transition-transform active:translate-y-[1px] sm:h-[52px] sm:w-[52px] ${
      active
        ? 'border-[#8dffb8] bg-[#4b6e52]'
        : 'border-[#332011] bg-[#8f6743] hover:bg-[#a1764e]'
    } ${disabled ? 'cursor-not-allowed opacity-55' : ''}`}
  >
    {children}
    {cooldownRatio > 0 && (
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#14101a]/65"
        style={{ height: `${Math.round(cooldownRatio * 100)}%` }}
      />
    )}
    <span className="pixel-outline absolute left-1 top-0.5 text-[9px] font-bold leading-none text-[#fff6dc]">
      {hotkey}
    </span>
    {typeof count === 'number' && (
      <span className="pixel-outline absolute bottom-0.5 right-1 text-[10px] font-bold leading-none tabular-nums text-[#ffe680]">
        {count}
      </span>
    )}
  </button>
);

const StatTile: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="border-2 border-[#7a5430] bg-[#d9c496] px-2 py-1.5">
    <div className="text-[9px] uppercase text-[#6e4a28]">{label}</div>
    <div className="text-sm font-bold text-[#2e1c0e]">{value}</div>
  </div>
);
