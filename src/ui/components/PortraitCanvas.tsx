import { waitForPortrait } from '../../renderer/gallerySprite';
import { memo, useEffect, useRef } from 'react';
import { drawPortrait } from '../../renderer/wuxiaRig';
import type { ChampionId } from '../../types/game';

interface PortraitCanvasProps {
  charId: ChampionId;
  mood?: string;
  width?: number;
  height?: number;
  className?: string;
}

export const PortraitCanvas = memo(function PortraitCanvas({
  charId,
  mood = 'heroic',
  width = 88,
  height = 88,
  className = '',
}: PortraitCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (ref.current) {
      const redraw = () => drawPortrait(ref.current, charId, mood);
      redraw();
      return waitForPortrait(charId, redraw);
    }
  }, [charId, mood, width, height]);

  return <canvas ref={ref} width={width} height={height} className={className} />;
});
