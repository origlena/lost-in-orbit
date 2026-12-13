import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  FileText,
  Film,
  GitBranch,
  Lock,
  MapPin,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  ALL_MISSIONS,
  CAMPAIGN_CHAPTERS,
  CHAPTER_1_MISSIONS,
  CHAPTER_2_MISSIONS,
  CHAPTER_3_MISSIONS,
  CHAPTER_4_MISSIONS,
  CHAPTER_5_MISSIONS,
  JOURNAL_ENTRIES,
  TUTORIAL_DEFINITIONS,
} from '../gameplay/story/CampaignData';
import { LaunchPrepHudSnapshot } from '../gameplay/launch/LaunchPrepTypes';
import { OutpostHudSnapshot } from '../gameplay/outpost/OutpostTypes';
import { SpaceflightHudSnapshot } from '../gameplay/spaceflight/SpaceflightTypes';
import { StoryHudState, TutorialStepId } from '../gameplay/story/StoryTypes';
import { UndergroundHudSnapshot } from '../gameplay/underground/UndergroundTypes';
import type { CampaignHudState } from '../story/campaign';
import { CampaignOverviewPanel } from './story/CampaignOverviewPanel';

interface StoryJournalModalProps {
  story: StoryHudState;
  campaign?: CampaignHudState;
  outpost: OutpostHudSnapshot;
  underground: UndergroundHudSnapshot;
  launchPrep: LaunchPrepHudSnapshot;
  spaceflight?: SpaceflightHudSnapshot;
  touchControlsActive: boolean;
  onClose: () => void;
  onReplayTutorial: (id: TutorialStepId) => void;
  onReplayPrologue: () => void;
  onOpenMysteryBoard?: () => void;
}

type JournalTab =
  | 'current'
  | 'campaign'
  | 'completed'
  | 'logs'
  | 'discoveries'
  | 'tutorials';

export function StoryJournalModal({
  story,
  campaign,
  outpost,
  underground,
  launchPrep,
  spaceflight,
  touchControlsActive,
  onClose,
  onReplayTutorial,
  onReplayPrologue,
  onOpenMysteryBoard,
}: StoryJournalModalProps) {
  const [activeTab, setActiveTab] = useState<JournalTab>('current');

  const completedMissions = ALL_MISSIONS.filter((m) =>
    story.completedMissionIds.includes(m.id)
  );
  const currentChapterMissions =
    story.currentChapterId === 'ch5_long_way_home'
      ? CHAPTER_5_MISSIONS
      : story.currentChapterId === 'ch4_last_hope'
        ? CHAPTER_4_MISSIONS
        : story.currentChapterId === 'ch3_beneath_the_ice'
          ? CHAPTER_3_MISSIONS
          : story.currentChapterId === 'ch2_silent_outpost'
            ? CHAPTER_2_MISSIONS
            : CHAPTER_1_MISSIONS;
  const currentChapterCompletedCount = currentChapterMissions.filter((m) =>
    story.completedMissionIds.includes(m.id)
  ).length;
  const unlockedLogs = JOURNAL_ENTRIES.filter(
    (e) =>
      e.category === 'research_log' &&
      story.unlockedJournalIds.includes(e.id)
  );
  const unlockedDiscoveries = JOURNAL_ENTRIES.filter(
    (e) =>
      e.category === 'discovery' &&
      story.unlockedJournalIds.includes(e.id)
  );

  const tabs: Array<{ id: JournalTab; label: string; count?: number | string }> = [
    { id: 'current', label: 'Current Mission' },
    {
      id: 'campaign',
      label: 'Campaign',
      count: campaign ? `${campaign.completedChapterCount}/${campaign.totalChapterCount}` : '20',
    },
    { id: 'completed', label: 'Completed', count: completedMissions.length },
    { id: 'logs', label: 'Research Logs', count: unlockedLogs.length },
    { id: 'discoveries', label: 'Discoveries', count: unlockedDiscoveries.length },
    { id: 'tutorials', label: 'Tutorials', count: story.completedTutorialIds.length },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-journal-heading"
      data-testid="story-journal"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-[#040712]/80 px-3 py-4 sm:p-6"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
    >
      <div className="hud-panel w-full max-w-3xl max-h-[88vh] rounded-sm border border-sky-400/30 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-3.5 sm:px-6 py-3 sm:py-3.5 border-b border-slate-700/60 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
          <div className="min-w-0">
            <div className="font-mono-hud text-[9px] sm:text-[11px] tracking-[0.12em] sm:tracking-[0.14em] uppercase text-sky-300 truncate tabular-nums">
              {campaign
                ? `${story.campaignTitle} · Act ${campaign.currentActRoman} · Ch ${String(campaign.currentChapterNumber).padStart(2, '0')}/${campaign.totalChapterCount}`
                : `${story.campaignTitle} · ${story.settingName}`}
            </div>
            <h2
              id="story-journal-heading"
              className="font-display text-base sm:text-xl font-bold tracking-[0.06em] sm:tracking-[0.08em] uppercase text-slate-50 truncate"
            >
              Mission Journal
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenMysteryBoard && (
              <button
                type="button"
                data-testid="journal-open-mystery-board"
                onClick={onOpenMysteryBoard}
                className="hud-button min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-sm text-[11px] sm:text-xs font-mono-hud flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <GitBranch className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Mystery Board</span>
                <span className="sm:hidden">Board</span>
              </button>
            )}

            <button
              type="button"
              data-testid="journal-replay-prologue"
              onClick={onReplayPrologue}
              className="hud-button min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-sm text-[11px] sm:text-xs font-mono-hud flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Replay Prologue</span>
              <span className="sm:hidden">Prologue</span>
            </button>

            <button
              type="button"
              data-testid="journal-close"
              aria-label="Close Mission Journal"
              onClick={onClose}
              className="hud-button w-9 h-9 rounded-sm flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 5-Chapter Campaign Timeline Progress Strip */}
        <div
          data-testid="journal-chapter-timeline"
          className="px-4 sm:px-6 py-2 bg-[#060c1c]/95 border-b border-slate-700/50 grid grid-cols-5 gap-1.5 shrink-0"
        >
          {CAMPAIGN_CHAPTERS.map((ch) => {
            const done = story.chapterCompletedIds.includes(ch.id);
            const active = ch.id === story.currentChapterId;
            return (
              <div
                key={ch.id}
                className={`px-2 py-1 rounded-sm border flex items-center justify-between gap-1 font-mono-hud text-[10px] truncate ${
                  done
                    ? 'bg-emerald-950/50 border-emerald-400/50 text-emerald-200'
                    : active
                      ? 'bg-sky-950/70 border-sky-400/70 text-sky-200 font-bold'
                      : 'bg-slate-900/60 border-slate-800 text-slate-500'
                }`}
              >
                <span className="truncate">
                  CH 0{ch.number}
                  <span className="hidden md:inline"> · {ch.title}</span>
                </span>
                {done && (
                  <CheckCircle2
                    className="w-3 h-3 text-emerald-400 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Navigation tabs */}
        <div
          role="tablist"
          aria-label="Journal sections"
          className="px-4 sm:px-6 pt-2.5 pb-2 border-b border-slate-700/50 flex items-center gap-1.5 overflow-x-auto shrink-0"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`journal-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-sm text-xs font-mono-hud whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                  active
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/60 font-semibold'
                    : 'bg-[#090f20]/80 text-slate-300 border border-slate-700/50 hover:text-white'
                }`}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span className="ml-1.5 text-slate-400">({tab.count})</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tab content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 flex flex-col gap-5">
          {activeTab === 'current' && (
            <>
              {/* Active Chapter Mission */}
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-mono-hud text-[11px] uppercase tracking-[0.12em] text-sky-300">
                    Chapter {story.currentChapterNumber} · {story.currentChapterTitle}
                  </span>
                  <span className="font-mono-hud text-[11px] text-slate-400">
                    {story.chapterCompleted
                      ? `Chapter ${story.currentChapterNumber} Complete`
                      : `${currentChapterCompletedCount}/${currentChapterMissions.length} Missions Complete`}
                  </span>
                </div>

                {story.activeMission ? (
                  <div className="rounded-sm bg-[#091124]/90 border border-sky-400/35 p-4 flex flex-col gap-3">
                    <div className="flex items-start gap-2.5">
                      <Compass className="w-4 h-4 text-[#f59e0b] shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="flex flex-col gap-1">
                        <h3 className="font-display text-base font-bold uppercase tracking-[0.06em] text-slate-50">
                          {story.activeMission.title}
                        </h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {story.activeMission.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 pt-2 border-t border-slate-700/50">
                      {story.activeMission.objectives.map((obj) => (
                        <div
                          key={obj.id}
                          className="flex items-start justify-between gap-3 text-xs"
                        >
                          <div className="flex items-start gap-2 min-w-0">
                            <CheckCircle2
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                obj.completed ? 'text-emerald-400' : 'text-slate-600'
                              }`}
                              aria-hidden="true"
                            />
                            <div className="flex flex-col gap-0.5">
                              <span
                                className={
                                  obj.completed
                                    ? 'text-slate-400 line-through'
                                    : 'text-slate-100 font-medium'
                                }
                              >
                                {obj.title}
                              </span>
                              {!obj.completed && (
                                <span className="font-mono-hud text-[11px] text-slate-400">
                                  {obj.hint}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="font-mono-hud text-[11px] text-sky-300 shrink-0">
                            {obj.current}/{obj.target}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-sm bg-[#091628]/90 border border-emerald-400/40 p-4 flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 text-emerald-300 font-display text-sm font-bold uppercase tracking-[0.06em]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {story.currentChapterId === 'ch5_long_way_home' ||
                        story.campaignCompleted
                          ? 'Campaign Complete: The Long Way Home'
                          : story.currentChapterId === 'ch4_last_hope'
                            ? 'Chapter 4 Complete: The Last Hope'
                            : story.currentChapterId === 'ch3_beneath_the_ice'
                              ? 'Chapter 3 Complete: Beneath the Ice'
                              : 'Chapter 2 Complete: The Silent Outpost'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {story.currentChapterId === 'ch5_long_way_home' ||
                      story.campaignCompleted
                        ? 'You launched from NOVA-7 into Saturn orbit, decoded the origin of the 142.8 MHz glacial quarantine echo, purged the harmonic trajectory offset, and guided Aethelgard-IV safely home to Earth.'
                        : story.currentChapterId === 'ch4_last_hope'
                          ? 'Your spacecraft core systems, navigation return corridor, dual propulsion thrusters, cryogenic propellant tanks, Outpost-04 orbital relay, and Launch Control avionics are verified 100% ready for departure. Open the Spacecraft Console [F] to initiate orbital launch into Chapter 5: The Long Way Home.'
                          : story.currentChapterId === 'ch3_beneath_the_ice'
                            ? 'You descended beneath Outpost-04, restored the Sub-Glacial Complex, decrypted the Helios-Four archive logs, traced the 142.8 MHz deep-ice transmission, and recovered the Lost Navigation Core. Chapter 4: The Last Hope is active at your spacecraft.'
                            : 'You restored Outpost-04, recovered the Helios-Four archive, and unlocked Sector-B for descent into Chapter 3: Beneath the Ice.'}
                    </p>
                  </div>
                )}

                {/* Outpost-04 Status Summary during/after Chapter 2 */}
                {(story.currentChapterId === 'ch2_silent_outpost' ||
                  outpost.discovered) && (
                  <div
                    data-testid="journal-outpost-status"
                    className="rounded-sm bg-[#081022]/90 border border-slate-700/60 p-3 grid grid-cols-3 gap-2 font-mono-hud text-[11px]"
                  >
                    <div>
                      <div className="text-[10px] text-slate-400">OUTPOST POWER</div>
                      <div
                        className={
                          outpost.auxiliaryPowerRestored
                            ? 'text-emerald-300 font-semibold'
                            : 'text-amber-300'
                        }
                      >
                        {outpost.auxiliaryPowerRestored ? 'ONLINE' : 'OFFLINE'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">HELIOS LOGS</div>
                      <div className="text-sky-200 font-semibold">
                        {outpost.recoveredLogCount}/{outpost.totalLogCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">COMMS ARRAY</div>
                      <div
                        className={
                          outpost.commsArrayActivated
                            ? 'text-sky-300 font-semibold'
                            : outpost.commsArrayRepaired
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                        }
                      >
                        {outpost.commsArrayActivated
                          ? 'TRANSMITTED'
                          : outpost.commsArrayRepaired
                            ? 'REPAIRED'
                            : 'DAMAGED'}
                      </div>
                    </div>
                  </div>
                )}
                {/* Sub-Glacial Complex Status Summary during/after Chapter 3 */}
                {(story.currentChapterId === 'ch3_beneath_the_ice' ||
                  outpost.sectorBUnlocked) && (
                  <div
                    data-testid="journal-underground-status"
                    className="rounded-sm bg-[#081022]/90 border border-sky-400/35 p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-hud text-[11px]"
                  >
                    <div>
                      <div className="text-[10px] text-slate-400">LAB POWER</div>
                      <div
                        className={
                          underground.labPowerRestored
                            ? 'text-emerald-300 font-semibold'
                            : 'text-amber-300'
                        }
                      >
                        {underground.labPowerRestored ? 'ONLINE' : 'OFFLINE'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">SUB LOGS</div>
                      <div className="text-sky-200 font-semibold">
                        {underground.archivedLogCount}/{underground.totalLogCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">142.8 MHz ECHO</div>
                      <div
                        className={
                          underground.frequencyAnalyzed
                            ? 'text-sky-300 font-semibold'
                            : 'text-amber-300'
                        }
                      >
                        {underground.frequencyAnalyzed ? 'DECODED' : 'PENDING'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">NAV CORE</div>
                      <div
                        className={
                          underground.lostNavCoreRecovered
                            ? 'text-emerald-300 font-semibold'
                            : 'text-amber-300'
                        }
                      >
                        {underground.lostNavCoreRecovered ? 'RECOVERED' : 'SEALED'}
                      </div>
                    </div>
                  </div>
                )}
                {/* Chapter 4 Pre-Launch Readiness Status Summary */}
                {(story.currentChapterId === 'ch4_last_hope' ||
                  story.chapter4Unlocked) && (
                  <div
                    data-testid="journal-launch-status"
                    className="rounded-sm bg-[#081022]/90 border border-amber-400/35 p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono-hud text-[11px]"
                  >
                    <div>
                      <div className="text-[10px] text-slate-400">NAV CORRIDOR</div>
                      <div
                        className={
                          launchPrep.earthReturnTrajectoryCalculated
                            ? 'text-emerald-300 font-semibold'
                            : 'text-amber-300'
                        }
                      >
                        {launchPrep.earthReturnTrajectoryCalculated ? 'LOCKED' : 'PENDING'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">PROPULSION</div>
                      <div
                        className={
                          launchPrep.propulsionTested
                            ? 'text-emerald-300 font-semibold'
                            : launchPrep.propulsionRepaired
                              ? 'text-sky-300'
                              : 'text-amber-300'
                        }
                      >
                        {launchPrep.propulsionTested
                          ? 'TESTED'
                          : launchPrep.propulsionRepaired
                            ? 'OVERHAULED'
                            : 'OFFLINE'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">FUEL CELLS</div>
                      <div
                        className={
                          launchPrep.fuelReservesReady
                            ? 'text-emerald-300 font-semibold'
                            : 'text-sky-200'
                        }
                      >
                        {launchPrep.fuelCellsLoaded}/{launchPrep.fuelCellsRequired} LOADED
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">CHECKLIST</div>
                      <div
                        className={
                          launchPrep.finaleSequenceCompleted
                            ? 'text-emerald-300 font-semibold'
                            : 'text-amber-300 font-semibold'
                        }
                      >
                        {launchPrep.completedChecklistCount}/{launchPrep.totalChecklistCount} ({launchPrep.readinessPercent}%)
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* 5-Chapter Campaign Roadmap (Ch 1–4 Playable, Ch 5 Metadata-Only Locked) */}
              <section className="flex flex-col gap-2.5">
                <h3 className="font-mono-hud text-[11px] uppercase tracking-[0.14em] text-slate-400">
                  Campaign Chapters · The Long Way Home
                </h3>
                <div className="grid grid-cols-1 gap-2">
                  {CAMPAIGN_CHAPTERS.map((ch) => {
                    const isCompleted = story.chapterCompletedIds.includes(ch.id);
                    const isCurrent = ch.id === story.currentChapterId;
                    const isLocked = ch.status === 'locked';

                    let statusLabel = 'Playable';
                    if (isCompleted) {
                      statusLabel = 'Completed';
                    } else if (isCurrent) {
                      statusLabel = 'Active';
                    } else if (isLocked) {
                      statusLabel = 'Locked';
                    }

                    return (
                      <div
                        key={ch.id}
                        data-testid={`journal-chapter-${ch.number}`}
                        className={`rounded-sm p-3 border flex flex-col gap-1 ${
                          isCompleted
                            ? 'bg-[#091628]/85 border-emerald-400/40 text-slate-100'
                            : isCurrent
                              ? 'bg-[#0a1328]/90 border-sky-400/55 text-slate-100'
                              : isLocked
                                ? 'bg-[#070c1a]/70 border-slate-700/45 text-slate-400'
                                : 'bg-[#0a1328]/80 border-slate-700/60 text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 min-w-0">
                            {isCompleted ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                            ) : isLocked ? (
                              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                            ) : (
                              <Compass className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                            )}
                            <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.06em]">
                              Chapter {ch.number}: {ch.title}
                            </span>
                          </div>
                          <span
                            className={`font-mono-hud text-[10px] uppercase tracking-wider ${
                              isCompleted
                                ? 'text-emerald-300'
                                : isCurrent
                                  ? 'text-sky-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-300/85">
                          {ch.description}
                        </p>
                        {ch.prerequisites.length > 0 && (
                          <div className="font-mono-hud text-[10px] text-slate-400 pt-0.5">
                            Prerequisite: {ch.prerequisites.join(' · ')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'campaign' && (
            <CampaignOverviewPanel campaign={campaign} />
          )}

          {activeTab === 'completed' && (
            <section className="flex flex-col gap-2.5">
              {completedMissions.length === 0 ? (
                <p className="text-xs text-slate-400 font-mono-hud py-6 text-center">
                  No completed missions yet. Complete real survival objectives on NOVA-7 to log mission records here.
                </p>
              ) : (
                completedMissions.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-sm bg-[#091124]/85 border border-emerald-400/35 p-3.5 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold uppercase tracking-[0.06em] text-slate-100 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                        <span>{m.title}</span>
                      </span>
                      <span className="font-mono-hud text-[10px] text-emerald-300 uppercase">
                        Completed
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {m.description}
                    </p>
                    <div className="font-mono-hud text-[11px] text-sky-300/90 pt-1">
                      Outcome: {m.rewards.description}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {activeTab === 'logs' && (
            <section className="flex flex-col gap-2.5">
              {unlockedLogs.length === 0 ? (
                <p className="text-xs text-slate-400 font-mono-hud py-6 text-center">
                  No research logs recovered yet.
                </p>
              ) : (
                unlockedLogs.map((entry) => (
                  <article
                    key={entry.id}
                    data-testid={`journal-entry-${entry.id}`}
                    className="rounded-sm bg-[#091124]/85 border border-slate-700/60 p-3.5 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-sky-200 font-display text-sm font-bold uppercase tracking-[0.05em]">
                        <FileText className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                        <span>{entry.title}</span>
                      </div>
                      <span className="font-mono-hud text-[10px] text-slate-400">
                        {entry.timestampLabel}
                      </span>
                    </div>
                    <div className="font-mono-hud text-[11px] text-slate-400">
                      {entry.subtitle}
                    </div>
                    <p className="text-xs text-slate-200/90 leading-relaxed">
                      {entry.body}
                    </p>
                  </article>
                ))
              )}
            </section>
          )}

          {activeTab === 'discoveries' && (
            <section className="flex flex-col gap-2.5">
              {unlockedDiscoveries.length === 0 ? (
                <p className="text-xs text-slate-400 font-mono-hud py-6 text-center">
                  Explore NOVA-7, mine minerals, build structures, and inspect landmarks to record planetary discoveries.
                </p>
              ) : (
                unlockedDiscoveries.map((entry) => (
                  <article
                    key={entry.id}
                    data-testid={`journal-entry-${entry.id}`}
                    className="rounded-sm bg-[#091124]/85 border border-sky-400/30 p-3.5 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-sky-200 font-display text-sm font-bold uppercase tracking-[0.05em]">
                        <MapPin className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                        <span>{entry.title}</span>
                      </div>
                      <span className="font-mono-hud text-[10px] text-slate-400">
                        {entry.timestampLabel}
                      </span>
                    </div>
                    <div className="font-mono-hud text-[11px] text-slate-400">
                      {entry.subtitle}
                    </div>
                    <p className="text-xs text-slate-200/90 leading-relaxed">
                      {entry.body}
                    </p>
                  </article>
                ))
              )}
            </section>
          )}

          {activeTab === 'tutorials' && (
            <section className="flex flex-col gap-2">
              <p className="font-mono-hud text-[11px] text-slate-400 pb-1">
                Replay any survival guide card on your HUD whenever you need a refresher.
              </p>
              {TUTORIAL_DEFINITIONS.map((tut) => {
                const done = story.completedTutorialIds.includes(tut.id);
                return (
                  <div
                    key={tut.id}
                    data-testid={`journal-tutorial-${tut.id}`}
                    className="rounded-sm bg-[#091124]/85 border border-slate-700/55 p-3 flex items-start justify-between gap-3"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <BookOpen className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                        <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.05em] text-slate-100">
                          {tut.order}. {tut.title}
                        </span>
                        <span
                          className={`font-mono-hud text-[10px] uppercase ${
                            done ? 'text-emerald-300' : 'text-slate-400'
                          }`}
                        >
                          {done ? 'Completed' : 'Pending'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-snug">
                        {touchControlsActive
                          ? tut.mobileInstruction
                          : tut.desktopInstruction}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`replay-tutorial-${tut.id}`}
                      onClick={() => onReplayTutorial(tut.id)}
                      className="hud-button min-h-[36px] px-2.5 py-1.5 rounded-sm text-[11px] font-mono-hud flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3 h-3 text-sky-300 shrink-0" aria-hidden="true" />
                      <span>Replay</span>
                    </button>
                  </div>
                );
              })}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
