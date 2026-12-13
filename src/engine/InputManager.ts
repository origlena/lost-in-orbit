import { GameState, InputMode, InputSnapshot } from './types';

export interface InputCallbacks {
  getGameState: () => GameState;
  isModalOpen: () => boolean;
  isBuildMode: () => boolean;
  isCinematicInteractive?: () => boolean;
  onUserGesture?: () => void;
  onStartFromMenu: () => void;
  onTogglePause: () => void;
  onToggleInventory: () => void;
  onToggleJournal: () => void;
  onToggleMap?: () => void;
  onToggleOri?: () => void;
  onToggleResearch?: () => void;
  onToggleCodex?: () => void;
  onToggleCreatureGuide?: () => void;
  onToggleMysteryBoard?: () => void;
  onScan?: () => void;
  onSkipCinematic: () => void;
  onCinematicInteract?: () => void;
  onCloseModals: () => void;
  onInteract: () => void;
  onToggleBuildMode: () => void;
  onRotateBuild: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onPointerLockChange: (locked: boolean) => void;
  onPointerLockError?: () => void;
  onInputModeChange?: (mode: InputMode) => void;
  onMine: () => void;
  onPlace: () => void;
  onPickBlock: () => void;
  onSelectSlot: (slotIndex: number) => void;
  onCycleSlot: (delta: number) => void;
}

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  const tag = (el.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (el.isContentEditable) return true;
  if (el.getAttribute && el.getAttribute('contenteditable') === 'true') {
    return true;
  }
  return false;
}

/**
 * Unified input controller with explicit InputMode state machine and two strict desktop mouse modes:
 *
 * - Mode A (Normal Pointer Mode — Default): OS cursor visible; all menus & HUD buttons clickable;
 *   neither clicking UI nor clicking the canvas engages pointer lock or rotates the camera.
 * - Mode B (Gameplay Mouse-Look Mode): Toggled explicitly via Middle Mouse Button (button === 1).
 *   Engages Pointer Lock on the game canvas, routes mousemove to camera rotation, and releases
 *   cleanly back to Normal Pointer Mode on second Middle-Click, ESC, or opening any modal/menu.
 *
 * Mobile touch controls (virtual joystick + touch drag-look on canvas) remain preserved.
 */
export class InputManager {
  private readonly targetElement: HTMLElement;
  private readonly callbacks: InputCallbacks;

  private mode: InputMode = InputMode.MENU;
  private mouseSensitivity = 1.0;
  private invertY = false;

  private readonly keysHeld = new Set<string>();
  private jumpQueued = false;
  private lookDeltaX = 0;
  private lookDeltaY = 0;

  private pointerLocked = false;
  private pointerLockGraceUntil = 0;
  private lastWheelTime = 0;

  // Desktop left-drag camera look state (Mode A fallback / non-pointer-lock look)
  private dragButtonDown = false;
  private dragActive = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastDragX = 0;
  private lastDragY = 0;

  // Multi-touch virtual controls & canvas drag-look state (mobile/touch only)
  private touchMoveRight = 0;
  private touchMoveForward = 0;
  private touchSprintHeld = false;
  private touchJumpHeld = false;
  private lookTouchId: number | null = null;
  private lastLookTouchX = 0;
  private lastLookTouchY = 0;

  constructor(targetElement: HTMLElement, callbacks: InputCallbacks) {
    this.targetElement = targetElement;
    this.callbacks = callbacks;
    this.bindEvents();
  }

  public getMode(): InputMode {
    return this.mode;
  }

  /**
   * Transitions to an explicit input mode and enforces pointer-lock & held-key hygiene.
   */
  public setMode(next: InputMode): void {
    if (this.mode === next) return;
    this.mode = next;
    if (
      next === InputMode.MENU ||
      next === InputMode.UI_FOCUSED ||
      next === InputMode.PAUSED
    ) {
      this.exitPointerLock();
      this.clearInputs();
    } else if (next === InputMode.CINEMATIC) {
      this.clearInputs();
      if (!this.callbacks.isCinematicInteractive?.()) {
        this.exitPointerLock();
      }
    }
    this.callbacks.onInputModeChange?.(next);
  }

  /**
   * Derives and synchronizes InputMode from GameState & modal status.
   */
  public syncModeFromGameState(): InputMode {
    const state = this.callbacks.getGameState();
    const modalOpen = this.callbacks.isModalOpen();
    let derived: InputMode;
    if (state === GameState.MENU || state === GameState.LOADING) {
      derived = modalOpen ? InputMode.UI_FOCUSED : InputMode.MENU;
    } else if (state === GameState.CINEMATIC) {
      derived = InputMode.CINEMATIC;
    } else if (state === GameState.PAUSED || state === GameState.DEAD) {
      derived = modalOpen ? InputMode.UI_FOCUSED : InputMode.PAUSED;
    } else if (modalOpen) {
      derived = InputMode.UI_FOCUSED;
    } else {
      derived = InputMode.GAMEPLAY;
    }
    this.setMode(derived);
    return derived;
  }

  public setMouseSettings(sensitivity: number, invertY: boolean): void {
    this.mouseSensitivity = Math.max(0.25, Math.min(2.5, sensitivity));
    this.invertY = invertY;
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public togglePointerLock(): void {
    if (this.pointerLocked) {
      this.exitPointerLock();
    } else {
      this.requestPointerLock();
    }
  }

  public requestPointerLock(): void {
    if (typeof document === 'undefined') return;
    const canLock =
      this.mode === InputMode.GAMEPLAY ||
      (this.mode === InputMode.CINEMATIC &&
        Boolean(this.callbacks.isCinematicInteractive?.()));
    if (!canLock) return;
    if (document.pointerLockElement === this.targetElement) return;
    const req = this.targetElement.requestPointerLock as
      | (() => Promise<void> | void)
      | undefined;
    if (!req) return;
    try {
      const result = req.call(this.targetElement);
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          this.callbacks.onPointerLockError?.();
        });
      }
    } catch {
      this.callbacks.onPointerLockError?.();
    }
  }

  public exitPointerLock(): void {
    if (typeof document === 'undefined') return;
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
    if (this.pointerLocked && !document.pointerLockElement) {
      this.pointerLocked = false;
      this.callbacks.onPointerLockChange(false);
    }
  }

  public clearInputs(): void {
    this.keysHeld.clear();
    this.jumpQueued = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.dragButtonDown = false;
    this.dragActive = false;
    this.touchMoveRight = 0;
    this.touchMoveForward = 0;
    this.touchSprintHeld = false;
    this.touchJumpHeld = false;
    this.lookTouchId = null;
  }

  public setTouchMove(right: number, forward: number, sprint: boolean): void {
    this.touchMoveRight = Math.max(-1, Math.min(1, right));
    this.touchMoveForward = Math.max(-1, Math.min(1, forward));
    this.touchSprintHeld = sprint;
  }

  public setTouchJump(held: boolean): void {
    if (held && !this.touchJumpHeld) {
      this.jumpQueued = true;
    }
    this.touchJumpHeld = held;
  }

  public addTouchLook(dx: number, dy: number): void {
    const canLook =
      this.mode === InputMode.GAMEPLAY ||
      (this.mode === InputMode.CINEMATIC &&
        Boolean(this.callbacks.isCinematicInteractive?.()));
    if (!canLook) return;
    const scaledX = Math.max(-120, Math.min(120, dx)) * this.mouseSensitivity;
    const scaledY =
      Math.max(-120, Math.min(120, dy)) *
      this.mouseSensitivity *
      (this.invertY ? -1 : 1);
    this.lookDeltaX += scaledX;
    this.lookDeltaY += scaledY;
  }

  /**
   * Consumes accumulated camera look deltas during interactive cockpit awakening.
   */
  public consumeLookDeltas(): { dx: number; dy: number } {
    const dx = this.lookDeltaX;
    const dy = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { dx, dy };
  }

  /**
   * Captures and consumes per-frame input deltas and edge triggers for gameplay simulation.
   */
  public sample(): InputSnapshot {
    if (this.mode !== InputMode.GAMEPLAY || this.callbacks.isModalOpen()) {
      this.jumpQueued = false;
      this.lookDeltaX = 0;
      this.lookDeltaY = 0;
      return {
        moveForward: 0,
        moveRight: 0,
        jumpPressed: false,
        jumpHeld: false,
        sprintHeld: false,
        lookDeltaX: 0,
        lookDeltaY: 0,
      };
    }

    const kbForward =
      (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0) -
      (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : 0);

    const kbRight =
      (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0) -
      (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0);

    const forward = Math.max(-1, Math.min(1, kbForward + this.touchMoveForward));
    const right = Math.max(-1, Math.min(1, kbRight + this.touchMoveRight));

    const snapshot: InputSnapshot = {
      moveForward: forward,
      moveRight: right,
      jumpPressed: this.jumpQueued,
      jumpHeld: this.keysHeld.has('Space') || this.touchJumpHeld,
      sprintHeld:
        this.keysHeld.has('ShiftLeft') ||
        this.keysHeld.has('ShiftRight') ||
        this.touchSprintHeld,
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY,
    };

    this.jumpQueued = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return snapshot;
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    this.callbacks.onUserGesture?.();
    const state = this.callbacks.getGameState();
    const modalOpen = this.callbacks.isModalOpen();

    // Never intercept typing or range-slider input inside form controls
    if (isEditableElement(e.target)) {
      if (e.code === 'Escape' && !e.repeat) {
        (e.target as HTMLElement)?.blur?.();
        if (modalOpen) {
          e.preventDefault();
          this.callbacks.onCloseModals();
        }
      }
      return;
    }

    // Prevent browser page scroll for movement / jump keys during gameplay
    if (
      this.mode === InputMode.GAMEPLAY &&
      (e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight')
    ) {
      e.preventDefault();
    }

    if (state === GameState.MENU) {
      if (!e.repeat && e.code === 'Escape' && modalOpen) {
        e.preventDefault();
        this.callbacks.onCloseModals();
        return;
      }
      if (!e.repeat && !modalOpen && e.code === 'Enter') {
        this.callbacks.onStartFromMenu();
      }
      return;
    }

    if (state === GameState.CINEMATIC) {
      if (!e.repeat) {
        if (e.code === 'KeyF' && this.callbacks.isCinematicInteractive?.()) {
          e.preventDefault();
          this.callbacks.onCinematicInteract?.();
          return;
        }
        if (e.code === 'KeyM') {
          this.callbacks.onToggleMute();
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          if (this.pointerLocked) {
            this.exitPointerLock();
          } else {
            this.callbacks.onSkipCinematic();
          }
          return;
        }
      }
      return;
    }

    if (state === GameState.LOADING || state === GameState.DEAD) return;

    if (!e.repeat) {
      if (e.code === 'Escape') {
        e.preventDefault();
        // If pointer-locked, ESC exits Mouse-Look back to Normal Pointer Mode
        if (this.pointerLocked) {
          this.exitPointerLock();
          return;
        }
        if (modalOpen) {
          this.callbacks.onCloseModals();
        } else if (state === GameState.PLAYING && this.callbacks.isBuildMode()) {
          this.callbacks.onToggleBuildMode();
        } else {
          this.callbacks.onTogglePause();
        }
        return;
      }

      if (e.code === 'KeyP' && !modalOpen) {
        e.preventDefault();
        this.callbacks.onTogglePause();
        return;
      }

      if (e.code === 'KeyM' && !modalOpen) {
        this.callbacks.onToggleMute();
        return;
      }

      if (state === GameState.PLAYING) {
        // Allow E and J to toggle/close their respective panels cleanly
        if (e.code === 'KeyE') {
          e.preventDefault();
          this.callbacks.onToggleInventory();
          return;
        }
        if (e.code === 'KeyJ') {
          e.preventDefault();
          this.callbacks.onToggleJournal();
          return;
        }
        if (e.code === 'KeyN') {
          e.preventDefault();
          this.callbacks.onToggleMap?.();
          return;
        }
        if (e.code === 'KeyO') {
          e.preventDefault();
          this.callbacks.onToggleOri?.();
          return;
        }
        if (e.code === 'KeyG') {
          e.preventDefault();
          this.callbacks.onToggleResearch?.();
          return;
        }
        if (e.code === 'KeyK') {
          e.preventDefault();
          this.callbacks.onToggleCodex?.();
          return;
        }
        if (e.code === 'KeyU') {
          e.preventDefault();
          this.callbacks.onToggleCreatureGuide?.();
          return;
        }
        if (e.code === 'KeyY') {
          e.preventDefault();
          this.callbacks.onToggleMysteryBoard?.();
          return;
        }
      }

      if (this.mode === InputMode.GAMEPLAY && !modalOpen) {
        if (e.code === 'KeyX') {
          e.preventDefault();
          this.callbacks.onScan?.();
          return;
        }
        if (e.code === 'KeyF') {
          e.preventDefault();
          this.callbacks.onInteract();
          return;
        }
        if (e.code === 'KeyB') {
          e.preventDefault();
          this.callbacks.onToggleBuildMode();
          return;
        }
        if (e.code === 'KeyR' && this.callbacks.isBuildMode()) {
          e.preventDefault();
          this.callbacks.onRotateBuild();
          return;
        }
        if (e.code === 'KeyQ') {
          this.callbacks.onPickBlock();
          return;
        }
        if (e.code === 'KeyV' || e.code === 'KeyC') {
          this.callbacks.onToggleCamera();
          return;
        }
        if (e.code === 'Space') {
          this.jumpQueued = true;
        }
        if (e.code >= 'Digit1' && e.code <= 'Digit6') {
          const slot = Number(e.code.charAt(5)) - 1;
          this.callbacks.onSelectSlot(slot);
          return;
        }
      }
    }

    if (this.mode === InputMode.GAMEPLAY && !modalOpen) {
      this.keysHeld.add(e.code);
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private readonly handleWindowMouseDown = (e: MouseEvent): void => {
    this.callbacks.onUserGesture?.();

    // Middle mouse button while already pointer-locked toggles Mouse-Look OFF cleanly
    if (e.button === 1 && this.pointerLocked) {
      e.preventDefault();
      this.exitPointerLock();
    }
  };

  private readonly handleCanvasMouseDown = (e: MouseEvent): void => {
    this.callbacks.onUserGesture?.();

    const interactiveCinematic =
      this.mode === InputMode.CINEMATIC &&
      Boolean(this.callbacks.isCinematicInteractive?.());

    // Middle Mouse Button (button === 1): Explicit Pointer Lock toggle (Mode A <-> Mode B)
    if (e.button === 1) {
      if (this.mode === InputMode.GAMEPLAY || interactiveCinematic) {
        e.preventDefault();
        // Prevent double-handling with window mousedown when already locked
        if (!this.pointerLocked) {
          this.requestPointerLock();
        }
      }
      return;
    }

    if (
      (this.mode !== InputMode.GAMEPLAY && !interactiveCinematic) ||
      this.callbacks.isModalOpen()
    ) {
      return;
    }

    // Right mouse button: Place block / Use selected survival item (gameplay only)
    if (e.button === 2) {
      if (this.mode === InputMode.GAMEPLAY) {
        e.preventDefault();
        this.callbacks.onPlace();
      }
      return;
    }

    // Left mouse button:
    // - When Pointer Locked: mine immediately
    // - When Normal Pointer Mode: arm drag-look; if released without dragging (>4px), mine on mouseup
    if (e.button === 0) {
      if (this.pointerLocked) {
        if (this.mode === InputMode.GAMEPLAY) {
          this.callbacks.onMine();
        }
        return;
      }
      this.dragButtonDown = true;
      this.dragActive = false;
      this.dragStartX = e.clientX ?? 0;
      this.dragStartY = e.clientY ?? 0;
      this.lastDragX = this.dragStartX;
      this.lastDragY = this.dragStartY;
    }
  };

  private readonly handleWindowMouseUp = (e: MouseEvent): void => {
    if (e.button !== 0 || !this.dragButtonDown) return;
    const wasDragging = this.dragActive;
    this.dragButtonDown = false;
    this.dragActive = false;

    if (
      !wasDragging &&
      !this.pointerLocked &&
      this.mode === InputMode.GAMEPLAY &&
      !this.callbacks.isModalOpen()
    ) {
      this.callbacks.onMine();
    }
  };

  private readonly handleAuxClick = (e: MouseEvent): void => {
    // Prevent browser middle-click autoscroll / tab behavior on game canvas
    if (e.button === 1) {
      e.preventDefault();
    }
  };

  private readonly handleMouseMove = (e: MouseEvent): void => {
    const canLook =
      this.mode === InputMode.GAMEPLAY ||
      (this.mode === InputMode.CINEMATIC &&
        Boolean(this.callbacks.isCinematicInteractive?.()));
    if (!canLook || this.callbacks.isModalOpen()) {
      this.dragButtonDown = false;
      this.dragActive = false;
      return;
    }

    // Mode B (Pointer Lock active): direct mousemove rotates camera
    if (this.pointerLocked) {
      if (performance.now() < this.pointerLockGraceUntil) {
        return;
      }

      const dx = Math.max(-120, Math.min(120, e.movementX)) * this.mouseSensitivity;
      const dy =
        Math.max(-120, Math.min(120, e.movementY)) *
        this.mouseSensitivity *
        (this.invertY ? -1 : 1);
      this.lookDeltaX += dx;
      this.lookDeltaY += dy;
      return;
    }

    // Mode A (Normal Pointer Mode): only rotate while dragging on canvas
    if (!this.dragButtonDown) return;

    const hasClientCoords =
      typeof e.clientX === 'number' && typeof e.clientY === 'number';
    const curX = hasClientCoords ? e.clientX : this.lastDragX + (e.movementX ?? 0);
    const curY = hasClientCoords ? e.clientY : this.lastDragY + (e.movementY ?? 0);
    const stepDx = curX - this.lastDragX;
    const stepDy = curY - this.lastDragY;
    this.lastDragX = curX;
    this.lastDragY = curY;

    if (!this.dragActive) {
      const totalDist = Math.hypot(curX - this.dragStartX, curY - this.dragStartY);
      if (totalDist <= 4) {
        return;
      }
      this.dragActive = true;
    }

    const dragScale = 1.15;
    const dx =
      Math.max(-120, Math.min(120, stepDx)) * dragScale * this.mouseSensitivity;
    const dy =
      Math.max(-120, Math.min(120, stepDy)) *
      dragScale *
      this.mouseSensitivity *
      (this.invertY ? -1 : 1);
    this.lookDeltaX += dx;
    this.lookDeltaY += dy;
  };

  private readonly handleWheel = (e: WheelEvent): void => {
    if (this.mode !== InputMode.GAMEPLAY || this.callbacks.isModalOpen()) {
      return;
    }
    if (Math.abs(e.deltaY) < 2) return;
    e.preventDefault();
    const now = performance.now();
    if (now - this.lastWheelTime < 45) return;
    this.lastWheelTime = now;
    this.callbacks.onCycleSlot(e.deltaY > 0 ? 1 : -1);
  };

  private readonly handleContextMenu = (e: MouseEvent): void => {
    if (this.mode === InputMode.GAMEPLAY && !this.callbacks.isModalOpen()) {
      e.preventDefault();
    }
  };

  private readonly handlePointerLockChange = (): void => {
    const nowLocked =
      typeof document !== 'undefined' &&
      document.pointerLockElement === this.targetElement;
    const wasLocked = this.pointerLocked;
    this.pointerLocked = nowLocked;

    if (nowLocked && !wasLocked) {
      this.pointerLockGraceUntil = performance.now() + 70;
    }

    // Mode B -> Mode A release restores Normal Pointer Mode cleanly without trapping menus
    if (wasLocked !== nowLocked) {
      this.callbacks.onPointerLockChange(nowLocked);
    }
  };

  private readonly handlePointerLockError = (): void => {
    this.pointerLocked = false;
    this.callbacks.onPointerLockChange(false);
    this.callbacks.onPointerLockError?.();
  };

  private readonly handleBlur = (): void => {
    this.clearInputs();
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.hidden) {
      this.clearInputs();
      if (this.pointerLocked) {
        this.exitPointerLock();
      }
    }
  };

  private readonly handleTouchStart = (e: TouchEvent): void => {
    this.callbacks.onUserGesture?.();
    const canLook =
      this.mode === InputMode.GAMEPLAY ||
      (this.mode === InputMode.CINEMATIC &&
        Boolean(this.callbacks.isCinematicInteractive?.()));
    if (!canLook || this.callbacks.isModalOpen()) {
      return;
    }
    if (this.lookTouchId !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    e.preventDefault();
    this.lookTouchId = touch.identifier;
    this.lastLookTouchX = touch.clientX;
    this.lastLookTouchY = touch.clientY;
  };

  private readonly handleTouchMove = (e: TouchEvent): void => {
    if (this.lookTouchId === null) return;
    const canLook =
      this.mode === InputMode.GAMEPLAY ||
      (this.mode === InputMode.CINEMATIC &&
        Boolean(this.callbacks.isCinematicInteractive?.()));
    if (!canLook || this.callbacks.isModalOpen()) {
      this.lookTouchId = null;
      return;
    }
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.lookTouchId) {
        e.preventDefault();
        const dx = touch.clientX - this.lastLookTouchX;
        const dy = touch.clientY - this.lastLookTouchY;
        this.lastLookTouchX = touch.clientX;
        this.lastLookTouchY = touch.clientY;
        this.addTouchLook(dx * 1.9, dy * 1.9);
        break;
      }
    }
  };

  private readonly handleTouchEnd = (e: TouchEvent): void => {
    if (this.lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.lookTouchId) {
        this.lookTouchId = null;
        break;
      }
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousedown', this.handleWindowMouseDown);
    window.addEventListener('mouseup', this.handleWindowMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);
    this.targetElement.addEventListener('mousedown', this.handleCanvasMouseDown);
    this.targetElement.addEventListener('auxclick', this.handleAuxClick);
    this.targetElement.addEventListener('wheel', this.handleWheel, {
      passive: false,
    });
    this.targetElement.addEventListener('contextmenu', this.handleContextMenu);
    this.targetElement.addEventListener('touchstart', this.handleTouchStart, {
      passive: false,
    });
    this.targetElement.addEventListener('touchmove', this.handleTouchMove, {
      passive: false,
    });
    this.targetElement.addEventListener('touchend', this.handleTouchEnd);
    this.targetElement.addEventListener('touchcancel', this.handleTouchEnd);
  }

  public dispose(): void {
    this.exitPointerLock();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousedown', this.handleWindowMouseDown);
    window.removeEventListener('mouseup', this.handleWindowMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange
    );
    document.removeEventListener(
      'pointerlockchange',
      this.handlePointerLockChange
    );
    document.removeEventListener(
      'pointerlockerror',
      this.handlePointerLockError
    );
    this.targetElement.removeEventListener(
      'mousedown',
      this.handleCanvasMouseDown
    );
    this.targetElement.removeEventListener('auxclick', this.handleAuxClick);
    this.targetElement.removeEventListener('wheel', this.handleWheel);
    this.targetElement.removeEventListener(
      'contextmenu',
      this.handleContextMenu
    );
    this.targetElement.removeEventListener('touchstart', this.handleTouchStart);
    this.targetElement.removeEventListener('touchmove', this.handleTouchMove);
    this.targetElement.removeEventListener('touchend', this.handleTouchEnd);
    this.targetElement.removeEventListener('touchcancel', this.handleTouchEnd);
    this.clearInputs();
  }
}
