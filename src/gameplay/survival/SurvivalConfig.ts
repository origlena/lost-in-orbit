export interface SurvivalBalanceConfig {
  /** Base maximum health before suit equipment bonuses (default: 100). */
  baseMaxHealth: number;
  /** Base maximum oxygen before oxygen tank bonuses (default: 100). */
  baseMaxOxygen: number;
  /** Base oxygen units consumed per second outside breathable safe zones (default: 1.0). */
  oxygenConsumptionRate: number;
  /** Oxygen units refilled per second inside a functional life-support safe zone (default: 22.0). */
  oxygenRefillRate: number;
  /** Health damage applied per suffocation interval when oxygen is 0 (default: 5). */
  suffocationDamage: number;
  /** Seconds between suffocation damage ticks at zero oxygen (default: 2.0). */
  suffocationIntervalSec: number;
  /** Oxygen percentage at or below which low warning activates (default: 25). */
  lowOxygenPercent: number;
  /** Oxygen percentage at or below which critical warning activates (default: 12). */
  criticalOxygenPercent: number;
  /** Landing pod breathable safe zone horizontal radius in meters (default: 10.5). */
  landingPodSafeZoneRadius: number;
  /** Landing pod crafting workstation interaction radius in meters (default: 10.5). */
  landingPodWorkstationRadius: number;
}

export const DEFAULT_SURVIVAL_CONFIG: SurvivalBalanceConfig = {
  baseMaxHealth: 100,
  baseMaxOxygen: 100,
  oxygenConsumptionRate: 1.0,
  oxygenRefillRate: 22.0,
  suffocationDamage: 5,
  suffocationIntervalSec: 2.0,
  lowOxygenPercent: 25,
  criticalOxygenPercent: 12,
  landingPodSafeZoneRadius: 10.5,
  landingPodWorkstationRadius: 10.5,
};
