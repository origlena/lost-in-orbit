import { DEFAULT_SURVIVAL_CONFIG, SurvivalBalanceConfig } from './SurvivalConfig';

export type OxygenWarningLevel = 'none' | 'low' | 'critical' | 'depleted';

export interface OxygenChangeEvent {
  currentOxygen: number;
  maxOxygen: number;
  percent: number;
  warningLevel: OxygenWarningLevel;
  inSafeZone: boolean;
  isRefilling: boolean;
}

export interface SuffocationTickEvent {
  damage: number;
  timestamp: number;
}

type OxygenChangeListener = (event: OxygenChangeEvent) => void;
type OxygenDepletedListener = () => void;
type SuffocationListener = (event: SuffocationTickEvent) => void;

/**
 * Independent delta-time oxygen simulation supporting configurable capacity, consumption rate,
 * equipment modifiers, safe-zone life-support refill, emergency canisters, and suffocation ticks.
 */
export class OxygenSystem {
  private maxOxygen: number;
  private currentOxygen: number;
  private consumptionRate: number;
  private consumptionMultiplier = 1.0;
  private refillRate: number;
  private suffocationDamage: number;
  private suffocationIntervalSec: number;
  private lowOxygenPercent: number;
  private criticalOxygenPercent: number;

  private suffocationTimer = 0;
  private wasDepleted = false;
  private lastInSafeZone = true;
  private lastIsRefilling = false;

  private readonly changeListeners = new Set<OxygenChangeListener>();
  private readonly depletedListeners = new Set<OxygenDepletedListener>();
  private readonly suffocationListeners = new Set<SuffocationListener>();

  constructor(config: Partial<SurvivalBalanceConfig> = {}) {
    const cfg = { ...DEFAULT_SURVIVAL_CONFIG, ...config };
    this.maxOxygen = cfg.baseMaxOxygen;
    this.currentOxygen = cfg.baseMaxOxygen;
    this.consumptionRate = cfg.oxygenConsumptionRate;
    this.refillRate = cfg.oxygenRefillRate;
    this.suffocationDamage = cfg.suffocationDamage;
    this.suffocationIntervalSec = cfg.suffocationIntervalSec;
    this.lowOxygenPercent = cfg.lowOxygenPercent;
    this.criticalOxygenPercent = cfg.criticalOxygenPercent;
  }

  public getCurrentOxygen(): number {
    return this.currentOxygen;
  }

  public getMaxOxygen(): number {
    return this.maxOxygen;
  }

  public getOxygenPercent(): number {
    if (this.maxOxygen <= 0) return 0;
    return Math.max(
      0,
      Math.min(100, Math.round((this.currentOxygen / this.maxOxygen) * 100))
    );
  }

  public getEffectiveConsumptionRate(): number {
    return Math.max(0, this.consumptionRate * this.consumptionMultiplier);
  }

  public getWarningLevel(): OxygenWarningLevel {
    if (this.currentOxygen <= 0.0001) return 'depleted';
    const pct = (this.currentOxygen / this.maxOxygen) * 100;
    if (pct <= this.criticalOxygenPercent) return 'critical';
    if (pct <= this.lowOxygenPercent) return 'low';
    return 'none';
  }

  public isRefilling(): boolean {
    return this.lastIsRefilling;
  }

  public onChange(listener: OxygenChangeListener): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  public onDepleted(listener: OxygenDepletedListener): () => void {
    this.depletedListeners.add(listener);
    return () => this.depletedListeners.delete(listener);
  }

  public onSuffocationTick(listener: SuffocationListener): () => void {
    this.suffocationListeners.add(listener);
    return () => this.suffocationListeners.delete(listener);
  }

  public setMaxOxygen(nextMax: number): void {
    if (!Number.isFinite(nextMax) || nextMax <= 0) return;
    if (nextMax === this.maxOxygen) return;
    this.maxOxygen = nextMax;
    this.currentOxygen = Math.min(this.maxOxygen, this.currentOxygen);
    this.emitChange();
  }

  public setConsumptionRate(rate: number): void {
    if (!Number.isFinite(rate) || rate < 0) return;
    this.consumptionRate = rate;
  }

  public setConsumptionMultiplier(multiplier: number): void {
    if (!Number.isFinite(multiplier) || multiplier <= 0) return;
    this.consumptionMultiplier = multiplier;
  }

  public setRefillRate(rate: number): void {
    if (!Number.isFinite(rate) || rate < 0) return;
    this.refillRate = rate;
  }

  /**
   * Direct oxygen refill (e.g. emergency canister or instant life-support top-up).
   * Returns actual oxygen units restored.
   */
  public refill(amount: number): number {
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const prev = this.currentOxygen;
    this.currentOxygen = Math.min(this.maxOxygen, this.currentOxygen + amount);
    const restored = this.currentOxygen - prev;
    if (this.currentOxygen > 0) {
      this.wasDepleted = false;
      this.suffocationTimer = 0;
    }
    if (restored > 0) {
      this.emitChange();
    }
    return restored;
  }

  public resetFull(): void {
    this.currentOxygen = this.maxOxygen;
    this.suffocationTimer = 0;
    this.wasDepleted = false;
    this.lastInSafeZone = true;
    this.lastIsRefilling = false;
    this.emitChange();
  }

  public restoreState(
    currentOxygen: number,
    maxOxygen: number,
    inSafeZone = false
  ): void {
    if (!Number.isFinite(maxOxygen) || maxOxygen <= 0) return;
    this.maxOxygen = maxOxygen;
    this.currentOxygen = Number.isFinite(currentOxygen)
      ? Math.max(0, Math.min(maxOxygen, currentOxygen))
      : maxOxygen;
    this.suffocationTimer = 0;
    this.wasDepleted = this.currentOxygen <= 0;
    this.lastInSafeZone = inSafeZone;
    this.lastIsRefilling = false;
    this.emitChange();
  }

  /**
   * Advances oxygen simulation by delta time `dt` (seconds).
   * Should only be called during active PLAYING state (automatically frozen when PAUSED).
   */
  public update(
    dt: number,
    inSafeZone: boolean,
    canRefillInZone = true
  ): void {
    if (!Number.isFinite(dt) || dt <= 0) return;

    const prevOxygen = this.currentOxygen;
    const prevSafe = this.lastInSafeZone;
    const prevRefilling = this.lastIsRefilling;
    this.lastInSafeZone = inSafeZone;

    if (inSafeZone) {
      this.suffocationTimer = 0;
      this.wasDepleted = false;
      if (canRefillInZone && this.currentOxygen < this.maxOxygen) {
        this.currentOxygen = Math.min(
          this.maxOxygen,
          this.currentOxygen + this.refillRate * dt
        );
        this.lastIsRefilling = this.currentOxygen < this.maxOxygen;
      } else {
        this.lastIsRefilling = false;
      }
    } else {
      this.lastIsRefilling = false;
      const drain = this.getEffectiveConsumptionRate() * dt;
      if (this.currentOxygen > 0) {
        this.currentOxygen = Math.max(0, this.currentOxygen - drain);
        if (this.currentOxygen <= 0) {
          this.currentOxygen = 0;
          if (!this.wasDepleted) {
            this.wasDepleted = true;
            for (const l of this.depletedListeners) l();
          }
        }
      } else {
        // Oxygen already at zero -> accumulate suffocation damage timer
        this.suffocationTimer += dt;
        while (this.suffocationTimer >= this.suffocationIntervalSec) {
          this.suffocationTimer -= this.suffocationIntervalSec;
          const tick: SuffocationTickEvent = {
            damage: this.suffocationDamage,
            timestamp: Date.now(),
          };
          for (const l of this.suffocationListeners) l(tick);
        }
      }
    }

    if (
      Math.abs(this.currentOxygen - prevOxygen) > 1e-5 ||
      prevSafe !== this.lastInSafeZone ||
      prevRefilling !== this.lastIsRefilling
    ) {
      this.emitChange();
    }
  }

  private emitChange(): void {
    const evt: OxygenChangeEvent = {
      currentOxygen: this.currentOxygen,
      maxOxygen: this.maxOxygen,
      percent: this.getOxygenPercent(),
      warningLevel: this.getWarningLevel(),
      inSafeZone: this.lastInSafeZone,
      isRefilling: this.lastIsRefilling,
    };
    for (const l of this.changeListeners) l(evt);
  }
}
