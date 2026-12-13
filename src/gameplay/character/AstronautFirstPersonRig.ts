import { CameraMode, GameState } from '../../engine/types';
import { FirstPersonHandsRig } from '../../player/FirstPersonHandsRig';

/**
 * Coordinates the First-Person EVA arms/hands rig and strict visibility separation
 * between First-Person and Third-Person camera modes without triggering character reload
 * or camera-inside-helmet clipping.
 */
export class AstronautFirstPersonRig {
  private readonly handsRig: FirstPersonHandsRig;
  private currentMode: CameraMode = CameraMode.FIRST_PERSON;
  private lastBodyVisible = true;
  private lastHandsVisible = false;

  constructor(handsRig: FirstPersonHandsRig) {
    this.handsRig = handsRig;
  }

  public getHandsRig(): FirstPersonHandsRig {
    return this.handsRig;
  }

  public shouldShowFullBody(gameState: GameState, mode: CameraMode): boolean {
    return (
      gameState === GameState.MENU ||
      gameState === GameState.LOADING ||
      gameState === GameState.CINEMATIC ||
      mode === CameraMode.THIRD_PERSON
    );
  }

  public shouldShowFirstPersonHands(gameState: GameState, mode: CameraMode): boolean {
    return gameState === GameState.PLAYING && mode === CameraMode.FIRST_PERSON;
  }

  public syncCameraVisibility(
    gameState: GameState,
    mode: CameraMode,
    setFullBodyVisible: (visible: boolean) => void
  ): { fullBodyVisible: boolean; firstPersonHandsVisible: boolean } {
    this.currentMode = mode;
    const fullBodyVisible = this.shouldShowFullBody(gameState, mode);
    const firstPersonHandsVisible = this.shouldShowFirstPersonHands(gameState, mode);

    if (fullBodyVisible !== this.lastBodyVisible) {
      setFullBodyVisible(fullBodyVisible);
      this.lastBodyVisible = fullBodyVisible;
    } else {
      // Ensure idempotent alignment on explicit calls
      setFullBodyVisible(fullBodyVisible);
    }

    if (firstPersonHandsVisible !== this.lastHandsVisible) {
      this.handsRig.setVisible(firstPersonHandsVisible);
      this.lastHandsVisible = firstPersonHandsVisible;
    } else {
      this.handsRig.setVisible(firstPersonHandsVisible);
    }

    return { fullBodyVisible, firstPersonHandsVisible };
  }

  public getCameraMode(): CameraMode {
    return this.currentMode;
  }

  public triggerInteract(): void {
    this.handsRig.triggerActionSwing();
  }

  public triggerScan(): void {
    this.handsRig.triggerScanPulse();
  }
}
