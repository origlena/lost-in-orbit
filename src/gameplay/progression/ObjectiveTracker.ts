import { BasePowerState } from '../base/BaseTypes';
import { ItemId } from '../inventory/ItemTypes';
import { ShipState } from '../ship/ShipState';
import { ShipSystemId } from '../ship/ShipTypes';
import { ActiveMissionHudView } from '../story/StoryTypes';

export interface ObjectiveStep {
  id: string;
  label: string;
  hint: string;
  completed: boolean;
  optional?: boolean;
}

export interface ObjectiveHudState {
  currentStepIndex: number;
  completedCount: number;
  totalCount: number;
  currentLabel: string;
  currentHint: string;
  targetLabel?: string;
  allCompleted: boolean;
  steps: ObjectiveStep[];
  missionTitle?: string;
  chapterLabel?: string;
}

export interface ObjectiveEvaluationInput {
  hasMinedOrCraftedComponents: boolean;
  shipState: ShipState;
  baseStructureCount: number;
  powerState: BasePowerState;
  itemCounts: Partial<Record<ItemId, number>>;
  activeMission?: ActiveMissionHudView | null;
  chapterLabel?: string;
}

function resolveMissionTargetLabel(objectiveId?: string): string | undefined {
  switch (objectiveId) {
    case 'obj_init_suit_diag':
      return 'Landing Pod Console · Press [F]';
    case 'obj_test_movement':
      return 'NOVA-7 Pad · Move & Look';
    case 'obj_mine_blocks':
    case 'obj_collect_basalt':
    case 'obj_optional_crystals':
      return 'Equatorial Basin · Left-Click Rock';
    case 'obj_craft_component':
      return 'Cargo Fabricator · Press [E]';
    case 'obj_safe_zone_cycle':
      return 'Landing Pod Perimeter Ring';
    case 'obj_build_shelter':
      return 'Build Mode [B] · Flat Ground';
    case 'obj_inspect_ship':
      return 'Aethelgard-IV (NE) · Press [F]';
    default:
      return undefined;
  }
}

/**
 * Pure state-derived progression evaluator.
 * Every milestone reflects actual live system state — never toggled by UI clicks.
 * During active Story Mode chapters, surfaces the current story mission objectives directly;
 * once Chapter 1 completes (or in sandbox tests without a story mission), transitions smoothly
 * into full Spacecraft Restoration & Outpost Expansion milestones.
 */
export function evaluateObjectives(
  input: ObjectiveEvaluationInput
): ObjectiveHudState {
  if (input.activeMission) {
    const mission = input.activeMission;
    const steps: ObjectiveStep[] = mission.objectives.map((obj) => ({
      id: obj.id,
      label:
        obj.target > 1
          ? `${obj.title} (${Math.min(obj.current, obj.target)}/${obj.target})`
          : obj.title,
      hint: obj.hint,
      completed: obj.completed,
      optional: obj.optional,
    }));

    const requiredSteps = steps.filter((s) => !s.optional);
    const nextIdx = steps.findIndex((s) => !s.completed && !s.optional);
    const allCompleted = nextIdx === -1;
    const activeStep = allCompleted
      ? steps[Math.max(0, steps.length - 1)]
      : steps[nextIdx];

    return {
      currentStepIndex: allCompleted ? Math.max(0, steps.length - 1) : nextIdx,
      completedCount: requiredSteps.filter((s) => s.completed).length,
      totalCount: requiredSteps.length,
      currentLabel: activeStep ? activeStep.label : mission.title,
      currentHint: activeStep ? activeStep.hint : mission.description,
      targetLabel: resolveMissionTargetLabel(activeStep?.id),
      allCompleted,
      steps,
      missionTitle: mission.title,
      chapterLabel: input.chapterLabel ?? 'CHAPTER 1 · ALONE ON NOVA-7',
    };
  }

  const hullDone = input.shipState.isRepaired(ShipSystemId.HULL_INTEGRITY);
  const powerDone = input.shipState.isRepaired(ShipSystemId.POWER_CORE);
  const lifeDone = input.shipState.isRepaired(ShipSystemId.LIFE_SUPPORT);

  const gatheredResources =
    input.hasMinedOrCraftedComponents ||
    hullDone ||
    (input.itemCounts[ItemId.BASALT_BLOCK] ?? 0) >= 4 ||
    (input.itemCounts[ItemId.AETHER_CRYSTAL] ?? 0) >= 2 ||
    (input.itemCounts[ItemId.POWER_CELL] ?? 0) >= 1;

  const builtStarterBase = input.baseStructureCount > 0;
  const solarActive =
    input.powerState.generatorCount > 0 && input.powerState.totalGenerated > 0;
  const habitatExpanded = input.powerState.activeHabitatCount > 0;

  const steps: ObjectiveStep[] = [
    {
      id: 'gather_craft',
      label: 'Gather Resources & Craft Components',
      hint: 'Mine Basalt & Aether Crystals, then open Cargo [E] to craft components',
      completed: gatheredResources,
    },
    {
      id: 'repair_hull',
      label: 'Repair Spacecraft Hull Integrity',
      hint: 'Approach damaged spacecraft northeast of Pod and press [F] (4 Alloy, 4 Basalt)',
      completed: hullDone,
    },
    {
      id: 'repair_power',
      label: 'Restore Spacecraft Power Core',
      hint: 'Craft a Power Cell [E] and repair Power Core at the spacecraft [F]',
      completed: powerDone,
    },
    {
      id: 'repair_life_support',
      label: 'Restore Spacecraft Life Support',
      hint: 'Craft a Life-Support Filter at Pod Workstation and install at spacecraft [F]',
      completed: lifeDone,
    },
    {
      id: 'build_base',
      label: 'Construct a Starter Base Structure',
      hint: 'Press [B] to open Base Construction and place a Floor, Wall, or Storage Container',
      completed: builtStarterBase,
    },
    {
      id: 'activate_solar',
      label: 'Activate a Solar Generator',
      hint: 'Select Solar Generator in Build Mode [B] to generate +10 W base power',
      completed: solarActive,
    },
    {
      id: 'expand_habitat',
      label: 'Power a Habitat Module',
      hint: 'Construct a Habitat Module [B] powered by Solar (6 W) to expand breathable space',
      completed: habitatExpanded,
    },
  ];

  const completedCount = steps.filter((s) => s.completed).length;
  const nextIdx = steps.findIndex((s) => !s.completed);
  const allCompleted = nextIdx === -1;
  const activeStep = allCompleted ? steps[steps.length - 1] : steps[nextIdx];

  return {
    currentStepIndex: allCompleted ? steps.length - 1 : nextIdx,
    completedCount,
    totalCount: steps.length,
    currentLabel: allCompleted
      ? 'Outpost Operational — Spacecraft & Base Ready'
      : activeStep.label,
    currentHint: allCompleted
      ? 'All NOVA-7 spacecraft repairs and breathable base systems are online.'
      : activeStep.hint,
    allCompleted,
    steps,
    chapterLabel: input.chapterLabel,
  };
}

