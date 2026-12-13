/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './engine/GameEngine';
import { GameStateStore } from './engine/GameStateStore';
import { GameSettings } from './engine/SettingsTypes';
import { CameraMode, GameState, HudSnapshot } from './engine/types';
import { BaseStructureId } from './gameplay/base/BaseTypes';
import { getItemDefinition } from './gameplay/inventory/ItemRegistry';
import { EquipmentSlot } from './gameplay/inventory/ItemTypes';
import { OutpostLogId } from './gameplay/outpost/OutpostTypes';
import { ShipSystemId } from './gameplay/ship/ShipTypes';
import { SpaceflightStationId } from './gameplay/spaceflight/SpaceflightTypes';
import { TutorialStepId } from './gameplay/story/StoryTypes';
import { UndergroundLogId } from './gameplay/underground/UndergroundTypes';
import { CampaignEndingOverlay } from './ui/CampaignEndingOverlay';
import { ChapterIntroBanner } from './ui/ChapterIntroBanner';
import { CinematicOverlay } from './ui/CinematicOverlay';
import { DeathRecoveryOverlay } from './ui/DeathRecoveryOverlay';
import { FirstPersonVisorOverlay } from './ui/FirstPersonVisorOverlay';
import { GameHUD } from './ui/GameHUD';
import { InventoryCraftingModal } from './ui/InventoryCraftingModal';
import { LoadingScreen } from './ui/LoadingScreen';
import { MainMenu } from './ui/MainMenu';
import { OutpostInteractionModal } from './ui/OutpostInteractionModal';
import { PauseMenu } from './ui/PauseMenu';
import { ORICompanionPanel } from './ui/assistance/ORICompanionPanel';
import { EnhancedPlanetaryMap } from './ui/navigation/EnhancedPlanetaryMap';
import type {
  LandmarkLayer,
  MapFilterCategory,
  NavigationMode,
} from './navigation';
import type { Vec3 } from './engine/types';
import { ResearchDatabaseModal } from './ui/research/ResearchDatabaseModal';
import { StoryCodexModal } from './ui/story/StoryCodexModal';
import { CreatureFieldGuideModal } from './ui/creatures/CreatureFieldGuideModal';
import { MysteryBoardModal } from './ui/investigation/MysteryBoardModal';
import type { AnalysisActionType, EvidenceRelationType } from './story/investigation';
import { SettingsModal } from './ui/SettingsModal';
import { SpacecraftConsoleModal } from './ui/SpacecraftConsoleModal';
import { SpaceflightStationModal } from './ui/SpaceflightStationModal';
import { StorageContainerModal } from './ui/StorageContainerModal';
import { StoryJournalModal } from './ui/StoryJournalModal';
import { SubtitleBar } from './ui/SubtitleBar';
import { TouchControls, TouchUseActionKind } from './ui/TouchControls';
import { TransmissionSequenceOverlay } from './ui/TransmissionSequenceOverlay';
import { UndergroundTerminalModal } from './ui/UndergroundTerminalModal';
import {
  ExpeditionUIPreviewSuite,
  isValidPreviewScreenId,
} from './ui/previews/ExpeditionUIPreviewSuite';
import type { PreviewScreenId } from './ui/previews/PreviewData';

function detectTouchEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const hasTouchPoints =
    typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  const narrowViewport = window.innerWidth < 900;
  return coarsePointer || hasTouchPoints || narrowViewport;
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const storeRef = useRef<GameStateStore | null>(null);

  if (!storeRef.current) {
    storeRef.current = new GameStateStore();
  }

  const [hud, setHud] = useState<HudSnapshot>(() =>
    storeRef.current!.getSnapshot()
  );
  const [detectedTouch, setDetectedTouch] = useState<boolean>(() =>
    detectTouchEnvironment()
  );
  const [touchOverride, setTouchOverride] = useState<boolean | null>(null);
  const [uiPreviewState, setUiPreviewState] = useState<{
    open: boolean;
    screen: PreviewScreenId;
  }>(() => {
    if (typeof window === 'undefined') {
      return { open: false, screen: 'fp-hud' };
    }
    const params = new URLSearchParams(window.location.search);
    const screenParam = params.get('screen');
    return {
      open: params.get('uiPreview') === '1',
      screen: isValidPreviewScreenId(screenParam) ? screenParam : 'fp-hud',
    };
  });

  useEffect(() => {
    const updateDetection = () => {
      setDetectedTouch((prev) => prev || detectTouchEnvironment());
    };
    const onResize = () => {
      const coarse =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      const touchPoints =
        typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
      setDetectedTouch(coarse || touchPoints || window.innerWidth < 900);
    };
    const onFirstTouch = () => {
      setDetectedTouch(true);
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('touchstart', onFirstTouch, {
      passive: true,
      once: true,
    });
    updateDetection();

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('touchstart', onFirstTouch);
    };
  }, []);

  useEffect(() => {
    const store = storeRef.current!;
    const unsubscribe = store.subscribe((next) => {
      setHud(next);
    });

    const container = canvasMountRef.current;
    if (container && !engineRef.current) {
      const params = new URLSearchParams(window.location.search);
      const autoStart = params.get('autostart') === '1';
      const legacyVoxel = params.get('legacyVoxel') === '1';
      const terrainDebugChunks = params.get('terrainDebugChunks') === '1';
      const terrainDebugLOD = params.get('terrainDebugLOD') === '1';
      const terrainDebugStreaming =
        params.get('terrainDebugStreaming') === '1';
      const assetDebug = params.get('assetDebug') === '1';
      try {
        engineRef.current = new GameEngine(container, store, autoStart, {
          legacyVoxel,
          terrainDebugChunks,
          terrainDebugLOD,
          terrainDebugStreaming,
          assetDebug,
        });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to initialize 3D WebGL context.';
        store.setWebglError(message);
        store.setGameState(GameState.MENU);
      }
    }

    return () => {
      unsubscribe();
      if (engineRef.current) {
        engineRef.current.dispose();
        engineRef.current = null;
      }
    };
  }, []);

  const touchControlsActive = touchOverride ?? detectedTouch;
  const anyModalOpen =
    hud.isSettingsOpen ||
    hud.inventory.isOpen ||
    hud.ship.isPanelOpen ||
    hud.storage.isOpen ||
    hud.story.isJournalOpen ||
    hud.story.activeChapterIntro !== null ||
    hud.map.isOpen ||
    hud.isOriCompanionOpen ||
    hud.isResearchDatabaseOpen ||
    hud.isStoryCodexOpen ||
    hud.isCreatureGuideOpen ||
    hud.isMysteryBoardOpen ||
    hud.activeOutpostModal !== null ||
    hud.activeUndergroundModal !== null ||
    hud.activeSpaceflightStation !== null ||
    hud.isCampaignEndingOpen;

  const handleContinueGame = () => {
    void engineRef.current?.continueSavedGame();
  };
  const handleStartNewWorld = () => {
    void engineRef.current?.startNewWorld();
  };
  const handleReplayPrologueFromMenu = () => {
    engineRef.current?.replayOpeningCinematic('menu');
  };
  const handleReplayPrologueFromJournal = () => {
    engineRef.current?.replayOpeningCinematic('playing');
  };
  const handleActivatePodControls = () => {
    engineRef.current?.activateAwakeningPodControls();
  };
  const handleSkipCinematic = () => {
    engineRef.current?.skipOpeningCinematic();
  };
  const handleOpenSettings = () => engineRef.current?.openSettings();
  const handleCloseSettings = () => engineRef.current?.closeSettings();
  const handleUpdateSettings = (partial: Partial<GameSettings>) =>
    engineRef.current?.updateSettings(partial);
  const handleResetSettings = () => engineRef.current?.resetSettingsDefaults();
  const handleToggleJournal = () => engineRef.current?.toggleJournal();
  const handleOpenJournal = () => engineRef.current?.openJournal();
  const handleCloseJournal = () => engineRef.current?.closeJournal();
  const handleToggleMap = () => engineRef.current?.toggleMap();
  const handleCloseMap = () => engineRef.current?.closeMap();
  const handleToggleOri = () => engineRef.current?.toggleOriCompanion();
  const handleCloseOri = () => engineRef.current?.toggleOriCompanion();
  const handleToggleResearch = () => engineRef.current?.toggleResearchDatabase();
  const handleCloseResearch = () => engineRef.current?.toggleResearchDatabase();
  const handleToggleCodex = () => engineRef.current?.toggleStoryCodex();
  const handleCloseCodex = () => engineRef.current?.toggleStoryCodex();
  const handleToggleCreatureGuide = () => engineRef.current?.toggleCreatureFieldGuide();
  const handleCloseCreatureGuide = () => engineRef.current?.toggleCreatureFieldGuide();
  const handleToggleMysteryBoard = () => engineRef.current?.toggleMysteryBoard();
  const handleSelectMysteryEvidence = (evidenceId: string | null) =>
    engineRef.current?.selectMysteryEvidence(evidenceId);
  const handleAnalyzeMysteryEvidence = (
    evidenceId: string,
    actionType: AnalysisActionType
  ) =>
    engineRef.current?.analyzeMysteryEvidence(evidenceId, actionType) ?? {
      ok: false,
      reason: 'Engine unavailable',
    };
  const handleConnectMysteryEvidence = (
    fromId: string,
    toId: string,
    relationType: EvidenceRelationType
  ) =>
    engineRef.current?.connectMysteryEvidence(fromId, toId, relationType) ?? {
      ok: false,
      reason: 'Engine unavailable',
    };
  const handleFormulateMysteryDeduction = (deductionId: string) =>
    engineRef.current?.formulateMysteryDeduction(deductionId) ?? {
      ok: false,
      reason: 'Engine unavailable',
    };
  const handleMoveMysteryNode = (evidenceId: string, x: number, y: number) =>
    engineRef.current?.moveMysteryNode(evidenceId, x, y);
  const handleTogglePinMysteryEvidence = (evidenceId: string) =>
    engineRef.current?.togglePinMysteryEvidence(evidenceId);
  const handleResetMysteryBoardLayout = () =>
    engineRef.current?.resetMysteryBoardLayout();
  const handleCompleteValleySynthesis = () =>
    engineRef.current?.completeFrozenValleyTriangulationFromBoard() ?? {
      ok: false,
      reason: 'Engine unavailable',
    };
  const handleGetCodexInsights = useCallback(
    (codexEntryId: string) =>
      engineRef.current?.mysteryBoard.getConnectedCodexInsights(codexEntryId) ?? {
        evidenceTitles: [],
        deductionConclusions: [],
      },
    []
  );
  const handleScan = () => engineRef.current?.performScan();
  const handleCloseOutpostModal = () => engineRef.current?.closeOutpostModal();
  const handleRestoreAuxPower = () =>
    engineRef.current?.attemptRestoreOutpostPower() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleCollectResearchLog = (logId: OutpostLogId) =>
    engineRef.current?.collectOutpostResearchLog(logId) ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleRepairCommsArray = () =>
    engineRef.current?.attemptRepairCommsArray() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleActivateCommsArray = () =>
    engineRef.current?.activateCommsArrayTransmission() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleInsertSectorBDataCore = () =>
    engineRef.current?.insertSectorBDataCore() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleDecryptSectorBProtocol = () =>
    engineRef.current?.decryptSectorBProtocol() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleToggleSectorBDoor = () =>
    engineRef.current?.toggleSectorBDoor() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleCloseUndergroundModal = () =>
    engineRef.current?.closeUndergroundModal();
  const handleTriggerElevator = (target?: 'top' | 'bottom') =>
    engineRef.current?.triggerElevatorRide(target) ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleActivateComplexAccess = () =>
    engineRef.current?.activateComplexAccess() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleRestoreLabPower = () =>
    engineRef.current?.restoreLabPower() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleCollectUndergroundLog = (logId: UndergroundLogId) =>
    engineRef.current?.collectUndergroundLabLog(logId) ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleRecoverNavComponent = () =>
    engineRef.current?.recoverNavComponent() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleRepairSignalReceiver = (method: 'electronics' | 'crystals') =>
    engineRef.current?.repairSignalReceiver(method) ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleAnalyzeDeepFrequency = () =>
    engineRef.current?.analyzeDeepFrequency() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleRestoreArchivePower = () =>
    engineRef.current?.restoreArchivePower() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleInsertNavComponent = () =>
    engineRef.current?.insertNavComponentToArchive() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleRecoverLostNavCore = () =>
    engineRef.current?.recoverLostNavCore() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleCompleteSurfaceDebrief = () =>
    engineRef.current?.completeSurfaceDebrief() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleSkipTransmission = () =>
    engineRef.current?.skipActiveTransmission();
  const handleDismissChapterIntro = () =>
    engineRef.current?.dismissChapterIntro();
  const handleDismissOriDialogue = () =>
    engineRef.current?.dismissOriDialogue();
  const handleDismissTutorial = () =>
    engineRef.current?.dismissActiveTutorial();
  const handleAcknowledgeTutorial = () =>
    engineRef.current?.acknowledgeOnboardingStep();
  const handleSkipOnboarding = () =>
    engineRef.current?.skipOnboarding();
  const handleReplayTutorial = (id: TutorialStepId) =>
    engineRef.current?.replayTutorial(id);
  const handleSaveGame = () =>
    engineRef.current?.saveGameManual() ??
    Promise.resolve({ ok: false, message: 'Engine unavailable' });
  const handleDismissPersistenceNotice = () =>
    engineRef.current?.dismissPersistenceNotice();
  const handlePause = () => engineRef.current?.pauseGame();
  const handleResume = () => engineRef.current?.resumeGame();
  const handleReturnToMenu = () => engineRef.current?.returnToMenu();
  const handleRecover = () => engineRef.current?.recoverFromDeath();
  const handleToggleCamera = () => engineRef.current?.toggleCameraMode();
  const handleToggleMute = () => engineRef.current?.toggleMute();
  const handleToggleTouchControls = () =>
    setTouchOverride((prev) => !(prev ?? detectedTouch));
  const handleToggleInventory = () => engineRef.current?.toggleInventory();
  const handleCloseInventory = () => engineRef.current?.closeInventory();
  const handleSelectSlot = (slot: number) =>
    engineRef.current?.selectHotbarSlot(slot);
  const handleTransferSlot = (from: number, to: number) =>
    engineRef.current?.transferInventorySlot(from, to);
  const handleSplitSlot = (from: number) =>
    engineRef.current?.splitInventorySlot(from);
  const handleUseSlot = (slot: number) =>
    engineRef.current?.useInventorySlot(slot);
  const handleUnequipSlot = (slot: EquipmentSlot) =>
    engineRef.current?.unequipSlot(slot);
  const handleCraftRecipe = (recipeId: string) =>
    engineRef.current?.craftRecipe(recipeId) ?? {
      ok: false,
      message: 'Engine unavailable',
    };

  // Phase 3 handlers
  const handleInteract = useCallback(() => {
    engineRef.current?.interact();
  }, []);
  const handleCloseShipPanel = () => engineRef.current?.closeShipPanel();
  const handleRepairShipSystem = (systemId: ShipSystemId) =>
    engineRef.current?.repairShipSystem(systemId) ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleRunDiagnostics = () =>
    engineRef.current?.runShipFlightDiagnostics() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleDecodeNavArchive = () =>
    engineRef.current?.decodeNavigationArchive() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleOverhaulPropulsion = () =>
    engineRef.current?.overhaulPropulsionSystem() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleTestPropulsion = () =>
    engineRef.current?.testPropulsionSystem() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleVerifyFuelPower = () =>
    engineRef.current?.verifyBaseFuelPowerGrid() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleLoadFuelCell = () =>
    engineRef.current?.loadShipFuelCell() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleSyncOrbitalComms = () =>
    engineRef.current?.syncOutpostOrbitalComms() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleInstallLaunchControl = () =>
    engineRef.current?.installLaunchControlModule() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleVerifyChecklist = () =>
    engineRef.current?.verifyLaunchReadinessChecklist() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleExecuteFinale = () =>
    engineRef.current?.executePreLaunchFinale() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleInitiateChapter5Launch = () =>
    engineRef.current?.initiateChapter5Launch() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleSelectSpaceflightStation = (id: SpaceflightStationId) =>
    engineRef.current?.openSpaceflightStation(id);
  const handleCloseSpaceflightStation = () =>
    engineRef.current?.closeSpaceflightStation();
  const handleInspectShipStatus = () =>
    engineRef.current?.inspectSpaceflightShipStatus() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleMonitorLifeSupport = () =>
    engineRef.current?.monitorSpaceflightLifeSupport() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleCheckNavSystems = () =>
    engineRef.current?.checkSpaceflightNavSystems() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleBalanceCoolant = () =>
    engineRef.current?.balanceSpaceflightCoolant() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleCalibrateThrusterTrim = () =>
    engineRef.current?.calibrateSpaceflightThrusterTrim() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleVisitObservationWindow = () =>
    engineRef.current?.visitSpaceflightObservationWindow() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleInspectCommsConsole = () =>
    engineRef.current?.inspectSpaceflightCommsConsole() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleCompareArchivedLogs = () =>
    engineRef.current?.compareSpaceflightArchivedLogs() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleIsolateSignalSource = () =>
    engineRef.current?.isolateSpaceflightSignalSource() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleDiagnoseNavConflict = () =>
    engineRef.current?.diagnoseSpaceflightNavConflict() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleRestoreEarthCourse = () =>
    engineRef.current?.restoreSpaceflightEarthCourse() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleConfirmEarthApproach = () =>
    engineRef.current?.confirmSpaceflightEarthApproach() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleRunFinalDiagnostics = () =>
    engineRef.current?.runSpaceflightFinalDiagnostics() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleEstablishEarthComms = () =>
    engineRef.current?.establishSpaceflightEarthComms() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleTriggerEarthReturn = () =>
    engineRef.current?.triggerSpaceflightEarthReturnSequence() ?? {
      ok: false,
      message: 'Engine unavailable',
    };
  const handleContinueExploringAfterEnding = () =>
    engineRef.current?.continueExploringAfterEnding();
  const handleToggleBuildMode = () => engineRef.current?.toggleBuildMode();
  const handleSelectStructure = (id: BaseStructureId) =>
    engineRef.current?.selectBaseStructure(id);
  const handleRotateBuild = useCallback(() => {
    engineRef.current?.rotateBuildPreview();
  }, []);
  const handlePlaceStructure = () =>
    engineRef.current?.placeSelectedBaseStructure();
  const handleCloseStorage = () => engineRef.current?.closeStorageContainer();
  const handleTransferPlayerToStorage = (playerSlotIndex: number) =>
    engineRef.current?.transferPlayerToStorage(playerSlotIndex);
  const handleTransferStorageToPlayer = (containerSlotIndex: number) =>
    engineRef.current?.transferStorageToPlayer(containerSlotIndex);

  const handleTouchMove = useCallback(
    (right: number, forward: number, sprint: boolean) => {
      engineRef.current?.setTouchMove(right, forward, sprint);
    },
    []
  );
  const handleTouchJump = useCallback((held: boolean) => {
    engineRef.current?.setTouchJump(held);
  }, []);
  const handleTouchMine = useCallback(() => {
    engineRef.current?.triggerMine();
  }, []);
  const handleTouchUseOrPlace = useCallback(() => {
    engineRef.current?.triggerUseOrPlace();
  }, []);

  const handleSetNavigationMode = useCallback((mode: NavigationMode) => {
    engineRef.current?.setNavigationMode(mode);
  }, []);
  const handleRequestOriHint = useCallback(
    () => engineRef.current?.requestContextualHint() ?? null,
    []
  );
  const handleAskOriQuestion = useCallback(
    (query: string) => engineRef.current?.askOriQuestion(query) ?? 'ORI offline.',
    []
  );
  const handleRequestGuidance = useCallback(
    (target?: {
      targetId: string;
      targetLabel: string;
      targetPosition: Vec3;
      layer: LandmarkLayer;
    }) => {
      engineRef.current?.requestTemporaryGuidance(target);
    },
    []
  );
  const handleClearGuidance = useCallback(() => {
    engineRef.current?.clearGuidance();
  }, []);
  const handleAddPlayerMarker = useCallback(
    (label: string, position: Vec3, layer: LandmarkLayer) => {
      engineRef.current?.addPlayerMapMarker(label, position, layer);
    },
    []
  );
  const handleRemovePlayerMarker = useCallback((id: string) => {
    engineRef.current?.removePlayerMapMarker(id);
  }, []);
  const handleToggleMapFilter = useCallback((category: MapFilterCategory) => {
    engineRef.current?.toggleMapFilter(category);
  }, []);

  const activeSlot = hud.inventory.slots[hud.inventory.selectedSlot];
  const activeDef =
    activeSlot?.itemId && activeSlot.quantity > 0
      ? getItemDefinition(activeSlot.itemId)
      : null;

  let touchUseActionKind: TouchUseActionKind = 'none';
  if (activeDef) {
    if (activeDef.consumable) touchUseActionKind = 'use';
    else if (activeDef.equipment) touchUseActionKind = 'equip';
    else if (activeDef.deployableLight) touchUseActionKind = 'deploy';
    else if (activeDef.placeableBlock !== undefined)
      touchUseActionKind = 'build';
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#050814]">
      {/* Isolated WebGL viewport mount — React HUD state updates never recreate this canvas */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 w-full h-full game-viewport-touch transition-[filter] duration-150"
        style={
          hud.gameState === GameState.CINEMATIC &&
          hud.cinematic.awakeningBlurPx > 0.2
            ? { filter: `blur(${hud.cinematic.awakeningBlurPx}px)` }
            : undefined
        }
        aria-label="Lost in Orbit 3D Game Viewport"
      />

      {hud.webglError && (
        <div
          role="alert"
          data-testid="webgl-error-overlay"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050814]/95 p-6"
        >
          <div className="hud-panel max-w-md rounded-sm p-6 text-center flex flex-col gap-4 border border-amber-400/50">
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-amber-400">
              Graphics Context Unavailable
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">{hud.webglError}</p>
            <div className="flex justify-center pt-1">
              <button
                type="button"
                data-testid="webgl-error-reload"
                onClick={() => window.location.reload()}
                className="min-h-[40px] px-5 py-2 rounded-sm bg-[#f59e0b] hover:bg-[#fbbf24] text-[#050814] font-display font-bold text-xs tracking-[0.1em] uppercase cursor-pointer"
              >
                Reload Simulation
              </button>
            </div>
          </div>
        </div>
      )}

      {hud.gameState === GameState.LOADING && (
        <LoadingScreen progress={hud.loadingProgress} stage={hud.loadingStage} />
      )}

      {hud.gameState === GameState.MENU && !uiPreviewState.open && (
        <MainMenu
          persistence={hud.persistence}
          onContinueGame={handleContinueGame}
          onStartNewWorld={handleStartNewWorld}
          onReplayPrologue={handleReplayPrologueFromMenu}
          onOpenSettings={handleOpenSettings}
          onOpenUiPreview={() =>
            setUiPreviewState((prev) => ({ ...prev, open: true }))
          }
          onDismissNotice={handleDismissPersistenceNotice}
        />
      )}

      {hud.gameState === GameState.CINEMATIC && (
        <CinematicOverlay
          cinematic={hud.cinematic}
          subtitlesEnabled={hud.settings.subtitlesEnabled}
          pointerLocked={hud.pointerLocked}
          onActivatePodControls={handleActivatePodControls}
          onSkip={handleSkipCinematic}
        />
      )}

      {hud.gameState === GameState.PLAYING && (
        <>
          {hud.cameraMode === CameraMode.FIRST_PERSON && (
            <FirstPersonVisorOverlay
              oxygenWarning={hud.survival.oxygenWarning}
              inSafeZone={hud.survival.inSafeZone}
            />
          )}

          <GameHUD
            cameraMode={hud.cameraMode}
            worldRuntimeType={hud.worldRuntimeType}
            terrainDebug={hud.terrainDebug}
            assetDebug={hud.assetDebug}
            pointerLocked={hud.pointerLocked}
            muted={hud.muted}
            coords={hud.playerCoords}
            playerChunk={hud.playerChunk}
            grounded={hud.grounded}
            streamingChunks={hud.streamingChunks}
            survival={hud.survival}
            inventory={hud.inventory}
            ship={hud.ship}
            base={hud.base}
            objectives={hud.objectives}
            persistence={hud.persistence}
            story={hud.story}
            campaign={hud.campaign}
            outpost={hud.outpost}
            underground={hud.underground}
            launchPrep={hud.launchPrep}
            spaceflight={hud.spaceflight}
            targetBlock={hud.targetBlock}
            interactionPrompt={hud.interactionPrompt}
            actionFeedback={hud.actionFeedback}
            anyModalOpen={anyModalOpen}
            touchControlsActive={touchControlsActive}
            onSelectSlot={handleSelectSlot}
            onToggleInventory={handleToggleInventory}
            onToggleJournal={handleToggleJournal}
            onToggleMap={handleToggleMap}
            onDismissOriDialogue={handleDismissOriDialogue}
            onDismissTutorial={handleDismissTutorial}
            onAcknowledgeTutorial={handleAcknowledgeTutorial}
            onSkipOnboarding={handleSkipOnboarding}
            onToggleBuildMode={handleToggleBuildMode}
            onSelectStructure={handleSelectStructure}
            onRotateBuild={handleRotateBuild}
            onPlaceStructure={handlePlaceStructure}
            onInteract={handleInteract}
            onToggleCamera={handleToggleCamera}
            onToggleMute={handleToggleMute}
            onPause={handlePause}
            navigationGuidance={hud.navigationGuidance}
            hybridNavigation={hud.hybridNavigation}
            onRequestHint={handleRequestOriHint}
            onClearGuidance={handleClearGuidance}
            onToggleOri={handleToggleOri}
            onToggleResearch={handleToggleResearch}
            onToggleCodex={handleToggleCodex}
            onToggleCreatureGuide={handleToggleCreatureGuide}
            mysteryBoard={hud.mysteryBoard}
            onToggleMysteryBoard={handleToggleMysteryBoard}
            onScan={handleScan}
          />

          {touchControlsActive && !anyModalOpen && (
            <TouchControls
              useActionKind={touchUseActionKind}
              hasTargetBlock={hud.targetBlock !== null}
              buildMode={hud.base.buildMode}
              canPlacePreview={hud.base.canPlacePreview}
              isTerrainMode={hud.worldRuntimeType === 'terrain'}
              interactionPrompt={hud.interactionPrompt}
              onMove={handleTouchMove}
              onJump={handleTouchJump}
              onMine={handleTouchMine}
              onUseOrPlace={handleTouchUseOrPlace}
              onRotateBuild={handleRotateBuild}
              onInteract={handleInteract}
            />
          )}

          {hud.story.activeChapterIntro && (
            <ChapterIntroBanner
              chapter={hud.story.activeChapterIntro}
              onContinue={handleDismissChapterIntro}
            />
          )}

          {hud.story.isJournalOpen && (
            <StoryJournalModal
              story={hud.story}
              campaign={hud.campaign}
              outpost={hud.outpost}
              underground={hud.underground}
              launchPrep={hud.launchPrep}
              spaceflight={hud.spaceflight}
              touchControlsActive={touchControlsActive}
              onClose={handleCloseJournal}
              onReplayTutorial={handleReplayTutorial}
              onReplayPrologue={handleReplayPrologueFromJournal}
              onOpenMysteryBoard={handleToggleMysteryBoard}
            />
          )}

          {hud.map.isOpen && engineRef.current && (
            <EnhancedPlanetaryMap
              navigationManager={engineRef.current.navigation}
              navigationMode={hud.hybridNavigation.mode}
              playerPos={hud.playerCoords}
              playerYaw={hud.map.playerYaw}
              isUnderground={hud.underground.inUnderground}
              activeGuidance={hud.hybridNavigation.activeGuidance}
              onSetNavigationMode={handleSetNavigationMode}
              onRequestGuidance={handleRequestGuidance}
              onClearGuidance={handleClearGuidance}
              onAddPlayerMarker={handleAddPlayerMarker}
              onRemovePlayerMarker={handleRemovePlayerMarker}
              onToggleFilter={handleToggleMapFilter}
              onClose={handleCloseMap}
            />
          )}

          {hud.isOriCompanionOpen && engineRef.current && (
            <ORICompanionPanel
              coordinator={engineRef.current.assistance}
              hud={hud}
              onRequestHint={handleRequestOriHint}
              onAskQuestion={handleAskOriQuestion}
              onRequestGuidance={handleRequestGuidance}
              onClearGuidance={handleClearGuidance}
              onClose={handleCloseOri}
            />
          )}

          {hud.isResearchDatabaseOpen && engineRef.current && (
            <ResearchDatabaseModal
              database={engineRef.current.researchDatabase}
              onClose={handleCloseResearch}
            />
          )}

          {hud.isStoryCodexOpen && engineRef.current && (
            <StoryCodexModal
              unlockedIds={engineRef.current.storyCodexState.unlockedCodexIds}
              codexState={engineRef.current.storyCodexState}
              getCodexInsights={handleGetCodexInsights}
              onClose={handleCloseCodex}
            />
          )}

          {hud.isMysteryBoardOpen && (
            <MysteryBoardModal
              mysteryBoard={hud.mysteryBoard}
              onSelectEvidence={handleSelectMysteryEvidence}
              onAnalyzeEvidence={handleAnalyzeMysteryEvidence}
              onConnectEvidence={handleConnectMysteryEvidence}
              onFormulateDeduction={handleFormulateMysteryDeduction}
              onMoveNode={handleMoveMysteryNode}
              onTogglePin={handleTogglePinMysteryEvidence}
              onResetLayout={handleResetMysteryBoardLayout}
              onCompleteValleySynthesis={handleCompleteValleySynthesis}
              onClose={handleToggleMysteryBoard}
            />
          )}

          {hud.isCreatureGuideOpen && (
            <CreatureFieldGuideModal
              creatureState={hud.creatureState}
              onClose={handleCloseCreatureGuide}
            />
          )}

          {hud.activeOutpostModal && (
            <OutpostInteractionModal
              modalKind={hud.activeOutpostModal}
              outpost={hud.outpost}
              inventory={hud.inventory}
              chapter2Completed={hud.story.chapterCompletedIds.includes(
                'ch2_silent_outpost'
              )}
              launchPrep={hud.launchPrep}
              onClose={handleCloseOutpostModal}
              onRestoreAuxPower={handleRestoreAuxPower}
              onCollectResearchLog={handleCollectResearchLog}
              onRepairCommsArray={handleRepairCommsArray}
              onActivateCommsArray={handleActivateCommsArray}
              onInsertSectorBDataCore={handleInsertSectorBDataCore}
              onDecryptSectorBProtocol={handleDecryptSectorBProtocol}
              onToggleSectorBDoor={handleToggleSectorBDoor}
              onSyncOrbitalComms={handleSyncOrbitalComms}
            />
          )}

          {hud.activeUndergroundModal && (
            <UndergroundTerminalModal
              modalKind={hud.activeUndergroundModal}
              underground={hud.underground}
              inventory={hud.inventory}
              onClose={handleCloseUndergroundModal}
              onTriggerElevator={handleTriggerElevator}
              onActivateComplexAccess={handleActivateComplexAccess}
              onRestoreLabPower={handleRestoreLabPower}
              onCollectLog={handleCollectUndergroundLog}
              onRecoverNavComponent={handleRecoverNavComponent}
              onRepairSignalReceiver={handleRepairSignalReceiver}
              onAnalyzeDeepFrequency={handleAnalyzeDeepFrequency}
              onRestoreArchivePower={handleRestoreArchivePower}
              onInsertNavComponent={handleInsertNavComponent}
              onRecoverLostNavCore={handleRecoverLostNavCore}
              onCompleteSurfaceDebrief={handleCompleteSurfaceDebrief}
            />
          )}

          {hud.inventory.isOpen && (
            <InventoryCraftingModal
              inventory={hud.inventory}
              survival={hud.survival}
              onClose={handleCloseInventory}
              onTransferSlot={handleTransferSlot}
              onSplitSlot={handleSplitSlot}
              onUseSlot={handleUseSlot}
              onUnequipSlot={handleUnequipSlot}
              onCraftRecipe={handleCraftRecipe}
            />
          )}

          {hud.ship.isPanelOpen && (
            <SpacecraftConsoleModal
              ship={hud.ship}
              launchPrep={hud.launchPrep}
              inventory={hud.inventory}
              onClose={handleCloseShipPanel}
              onRepairSystem={handleRepairShipSystem}
              onRunDiagnostics={handleRunDiagnostics}
              onDecodeNavArchive={handleDecodeNavArchive}
              onOverhaulPropulsion={handleOverhaulPropulsion}
              onTestPropulsion={handleTestPropulsion}
              onVerifyFuelPower={handleVerifyFuelPower}
              onLoadFuelCell={handleLoadFuelCell}
              onInstallLaunchControl={handleInstallLaunchControl}
              onVerifyChecklist={handleVerifyChecklist}
              onExecuteFinale={handleExecuteFinale}
              onInitiateChapter5Launch={handleInitiateChapter5Launch}
            />
          )}

          {hud.activeSpaceflightStation && (
            <SpaceflightStationModal
              activeStation={hud.activeSpaceflightStation}
              spaceflight={hud.spaceflight}
              story={hud.story}
              onClose={handleCloseSpaceflightStation}
              onSelectStation={handleSelectSpaceflightStation}
              onInspectShipStatus={handleInspectShipStatus}
              onMonitorLifeSupport={handleMonitorLifeSupport}
              onCheckNavSystems={handleCheckNavSystems}
              onBalanceCoolant={handleBalanceCoolant}
              onCalibrateThrusterTrim={handleCalibrateThrusterTrim}
              onVisitObservationWindow={handleVisitObservationWindow}
              onInspectCommsConsole={handleInspectCommsConsole}
              onCompareArchivedLogs={handleCompareArchivedLogs}
              onIsolateSignalSource={handleIsolateSignalSource}
              onDiagnoseNavConflict={handleDiagnoseNavConflict}
              onRestoreEarthCourse={handleRestoreEarthCourse}
              onConfirmEarthApproach={handleConfirmEarthApproach}
              onRunFinalDiagnostics={handleRunFinalDiagnostics}
              onEstablishEarthComms={handleEstablishEarthComms}
              onTriggerEarthReturn={handleTriggerEarthReturn}
            />
          )}

          {hud.isCampaignEndingOpen && (
            <CampaignEndingOverlay
              seed={hud.persistence.saveSummary?.seed ?? 44209}
              completedMissionCount={hud.story.completedMissionIds.length}
              unlockedLogCount={hud.story.unlockedJournalIds.length}
              onContinueExploring={handleContinueExploringAfterEnding}
              onReturnToMenu={handleReturnToMenu}
            />
          )}

          {hud.storage.isOpen && (
            <StorageContainerModal
              storage={hud.storage}
              inventory={hud.inventory}
              onClose={handleCloseStorage}
              onTransferToStorage={handleTransferPlayerToStorage}
              onTransferToPlayer={handleTransferStorageToPlayer}
            />
          )}

          {hud.activeTransmission && (
            <TransmissionSequenceOverlay
              transmission={hud.activeTransmission}
              onSkip={handleSkipTransmission}
            />
          )}

          {hud.settings.subtitlesEnabled &&
            hud.subtitle &&
            !hud.activeTransmission &&
            !anyModalOpen &&
            !(
              hud.story.activeDialogue &&
              hud.story.activeDialogue.text.trim() === hud.subtitle.text.trim()
            ) && <SubtitleBar subtitle={hud.subtitle} />}
        </>
      )}

      {hud.gameState === GameState.PAUSED && (
        <PauseMenu
          cameraMode={hud.cameraMode}
          muted={hud.muted}
          touchControlsEnabled={touchControlsActive}
          coords={hud.playerCoords}
          persistence={hud.persistence}
          story={hud.story}
          onResume={handleResume}
          onSaveGame={handleSaveGame}
          onOpenJournal={handleOpenJournal}
          onOpenSettings={handleOpenSettings}
          onReplayTutorial={handleReplayTutorial}
          onToggleCamera={handleToggleCamera}
          onToggleMute={handleToggleMute}
          onToggleTouchControls={handleToggleTouchControls}
          onReturnToMenu={handleReturnToMenu}
        />
      )}

      {hud.gameState === GameState.DEAD && (
        <DeathRecoveryOverlay
          onRecover={handleRecover}
          onReturnToMenu={handleReturnToMenu}
        />
      )}

      {hud.isSettingsOpen && (
        <SettingsModal
          settings={hud.settings}
          onUpdateSettings={handleUpdateSettings}
          onResetDefaults={handleResetSettings}
          onClose={handleCloseSettings}
        />
      )}

      {uiPreviewState.open && (
        <ExpeditionUIPreviewSuite
          initialScreen={uiPreviewState.screen}
          onExit={() => setUiPreviewState((prev) => ({ ...prev, open: false }))}
        />
      )}
    </div>
  );
}
