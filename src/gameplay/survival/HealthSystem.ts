export type DamageSource = 'oxygen_depletion' | 'environmental_hazard' | 'fall';

export interface HealthChangeEvent {
  currentHealth: number;
  maxHealth: number;
  delta: number;
  source?: DamageSource | 'recovery' | 'max_change';
  isDead: boolean;
}

export interface HealthDeathEvent {
  source: DamageSource;
  timestamp: number;
}

type HealthChangeListener = (event: HealthChangeEvent) => void;
type HealthDeathListener = (event: HealthDeathEvent) => void;
type HealthReviveListener = () => void;

/**
 * Independent player health system with strict [0, maxHealth] clamping,
 * damage/recovery handlers, recoverable death state, and typed events.
 */
export class HealthSystem {
  private maxHealth: number;
  private currentHealth: number;
  private dead = false;

  private readonly changeListeners = new Set<HealthChangeListener>();
  private readonly deathListeners = new Set<HealthDeathListener>();
  private readonly reviveListeners = new Set<HealthReviveListener>();

  constructor(maxHealth = 100, initialHealth?: number) {
    if (!Number.isFinite(maxHealth) || maxHealth <= 0) {
      throw new Error('maxHealth must be a positive finite number');
    }
    this.maxHealth = maxHealth;
    this.currentHealth =
      initialHealth === undefined
        ? maxHealth
        : Math.max(0, Math.min(maxHealth, initialHealth));
    this.dead = this.currentHealth <= 0;
  }

  public getCurrentHealth(): number {
    return this.currentHealth;
  }

  public getMaxHealth(): number {
    return this.maxHealth;
  }

  public getHealthPercent(): number {
    return Math.round((this.currentHealth / this.maxHealth) * 100);
  }

  public isDead(): boolean {
    return this.dead;
  }

  public onChange(listener: HealthChangeListener): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  public onDeath(listener: HealthDeathListener): () => void {
    this.deathListeners.add(listener);
    return () => this.deathListeners.delete(listener);
  }

  public onRevive(listener: HealthReviveListener): () => void {
    this.reviveListeners.add(listener);
    return () => this.reviveListeners.delete(listener);
  }

  public setMaxHealth(nextMax: number, scaleCurrent = false): void {
    if (!Number.isFinite(nextMax) || nextMax <= 0) return;
    if (nextMax === this.maxHealth) return;
    const prevMax = this.maxHealth;
    this.maxHealth = nextMax;
    const prevHealth = this.currentHealth;

    if (!this.dead && scaleCurrent && nextMax > prevMax) {
      this.currentHealth = Math.min(
        this.maxHealth,
        this.currentHealth + (nextMax - prevMax)
      );
    } else {
      this.currentHealth = Math.min(this.maxHealth, this.currentHealth);
    }

    this.emitChange(this.currentHealth - prevHealth, 'max_change');
  }

  /**
   * Applies validated positive damage, clamped cleanly at 0. Emits death once when reaching 0.
   */
  public applyDamage(amount: number, source: DamageSource): number {
    if (this.dead || !Number.isFinite(amount) || amount <= 0) return 0;

    const prev = this.currentHealth;
    this.currentHealth = Math.max(0, this.currentHealth - amount);
    const applied = prev - this.currentHealth;

    if (this.currentHealth <= 0) {
      this.currentHealth = 0;
      this.dead = true;
    }

    if (applied > 0) {
      this.emitChange(-applied, source);
    }

    if (this.dead) {
      const evt: HealthDeathEvent = { source, timestamp: Date.now() };
      for (const l of this.deathListeners) l(evt);
    }

    return applied;
  }

  /**
   * Restores health up to `maxHealth`. Returns actual health restored.
   */
  public heal(amount: number): number {
    if (this.dead || !Number.isFinite(amount) || amount <= 0) return 0;

    const prev = this.currentHealth;
    this.currentHealth = Math.min(this.maxHealth, this.currentHealth + amount);
    const restored = this.currentHealth - prev;

    if (restored > 0) {
      this.emitChange(restored, 'recovery');
    }
    return restored;
  }

  /**
   * Recoverable respawn/revive preserving world state and resetting health cleanly.
   */
  public revive(healthRatio = 1): void {
    const clampedRatio = Math.max(0.1, Math.min(1, healthRatio));
    const prev = this.currentHealth;
    this.dead = false;
    this.currentHealth = Math.round(this.maxHealth * clampedRatio);
    this.emitChange(this.currentHealth - prev, 'recovery');
    for (const l of this.reviveListeners) l();
  }

  public restoreState(currentHealth: number, maxHealth: number): void {
    if (!Number.isFinite(maxHealth) || maxHealth <= 0) return;
    const prev = this.currentHealth;
    this.maxHealth = maxHealth;
    const safeCurrent = Number.isFinite(currentHealth)
      ? Math.max(0, Math.min(maxHealth, currentHealth))
      : maxHealth;
    this.currentHealth = safeCurrent;
    this.dead = this.currentHealth <= 0;
    this.emitChange(this.currentHealth - prev, 'recovery');
  }

  private emitChange(
    delta: number,
    source?: HealthChangeEvent['source']
  ): void {
    const evt: HealthChangeEvent = {
      currentHealth: this.currentHealth,
      maxHealth: this.maxHealth,
      delta,
      source,
      isDead: this.dead,
    };
    for (const l of this.changeListeners) l(evt);
  }
}
