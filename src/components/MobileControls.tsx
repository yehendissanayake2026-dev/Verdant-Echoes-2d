import React, { useRef, useState } from 'react';
import { computeJoystickVector } from '../game/rules';
import type { HudSnapshot } from '../game/types';
import { SpriteSlice, UI_SPRITES } from './SpriteSlice';

interface MobileControlsProps {
  hud: HudSnapshot;
  onMove: (x: number, y: number) => void;
  onAction: (action: 'slash' | 'dash' | 'shield' | 'potion' | 'interact') => void;
}

const JOYSTICK_RADIUS = 44;

export const MobileControls: React.FC<MobileControlsProps> = ({ hud, onMove, onAction }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const vec = computeJoystickVector(clientX - cx, clientY - cy, JOYSTICK_RADIUS, 0.14);
    setKnob({ x: vec.knobX, y: vec.knobY });
    onMove(vec.x, vec.y);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already lost
    }
    resetStick();
  };

  const fireAction =
    (action: 'slash' | 'dash' | 'shield' | 'potion' | 'interact') =>
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      e.preventDefault();
      onAction(action);
      e.currentTarget.blur();
    };

  return (
    <div
      data-testid="mobile-controls"
      className="pointer-events-none flex w-full items-end justify-between px-4 pb-5 pt-2 select-none touch-none"
    >
      {/* Left Thumb: Pixel Virtual Joystick */}
      <div
        ref={baseRef}
        role="application"
        aria-label="Movement joystick"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`pointer-events-auto relative flex h-[126px] w-[126px] items-center justify-center rounded-full border-4 touch-none transition-colors ${
          active
            ? 'border-[#8dffb8] bg-[#241911]/85'
            : 'border-[#332011] bg-[#241911]/68'
        }`}
        style={{
          boxShadow:
            'inset 0 0 0 3px #6b472a, inset 0 6px 12px rgba(0,0,0,0.45), 0 4px 0 rgba(12,10,16,0.72)',
        }}
      >
        {/* Subtle cardinal direction markers */}
        <span className="pointer-events-none absolute top-2 text-[10px] text-[#c7af7d]/80">▲</span>
        <span className="pointer-events-none absolute bottom-2 text-[10px] text-[#c7af7d]/80">▼</span>
        <span className="pointer-events-none absolute left-2.5 text-[10px] text-[#c7af7d]/80">◄</span>
        <span className="pointer-events-none absolute right-2.5 text-[10px] text-[#c7af7d]/80">►</span>

        {/* Center thumb knob */}
        <div
          className="pointer-events-none h-[52px] w-[52px] rounded-full border-4 border-[#1c3a2a] bg-[#4aa374]"
          style={{
            transform: `translate(${knob.x}px, ${knob.y}px)`,
            boxShadow:
              'inset 0 4px 0 #7ce0aa, inset 0 -4px 0 #2e6d4d, 0 3px 0 rgba(12,10,16,0.78)',
          }}
        />
      </div>

      {/* Right Thumb: Ergonomic Action Button Cluster */}
      <div className="pointer-events-auto relative h-[142px] w-[166px] touch-none">
        {/* Contextual Interact / Key button (top-left of cluster) */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Interact"
          onPointerDown={fireAction('interact')}
          className={`absolute left-0 top-1 flex h-[48px] w-[48px] cursor-pointer items-center justify-center rounded-lg border-3 touch-none active:translate-y-[2px] ${
            hud.interactPrompt
              ? 'border-[#8dffb8] bg-[#4aa374] shadow-[inset_0_3px_0_#7ce0aa,0_3px_0_rgba(12,10,16,0.78)]'
              : 'border-[#29180d] bg-[#6b472a]/92 shadow-[inset_0_3px_0_#956841,0_3px_0_rgba(12,10,16,0.78)]'
          }`}
        >
          <SpriteSlice sprite={UI_SPRITES.key} scale={2.1} />
          <span className="pixel-outline absolute bottom-0.5 text-[8px] font-bold text-[#fff6dc]">
            USE
          </span>
        </button>

        {/* Health Potion button (top-right of cluster) */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Use health potion"
          disabled={hud.potions <= 0}
          onPointerDown={fireAction('potion')}
          className={`absolute right-11 top-0 flex h-[48px] w-[48px] cursor-pointer items-center justify-center rounded-lg border-3 border-[#29180d] bg-[#6b472a]/92 touch-none shadow-[inset_0_3px_0_#956841,0_3px_0_rgba(12,10,16,0.78)] active:translate-y-[2px] ${
            hud.potions <= 0 ? 'opacity-50' : ''
          }`}
        >
          <SpriteSlice sprite={UI_SPRITES.potionRed} scale={2.1} />
          <span className="pixel-outline absolute bottom-0.5 right-1 text-[10px] font-bold tabular-nums text-[#ffe680]">
            {hud.potions}
          </span>
        </button>

        {/* Shield Guard button (mid-left) */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Activate guard shield"
          onPointerDown={fireAction('shield')}
          className={`absolute bottom-3 left-0 flex h-[50px] w-[50px] cursor-pointer items-center justify-center overflow-hidden rounded-lg border-3 touch-none active:translate-y-[2px] ${
            hud.shieldActive
              ? 'border-[#8dffb8] bg-[#3f7a58]'
              : 'border-[#29180d] bg-[#7c5231]/92 shadow-[inset_0_3px_0_#a8764c,0_3px_0_rgba(12,10,16,0.78)]'
          }`}
        >
          <SpriteSlice sprite={UI_SPRITES.skillShield} scale={2.1} />
          {hud.shieldCooldownRatio > 0 && (
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#14101a]/65"
              style={{ height: `${Math.round(hud.shieldCooldownRatio * 100)}%` }}
            />
          )}
        </button>

        {/* Dash button (mid-center-top-right) */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Dash"
          onPointerDown={fireAction('dash')}
          className="absolute bottom-[62px] right-0 flex h-[50px] w-[50px] cursor-pointer items-center justify-center overflow-hidden rounded-lg border-3 border-[#29180d] bg-[#7c5231]/92 touch-none shadow-[inset_0_3px_0_#a8764c,0_3px_0_rgba(12,10,16,0.78)] active:translate-y-[2px]"
        >
          <SpriteSlice sprite={UI_SPRITES.skillDash} scale={2.1} />
          {hud.dashCooldownRatio > 0 && (
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#14101a]/65"
              style={{ height: `${Math.round(hud.dashCooldownRatio * 100)}%` }}
            />
          )}
        </button>

        {/* Primary Attack button (large emerald button under thumb!) */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Attack"
          onPointerDown={fireAction('slash')}
          className="absolute bottom-0 right-1 flex h-[64px] w-[64px] cursor-pointer items-center justify-center overflow-hidden rounded-full border-4 border-[#1c3a2a] bg-[#4aa374] touch-none shadow-[inset_0_4px_0_#76cb9d,inset_0_-4px_0_#2f6e4e,0_4px_0_rgba(12,10,16,0.82)] active:translate-y-[2px]"
        >
          <SpriteSlice sprite={UI_SPRITES.skillSlash} scale={2.5} />
          {hud.slashCooldownRatio > 0 && (
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#14101a]/55"
              style={{ height: `${Math.round(hud.slashCooldownRatio * 100)}%` }}
            />
          )}
          <span className="pixel-outline absolute bottom-1 text-[8px] font-bold text-[#f4ffec]">
            ATK
          </span>
        </button>
      </div>
    </div>
  );
};
