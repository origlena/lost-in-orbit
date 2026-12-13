import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Box,
  Hammer,
  Hand,
  Pickaxe,
  RotateCw,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import { computeJoystickVector } from '../engine/TouchMath';
import { InteractionPromptHud } from '../engine/types';

export type TouchUseActionKind = 'build' | 'use' | 'deploy' | 'equip' | 'none';

interface TouchControlsProps {
  useActionKind: TouchUseActionKind;
  hasTargetBlock: boolean;
  buildMode: boolean;
  canPlacePreview: boolean;
  isTerrainMode?: boolean;
  interactionPrompt: InteractionPromptHud | null;
  onMove: (right: number, forward: number, sprint: boolean) => void;
  onJump: (held: boolean) => void;
  onMine: () => void;
  onUseOrPlace: () => void;
  onRotateBuild: () => void;
  onInteract: () => void;
}

const JOYSTICK_RADIUS = 42;
const JOYSTICK_DEADZONE = 0.14;
const JOYSTICK_SPRINT_THRESHOLD = 0.85;

export function TouchControls({
  useActionKind,
  hasTargetBlock,
  buildMode,
  canPlacePreview,
  isTerrainMode = false,
  interactionPrompt,
  onMove,
  onJump,
  onMine,
  onUseOrPlace,
  onRotateBuild,
  onInteract,
}: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [joyActive, setJoyActive] = useState(false);
  const [sprinting, setSprinting] = useState(false);
  const [jumpPressed, setJumpPressed] = useState(false);
  const [minePressed, setMinePressed] = useState(false);
  const [usePressed, setUsePressed] = useState(false);

  // Ensure virtual inputs release cleanly if component unmounts (pause, modal, death)
  useEffect(() => {
    return () => {
      onMove(0, 0, false);
      onJump(false);
    };
  }, [onMove, onJump]);

  const updateJoystickFromClientPoint = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = clientX - centerX;
    const dy = clientY - centerY;

    const vec = computeJoystickVector(
      dx,
      dy,
      JOYSTICK_RADIUS,
      JOYSTICK_DEADZONE,
      JOYSTICK_SPRINT_THRESHOLD
    );

    setKnobOffset({ x: vec.knobX, y: vec.knobY });
    setSprinting(vec.sprint);
    onMove(vec.moveRight, vec.moveForward, vec.sprint);
  };

  const resetJoystick = () => {
    joyPointerIdRef.current = null;
    setJoyActive(false);
    setSprinting(false);
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0, false);
  };

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerIdRef.current !== null) return;
    joyPointerIdRef.current = e.pointerId;
    setJoyActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
    updateJoystickFromClientPoint(e.clientX, e.clientY);
  };

  const handleJoystickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerIdRef.current !== e.pointerId) return;
    updateJoystickFromClientPoint(e.clientX, e.clientY);
  };

  const handleJoystickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerIdRef.current !== e.pointerId) return;
    resetJoystick();
  };

  const triggerHaptic = (duration = 12) => {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(duration);
      }
    } catch {}
  };

  const handleJumpPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (jumpPointerIdRef.current !== null) return;
    jumpPointerIdRef.current = e.pointerId;
    setJumpPressed(true);
    triggerHaptic(15);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events
    }
    onJump(true);
  };

  const handleJumpPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (jumpPointerIdRef.current !== e.pointerId) return;
    jumpPointerIdRef.current = null;
    setJumpPressed(false);
    onJump(false);
  };

  const handleMineOrRotatePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.stopPropagation();
    setMinePressed(true);
    triggerHaptic(12);
    if (buildMode) {
      onRotateBuild();
    } else {
      onMine();
    }
  };

  const handleUsePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setUsePressed(true);
    triggerHaptic(12);
    onUseOrPlace();
  };

  const useLabel = buildMode
    ? 'Place'
    : useActionKind === 'use'
      ? 'Use'
      : useActionKind === 'deploy'
        ? 'Deploy'
        : useActionKind === 'equip'
          ? 'Equip'
          : 'Build';

  const UseIcon = buildMode
    ? Hammer
    : useActionKind === 'use'
      ? Sparkles
      : useActionKind === 'deploy'
        ? Zap
        : useActionKind === 'equip'
          ? Shield
          : Box;

  return (
    <div
      data-testid="touch-controls"
      className="fixed inset-0 z-25 pointer-events-none select-none"
    >
      {/* Bottom-left virtual analog movement joystick */}
      <div
        className="fixed left-4 bottom-[174px] md:left-6 md:bottom-8 [@media(max-height:500px)]:left-3 [@media(max-height:500px)]:bottom-3 [@media(max-height:500px)]:scale-90 origin-bottom-left pointer-events-auto touch-none select-none"
        onTouchStart={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div
          ref={padRef}
          role="slider"
          aria-label="Movement joystick"
          aria-valuetext={sprinting ? 'Sprinting' : joyActive ? 'Moving' : 'Idle'}
          data-testid="touch-joystick"
          onPointerDown={handleJoystickPointerDown}
          onPointerMove={handleJoystickPointerMove}
          onPointerUp={handleJoystickPointerUp}
          onPointerCancel={handleJoystickPointerUp}
          onLostPointerCapture={handleJoystickPointerUp}
          className={`relative w-28 h-28 rounded-full flex items-center justify-center touch-none select-none transition-colors ${
            sprinting
              ? 'border-2 border-[#f59e0b]'
              : joyActive
                ? 'border border-sky-300/70'
                : 'border border-slate-500/45'
          }`}
          style={{
            backgroundColor: 'rgba(8, 13, 28, 0.64)',
            boxShadow: '0 8px 24px rgba(2, 5, 16, 0.5)',
          }}
        >
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-full border border-slate-500/25 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute top-2 left-1/2 -translate-x-1/2 w-1 h-2 rounded-full bg-slate-400/50 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-2 left-1/2 -translate-x-1/2 w-1 h-2 rounded-full bg-slate-400/50 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute left-2 top-1/2 -translate-y-1/2 w-2 h-1 rounded-full bg-slate-400/50 pointer-events-none"
          />
          <span
            aria-hidden="true"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-2 h-1 rounded-full bg-slate-400/50 pointer-events-none"
          />

          {sprinting && (
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 font-mono-hud text-[10px] tracking-[0.12em] uppercase text-[#f59e0b] hud-text-shadow pointer-events-none">
              Sprint
            </span>
          )}

          <div
            data-testid="touch-joystick-knob"
            aria-hidden="true"
            className={`absolute w-11 h-11 rounded-full pointer-events-none flex items-center justify-center ${
              sprinting
                ? 'bg-[#f59e0b] border-2 border-amber-200'
                : joyActive
                  ? 'bg-sky-400/90 border-2 border-sky-100'
                  : 'bg-slate-200/80 border border-slate-300'
            }`}
            style={{
              transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
              boxShadow: '0 4px 12px rgba(2, 6, 18, 0.7)',
            }}
          >
            <div className="w-3 h-3 rounded-full bg-[#050814]/40" />
          </div>
        </div>
      </div>

      {/* Bottom-right ergonomic thumb action cluster (Interact, Mine/Rotate, Build/Place, Jump) */}
      <div
        data-testid="touch-actions"
        className="fixed right-4 bottom-[174px] md:right-6 md:bottom-8 [@media(max-height:500px)]:right-3 [@media(max-height:500px)]:bottom-3 [@media(max-height:500px)]:scale-90 origin-bottom-right pointer-events-auto touch-none select-none flex flex-col items-end gap-2.5"
        onTouchStart={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {interactionPrompt && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={interactionPrompt.label}
            data-testid="touch-interact-btn"
            onPointerDown={(e) => {
              e.stopPropagation();
              triggerHaptic(15);
              onInteract();
            }}
            className="h-11 max-w-[235px] px-3.5 rounded-full flex items-center gap-1.5 bg-[#f59e0b] text-[#050814] border-2 border-amber-200 font-display text-[11px] font-bold tracking-[0.06em] uppercase touch-none select-none cursor-pointer"
            style={{ boxShadow: '0 6px 18px rgba(2, 5, 16, 0.55)' }}
          >
            <Hand className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {interactionPrompt.kind === 'ship'
                ? 'Inspect Ship'
                : interactionPrompt.kind === 'storage'
                  ? 'Open Storage'
                  : interactionPrompt.label}
            </span>
          </button>
        )}

        <div className="flex items-center gap-2.5">
          {/* Harvest/Mine button OR Rotate button in Build Mode */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={
              buildMode
                ? 'Rotate structure'
                : isTerrainMode
                  ? 'Harvest resource'
                  : 'Mine block'
            }
            data-testid={buildMode ? 'touch-rotate-btn' : 'touch-mine-btn'}
            onPointerDown={handleMineOrRotatePointerDown}
            onPointerUp={(e) => {
              e.stopPropagation();
              setMinePressed(false);
            }}
            onPointerCancel={() => setMinePressed(false)}
            onPointerLeave={() => setMinePressed(false)}
            className={`w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5 touch-none select-none cursor-pointer transition-transform ${
              minePressed
                ? 'scale-95 bg-[#f59e0b] text-[#050814] border-2 border-amber-200'
                : buildMode
                  ? 'bg-[#0c1326]/85 text-sky-300 border-2 border-sky-400/80'
                  : hasTargetBlock
                    ? 'bg-[#0c1326]/85 text-amber-300 border-2 border-[#f59e0b]/85'
                    : 'bg-[#0c1326]/78 text-slate-200 border border-slate-500/55'
            }`}
            style={{ boxShadow: '0 6px 18px rgba(2, 5, 16, 0.55)' }}
          >
            {buildMode ? (
              <RotateCw className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Pickaxe className="w-5 h-5" aria-hidden="true" />
            )}
            <span className="font-display text-[9px] font-bold tracking-[0.08em] uppercase leading-none">
              {buildMode ? 'Rotate' : isTerrainMode ? 'Harvest' : 'Mine'}
            </span>
          </button>

            {/* Build / Use / Deploy / Equip / Place Structure button */}
            <button
              type="button"
              tabIndex={-1}
              aria-label={buildMode ? 'Place selected structure' : `${useLabel} selected item`}
              data-testid="touch-use-btn"
              onPointerDown={handleUsePointerDown}
              onPointerUp={(e) => {
                e.stopPropagation();
                setUsePressed(false);
              }}
              onPointerCancel={() => setUsePressed(false)}
              onPointerLeave={() => setUsePressed(false)}
              className={`w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5 touch-none select-none cursor-pointer transition-transform ${
                usePressed
                  ? 'scale-95 bg-sky-400 text-[#050814] border-2 border-sky-100'
                  : buildMode
                    ? canPlacePreview
                      ? 'bg-[#f59e0b]/90 text-[#050814] border-2 border-amber-200'
                      : 'bg-[#0c1326]/80 text-slate-400 border border-red-400/60'
                    : useActionKind !== 'none'
                      ? 'bg-[#0c1326]/85 text-sky-300 border-2 border-sky-400/80'
                      : 'bg-[#0c1326]/70 text-slate-400 border border-slate-600/50'
              }`}
              style={{ boxShadow: '0 6px 18px rgba(2, 5, 16, 0.55)' }}
            >
              <UseIcon className="w-5 h-5" aria-hidden="true" />
              <span className="font-display text-[9px] font-bold tracking-[0.08em] uppercase leading-none">
                {useLabel}
              </span>
            </button>
          </div>

        {/* Jump button */}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Jump"
          data-testid="touch-jump-btn"
          onPointerDown={handleJumpPointerDown}
          onPointerUp={handleJumpPointerUp}
          onPointerCancel={handleJumpPointerUp}
          onLostPointerCapture={handleJumpPointerUp}
          className={`w-14 h-14 rounded-full flex flex-col items-center justify-center gap-0.5 touch-none select-none cursor-pointer transition-transform ${
            jumpPressed
              ? 'scale-95 bg-emerald-400 text-[#050814] border-2 border-emerald-100'
              : 'bg-[#0c1326]/85 text-slate-100 border border-slate-400/60'
          }`}
          style={{ boxShadow: '0 6px 18px rgba(2, 5, 16, 0.55)' }}
        >
          <ArrowUp className="w-5 h-5" aria-hidden="true" />
          <span className="font-display text-[9px] font-bold tracking-[0.08em] uppercase leading-none">
            Jump
          </span>
        </button>
      </div>
    </div>
  );
}
