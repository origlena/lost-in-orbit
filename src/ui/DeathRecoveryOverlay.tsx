interface DeathRecoveryOverlayProps {
  onRecover: () => void;
  onReturnToMenu: () => void;
}

export function DeathRecoveryOverlay({
  onRecover,
  onReturnToMenu,
}: DeathRecoveryOverlayProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="death-recovery-heading"
      data-testid="death-overlay"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#09040b]/82 px-4"
    >
      <div className="hud-panel w-full max-w-md rounded-sm p-6 sm:p-7 flex flex-col gap-5 border-red-500/40">
        <div className="flex flex-col gap-2">
          <span className="font-mono-hud text-[11px] uppercase tracking-[0.16em] text-red-400">
            Life Support Failure
          </span>
          <h2
            id="death-recovery-heading"
            className="font-display text-2xl font-bold tracking-[0.06em] uppercase text-slate-50"
          >
            Suit Vitals Lost
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Your suit lost breathable pressure before reaching shelter. Emergency
            recovery will return you to the Landing Pod with restored oxygen and
            vitals while keeping your world modifications and cargo intact.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-testid="recover-btn"
            onClick={onRecover}
            className="min-h-[44px] w-full px-5 py-2.5 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display font-bold text-sm tracking-[0.1em] uppercase transition-colors cursor-pointer"
          >
            Emergency Pod Recovery
          </button>
          <button
            type="button"
            onClick={onReturnToMenu}
            className="hud-button min-h-[44px] w-full px-5 py-2.5 rounded-sm text-sm font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            Return to Menu
          </button>
        </div>
      </div>
    </div>
  );
}
