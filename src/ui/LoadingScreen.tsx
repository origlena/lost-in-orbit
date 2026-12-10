import { useEffect, useState } from 'react';
import { TitleEmblem } from './TitleEmblem';

interface LoadingScreenProps {
  progress: number;
  stage: string;
}

export function LoadingScreen({ progress, stage }: LoadingScreenProps) {
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setStalled(true), 6000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="loading-screen"
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#050814] px-6 text-slate-100"
    >
      <div className="w-full max-w-md flex flex-col items-center gap-6">
        <TitleEmblem compact />

        <div className="w-full flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>{stage}</span>
            <span className="font-mono-hud text-[#f59e0b]">{progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800/90">
            <div
              className="h-full bg-[#f59e0b] transition-transform duration-200 ease-out origin-left"
              style={{ transform: `scaleX(${progress / 100})` }}
            />
          </div>
        </div>

        {stalled && (
          <div className="w-full rounded-sm border border-amber-400/40 bg-slate-900/90 px-4 py-3 text-center flex flex-col items-center gap-2">
            <p className="text-xs text-slate-300">
              Initialization is taking longer than expected on this device.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="hud-button px-4 py-1.5 rounded-sm font-display text-xs uppercase tracking-wider text-amber-300 cursor-pointer"
            >
              Retry Load
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
