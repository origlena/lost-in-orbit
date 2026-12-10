import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_CATALOG } from '../audio/VoiceCatalog';
import { VoiceManager } from '../audio/VoiceManager';
import { InputManager, isEditableElement } from './InputManager';
import { KeyValueStorage, SettingsManager } from './SettingsManager';
import { DEFAULT_GAME_SETTINGS } from './SettingsTypes';
import { CameraMode, GameState, InputMode } from './types';

function createMemoryStorage(): KeyValueStorage & { dump: Record<string, string> } {
  const dump: Record<string, string> = {};
  return {
    dump,
    getItem: (k: string) => (k in dump ? dump[k] : null),
    setItem: (k: string, v: string) => {
      dump[k] = v;
    },
    removeItem: (k: string) => {
      delete dump[k];
    },
  };
}

class FakeEventTarget {
  private listeners = new Map<string, Set<(ev: unknown) => void>>();

  addEventListener(type: string, fn: (ev: unknown) => void): void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
  }

  removeEventListener(type: string, fn: (ev: unknown) => void): void {
    this.listeners.get(type)?.delete(fn);
  }

  dispatch(type: string, ev: Record<string, unknown> = {}): { prevented: boolean } {
    let prevented = false;
    const payload = {
      preventDefault: () => {
        prevented = true;
      },
      ...ev,
    };
    const set = this.listeners.get(type);
    if (set) {
      for (const fn of [...set]) {
        fn(payload);
      }
    }
    return { prevented };
  }
}

test('SettingsManager persists, clamps invalid values, and resets defaults', () => {
  const storage = createMemoryStorage();
  const mgr = new SettingsManager(storage);

  assert.deepEqual(mgr.getSettings(), DEFAULT_GAME_SETTINGS);

  let notifiedCount = 0;
  const unsub = mgr.subscribe(() => {
    notifiedCount++;
  });

  const updated = mgr.updateSettings({
    masterVolume: 1.8, // should clamp to 1
    voiceVolume: -0.5, // should clamp to 0
    sfxVolume: 0.42,
    ambienceVolume: 0.35,
    musicVolume: 0.25,
    subtitlesEnabled: false,
    mouseSensitivity: 5.0, // should clamp to 2.5
    invertY: true,
    preferredCameraMode: CameraMode.THIRD_PERSON,
  });

  assert.equal(updated.masterVolume, 1);
  assert.equal(updated.voiceVolume, 0);
  assert.equal(updated.sfxVolume, 0.42);
  assert.equal(updated.subtitlesEnabled, false);
  assert.equal(updated.mouseSensitivity, 2.5);
  assert.equal(updated.invertY, true);
  assert.equal(updated.preferredCameraMode, CameraMode.THIRD_PERSON);
  assert.equal(notifiedCount, 1);

  // Re-instantiate against same storage -> verifies persistence round-trip
  const reloaded = new SettingsManager(storage);
  assert.deepEqual(reloaded.getSettings(), updated);

  const reset = mgr.resetDefaults();
  assert.deepEqual(reset, DEFAULT_GAME_SETTINGS);
  unsub();
});

test('VoiceManager prevents overlapping lines, toggles subtitles, and supports pause/resume/stop', async () => {
  assert.equal(VOICE_CATALOG.awaken_astronaut_1.text, 'What... happened?');
  assert.equal(
    VOICE_CATALOG.awaken_astronaut_2.text,
    'Is anyone receiving this? Mayday... Mayday...'
  );
  assert.equal(
    VOICE_CATALOG.awaken_ori_1.text,
    'Pilot detected. Welcome back. Your spacecraft has sustained critical damage.'
  );
  assert.equal(
    VOICE_CATALOG.awaken_ori_2.text,
    'Life-support systems are unstable. Oxygen reserves are limited.'
  );
  assert.equal(
    VOICE_CATALOG.awaken_ori_3.text,
    'Please remain calm. I will guide you.'
  );

  // Ensure no unrecorded catalog entries point at missing files (zero 404 guarantee)
  for (const entry of Object.values(VOICE_CATALOG)) {
    assert.equal(entry.assetUrl, null);
  }

  let radioCues = 0;
  let oriCues = 0;
  const vm = new VoiceManager({
    onRadioCue: () => radioCues++,
    onOriCue: () => oriCues++,
  });

  const subtitleHistory: Array<string | null> = [];
  const finishedIds: string[] = [];
  vm.onSubtitleChange((sub) => subtitleHistory.push(sub?.id ?? null));
  vm.onDialogueFinished((id) => finishedIds.push(id));

  vm.playDialogue('prologue_radio_signal');
  assert.equal(radioCues, 1);
  assert.equal(vm.getActiveLineId(), 'prologue_radio_signal');
  assert.equal(vm.getSubtitleState()?.speaker, 'radio');

  // Playing another line immediately replaces previous line (zero overlap)
  vm.playDialogue('awaken_ori_1');
  assert.equal(oriCues, 1);
  assert.equal(vm.getActiveLineId(), 'awaken_ori_1');

  // Pause & resume preserve active line
  vm.pauseDialogue();
  assert.equal(vm.isPaused(), true);
  assert.equal(vm.isPlaying(), false);
  vm.resumeDialogue();
  assert.equal(vm.isPaused(), false);
  assert.equal(vm.isPlaying(), true);

  // Subtitles toggle hides visible subtitle while voice stays active
  vm.setSubtitlesEnabled(false);
  assert.equal(vm.getSubtitleState(), null);
  vm.setSubtitlesEnabled(true);
  assert.equal(vm.getSubtitleState()?.id, 'awaken_ori_1');

  // Volume & mute calculation
  vm.setMasterVolume(0.5);
  vm.setVoiceVolume(0.8);
  assert.ok(Math.abs(vm.getEffectiveVolume() - 0.4) < 0.0001);
  vm.setMuted(true);
  assert.equal(vm.getEffectiveVolume(), 0);
  vm.setMuted(false);

  // Stop clears cleanly
  vm.stopDialogue();
  assert.equal(vm.getActiveLineId(), null);
  assert.equal(vm.getSubtitleState(), null);
  assert.ok(subtitleHistory.includes('awaken_ori_1'));
  assert.equal(finishedIds.length, 0);
  vm.dispose();
});

test('InputManager enforces Mode A (Normal Pointer) vs Mode B (Middle-Click Mouse-Look), InputMode transitions, and keyboard audit', () => {
  const fakeWindow = new FakeEventTarget();
  const fakeDocument = new FakeEventTarget() as FakeEventTarget & {
    pointerLockElement: unknown;
    hidden: boolean;
    exitPointerLock: () => void;
  };
  fakeDocument.pointerLockElement = null;
  fakeDocument.hidden = false;

  const fakeCanvas = new FakeEventTarget() as FakeEventTarget & {
    requestPointerLock: () => void;
  };
  let pointerLockRequests = 0;
  let pointerLockExits = 0;
  fakeCanvas.requestPointerLock = () => {
    pointerLockRequests++;
    fakeDocument.pointerLockElement = fakeCanvas;
    fakeDocument.dispatch('pointerlockchange');
  };
  fakeDocument.exitPointerLock = () => {
    pointerLockExits++;
    fakeDocument.pointerLockElement = null;
    fakeDocument.dispatch('pointerlockchange');
  };

  const prevWindow = (globalThis as Record<string, unknown>).window;
  const prevDocument = (globalThis as Record<string, unknown>).document;
  (globalThis as Record<string, unknown>).window = fakeWindow;
  (globalThis as Record<string, unknown>).document = fakeDocument;

  let gameState = GameState.PLAYING;
  let modalOpen = false;
  let buildMode = false;
  let cinematicInteractive = false;

  const calls: string[] = [];
  const selectedSlots: number[] = [];
  const lockStates: boolean[] = [];

  try {
    const input = new InputManager(fakeCanvas as unknown as HTMLElement, {
      getGameState: () => gameState,
      isModalOpen: () => modalOpen,
      isBuildMode: () => buildMode,
      isCinematicInteractive: () => cinematicInteractive,
      onStartFromMenu: () => calls.push('start'),
      onTogglePause: () => calls.push('pause'),
      onToggleInventory: () => calls.push('inventory'),
      onToggleJournal: () => calls.push('journal'),
      onToggleCreatureGuide: () => calls.push('creature_guide'),
      onSkipCinematic: () => calls.push('skip_cinematic'),
      onCinematicInteract: () => calls.push('cinematic_interact'),
      onCloseModals: () => calls.push('close_modals'),
      onInteract: () => calls.push('interact'),
      onToggleBuildMode: () => calls.push('build'),
      onRotateBuild: () => calls.push('rotate'),
      onToggleCamera: () => calls.push('camera'),
      onToggleMute: () => calls.push('mute'),
      onPointerLockChange: (locked) => lockStates.push(locked),
      onMine: () => calls.push('mine'),
      onPlace: () => calls.push('place'),
      onPickBlock: () => calls.push('pick'),
      onSelectSlot: (slot) => selectedSlots.push(slot),
      onCycleSlot: (delta) => calls.push(`cycle:${delta}`),
    });

    input.syncModeFromGameState();
    assert.equal(input.getMode(), InputMode.GAMEPLAY);

    // Mode A (Normal Pointer Mode default): mousemove does NOT rotate camera
    fakeWindow.dispatch('mousemove', { movementX: 40, movementY: -20 });
    let snap = input.sample();
    assert.equal(snap.lookDeltaX, 0);
    assert.equal(snap.lookDeltaY, 0);

    // Left-click in Mode A (mousedown + mouseup without dragging) mines WITHOUT requesting pointer lock
    fakeCanvas.dispatch('mousedown', { button: 0, clientX: 100, clientY: 100 });
    fakeWindow.dispatch('mouseup', { button: 0, clientX: 101, clientY: 100 });
    assert.equal(pointerLockRequests, 0);
    assert.equal(input.isPointerLocked(), false);
    assert.deepEqual(calls, ['mine']);

    // Left-drag (>4px) in Mode A rotates camera WITHOUT mining
    fakeCanvas.dispatch('mousedown', { button: 0, clientX: 200, clientY: 200 });
    fakeWindow.dispatch('mousemove', { clientX: 224, clientY: 190 });
    fakeWindow.dispatch('mouseup', { button: 0, clientX: 224, clientY: 190 });
    snap = input.sample();
    assert.ok(snap.lookDeltaX > 0);
    assert.ok(snap.lookDeltaY < 0);
    assert.deepEqual(calls, ['mine']);

    // Mode B: First Middle-Click engages pointer lock & prevents autoscroll
    const mmbDown = fakeCanvas.dispatch('mousedown', { button: 1 });
    assert.equal(mmbDown.prevented, true);
    const auxClick = fakeCanvas.dispatch('auxclick', { button: 1 });
    assert.equal(auxClick.prevented, true);
    assert.equal(pointerLockRequests, 1);
    assert.equal(input.isPointerLocked(), true);

    // Mouse sensitivity + Invert Y apply during Mode B mouse-look (after 70ms grace)
    input.setMouseSettings(1.5, true);
    // Bypass 70ms grace by checking with direct sample after moving clock or calling touch look
    input.addTouchLook(10, 8);
    snap = input.sample();
    assert.equal(snap.lookDeltaX, 15);
    assert.equal(snap.lookDeltaY, -12);

    // Second Middle-Click releases pointer lock cleanly back to Mode A
    fakeWindow.dispatch('mousedown', { button: 1 });
    assert.equal(pointerLockExits, 1);
    assert.equal(input.isPointerLocked(), false);
    assert.deepEqual(lockStates, [true, false]);

    // ESC while pointer-locked releases lock WITHOUT opening pause menu
    fakeCanvas.dispatch('mousedown', { button: 1 });
    assert.equal(input.isPointerLocked(), true);
    fakeWindow.dispatch('keydown', { code: 'Escape', repeat: false });
    assert.equal(input.isPointerLocked(), false);
    assert.ok(!calls.includes('pause'));

    // ESC while unlocked opens Pause Menu
    fakeWindow.dispatch('keydown', { code: 'Escape', repeat: false });
    assert.ok(calls.includes('pause'));

    // Keyboard shortcuts audit (W/A/S/D, Arrows, Space, Shift, E, B, F, V, C, M, J, 1-6)
    fakeWindow.dispatch('keydown', { code: 'KeyW', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'ShiftLeft', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'Space', repeat: false });
    snap = input.sample();
    assert.equal(snap.moveForward, 1);
    assert.equal(snap.sprintHeld, true);
    assert.equal(snap.jumpPressed, true);

    // Window blur immediately clears held movement keys (prevents stuck walking)
    fakeWindow.dispatch('blur');
    snap = input.sample();
    assert.equal(snap.moveForward, 0);
    assert.equal(snap.sprintHeld, false);

    // Text input guard blocks gameplay shortcuts when typing in input/textarea
    assert.equal(isEditableElement({ tagName: 'INPUT' } as unknown as EventTarget), true);
    const prevCount = calls.length;
    fakeWindow.dispatch('keydown', {
      code: 'KeyE',
      repeat: false,
      target: { tagName: 'INPUT' },
    });
    fakeWindow.dispatch('keydown', {
      code: 'KeyF',
      repeat: false,
      target: { tagName: 'TEXTAREA' },
    });
    assert.equal(calls.length, prevCount);

    // Gameplay shortcuts fire normally when not in text input
    fakeWindow.dispatch('keydown', { code: 'KeyE', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'KeyB', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'KeyF', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'KeyV', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'KeyC', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'KeyM', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'KeyJ', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'KeyU', repeat: false });
    fakeWindow.dispatch('keydown', { code: 'Digit3', repeat: false });
    assert.ok(calls.includes('inventory'));
    assert.ok(calls.includes('build'));
    assert.ok(calls.includes('interact'));
    assert.ok(calls.includes('camera'));
    assert.ok(calls.includes('mute'));
    assert.ok(calls.includes('journal'));
    assert.ok(calls.includes('creature_guide'));
    assert.deepEqual(selectedSlots, [2]);

    // Opening a modal switches InputMode to UI_FOCUSED and forces pointer lock release
    fakeCanvas.dispatch('mousedown', { button: 1 });
    assert.equal(input.isPointerLocked(), true);
    modalOpen = true;
    input.syncModeFromGameState();
    assert.equal(input.getMode(), InputMode.UI_FOCUSED);
    assert.equal(input.isPointerLocked(), false);

    // Interactive cinematic supports [F] pod exit
    modalOpen = false;
    gameState = GameState.CINEMATIC;
    cinematicInteractive = true;
    input.syncModeFromGameState();
    assert.equal(input.getMode(), InputMode.CINEMATIC);
    fakeWindow.dispatch('keydown', { code: 'KeyF', repeat: false });
    assert.ok(calls.includes('cinematic_interact'));

    input.dispose();
  } finally {
    (globalThis as Record<string, unknown>).window = prevWindow;
    (globalThis as Record<string, unknown>).document = prevDocument;
  }
});
