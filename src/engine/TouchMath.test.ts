import assert from 'node:assert/strict';
import test from 'node:test';
import { computeJoystickVector } from './TouchMath';

test('computeJoystickVector filters deadzone, clamps knob to maxRadius, and maps forward/right axes', () => {
  // Inside deadzone -> zero movement
  const idle = computeJoystickVector(3, -3, 48, 0.14);
  assert.equal(idle.moveForward, 0);
  assert.equal(idle.moveRight, 0);
  assert.equal(idle.sprint, false);

  // Full push straight up (negative screen Y) -> forward = +1, sprint = true, knob clamped
  const forward = computeJoystickVector(0, -120, 48, 0.14, 0.84);
  assert.equal(Math.round(forward.moveForward * 100) / 100, 1);
  assert.equal(Math.round(forward.moveRight * 100) / 100, 0);
  assert.equal(forward.knobY, -48);
  assert.equal(forward.sprint, true);

  // Half push right -> positive moveRight, no sprint
  const right = computeJoystickVector(28, 0, 48, 0.14, 0.84);
  assert.ok(right.moveRight > 0.4 && right.moveRight < 0.7);
  assert.equal(right.moveForward, 0);
  assert.equal(right.sprint, false);

  // Full push backward -> negative moveForward, sprint stays false when backing up
  const back = computeJoystickVector(0, 60, 48, 0.14, 0.84);
  assert.equal(Math.round(back.moveForward * 100) / 100, -1);
  assert.equal(back.sprint, false);
});
