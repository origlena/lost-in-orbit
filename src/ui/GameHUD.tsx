import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Backpack,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  Compass,
  GitBranch,
  Hammer,
  Heart,
  Loader2,
  Map as MapIcon,
  Pause,
  Radio,
  Rocket,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
  Maximize,
  Minimize,
  Smartphone,
  RotateCw,
  Zap,
} from 'lucide-react';
import { AssetDebugHudState } from '../assets/AssetDiagnostics';
import {
  ActionFeedbackHud,
  CameraMode,
  InteractionPromptHud,
  InventoryHudState,
  SurvivalHudState,
  TargetBlockHudInfo,
  TerrainDebugHudState,
  Vec3,
} from '../engine/types';
import { BaseHudState, BaseStructureId } from '../gameplay/base/BaseTypes';
import { getItemDefinition } from '../gameplay/inventory/ItemRegistry';
import { LaunchPrepHudSnapshot } from '../gameplay/launch/LaunchPrepTypes';
import { OutpostHudSnapshot } from '../gameplay/outpost/OutpostTypes';
import { PersistenceHudState } from '../gameplay/persistence/PersistenceTypes';
import { ObjectiveHudState } from '../gameplay/progression/ObjectiveTracker';
import { ShipHudState } from '../gameplay/ship/ShipTypes';
import { SpaceflightHudSnapshot } from '../gameplay/spaceflight/SpaceflightTypes';
import { StoryHudState } from '../gameplay/story/StoryTypes';
import { UndergroundHudSnapshot } from '../gameplay/underground/UndergroundTypes';
import { ChunkCoord } from '../world/VoxelCoordinates';
import { BaseBuildBar } from './BaseBuildBar';
import { ItemIcon } from './ItemIcon';
import { OriDialoguePanel } from './OriDialoguePanel';
import { TutorialCard } from './TutorialCard';
import { NavigationGuidance } from '../gameplay/navigation/NavigationGuidanceSystem';
import type { HybridNavigationHudState } from '../navigation/NavigationManager';
import { WorldRuntimeType } from '../world/runtime/WorldRuntimeTypes';
import { NavigationCompass } from './navigation/NavigationCompass';
import type { CampaignHudState } from '../story/campaign';
import type { MysteryBoardHudState } from '../story/investigation';

interface GameHUDProps {
  cameraMode: CameraMode;
  worldRuntimeType?: WorldRuntimeType;
  terrainDebug?: TerrainDebugHudState | null;
  assetDebug?: AssetDebugHudState | null;
  pointerLocked: boolean;
  muted: boolean;
  coords: Vec3;
  playerChunk: ChunkCoord;
  grounded: boolean;
  streamingChunks: number;
  survival: SurvivalHudState;
  inventory: InventoryHudState;
  ship: ShipHudState;
  base: BaseHudState;
  objectives: ObjectiveHudState;
  persistence: PersistenceHudState;
  story: StoryHudState;
  campaign?: CampaignHudState;
  outpost: OutpostHudSnapshot;
  underground: UndergroundHudSnapshot;
  launchPrep: LaunchPrepHudSnapshot;
  spaceflight?: SpaceflightHudSnapshot;
  targetBlock: TargetBlockHudInfo | null;
  interactionPrompt: InteractionPromptHud | null;
  actionFeedback: ActionFeedbackHud | null;
  anyModalOpen: boolean;
  touchControlsActive: boolean;
  onSelectSlot: (slotIndex: number) => void;
  onToggleInventory: () => void;
  onToggleJournal: () => void;
  onToggleMap: () => void;
  onDismissOriDialogue: () => void;
  onDismissTutorial: () => void;
  onAcknowledgeTutorial?: () => void;
  onSkipOnboarding?: () => void;
  onToggleBuildMode: () => void;
  onSelectStructure: (id: BaseStructureId) => void;
  onRotateBuild: () => void;
  onPlaceStructure: () => void;
  onInteract: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  navigationGuidance?: NavigationGuidance | null;
  hybridNavigation?: HybridNavigationHudState | null;
  onRequestHint?: () => void;
  onClearGuidance?: () => void;
  onToggleOri?: () => void;
  onToggleResearch?: () => void;
  onToggleCodex?: () => void;
  onToggleCreatureGuide?: () => void;
  mysteryBoard?: MysteryBoardHudState;
  onToggleMysteryBoard?: () => void;
  onScan?: () => void;
}

export function GameHUD({
  cameraMode,
  worldRuntimeType = 'voxel',
  terrainDebug = null,
  assetDebug = null,
  pointerLocked,
  muted,
  coords,
  playerChunk,
  grounded,
  streamingChunks,
  survival,
  inventory,
  ship,
  base,
  objectives,
  persistence,
  story,
  campaign,
  outpost,
  underground,
  launchPrep,
  spaceflight,
  targetBlock,
  interactionPrompt,
  actionFeedback,
  anyModalOpen,
  touchControlsActive,
  onSelectSlot,
  onToggleInventory,
  onToggleJournal,
  onToggleMap,
  onDismissOriDialogue,
  onDismissTutorial,
  onAcknowledgeTutorial,
  onSkipOnboarding,
  onToggleBuildMode,
  onSelectStructure,
  onRotateBuild,
  onPlaceStructure,
  onInteract,
  onToggleCamera,
  onToggleMute,
  onPause,
  navigationGuidance,
  hybridNavigation,
  onRequestHint,
  onClearGuidance,
  onToggleOri,
  onToggleResearch,
  onToggleCodex,
  onToggleCreatureGuide,
  mysteryBoard,
  onToggleMysteryBoard,
  onScan,
}: GameHUDProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showPortraitNotice, setShowPortraitNotice] = useState(false);
  const [systemsMenuOpen, setSystemsMenuOpen] = useState(false);
  const [dismissedFeedbackId, setDismissedFeedbackId] = useState<number | null>(null);

  const recentCampaignFeedback = campaign?.recentFeedback ?? null;
  const recentCampaignFeedbackId = recentCampaignFeedback?.id ?? null;

  useEffect(() => {
    if (recentCampaignFeedbackId === null) return;
    const timer = window.setTimeout(() => {
      setDismissedFeedbackId(recentCampaignFeedbackId);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [recentCampaignFeedbackId]);

  const showCampaignFeedbackBanner =
    recentCampaignFeedback !== null &&
    recentCampaignFeedback.id !== dismissedFeedbackId;

  useEffect(() => {
    if (anyModalOpen || pointerLocked) {
      setSystemsMenuOpen(false);
    }
  }, [anyModalOpen, pointerLocked]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    setIsFullscreen(Boolean(document.fullscreenElement));

    const checkOrientation = () => {
      const isTouch =
        typeof window !== 'undefined' &&
        ('ontouchstart' in window || navigator.maxTouchPoints > 0);
      const isPortrait = window.innerHeight > window.innerWidth;
      setShowPortraitNotice(isTouch && isPortrait);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const isTerrainMode = worldRuntimeType === 'terrain';
  const cameraLabel =
    cameraMode === CameraMode.FIRST_PERSON ? 'First-Person' : 'Third-Person';

  const hotbarSlots = inventory.slots.slice(0, inventory.hotbarSize);
  const activeSlot = hotbarSlots[inventory.selectedSlot];
  const activeDef = activeSlot?.itemId
    ? getItemDefinition(activeSlot.itemId)
    : null;

  const actionPrefix = touchControlsActive ? 'Tap' : 'RMB';
  let activeItemLabel = 'Empty Slot';
  let activeActionHint = '';
  let activeCategoryLabel = 'EVA Suit Hand';
  if (activeDef && activeSlot && activeSlot.quantity > 0) {
    activeItemLabel = activeDef.name;
    activeCategoryLabel = activeDef.category.toUpperCase();
    if (activeDef.consumable) activeActionHint = `${actionPrefix} Use`;
    else if (activeDef.equipment) activeActionHint = `${actionPrefix} Equip`;
    else if (activeDef.deployableLight) activeActionHint = `${actionPrefix} Deploy`;
    else if (activeDef.placeableBlock !== undefined)
      activeActionHint = `${actionPrefix} Place`;
  }

  const healthBarColor =
    survival.healthPercent <= 25
      ? '#ef4444'
      : survival.healthPercent <= 55
        ? '#f59e0b'
        : '#10b981';

  const oxygenBarColor =
    survival.oxygenWarning === 'depleted' || survival.oxygenWarning === 'critical'
      ? '#ef4444'
      : survival.oxygenWarning === 'low'
        ? '#f59e0b'
        : '#38bdf8';

  const showOxygenWarning =
    !survival.inSafeZone &&
    (survival.oxygenWarning === 'low' ||
      survival.oxygenWarning === 'critical' ||
      survival.oxygenWarning === 'depleted');

  const showPowerHud =
    base.buildMode ||
    base.power.generatorCount > 0 ||
    base.power.totalHabitatCount > 0;

  const safeZoneShortLabel = survival.safeZoneName
    ? survival.safeZoneName.replace(' Life Support', '')
    : 'Safe Zone';

  const activeUpgradesCount =
    (inventory.equipment.oxygenTank ? 1 : 0) +
    (inventory.equipment.suitMod ? 1 : 0);

  return (
    <div
      data-testid="game-hud"
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2 sm:p-5 [@media(max-height:500px)]:p-2 select-none"
    >
      {showPortraitNotice && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-auto bg-[#080d1c]/95 border border-[#f59e0b]/50 px-4 py-2 rounded-md shadow-2xl flex items-center gap-3 max-w-[90vw]">
          <Smartphone className="w-5 h-5 text-[#f59e0b] animate-bounce shrink-0" aria-hidden="true" />
          <div className="flex flex-col">
            <span className="font-display text-[11px] font-bold text-amber-200 uppercase tracking-wider">
              Rotate to Landscape
            </span>
            <span className="font-mono-hud text-[10px] text-slate-300">
              For optimal dual-thumb controls & immersive field survival.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowPortraitNotice(false)}
            className="ml-auto px-2 py-1 bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs rounded border border-slate-600 cursor-pointer"
          >
            Got it
          </button>
        </div>
      )}
      {/* ===================================================================== */}
      {/* TOP PERIMETER: TOP-LEFT MISSION TRACKER + TOP-RIGHT SYSTEM & CONTROLS */}
      {/* ===================================================================== */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2 sm:gap-4">
          {/* TOP LEFT: Mission / Chapter Header, Active Objective, Contextual Hint & Sector Coords */}
          <div className="flex flex-col gap-1.5 w-[168px] sm:w-[220px] lg:w-[325px] [@media(max-height:500px)]:w-[215px] shrink-0 min-w-0">
            {!anyModalOpen && (
              <div
                data-testid="hud-objective"
                className="hud-panel rounded-sm px-2.5 py-2 sm:px-3.5 sm:py-2.5 flex flex-col gap-1 border-l-2 border-l-[#f59e0b]"
              >
                <div className="flex items-center justify-between gap-2 font-mono-hud text-[9px] sm:text-[10px] tracking-[0.12em] uppercase text-sky-300 tabular-nums">
                  <span className="truncate font-semibold">
                    {campaign
                      ? `ACT ${campaign.currentActRoman} · CH ${String(campaign.currentChapterNumber).padStart(2, '0')}`
                      : objectives.chapterLabel || 'CHAPTER 01'}
                  </span>
                  <span className="text-slate-400 shrink-0 truncate">
                    {story.campaignCompleted
                      ? 'Mission Complete'
                      : campaign
                        ? `${campaign.currentChapterTitle} · ${campaign.completedChapterCount}/${campaign.totalChapterCount}`
                        : objectives.missionTitle || 'Alone on NOVA-7'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-[11px] sm:text-xs pt-0.5">
                  {story.campaignCompleted || objectives.allCompleted ? (
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <Compass
                      className="w-3.5 h-3.5 text-[#f59e0b] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-mono-hud text-[10px] px-1.5 py-0.2 rounded-[2px] bg-slate-900/90 border border-slate-700/70 text-amber-300 shrink-0">
                    {story.campaignCompleted
                      ? '5/5'
                      : `${objectives.completedCount}/${objectives.totalCount}`}
                  </span>
                  <span className="font-display font-bold tracking-[0.06em] uppercase text-slate-50 truncate">
                    {story.campaignCompleted
                      ? 'Campaign Complete · Earth Orbit'
                      : objectives.currentLabel}
                  </span>
                </div>

                {!story.campaignCompleted && objectives.targetLabel && (
                  <div className="font-mono-hud text-[10px] text-amber-300/95 truncate">
                    Target: {objectives.targetLabel}
                  </div>
                )}

                <p className="hidden sm:block [@media(max-height:500px)]:hidden font-mono-hud text-[10px] text-slate-300/90 leading-snug pt-0.5">
                  {story.campaignCompleted
                    ? 'Explore the Aethelgard-IV command deck or review archives in Journal [J]'
                    : objectives.currentHint}
                </p>

                {/* Compact sector coordinates & camera perspective footer inside Top-Left card */}
                <div className="flex items-center justify-between gap-2 pt-1 mt-0.5 border-t border-slate-700/50 font-mono-hud text-[9px] text-slate-400 [@media(max-height:500px)]:hidden">
                  <div
                    data-testid="hud-coords"
                    className="flex items-center gap-1.5 sm:gap-2 truncate"
                  >
                    <span>
                      <span className="text-slate-500 mr-0.5">X</span>
                      {coords.x}
                    </span>
                    <span>
                      <span className="text-slate-500 mr-0.5">Y</span>
                      {coords.y}
                    </span>
                    <span>
                      <span className="text-slate-500 mr-0.5">Z</span>
                      {coords.z}
                    </span>
                    {!isTerrainMode && (
                      <span
                        data-testid="hud-chunk"
                        className="hidden sm:inline text-slate-500"
                      >
                        · CH {playerChunk.x},{playerChunk.z}
                      </span>
                    )}
                  </div>
                  <span className="hidden sm:inline text-amber-300/85 uppercase tracking-wider shrink-0">
                    {cameraLabel} · {grounded ? 'GND' : 'AIR'}
                  </span>
                </div>
                {isTerrainMode && terrainDebug?.enabled && (
                  <div
                    data-testid="hud-terrain-debug"
                    className="mt-1 pt-1 border-t border-sky-400/25 font-mono-hud text-[9px] text-sky-300 flex flex-col gap-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        CHUNK ({terrainDebug.currentChunkX},{terrainDebug.currentChunkZ}) ·{' '}
                        {terrainDebug.chunkCount} CHUNKS
                      </span>
                      <span className="text-slate-400">{terrainDebug.boundsLabel}</span>
                    </div>
                    {terrainDebug.debugLOD && terrainDebug.lodSummary && (
                      <div
                        data-testid="hud-terrain-debug-lod"
                        className="text-emerald-300"
                      >
                        {terrainDebug.lodSummary}
                      </div>
                    )}
                    {terrainDebug.debugStreaming && terrainDebug.streamingSummary && (
                      <div
                        data-testid="hud-terrain-debug-streaming"
                        className="text-amber-300"
                      >
                        {terrainDebug.streamingSummary}
                      </div>
                    )}
                  </div>
                )}
                {assetDebug?.enabled && (
                  <div
                    data-testid="hud-asset-debug"
                    className="mt-1 pt-1 border-t border-cyan-400/25 font-mono-hud text-[9px] text-cyan-200 flex flex-col gap-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        ASSETS [{assetDebug.qualityProfile}] · LOADED {assetDebug.loadedCount}/
                        {assetDebug.totalRegistered}
                      </span>
                      <span className="text-slate-300">
                        {assetDebug.memoryMB.toFixed(2)} MB
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-300">
                      <span>
                        CACHED {assetDebug.cachedCount} · INST {assetDebug.activeModelInstances} · TEX{' '}
                        {assetDebug.textureCount}
                      </span>
                      <span
                        className={
                          assetDebug.failedCount > 0 ? 'text-rose-400' : 'text-emerald-300'
                        }
                      >
                        LOAD {assetDebug.loadingCount} · FAIL {assetDebug.failedCount}
                      </span>
                    </div>
                    {assetDebug.entries.slice(0, 4).map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 text-[8.5px] text-slate-300"
                      >
                        <span className="truncate max-w-[140px]">{entry.id}</span>
                        <span
                          className={
                            entry.state === 'FAILED'
                              ? 'text-rose-400'
                              : entry.state === 'INSTANTIATED'
                                ? 'text-emerald-300'
                                : 'text-cyan-300'
                          }
                        >
                          {entry.state} ({entry.durationMs}ms · i:{entry.instances})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Single Contextual Survival Tutorial Card */}
            {!anyModalOpen && story.activeTutorial && (
              <div
                className={
                  story.activeDialogue
                    ? 'hidden md:block [@media(max-height:500px)]:hidden'
                    : 'block'
                }
              >
                <TutorialCard
                  tutorial={story.activeTutorial}
                  touchControlsActive={touchControlsActive}
                  onDismiss={onDismissTutorial}
                  onAcknowledge={onAcknowledgeTutorial}
                  onSkipOnboarding={onSkipOnboarding}
                />
              </div>
            )}
          </div>

          {/* TOP CENTER: Minimalist Hybrid Navigation Compass */}
          {!anyModalOpen && (
            <div className="hidden md:flex [@media(max-height:500px)]:hidden flex-col items-center pointer-events-none mt-0.5">
              <NavigationCompass
                hybridNavigation={hybridNavigation ?? null}
                guidance={navigationGuidance ?? null}
                onClearGuidance={onClearGuidance}
              />
            </div>
          )}

          {/* TOP RIGHT: Decluttered Utility Action Bar + Collapsible Systems Drawer */}
          <div className="flex flex-col items-end gap-1.5 shrink-0 relative">
            <div
              className={`${
                pointerLocked ? 'pointer-events-none opacity-80' : 'pointer-events-auto'
              } flex items-center justify-end gap-1 sm:gap-1.5 touch-none`}
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-inventory-toggle"
                aria-label="Open inventory and crafting"
                title="Cargo & Crafting (E)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSystemsMenuOpen(false);
                  onToggleInventory();
                }}
                className="hud-button h-7 sm:h-9 [@media(max-height:500px)]:h-8 px-1.5 sm:px-2.5 [@media(max-height:500px)]:px-2 rounded-sm flex items-center justify-center gap-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                <Backpack className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300" aria-hidden="true" />
                <span className="hidden sm:inline [@media(max-height:500px)]:hidden">Cargo</span>
                {!touchControlsActive && (
                  <span className="hidden md:inline font-mono-hud text-[10px] text-slate-400">
                    [E]
                  </span>
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-build-toggle"
                aria-label="Toggle base construction mode"
                aria-pressed={base.buildMode}
                title="Base Construction (B)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSystemsMenuOpen(false);
                  onToggleBuildMode();
                }}
                className={`h-7 sm:h-9 [@media(max-height:500px)]:h-8 px-1.5 sm:px-2.5 [@media(max-height:500px)]:px-2 rounded-sm flex items-center justify-center gap-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  base.buildMode
                    ? 'bg-[#f59e0b] text-[#050814] font-bold border border-amber-200'
                    : 'hud-button'
                }`}
              >
                <Hammer
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                    base.buildMode ? 'text-[#050814]' : 'text-amber-300'
                  }`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline [@media(max-height:500px)]:hidden">Build</span>
                {!touchControlsActive && (
                  <span
                    className={`hidden md:inline font-mono-hud text-[10px] ${
                      base.buildMode ? 'text-[#050814]/80' : 'text-slate-400'
                    }`}
                  >
                    [B]
                  </span>
                )}
              </button>

              {onScan && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-scan-toggle"
                  aria-label="Trigger Research Scanner"
                  title="Scan Target (X)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setSystemsMenuOpen(false);
                    onScan();
                  }}
                  className="hud-button h-7 sm:h-9 [@media(max-height:500px)]:h-8 px-1.5 sm:px-2.5 [@media(max-height:500px)]:px-2 rounded-sm flex items-center justify-center gap-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 text-cyan-300"
                >
                  <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400" aria-hidden="true" />
                  <span className="hidden sm:inline [@media(max-height:500px)]:hidden">Scan</span>
                  {!touchControlsActive && (
                    <span className="hidden md:inline font-mono-hud text-[10px] text-slate-400">
                      [X]
                    </span>
                  )}
                </button>
              )}

              {onToggleOri && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-ori-toggle"
                  aria-label="Open ORI Companion"
                  title="ORI Companion (O)"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setSystemsMenuOpen(false);
                    onToggleOri();
                  }}
                  className="hidden md:flex [@media(max-height:500px)]:hidden hud-button h-9 px-2.5 rounded-sm items-center justify-center gap-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-4 h-4 text-cyan-300" aria-hidden="true" />
                  <span>ORI</span>
                  {!touchControlsActive && (
                    <span className="font-mono-hud text-[10px] text-slate-400">
                      [O]
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-map-toggle"
                aria-label="Open Planetary Map"
                title="Planetary Map (N)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSystemsMenuOpen(false);
                  onToggleMap();
                }}
                className="hidden md:flex [@media(max-height:500px)]:hidden hud-button h-9 px-2.5 rounded-sm items-center justify-center gap-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                <MapIcon className="w-4 h-4 text-amber-300" aria-hidden="true" />
                <span>Map</span>
                {!touchControlsActive && (
                  <span className="font-mono-hud text-[10px] text-slate-400">
                    [N]
                  </span>
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-systems-menu"
                aria-label="Open Ship Systems and Databases Menu"
                aria-expanded={systemsMenuOpen}
                title="Systems & Databases"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSystemsMenuOpen((prev) => !prev);
                }}
                className={`h-7 sm:h-9 [@media(max-height:500px)]:h-8 px-1.5 sm:px-2.5 [@media(max-height:500px)]:px-2 rounded-sm flex items-center justify-center gap-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                  systemsMenuOpen
                    ? 'bg-sky-500/25 border border-sky-300/70 text-sky-100'
                    : 'hud-button'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300" aria-hidden="true" />
                <span className="hidden sm:inline [@media(max-height:500px)]:hidden">Systems</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform ${
                    systemsMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-fullscreen"
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  toggleFullscreen();
                }}
                className="hud-button w-7 h-7 sm:w-9 sm:h-9 [@media(max-height:500px)]:w-8 [@media(max-height:500px)]:h-8 rounded-sm flex items-center justify-center cursor-pointer shrink-0"
              >
                {isFullscreen ? (
                  <Minimize className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" aria-hidden="true" />
                ) : (
                  <Maximize className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-100" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-pause"
                aria-label="Pause game"
                title="Pause (Esc)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setSystemsMenuOpen(false);
                  onPause();
                }}
                className="hud-button w-7 h-7 sm:w-9 sm:h-9 [@media(max-height:500px)]:w-8 [@media(max-height:500px)]:h-8 rounded-sm flex items-center justify-center cursor-pointer shrink-0"
              >
                <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-100" aria-hidden="true" />
              </button>
            </div>

            {systemsMenuOpen && !pointerLocked && (
              <div
                data-testid="hud-systems-drawer"
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                className="pointer-events-auto hud-panel rounded-sm p-2 border border-sky-400/45 grid grid-cols-2 gap-1.5 w-[248px] shadow-2xl z-30"
              >
                {onToggleOri && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-ori-toggle-mobile"
                    aria-label="Open ORI Companion"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setSystemsMenuOpen(false);
                      onToggleOri();
                    }}
                    className="md:hidden [@media(max-height:500px)]:flex hud-button h-8 px-2 rounded-sm flex items-center gap-1.5 text-xs cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                    <span>ORI</span>
                  </button>
                )}

                {onRequestHint && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-request-hint"
                    aria-label="Request ORI Contextual Hint"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setSystemsMenuOpen(false);
                      onRequestHint();
                    }}
                    className="hud-button h-8 px-2 rounded-sm flex items-center justify-between gap-1 text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Compass className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                      <span>ORI Hint</span>
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-map-toggle-mobile"
                  aria-label="Open Planetary Map"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setSystemsMenuOpen(false);
                    onToggleMap();
                  }}
                  className="md:hidden [@media(max-height:500px)]:flex hud-button h-8 px-2 rounded-sm flex items-center gap-1.5 text-xs cursor-pointer"
                >
                  <MapIcon className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                  <span>Map</span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-journal-toggle"
                  aria-label="Open Mission Journal"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setSystemsMenuOpen(false);
                    onToggleJournal();
                  }}
                  className="hud-button h-8 px-2 rounded-sm flex items-center justify-between gap-1 text-xs cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                    <span>Journal</span>
                  </span>
                  <span className="font-mono-hud text-[10px] text-slate-400">[J]</span>
                </button>

                {onToggleResearch && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-research-toggle"
                    aria-label="Open Research Database"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setSystemsMenuOpen(false);
                      onToggleResearch();
                    }}
                    className="hud-button h-8 px-2 rounded-sm flex items-center justify-between gap-1 text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Radio className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                      <span>Research</span>
                    </span>
                    <span className="font-mono-hud text-[10px] text-slate-400">[G]</span>
                  </button>
                )}

                {onToggleCodex && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-codex-toggle"
                    aria-label="Open Story Codex"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setSystemsMenuOpen(false);
                      onToggleCodex();
                    }}
                    className="hud-button h-8 px-2 rounded-sm flex items-center justify-between gap-1 text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-purple-300" aria-hidden="true" />
                      <span>Codex</span>
                    </span>
                    <span className="font-mono-hud text-[10px] text-slate-400">[K]</span>
                  </button>
                )}

                {onToggleCreatureGuide && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-creature-guide-toggle"
                    aria-label="Open Creature Field Guide"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setSystemsMenuOpen(false);
                      onToggleCreatureGuide();
                    }}
                    className="hud-button h-8 px-2 rounded-sm flex items-center justify-between gap-1 text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span>Fauna</span>
                    </span>
                    <span className="font-mono-hud text-[10px] text-slate-400">[U]</span>
                  </button>
                )}

                {onToggleMysteryBoard && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-mystery-board-toggle"
                    aria-label="Open Mystery Board"
                    title={
                      mysteryBoard
                        ? `Mystery Board (${mysteryBoard.stats.recoveredCount}/${mysteryBoard.stats.totalEvidenceCount} Evidence)`
                        : 'Mystery Board (Y)'
                    }
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setSystemsMenuOpen(false);
                      onToggleMysteryBoard();
                    }}
                    className="hud-button h-8 px-2 rounded-sm flex items-center justify-between gap-1 text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <GitBranch className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
                      <span>Mystery</span>
                    </span>
                    <span className="font-mono-hud text-[10px] text-slate-400">[Y]</span>
                  </button>
                )}

                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={`Switch camera mode (currently ${cameraLabel})`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleCamera();
                  }}
                  className="hud-button h-8 px-2 rounded-sm flex items-center justify-between gap-1 text-xs cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#f59e0b]" aria-hidden="true" />
                    <span>View</span>
                  </span>
                  <span className="font-mono-hud text-[10px] text-slate-400">[V]</span>
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onToggleMute();
                  }}
                  className="hud-button h-8 px-2 rounded-sm flex items-center justify-between gap-1 text-xs cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    {muted ? (
                      <VolumeX className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-slate-100" aria-hidden="true" />
                    )}
                    <span>{muted ? 'Unmute' : 'Audio'}</span>
                  </span>
                  <span className="font-mono-hud text-[10px] text-slate-400">[M]</span>
                </button>
              </div>
            )}

            {/* Compact System Status & Signal/Telemetry Strip */}
            <div className="hud-panel empty:hidden rounded-sm px-2.5 py-1.5 flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1 max-w-[210px] sm:max-w-[390px] font-mono-hud text-[10px] sm:text-[11px]">
              {/* Chapter 2 Signal Bearing / Outpost Room */}
              {!spaceflight?.inSpaceflight &&
                (story.currentChapterId === 'ch2_silent_outpost' ||
                  (outpost.currentRoom !== 'exterior' && !underground.inUnderground)) && (
                  <div
                    data-testid="hud-signal-telemetry"
                    className="flex items-center gap-1 text-amber-300 truncate"
                  >
                    <Radio className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {outpost.currentRoom !== 'exterior'
                        ? `Outpost-04 · ${outpost.currentRoom.replace('_', ' ')}`
                        : `142.8 MHz · ${Math.round(outpost.bearingDegrees)}° · ${Math.round(outpost.distanceToOutpost)}m`}
                    </span>
                  </div>
                )}

              {/* Chapter 3 Sub-Glacial Depth & Room Telemetry */}
              {!spaceflight?.inSpaceflight &&
                (underground.inUnderground ||
                  story.currentChapterId === 'ch3_beneath_the_ice') && (
                  <div
                    data-testid="hud-underground-telemetry"
                    className="flex items-center gap-1 text-sky-300 truncate"
                  >
                    <Compass className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {underground.inUnderground
                        ? `Depth ${coords.y}m · ${underground.currentRoom.replace('_', ' ')}`
                        : `Sector-B Shaft · ${outpost.sectorBUnlocked ? 'Open' : 'Locked'}`}
                    </span>
                  </div>
                )}

              {/* Chapter 4 Pre-Launch Readiness Micro-Readout */}
              {!spaceflight?.inSpaceflight &&
                (story.currentChapterId === 'ch4_last_hope' ||
                  story.chapter4Unlocked) && (
                  <div
                    data-testid="hud-launch-readiness"
                    className={`flex items-center gap-1 truncate ${
                      launchPrep.finaleSequenceCompleted
                        ? 'text-emerald-300'
                        : 'text-amber-300'
                    }`}
                  >
                    <Rocket className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {launchPrep.finaleSequenceCompleted
                        ? 'Ignition Hold Armed'
                        : `Launch ${launchPrep.completedChecklistCount}/${launchPrep.totalChecklistCount} (${launchPrep.readinessPercent}%)`}
                    </span>
                  </div>
                )}

              {/* Chapter 5 Deep-Space Transit Telemetry */}
              {spaceflight?.inSpaceflight && (
                <div
                  data-testid="hud-spaceflight-telemetry"
                  className={`flex items-center gap-1 truncate ${
                    spaceflight.campaignCompleted
                      ? 'text-emerald-300'
                      : spaceflight.navigationConflictDetected &&
                          !spaceflight.courseCorrectionCompleted
                        ? 'text-amber-300'
                        : 'text-sky-300'
                  }`}
                >
                  <Rocket className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {spaceflight.campaignCompleted
                      ? 'Earth Orbit · Complete'
                      : `Earth Transit ${Math.round(spaceflight.earthDistanceProgress * 100)}%`}
                  </span>
                </div>
              )}

              {/* Ship Repair Progress Micro-Readout */}
              {ship.repairedCount > 0 && !spaceflight?.inSpaceflight && (
                <div
                  data-testid="hud-ship-progress"
                  className="hidden sm:flex items-center gap-1 text-sky-200"
                >
                  <Rocket className="w-3 h-3 text-[#f59e0b] shrink-0" aria-hidden="true" />
                  <span>
                    Ship {ship.repairedCount}/{ship.totalCount}
                  </span>
                </div>
              )}

              {/* Base Power Grid Indicator */}
              {showPowerHud && (
                <div
                  data-testid="hud-power-status"
                  className={`flex items-center gap-1 truncate ${
                    base.power.totalDemand > base.power.totalGenerated
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                  }`}
                >
                  <Zap className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {base.power.totalGenerated}W/{base.power.totalConsumed}W
                    {base.power.totalHabitatCount > 0 &&
                      ` · Hab ${base.power.activeHabitatCount}/${base.power.totalHabitatCount}`}
                  </span>
                </div>
              )}

              {streamingChunks > 0 && (
                <div data-testid="hud-streaming" className="text-sky-300">
                  Sync ({streamingChunks})
                </div>
              )}

              {/* Save status indicator */}
              {(persistence.status === 'saving' ||
                persistence.status === 'saved' ||
                persistence.status === 'error' ||
                !persistence.storageAvailable) && (
                <div
                  data-testid="hud-save-status"
                  className={`flex items-center gap-1 truncate ${
                    persistence.status === 'saving'
                      ? 'text-sky-300'
                      : persistence.status === 'error'
                        ? 'text-red-300'
                        : !persistence.storageAvailable
                          ? 'text-amber-300'
                          : 'text-emerald-300/90'
                  }`}
                >
                  {persistence.status === 'saving' ? (
                    <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Save className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">
                    {persistence.status === 'saving'
                      ? 'Saving...'
                      : persistence.status === 'error'
                        ? 'Save Error'
                        : !persistence.storageAvailable
                          ? 'Offline'
                          : 'Saved'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* MOBILE COMPACT COMPASS STRIP (visible < md without colliding with top corners) */}
      {!anyModalOpen && (
        <div className="flex md:hidden [@media(max-height:500px)]:hidden fixed top-[108px] left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <NavigationCompass
            hybridNavigation={hybridNavigation ?? null}
            guidance={navigationGuidance ?? null}
            onClearGuidance={onClearGuidance}
            compact
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* TOP-CENTER NON-OVERLAPPING ALERTS, ORI DIALOGUE & MISSION NOTIFICATIONS */}
      {/* ===================================================================== */}
      {!anyModalOpen &&
        (underground.hazardWarningActive ||
          showOxygenWarning ||
          story.activeDialogue ||
          story.notification ||
          showCampaignFeedbackBanner) && (
          <div className="fixed top-[152px] sm:top-[84px] [@media(max-height:500px)]:top-[70px] left-1/2 -translate-x-1/2 z-25 w-[calc(100vw-20px)] max-w-[366px] sm:max-w-[440px] flex flex-col items-center gap-2 pointer-events-none">
            {underground.hazardWarningActive && (
              <div
                role="alert"
                data-testid="hud-ice-hazard-warning"
                className="px-3.5 py-2 rounded-sm font-mono-hud text-[11px] sm:text-xs font-semibold flex items-center gap-2 border w-full justify-center bg-red-950/95 border-red-400/75 text-red-100"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-300" aria-hidden="true" />
                <span className="truncate">
                  UNSTABLE ICE FRACTURE HAZARD — USE EAST STEEL CATWALK
                </span>
              </div>
            )}

            {showOxygenWarning && (
              <div
                role="status"
                data-testid="hud-oxygen-warning"
                className={`px-3.5 py-2 rounded-sm font-mono-hud text-[11px] sm:text-xs font-semibold flex items-center gap-2 border w-full justify-center ${
                  survival.oxygenWarning === 'depleted' ||
                  survival.oxygenWarning === 'critical'
                    ? 'bg-red-950/92 border-red-400/70 text-red-100'
                    : 'bg-amber-950/90 border-amber-400/60 text-amber-100'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {survival.oxygenWarning === 'depleted'
                    ? 'O₂ DEPLETED — RETURN TO SAFE ZONE'
                    : survival.oxygenWarning === 'critical'
                      ? `CRITICAL OXYGEN · ${survival.oxygenPercent}% REMAINING`
                      : `LOW OXYGEN · ${survival.oxygenPercent}% REMAINING`}
                </span>
              </div>
            )}

            {story.activeDialogue && (
              <OriDialoguePanel
                dialogue={story.activeDialogue}
                onDismiss={onDismissOriDialogue}
              />
            )}

            {story.notification && (
              <div
                key={`story-${story.notification.id}`}
                role="status"
                data-testid="mission-notification"
                className="hud-panel rounded-sm px-3.5 py-2.5 border border-emerald-400/65 w-full flex items-center gap-2.5"
              >
                <Sparkles
                  className="w-4 h-4 text-emerald-300 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex flex-col">
                  <span className="font-display text-xs font-bold uppercase tracking-[0.08em] text-emerald-200 truncate">
                    {story.notification.title}
                  </span>
                  <span className="font-mono-hud text-[10px] text-slate-300 truncate">
                    {story.notification.subtitle}
                  </span>
                </div>
              </div>
            )}

            {showCampaignFeedbackBanner && recentCampaignFeedback && (
              <div
                key={`campaign-${recentCampaignFeedback.id}`}
                role="status"
                data-testid="hud-campaign-feedback"
                className="hud-panel rounded-sm px-3.5 py-2 border border-sky-400/55 w-full flex items-center gap-2.5"
              >
                <Compass
                  className="w-4 h-4 text-sky-300 shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex flex-col">
                  <span className="font-display text-xs font-bold uppercase tracking-[0.07em] text-sky-200 truncate tabular-nums">
                    Act {recentCampaignFeedback.actRoman} · Chapter{' '}
                    {String(recentCampaignFeedback.chapterNumber).padStart(2, '0')} ·{' '}
                    {recentCampaignFeedback.chapterTitle}
                  </span>
                  <span className="font-mono-hud text-[10px] text-slate-300 truncate">
                    {recentCampaignFeedback.summary}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

      {/* ===================================================================== */}
      {/* CENTER: CLEAN PRECISION RETICLE, TARGET INDICATOR & INTERACT PROMPT   */}
      {/* ===================================================================== */}
      {!anyModalOpen && (
        <div
          data-testid="crosshair"
          aria-hidden="true"
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center"
        >
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
            <line
              x1="13"
              y1="3.5"
              x2="13"
              y2="8.5"
              stroke="#050814"
              strokeWidth="3"
              strokeLinecap="round"
              strokeOpacity="0.65"
            />
            <line
              x1="13"
              y1="17.5"
              x2="13"
              y2="22.5"
              stroke="#050814"
              strokeWidth="3"
              strokeLinecap="round"
              strokeOpacity="0.65"
            />
            <line
              x1="3.5"
              y1="13"
              x2="8.5"
              y2="13"
              stroke="#050814"
              strokeWidth="3"
              strokeLinecap="round"
              strokeOpacity="0.65"
            />
            <line
              x1="17.5"
              y1="13"
              x2="22.5"
              y2="13"
              stroke="#050814"
              strokeWidth="3"
              strokeLinecap="round"
              strokeOpacity="0.65"
            />
            <line
              x1="13"
              y1="4"
              x2="13"
              y2="8.5"
              stroke={base.buildMode ? '#38BDF8' : targetBlock ? '#F59E0B' : '#E8EEFC'}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeOpacity={cameraMode === CameraMode.FIRST_PERSON ? 0.94 : 0.75}
            />
            <line
              x1="13"
              y1="17.5"
              x2="13"
              y2="22"
              stroke={base.buildMode ? '#38BDF8' : targetBlock ? '#F59E0B' : '#E8EEFC'}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeOpacity={cameraMode === CameraMode.FIRST_PERSON ? 0.94 : 0.75}
            />
            <line
              x1="4"
              y1="13"
              x2="8.5"
              y2="13"
              stroke={base.buildMode ? '#38BDF8' : targetBlock ? '#F59E0B' : '#E8EEFC'}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeOpacity={cameraMode === CameraMode.FIRST_PERSON ? 0.94 : 0.75}
            />
            <line
              x1="17.5"
              y1="13"
              x2="22"
              y2="13"
              stroke={base.buildMode ? '#38BDF8' : targetBlock ? '#F59E0B' : '#E8EEFC'}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeOpacity={cameraMode === CameraMode.FIRST_PERSON ? 0.94 : 0.75}
            />
            <circle
              cx="13"
              cy="13"
              r="1.6"
              fill={
                base.buildMode
                  ? base.canPlacePreview
                    ? '#38BDF8'
                    : '#EF4444'
                  : targetBlock?.isProtected
                    ? '#EF4444'
                    : '#F59E0B'
              }
            />
          </svg>

          {targetBlock && !base.buildMode && (
            <div
              data-testid="hud-target-block"
              className="absolute top-full left-1/2 -translate-x-1/2 mt-2.5 px-2.5 py-0.5 rounded-sm font-mono-hud text-[11px] whitespace-nowrap flex items-center gap-2"
              style={{
                backgroundColor: 'rgba(6, 10, 22, 0.84)',
                border: '1px solid rgba(148, 179, 230, 0.26)',
              }}
            >
              <span className="text-slate-100">{targetBlock.name}</span>
              <span className="text-slate-500">·</span>
              <span className="text-[#f59e0b]">
                {targetBlock.distance.toFixed(1)}m
              </span>
              {targetBlock.isProtected && (
                <>
                  <span className="text-slate-500">·</span>
                  <span className="text-red-400">Protected</span>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* Contextual Proximity Interact Prompt */}
      {interactionPrompt && !anyModalOpen && !touchControlsActive && (
        <div
          className="fixed left-1/2 top-[58%] -translate-x-1/2 pointer-events-auto z-30 touch-none"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-interact-prompt"
            onClick={(e) => {
              e.currentTarget.blur();
              onInteract();
            }}
            className="hud-panel px-4 py-2 rounded-sm border border-[#f59e0b]/80 hover:border-amber-300 flex items-center gap-2.5 cursor-pointer transition-colors"
          >
            <span className="px-1.5 py-0.5 rounded-[2px] bg-[#f59e0b] text-[#050814] font-mono-hud text-[11px] font-bold leading-none">
              F
            </span>
            <span className="font-display text-xs font-bold tracking-[0.08em] uppercase text-slate-50 whitespace-nowrap">
              {interactionPrompt.label}
            </span>
            <span className="font-mono-hud text-[11px] text-sky-300">
              {interactionPrompt.distance.toFixed(1)}m
            </span>
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* BOTTOM PERIMETER:                                                     */}
      {/* - BOTTOM LEFT: Health, Oxygen, Suit/Safe-Zone Equipment Status        */}
      {/* - BOTTOM CENTER: Six-Slot Hotbar (or BaseBuildBar)                    */}
      {/* - BOTTOM RIGHT: Contextual Tool / Equipment & Interaction Readout     */}
      {/* ===================================================================== */}
      <div className="flex flex-col gap-2 w-full">
        {/* Centered Action Feedback Toast */}
        {actionFeedback && !anyModalOpen && (
          <div className="flex justify-center">
            <div
              key={`action-${actionFeedback.id}`}
              data-testid="hud-action-feedback"
              className={`px-3.5 py-1 rounded-sm font-mono-hud text-xs max-w-[calc(100vw-24px)] text-center leading-tight ${
                actionFeedback.kind === 'error'
                  ? 'text-red-300'
                  : actionFeedback.kind === 'mine'
                    ? 'text-amber-300'
                    : actionFeedback.kind === 'craft' ||
                        actionFeedback.kind === 'survival' ||
                        actionFeedback.kind === 'repair'
                      ? 'text-emerald-300'
                      : 'text-sky-200'
              }`}
              style={{
                backgroundColor: 'rgba(6, 10, 22, 0.88)',
                border: '1px solid rgba(148, 179, 230, 0.25)',
              }}
            >
              {actionFeedback.text}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center sm:items-end justify-between [@media(max-height:500px)]:justify-center gap-2 sm:gap-4 w-full">
          {/* BOTTOM LEFT: Health, Oxygen & Suit/Safe-Zone Status Cluster (docks top-center on touch landscape) */}
          <div
            data-testid="hud-vitals"
            className={`hud-panel rounded-sm px-3 py-2 w-[302px] sm:w-[296px] flex flex-col gap-2 border-l-2 border-l-sky-400/80 shrink-0 ${
              touchControlsActive
                ? '[@media(max-height:500px)]:fixed [@media(max-height:500px)]:top-2 [@media(max-height:500px)]:left-1/2 [@media(max-height:500px)]:-translate-x-1/2 [@media(max-height:500px)]:w-[228px] [@media(max-height:500px)]:py-1.5 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:gap-1'
                : ''
            }`}
          >
            {/* Safe-Zone / EVA Atmospheric Status Header */}
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-700/60">
              <div
                data-testid="hud-safe-zone"
                className={`flex items-center gap-1.5 font-mono-hud text-[10px] sm:text-[11px] font-semibold truncate ${
                  survival.inSafeZone ? 'text-sky-300' : 'text-amber-300'
                }`}
              >
                {survival.inSafeZone ? (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {survival.isRefilling
                        ? `${safeZoneShortLabel} · O₂ Refill`
                        : `${safeZoneShortLabel} · Pressurized`}
                    </span>
                  </>
                ) : (
                  <>
                    <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">EVA Surface · O₂ Draining</span>
                  </>
                )}
              </div>
              {activeUpgradesCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-[2px] bg-sky-950/90 border border-sky-400/40 font-mono-hud text-[9px] text-sky-200 shrink-0">
                  +{activeUpgradesCount} UPGR
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 [@media(max-height:500px)]:gap-3">
              {/* Health Bar */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-1 font-mono-hud text-[11px] [@media(max-height:500px)]:text-[10px]">
                  <span className="flex items-center gap-1 text-slate-200 font-semibold">
                    <Heart
                      className="w-3 h-3 shrink-0"
                      style={{ color: healthBarColor }}
                      aria-hidden="true"
                    />
                    <span className="[@media(max-height:500px)]:hidden">HULL/HP</span>
                    <span className="hidden [@media(max-height:500px)]:inline">HP</span>
                  </span>
                  <span data-testid="hud-health-value" className="text-slate-100">
                    {survival.health}/{survival.maxHealth}
                  </span>
                </div>
                <div className="h-2 w-full rounded-[2px] bg-[#070c1a] border border-slate-700/60 overflow-hidden">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${survival.healthPercent}%`,
                      backgroundColor: healthBarColor,
                    }}
                  />
                </div>
              </div>

              {/* Oxygen Bar */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-1 font-mono-hud text-[11px] [@media(max-height:500px)]:text-[10px]">
                  <span className="flex items-center gap-1 text-slate-200 font-semibold">
                    <Wind
                      className="w-3 h-3 shrink-0"
                      style={{ color: oxygenBarColor }}
                      aria-hidden="true"
                    />
                    <span className="[@media(max-height:500px)]:hidden">O₂ RSV</span>
                    <span className="hidden [@media(max-height:500px)]:inline">O₂</span>
                  </span>
                  <span data-testid="hud-oxygen-value" className="text-slate-100">
                    {survival.oxygenPercent}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-[2px] bg-[#070c1a] border border-slate-700/60 overflow-hidden">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${survival.oxygenPercent}%`,
                      backgroundColor: oxygenBarColor,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM CENTER: Six-Slot Hotbar (or BaseBuildBar) */}
          <div className="flex flex-col items-center gap-1.5">
            {base.buildMode ? (
              <BaseBuildBar
                base={base}
                inventory={inventory}
                touchControlsActive={touchControlsActive}
                onSelectStructure={onSelectStructure}
                onRotate={onRotateBuild}
                onPlace={onPlaceStructure}
                onExit={onToggleBuildMode}
              />
            ) : (
              <>
                <div
                  data-testid="hud-selected-block"
                  className="font-display text-xs font-semibold tracking-[0.12em] uppercase text-slate-100 px-3 py-0.5 rounded-sm flex items-center gap-2"
                  style={{
                    backgroundColor: 'rgba(5, 8, 20, 0.72)',
                    border: '1px solid rgba(148, 179, 230, 0.2)',
                  }}
                >
                  <span>{activeItemLabel}</span>
                  {activeActionHint && (
                    <span className="font-mono-hud text-[10px] tracking-normal normal-case text-amber-300">
                      · {activeActionHint}
                    </span>
                  )}
                </div>

                <div
                  role="toolbar"
                  aria-label="Inventory hotbar"
                  data-testid="block-hotbar"
                  className={`${
                    pointerLocked ? 'pointer-events-none' : 'pointer-events-auto'
                  } hud-panel rounded-sm p-1 sm:p-1.5 flex items-center gap-1 sm:gap-1.5 touch-none`}
                  onMouseDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                >
                  {hotbarSlots.map((slot, idx) => {
                    const def = slot.itemId ? getItemDefinition(slot.itemId) : null;
                    const isSelected = idx === inventory.selectedSlot;
                    return (
                      <button
                        key={idx}
                        type="button"
                        tabIndex={-1}
                        data-testid={`hotbar-slot-${idx}`}
                        aria-label={
                          def
                            ? `Slot ${idx + 1}: ${def.name} (${slot.quantity})`
                            : `Slot ${idx + 1}: Empty`
                        }
                        aria-pressed={isSelected}
                        title={
                          def
                            ? `${idx + 1}. ${def.name} (×${slot.quantity})`
                            : `${idx + 1}. Empty`
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          e.currentTarget.blur();
                          onSelectSlot(idx);
                        }}
                        className={`relative w-11 h-11 sm:w-13 sm:h-13 rounded-sm flex items-center justify-center cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-[#1a2847] border-2 border-[#f59e0b] -translate-y-0.5'
                            : 'bg-[#090f20]/90 border border-slate-700/60 hover:border-slate-400/70'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-1 font-mono-hud text-[10px] leading-none ${
                            isSelected ? 'text-[#f59e0b] font-bold' : 'text-slate-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        {slot.itemId && <ItemIcon itemId={slot.itemId} size={24} />}
                        {slot.quantity > 0 && (
                          <span
                            data-testid={`hotbar-qty-${idx}`}
                            className="absolute bottom-0.5 right-1 font-mono-hud text-[11px] leading-none font-bold text-slate-100 hud-text-shadow"
                          >
                            {slot.quantity}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* BOTTOM RIGHT: Contextual Interaction, Tool & Suit Equipment Readout (Desktop) */}
          {!touchControlsActive && (
            <div
              data-testid="hud-context-card"
              className="hidden sm:flex hud-panel rounded-sm px-3 py-2 w-[264px] flex-col gap-1 border-r-2 border-r-[#f59e0b]/80 shrink-0"
            >
              <div className="flex items-center justify-between gap-2 font-mono-hud text-[10px] text-sky-300 uppercase tracking-wider">
                <span className="flex items-center gap-1 truncate">
                  <Wrench className="w-3 h-3 text-[#f59e0b] shrink-0" aria-hidden="true" />
                  <span className="truncate">{activeCategoryLabel}</span>
                </span>
                <span
                  data-testid="hud-pointer-mode"
                  className={pointerLocked ? 'text-amber-300' : 'text-slate-400'}
                >
                  {pointerLocked ? 'MOUSE-LOOK' : 'CURSOR MODE'}
                </span>
              </div>

              <div className="text-xs font-display font-bold uppercase tracking-[0.06em] text-slate-100 truncate">
                {interactionPrompt
                  ? `[F] ${interactionPrompt.label}`
                  : targetBlock
                    ? `Target: ${targetBlock.name} (${targetBlock.distance.toFixed(1)}m)`
                    : activeItemLabel}
              </div>

              <div className="font-mono-hud text-[10px] text-slate-400 truncate">
                {base.buildMode
                  ? 'RMB Place · R Rotate · B Exit Build'
                  : pointerLocked
                    ? isTerrainMode
                      ? 'LMB Harvest · RMB Use · X Scan · MMB Cursor'
                      : 'LMB Mine · RMB Use/Place · MMB Cursor'
                    : 'Drag or Middle-Click View to Look'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
