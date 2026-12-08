import { useEffect, useState } from 'react';

interface Props {
  total: number;
  mounted: number;
}

export function FpsHud({ total, mounted }: Props) {
  const [fps, setFps] = useState(0);

  useEffect(() => {
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      frames += 1;
      if (now - last >= 1000) {
        setFps(Math.round((frames * 1000 * 10) / (now - last)) / 10);
        frames = 0;
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="fps-hud" data-testid="fps-hud" data-fps={fps}>
      <span className="fps-value">{fps.toFixed(1)}</span> FPS
      <span className="fps-sep">·</span>
      {total} 段
      <span className="fps-sep">·</span>
      仅渲染 {mounted} 行
    </div>
  );
}
