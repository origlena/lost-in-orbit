import {
  Award,
  CheckCircle2,
  Compass,
  Globe,
  Home,
  Radio,
  Rocket,
} from 'lucide-react';

interface CampaignEndingOverlayProps {
  seed: number;
  completedMissionCount: number;
  unlockedLogCount: number;
  onContinueExploring: () => void;
  onReturnToMenu: () => void;
}

export function CampaignEndingOverlay({
  seed,
  completedMissionCount,
  unlockedLogCount,
  onContinueExploring,
  onReturnToMenu,
}: CampaignEndingOverlayProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Campaign Complete — The Long Way Home"
      data-testid="campaign-ending-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050d]/88 p-4 sm:p-6 select-none"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-2xl rounded-sm border border-sky-400/50 p-6 sm:p-8 flex flex-col items-center text-center gap-5 shadow-2xl">
        <div className="w-12 h-12 rounded-sm bg-emerald-500/15 border border-emerald-400/50 flex items-center justify-center text-emerald-300">
          <Globe className="w-6 h-6" aria-hidden="true" />
        </div>

        {/* Exact required title card hierarchy */}
        <div className="flex flex-col gap-1.5">
          <div
            data-testid="ending-game-title"
            className="font-display text-2xl sm:text-4xl font-extrabold tracking-[0.18em] uppercase text-slate-50"
          >
            LOST IN ORBIT
          </div>
          <div
            data-testid="ending-campaign-title"
            className="font-mono-hud text-xs sm:text-sm tracking-[0.24em] uppercase text-sky-300 font-semibold"
          >
            THE LONG WAY HOME
          </div>
          <div
            data-testid="ending-mission-complete"
            className="mt-2 inline-flex items-center justify-center gap-2 self-center px-3.5 py-1 rounded-sm bg-emerald-950/80 border border-emerald-400/60 font-mono-hud text-xs tracking-[0.18em] uppercase text-emerald-300 font-bold"
          >
            <Award className="w-3.5 h-3.5" aria-hidden="true" />
            <span>MISSION COMPLETE</span>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed max-w-xl">
          After surviving the crash on NOVA-7, restoring Outpost-04, descending into the sub-glacial research complex to recover the Helios-Four Navigation Core, and isolating the 142.8 MHz glacial quarantine echo in deep space, Aethelgard-IV has arrived safely in high Earth orbit.
        </p>

        {/* Expedition Summary Telemetry */}
        <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-hud text-xs pt-2 border-t border-slate-700/60">
          <div className="rounded-sm bg-[#070f20] border border-slate-700/60 p-2.5 flex flex-col items-center gap-1">
            <Rocket className="w-4 h-4 text-sky-300" aria-hidden="true" />
            <span className="text-[10px] text-slate-400">CHAPTERS</span>
            <span className="text-emerald-300 font-bold">5 / 5 Complete</span>
          </div>
          <div className="rounded-sm bg-[#070f20] border border-slate-700/60 p-2.5 flex flex-col items-center gap-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            <span className="text-[10px] text-slate-400">MISSIONS</span>
            <span className="text-slate-100 font-bold">
              {completedMissionCount} Logged
            </span>
          </div>
          <div className="rounded-sm bg-[#070f20] border border-slate-700/60 p-2.5 flex flex-col items-center gap-1">
            <Radio className="w-4 h-4 text-amber-300" aria-hidden="true" />
            <span className="text-[10px] text-slate-400">142.8 MHz SIGNAL</span>
            <span className="text-sky-200 font-bold">Origin Decoded</span>
          </div>
          <div className="rounded-sm bg-[#070f20] border border-slate-700/60 p-2.5 flex flex-col items-center gap-1">
            <Compass className="w-4 h-4 text-sky-300" aria-hidden="true" />
            <span className="text-[10px] text-slate-400">ARCHIVE LOGS</span>
            <span className="text-slate-100 font-bold">
              {unlockedLogCount} Entries (Seed #{seed})
            </span>
          </div>
        </div>

        {/* Post-Ending Actions */}
        <div className="w-full flex flex-wrap items-center justify-center gap-3 pt-3 border-t border-slate-700/60">
          <button
            type="button"
            data-testid="ending-continue-exploring"
            onClick={onContinueExploring}
            className="min-h-[44px] px-6 py-2.5 rounded-sm bg-[#f59e0b] hover:bg-amber-400 text-[#050814] font-display text-xs sm:text-sm font-bold tracking-[0.1em] uppercase cursor-pointer flex items-center gap-2 transition-colors"
          >
            <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Continue Exploring</span>
          </button>

          <button
            type="button"
            data-testid="ending-return-menu"
            onClick={onReturnToMenu}
            className="hud-button min-h-[44px] px-5 py-2.5 rounded-sm font-display text-xs sm:text-sm font-semibold tracking-[0.09em] uppercase text-slate-100 hover:text-white cursor-pointer flex items-center gap-2"
          >
            <Home className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            <span>Return to Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
}
