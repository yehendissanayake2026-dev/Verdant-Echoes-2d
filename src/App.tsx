import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { DungeonGameEngine } from './game/engine';
import type { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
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
  chestsOpened: 0,
  totalChests: 4,
  leversPulled: 0,
  totalLevers: 1,
  enemiesDefeated: 0,
  totalEnemies: 7,
  hasRelic: false,
  score: 0,
  bestScore: 0,
  elapsedSec: 0,
  damageTaken: 0,
  stars: 1,
  muted: false,
  showMinimap: true,
  shieldActive: false,
  shieldCooldownRatio: 0,
  dashCooldownRatio: 0,
  slashCooldownRatio: 0,
  bannerText: null,
  interactPrompt: null,
  objectiveText: 'Find Keys (0/3) · Pull Lever',
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<DungeonGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new DungeonGameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setMinimapCanvas(minimapRef.current);
  }, [hud.phase, hud.showMinimap, showTouchControls]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#181722]">
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        aria-label="Verdant Echoes dungeon game canvas"
        className="pixel-art block h-full w-full cursor-crosshair touch-none"
      />
      <GameHud
        hud={hud}
        minimapRef={minimapRef}
        showTouchControls={showTouchControls}
        onToggleTouchControls={() => setShowTouchControls((v) => !v)}
        onVirtualMove={(x, y) => engineRef.current?.setVirtualMove(x, y)}
        onStart={() => engineRef.current?.startGame()}
        onResume={() => engineRef.current?.resumeGame()}
        onRestart={() => engineRef.current?.restartGame()}
        onTitle={() => engineRef.current?.returnToTitle()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onToggleMinimap={() => engineRef.current?.toggleMinimap()}
        onPause={() => engineRef.current?.pauseGame()}
        onAction={(action) => engineRef.current?.triggerAction(action)}
      />
    </main>
  );
}
