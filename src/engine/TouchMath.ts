export interface TouchJoystickVector {
  /** Horizontal movement in [-1, 1] (-1 = left, +1 = right). */
  moveRight: number;
  /** Forward movement in [-1, 1] (-1 = backward, +1 = forward). */
  moveForward: number;
  /** Visual knob offset in pixels from joystick center. */
  knobX: number;
  knobY: number;
  /** True when deflection exceeds the sprint threshold while moving mostly forward. */
  sprint: boolean;
  /** Normalized deflection magnitude in [0, 1]. */
  magnitude: number;
}

/**
 * Pure virtual joystick calculation with circular clamping, deadzone filtering,
 * and automatic outer-ring sprint detection.
 */
export function computeJoystickVector(
  deltaX: number,
  deltaY: number,
  maxRadius: number,
  deadzone = 0.14,
  sprintThreshold = 0.84
): TouchJoystickVector {
  if (!Number.isFinite(deltaX) || !Number.isFinite(deltaY) || maxRadius <= 0) {
    return {
      moveRight: 0,
      moveForward: 0,
      knobX: 0,
      knobY: 0,
      sprint: false,
      magnitude: 0,
    };
  }

  const dist = Math.hypot(deltaX, deltaY);
  const clampedDist = Math.min(dist, maxRadius);
  const ratio = clampedDist / maxRadius;

  if (dist < 1e-5 || ratio <= deadzone) {
    return {
      moveRight: 0,
      moveForward: 0,
      knobX: dist < 1e-5 ? 0 : (deltaX / dist) * clampedDist,
      knobY: dist < 1e-5 ? 0 : (deltaY / dist) * clampedDist,
      sprint: false,
      magnitude: 0,
    };
  }

  const nx = deltaX / dist;
  const ny = deltaY / dist;
  // Remap [deadzone, 1] -> [0, 1] for smooth precision near center
  const scaledMag = Math.min(1, (ratio - deadzone) / (1 - deadzone));
  const moveRight = nx * scaledMag || 0;
  // Screen Y increases downward, so negative deltaY maps to positive forward
  const moveForward = -ny * scaledMag || 0;

  return {
    moveRight,
    moveForward,
    knobX: nx * clampedDist || 0,
    knobY: ny * clampedDist || 0,
    sprint: ratio >= sprintThreshold && moveForward > 0.35,
    magnitude: scaledMag,
  };
}
