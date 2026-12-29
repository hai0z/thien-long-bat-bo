import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioFX } from '../audio/AudioFX';
import { gameController } from '../engine/GameController';
import { isMobileTouchDevice } from '../engine/nativeBridge';
import { PixiRenderer } from '../renderer/PixiRenderer';
import type { UiSnapshot } from '../types/game';
import { AnnouncerBanner } from './components/AnnouncerBanner';
import { ArenaModal } from './modals/ArenaModal';
import { MeridianModal } from './modals/MeridianModal';
import { PvpModal } from './modals/PvpModal';
import { StoryModal } from './modals/StoryModal';
import { CombatHud } from './screens/CombatHud';
import { ResultOverlay } from './screens/ResultOverlay';
import { StoryTheater } from './screens/StoryTheater';
import { TitleScreen } from './screens/TitleScreen';

export function App() {
  const pixiHostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<PixiRenderer | null>(null);
  const [snap, setSnap] = useState<UiSnapshot>(() => gameController.getSnapshot());

  // Subscribe to throttled UI snapshots from GameController
  useEffect(() => {
    return gameController.subscribe(setSnap);
  }, []);

  // Mount PixiJS v8 WebGL Renderer + Bind Global Audio Unlock & Keyboard Listeners
  useEffect(() => {
    AudioFX.unlock();

    const host = pixiHostRef.current;
    if (!host) return;

    const renderer = new PixiRenderer();
    rendererRef.current = renderer;
    let cancelled = false;

    void renderer.init(host, gameController.getPerfMode()).then(() => {
      if (cancelled) return;
      gameController.attachRenderer(renderer);
    });

    const onKeyDown = (e: KeyboardEvent) => gameController.handleKeyDown(e);
    const onKeyUp = (e: KeyboardEvent) => gameController.handleKeyUp(e);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      gameController.detachRenderer();
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  const handleBindMinimap = useCallback((el: HTMLCanvasElement | null) => {
    rendererRef.current?.setMinimapCanvas(el);
  }, []);

  const getLocalMousePos = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
  };

  return (
    <div id="viewport" onContextMenu={(e) => e.preventDefault()}>
      {/* PixiJS v8 WebGL Viewport */}
      <div
        ref={pixiHostRef}
        className="pixi-host"
        onMouseMove={(e) => {
          if (isMobileTouchDevice()) return;
          const { sx, sy } = getLocalMousePos(e);
          gameController.handleMouseMove(sx, sy);
        }}
        onMouseDown={(e) => {
          if (isMobileTouchDevice()) return;
          const { sx, sy } = getLocalMousePos(e);
          gameController.handleMouseDown(e.button, sx, sy);
        }}
        onMouseUp={(e) => {
          if (isMobileTouchDevice()) return;
          gameController.handleMouseUp(e.button);
        }}
      />

      {/* Global Ultimate / Streak Callout (Active Gameplay Only) */}
      {snap.layer === 'hud' && snap.modal === 'none' && <AnnouncerBanner announcer={snap.announcer} />}

      {/* Active Layer */}
      {snap.layer === 'title' && <TitleScreen snap={snap} />}
      {snap.layer === 'cutscene' && snap.cutscene && <StoryTheater cutscene={snap.cutscene} />}
      {snap.layer === 'hud' && <CombatHud snap={snap} onBindMinimap={handleBindMinimap} />}
      {snap.layer === 'result' && snap.result && <ResultOverlay result={snap.result} />}

      {/* Modals */}
      {snap.modal === 'story' && <StoryModal save={snap.save} />}
      {snap.modal === 'arena' && <ArenaModal save={snap.save} cfg={snap.duelCfg} />}
      {snap.modal === 'meridian' && <MeridianModal save={snap.save} />}
      {snap.modal === 'pvp' && <PvpModal lobby={snap.pvpLobby} qi={snap.save.qi} />}
    </div>
  );
}
