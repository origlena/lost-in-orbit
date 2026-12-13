# LOST IN ORBIT 2.0 — STAGE UI-1: INTERFACE AUDIT, VISUAL IDENTITY & DESIGN SPECIFICATIONS

**Stage:** UI-1 (Audit, Visual Identity, Design System Foundation & Representative Previews)  
**Design Identity:** **LOST IN ORBIT — EXPEDITION INTERFACE**  
**Primary Visual Reference:** Dead Space Remake (2023) — restrained diegetic equipment integration, clear hierarchy, high-legibility technical typography, contextual presentation.  
**Secondary Inspirations:** The Callisto Protocol (cinematic atmosphere and restraint), No Man's Sky (exploration, discovery, and scanner telemetry), modern AAA accessibility & responsive HUD architecture.

---

## 1. COMPLETE EXISTING UI AUDIT

### 1.1 UI Inventory & Ownership Matrix

The existing codebase contains **36 UI files** under `src/ui/` plus `src/App.tsx`, `src/index.css`, and `index.html`:

| Category | Files | Ownership & Data Flow | Audit Findings |
|---|---|---|---|
| **Root Shell & Global CSS** | `src/App.tsx`, `src/index.css`, `index.html` | `App.tsx` owns `GameStateStore` subscription (`hud: HudSnapshot`), instantiates `GameEngine` once in `useEffect(..., [])`, and routes callbacks (`engineRef.current?.*`) down to views. | Clean WebGL isolation (`canvasMountRef` sibling to overlays). Only two global classes exist (`.hud-panel`, `.hud-button`), forcing every component to repeat raw Tailwind colors, borders, and font stacks. `z-index` values (`z-10`, `z-20`, `z-25`, `z-30`, `z-40`, `z-[45]`, `z-50`) are hardcoded ad-hoc. |
| **Gameplay HUD** | `src/ui/GameHUD.tsx` (1,632 lines), `src/ui/FirstPersonVisorOverlay.tsx`, `src/ui/BaseBuildBar.tsx`, `src/ui/TouchControls.tsx`, `src/ui/ItemIcon.tsx` | Consumes `HudSnapshot` props from `App.tsx`. | `GameHUD.tsx` is a 1,632-line monolith mixing mission tracker, debug panels, tutorial card, compass, systems drawer, telemetry strip, 5 stacked center alerts/notifications, reticle, target block, interact prompt, action feedback, vitals, hotbar, and context card. Uses `border-l-2` / `border-r-2` accent stripes, mixed sky/cyan/amber/emerald colors, and `truncate` on critical warnings/notifications. `FirstPersonVisorOverlay.tsx` uses non-proportional stretched SVG arcs (`preserveAspectRatio="none"`). |
| **Navigation & Map** | `src/ui/navigation/NavigationCompass.tsx`, `src/ui/navigation/EnhancedPlanetaryMap.tsx`, `src/ui/PlanetaryMapModal.tsx` (legacy) | `NavigationCompass` renders heading tape & active guidance; `EnhancedPlanetaryMap` reads `NavigationManager`. | `PlanetaryMapModal.tsx` is superseded by `EnhancedPlanetaryMap.tsx` (kept for compatibility, not mounted by `App.tsx`). Compass styling uses `bg-[#060b17]/80` and `hud-panel` with mixed cyan/sky/amber accents. |
| **Notifications, Dialogue & Subtitles** | `src/ui/OriDialoguePanel.tsx`, `src/ui/SubtitleBar.tsx`, `src/ui/TutorialCard.tsx`, `src/ui/TransmissionSequenceOverlay.tsx`, `src/ui/ChapterIntroBanner.tsx`, plus inline alerts in `GameHUD.tsx` | Driven by `story.notification`, `story.activeDialogue`, `campaign.recentFeedback`, `actionFeedback`, `subtitle`, `activeTransmission`, `survival.oxygenWarning`, `underground.hazardWarningActive`. | **Critical UX Defect:** Five different notification types stack in `fixed top-[152px] sm:top-[84px] left-1/2 -translate-x-1/2` in `GameHUD.tsx`, intruding into the upper-central playfield. `SubtitleBar` (`bottom-[316px] sm:bottom-[232px]`) and `TransmissionSequenceOverlay` (`bottom-[234px]`) sit near lower-center screen space. Warnings and mission notifications use `truncate`, clipping long text on 360px/390px viewports. No centralized priority queue or duplicate suppression exists. |
| **Menus, Cinematics & Overlays** | `src/ui/MainMenu.tsx`, `src/ui/TitleEmblem.tsx`, `src/ui/LoadingScreen.tsx`, `src/ui/CinematicOverlay.tsx`, `src/ui/PauseMenu.tsx`, `src/ui/DeathRecoveryOverlay.tsx`, `src/ui/CampaignEndingOverlay.tsx` | Consumes `GameState` (`LOADING`, `MENU`, `CINEMATIC`, `PAUSED`, `DEAD`) and `persistence`/`cinematic`/`story` snapshots. | `MainMenu.tsx` has good left-third composition over the 3D scene, but includes a static decorative amber dot (`w-2 h-2 rounded-full`), `border-l-2` stripe on the save dossier, and inline badge chips. `CinematicOverlay` uses `animate-pulse` on radio icon. |
| **Settings** | `src/ui/SettingsModal.tsx`, `src/engine/SettingsTypes.ts`, `src/engine/SettingsManager.ts` | Persists locally in `localStorage` (`lost-in-orbit-settings-v1`), completely decoupled from `SaveGameV8`. | Clean 4-category modal, but lacks HUD customization controls (HUD scale, opacity, visibility, presets, subtitle size/background, screen shake intensity, reduced motion, high contrast). |
| **Story, Codex & Investigation** | `src/ui/StoryJournalModal.tsx`, `src/ui/story/StoryCodexModal.tsx`, `src/ui/story/CampaignOverviewPanel.tsx`, `src/ui/investigation/MysteryBoardModal.tsx`, `src/ui/investigation/MysteryBoardCanvas.tsx`, `src/ui/investigation/EvidenceInspectorPanel.tsx`, `src/ui/investigation/InvestigationLeadsJournalPanel.tsx` | Reads `story`, `campaign`, `mysteryBoard`, and `storyCodexState`. | Strong domain logic, but modal shells vary wildly (`StoryJournalModal` uses `z-40` + `hud-panel`; `StoryCodexModal` uses `bg-slate-950/95 border-cyan-500/40`; `MysteryBoardModal` uses `bg-[#050814] border-cyan-500/45` with cyan-heavy generic framing). |
| **Discovery, ORI & Systems** | `src/ui/assistance/ORICompanionPanel.tsx`, `src/ui/research/ResearchDatabaseModal.tsx`, `src/ui/creatures/CreatureFieldGuideModal.tsx`, `src/ui/InventoryCraftingModal.tsx`, `src/ui/StorageContainerModal.tsx`, `src/ui/SpacecraftConsoleModal.tsx`, `src/ui/SpaceflightStationModal.tsx`, `src/ui/OutpostInteractionModal.tsx`, `src/ui/UndergroundTerminalModal.tsx`, `src/ui/ShipRepairModal.tsx` (legacy) | Reads `engine.assistance`, `engine.researchDatabase`, `creatureState`, `inventory`, `ship`, `outpost`, `underground`, `spaceflight`. | **Highest Visual Inconsistency:** `ResearchDatabaseModal.tsx` exhibits generic AI-slop traits (`rounded-xl`, `animate-pulse shadow-[0_0_10px_rgba(6,182,212,0.8)]`, `//` comment headers, inline `font-['Chakra_Petch']`, clickable `<div>` items instead of `<button>`). `CreatureFieldGuideModal` uses `rounded-[2px]` threat pill badges. `ShipRepairModal.tsx` is superseded by `SpacecraftConsoleModal.tsx`. |

### 1.2 Root-Cause Issues Identified

1. **No Design Token Layer:** Raw hex values (`#050814`, `#070d1b`, `#040712`, `#0a1326`, `#f59e0b`, `cyan-500`, `sky-300`) are duplicated across 36 files.
2. **Competing Accent Languages:** Amber (`#f59e0b`), Sky (`sky-300/400`), and Neon Cyan (`cyan-400/500`) compete without clear semantic separation.
3. **Notification & Subtitle Intrusion:** Routine alerts, mission updates, ORI dialogue, and subtitles render in center-aligned vertical stacks (`top-[152px]` / `bottom-[316px]`), encroaching on the center 3D viewport and clipping text via `truncate`.
4. **Generic Sci-Fi Chrome:** Thick left/right borders (`border-l-2`, `border-r-2`), `rounded-xl` cards (`ResearchDatabaseModal`), pulsing decorative dots, and `//` code-comment strings reduce AAA credibility.
5. **Z-Index & Safe-Area Gaps:** Uncoordinated `z-20` through `z-50` classes and missing `env(safe-area-inset-*)` rules risk notch/gesture-bar overlap on mobile.
6. **Preservation Note:** Legacy files (`PlanetaryMapModal.tsx`, `ShipRepairModal.tsx`) and all existing `GameEngine` / `GameStateStore` / `SaveGameV8` contracts are preserved untouched in UI-1 to avoid breaking imports or tests.

---

## 2. NEW VISUAL IDENTITY: LOST IN ORBIT — EXPEDITION INTERFACE

### 2.1 Core Principles
- **Restrained Diegetic Equipment:** UI elements feel like calibrated EVA visor optics and expedition wrist-terminal instruments built for deep-space survival on NOVA-7.
- **60-30-10 Restraint:**
  - **60% Open Viewport / Deep Void** (`#06090f`) — keeping `>= 85%` of the 3D playfield unobstructed during gameplay.
  - **30% Graphite / Cold Charcoal Surfaces** (`#0b1017`, `#0e1622`, `#131c28`) with crisp `1px` structural hairlines (`rgba(168, 183, 201, 0.16)`).
  - **10% Controlled Semantic Accents:** Controlled Icy Cyan (`#67d4e8`) for primary expedition focus/optics; Controlled Amber (`#e5a93c`) strictly for caution & interactive action keybinds; Restrained Red (`#d9534f`) for critical hazards; Safe Green (`#4db888`) for verified/pressurized states.
- **Zero-Filter Performance:** No `backdrop-filter` / `backdrop-blur` over the WebGL canvas; translucent `rgba` graphite fills + crisp borders only.
- **No Hue-Only Signals:** Every caution, critical, or nominal state pairs color with an explicit label and `lucide-react` icon.

### 2.2 Typography Hierarchy
- **Display (`Chakra Petch`):** Mission titles, chapter headings, primary prompt verbs.
- **Interface Sans (`Plus Jakarta Sans`):** Descriptions, codex prose, settings descriptions, readable body copy (`>= 12px` mobile).
- **Telemetry Monospace (`JetBrains Mono`, `tabular-nums`):** Coordinates, O₂/hull readouts, frequencies, timestamps, keybind tokens.

---

## 3. DIEGETIC UI DIRECTION: FIRST-PERSON VS THIRD-PERSON

| Dimension | First-Person Mode (Visor Optics) | Third-Person Mode (Over-Shoulder Expedition) |
|---|---|---|
| **Peripheral Framing** | Subtle peripheral helmet visor corner calibration ticks & faint atmospheric condensation/pressure rim (never obscuring center 75% view). | No helmet visor overlay; clean open viewport framing the astronaut and terrain. |
| **Vitals & Suit Telemetry** | Compact visor-corner readout (HP, O₂ reserve, thermal/pressure state) aligned to bottom-left safe margin. | Identical data contract in a lighter, unframed perimeter cluster so switching `[V]` preserves state seamlessly. |
| **Scanner & Reticle** | Precision optical crosshair with subtle rangefinder telemetry and scan lock brackets on target acquisition. | Minimal center aim pip + contextual target readout only when aiming at an inspectable/harvestable object. |
| **Interaction Prompts** | Diegetic bracketed `[F]` action tag anchored subtly below reticle or beside target line of sight. | Compact floating contextual action tag near lower-center safe zone without blocking the astronaut silhouette. |
| **State Continuity** | Both modes read the exact same `HudSnapshot` and `HudCustomizationSettings`; toggling camera mode only adapts presentation density, never resets state. | Same state source; transitions settle in `<= 160ms` using opacity/transform only. |

---

## 4. UNIFIED NOTIFICATION & ANNOUNCEMENT ARCHITECTURE (FOR UI-3)

Implemented in `src/ui/design-system/NotificationArchitecture.ts`:

### 4.1 Six Notification Categories & Reserved Screen Regions

| Category | Priority | Reserved Region | Max Visible | Expiration / Persistence |
|---|---|---|---|---|
| `toast` (Item collected, minor update) | `1` (Low) | Bottom-left rail above vitals (`bottom-left-rail`) | 3 | Auto-expires `3200ms` (paused when game paused) |
| `mission` (Objective updated, lead unlocked) | `2` (Standard) | Top-left under compact objective (`top-left-mission`) | 2 | Auto-expires `4800ms`; wraps cleanly up to 3 lines |
| `discovery` (New creature, landmark, evidence) | `3` (High) | Top-right below compact utility controls (`top-right-discovery`) | 2 | Auto-expires `5500ms`; optional click to inspect |
| `communication` (ORI transmission, radio) | `3` (High) | Dedicated lower-center comms strip (`bottom-center-comms`) above subtitles | 1 active | Duration matched to voice line + `1200ms` tail; dismissible |
| `critical` (Low O₂, severe hazard, hull breach) | `4` (Urgent) | Top-center safe band (`top-center-alert`) below compass | 2 | **Persists until condition resolves or explicitly acknowledged** |
| `cinematic` (Chapter title, major story beat) | `5` (Exclusive) | Center stage (`center-cinematic`) | 1 | Exclusive overlay; never used for routine gameplay updates |

### 4.2 Queue Rules
- **Central Viewport Rule:** Zero routine notifications (`toast`, `mission`, `discovery`, `communication`) may render inside the central `35%–65%` gameplay reticle zone.
- **Duplicate Suppression:** Identical `dedupeKey` within `4000ms` updates the existing entry's count/timestamp instead of stacking clones.
- **No Text Clipping:** Notifications allow natural multi-line wrapping (`break-words`, max-width constrained by safe area) rather than `truncate` on critical instructions.
- **Pause/Resume & Accessibility:** Timers freeze during `PAUSED` / open modals; `critical` uses `role="alert"` (`aria-live="assertive"`), while `toast`/`mission`/`discovery`/`communication` use `role="status"` (`aria-live="polite"`).

---

## 5. HUD CUSTOMIZATION DESIGN CONTRACT (FOR UI-5)

Implemented in `src/ui/design-system/HudCustomizationContract.ts` (stored locally with settings, zero changes to `SaveGameV8`):

- **Presets:** `minimal` (immersion-first, compass + critical warnings only until contextually triggered), `standard` (balanced expedition HUD), `assisted` (full telemetry, persistent objective hints, high-visibility interaction cues).
- **Global Visual Controls:** `hudScale` (`0.80`–`1.25`), `hudOpacity` (`0.45`–`1.00`), `hudVisible` (`boolean` master toggle).
- **Per-Element Visibility:** `vitals`, `compass`, `objectives`, `hotbar`, `interactionPrompts`, `oriComms`, `scannerTelemetry`, `subtitles`.
- **Accessibility & Comfort:** `subtitleSize` (`sm` | `md` | `lg`), `subtitleBackground` (`none` | `subtle` | `solid`), `screenShakeIntensity` (`0.0`–`1.0`), `reducedMotion` (`boolean`), `highContrastMode` (`boolean`).

---

## 6. IMMERSION VISUAL FOUNDATION (FOR UI-2 / UI-3 / UI-4)

Implemented in `src/ui/design-system/ImmersionVisualSpecs.ts`:
- **ORI Communication:** 4 explicit operational states (`online`, `listening`, `processing`, `speaking`) with restrained waveform bar array, compact edge indicator, expanded dialogue card, and subtitle integration.
- **Scanner:** Scan pulse feedback, 5-bar calibrated signal strength meter + MHz frequency readout, object classification panel, scientific telemetry pairs, and discovery unlock card.
- **Wrist Computer:** Unified 6-module diegetic terminal (`Mission`, `Map`, `Inventory`, `Research`, `Mystery Board`, `Suit Diagnostics`) with desktop rail + mobile responsive tab bar.
- **Discovery Cards:** Distinct left-icon + category header + discovery summary layout for `location`, `creature`, `geology`, and `research` findings.
- **Contextual Interactions:** Unified action prompts for `terminal`, `scanner`, `repair`, `pickup`, and `investigation`.
- **Chapter Transitions:** Restrained full-screen title/subtitle card over environmental dark scrim with reduced-motion fallback.
- **Suit / Environment Feedback:** Consistent non-hue-only visual treatments for Low O₂, Cryo Temperature warning, Environmental Hazard, and Signal Interference.
