import {
  createAdHocVoiceLine,
  VOICE_CATALOG,
  VoiceLineDefinition,
  VoiceSpeaker,
} from './VoiceCatalog';

export interface SubtitleHudState {
  id: string;
  speaker: VoiceSpeaker;
  speakerLabel: string;
  text: string;
  active: boolean;
}

export type VoiceBackendKind =
  | 'audio_asset'
  | 'speech_synthesis'
  | 'subtitle_timer';

export interface PlayDialogueOptions {
  /** Override speaker when passing ad-hoc text. */
  speaker?: VoiceSpeaker;
  /** Override duration estimate in seconds. */
  durationSeconds?: number;
  /** Optional callback fired when this specific line finishes or is skipped. */
  onComplete?: () => void;
}

interface VoiceManagerHooks {
  onRadioCue?: () => void;
  onOriCue?: () => void;
}

/**
 * Reusable voice dialogue system with distinct astronaut, ORI, and radio profiles.
 *
 * Asset strategy:
 * 1. If a catalog entry specifies a real `assetUrl` (e.g., `/audio/voice/awaken_ori_1.ogg`),
 *    plays it through `HTMLAudioElement` with volume mixing.
 * 2. Otherwise falls back to browser Web `SpeechSynthesis` API (clearly documented as a
 *    temporary synthetic speech fallback when no recorded voice files are bundled).
 * 3. Always drives a synchronized subtitle & completion timer so subtitles and story flow
 *    never stall even if `speechSynthesis` is silent or unavailable.
 */
export class VoiceManager {
  private readonly hooks: VoiceManagerHooks;

  private masterVolume = 0.85;
  private voiceVolume = 0.9;
  private muted = false;
  private subtitlesEnabled = true;

  private activeLine: VoiceLineDefinition | null = null;
  private activeAudio: HTMLAudioElement | null = null;
  private activeBackend: VoiceBackendKind = 'subtitle_timer';
  private paused = false;
  private playbackToken = 0;

  private remainingMs = 0;
  private startedAtMs = 0;
  private timerHandle: ReturnType<typeof setTimeout> | null = null;
  private activeOnComplete: (() => void) | null = null;

  private readonly subtitleListeners = new Set<
    (subtitle: SubtitleHudState | null) => void
  >();
  private readonly finishedListeners = new Set<(lineId: string) => void>();

  constructor(hooks: VoiceManagerHooks = {}) {
    this.hooks = hooks;
  }

  public getEffectiveVolume(): number {
    if (this.muted) return 0;
    return Math.max(0, Math.min(1, this.masterVolume * this.voiceVolume));
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.applyActiveAudioVolume();
  }

  public setVoiceVolume(volume: number): void {
    this.voiceVolume = Math.max(0, Math.min(1, volume));
    this.applyActiveAudioVolume();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyActiveAudioVolume();
    if (muted && this.hasSpeechSynthesis()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public setSubtitlesEnabled(enabled: boolean): void {
    this.subtitlesEnabled = enabled;
    this.emitSubtitle();
  }

  public isSubtitlesEnabled(): boolean {
    return this.subtitlesEnabled;
  }

  public isPlaying(): boolean {
    return this.activeLine !== null && !this.paused;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public getActiveLineId(): string | null {
    return this.activeLine?.id ?? null;
  }

  public getActiveBackend(): VoiceBackendKind {
    return this.activeBackend;
  }

  public getSubtitleState(): SubtitleHudState | null {
    if (!this.activeLine || !this.subtitlesEnabled) return null;
    return {
      id: this.activeLine.id,
      speaker: this.activeLine.speaker,
      speakerLabel: this.activeLine.speakerLabel,
      text: this.activeLine.text,
      active: !this.paused,
    };
  }

  public onSubtitleChange(
    listener: (subtitle: SubtitleHudState | null) => void
  ): () => void {
    this.subtitleListeners.add(listener);
    return () => {
      this.subtitleListeners.delete(listener);
    };
  }

  public onDialogueFinished(listener: (lineId: string) => void): () => void {
    this.finishedListeners.add(listener);
    return () => {
      this.finishedListeners.delete(listener);
    };
  }

  /**
   * Plays a voice line by catalog ID or VoiceLineDefinition.
   * Guarantees zero overlapping voice lines by stopping any previous line first.
   */
  public playDialogue(
    lineOrId: string | VoiceLineDefinition,
    options: PlayDialogueOptions = {}
  ): VoiceLineDefinition | null {
    let line: VoiceLineDefinition | null = null;
    if (typeof lineOrId === 'string') {
      line =
        VOICE_CATALOG[lineOrId] ??
        (options.speaker
          ? createAdHocVoiceLine(
              lineOrId,
              options.speaker,
              lineOrId,
              options.durationSeconds
            )
          : null);
    } else {
      line = lineOrId;
    }

    if (!line) return null;

    // Prevent overlapping dialogue
    this.stopDialogueInternal(false);

    const token = ++this.playbackToken;
    this.activeLine = line;
    this.paused = false;
    this.activeOnComplete = options.onComplete ?? null;
    this.remainingMs = Math.max(800, Math.round(line.durationSeconds * 1000));
    this.startedAtMs = Date.now();

    if (line.speaker === 'radio' || line.speaker === 'unknown') {
      this.hooks.onRadioCue?.();
    } else if (line.speaker === 'ori') {
      this.hooks.onOriCue?.();
    }

    this.emitSubtitle();

    // 1. Prefer real recorded asset if configured
    if (line.assetUrl && typeof Audio !== 'undefined') {
      this.playAudioAsset(line, token);
    } else {
      // 2. Fallback to browser SpeechSynthesis API + guaranteed subtitle completion timer
      this.playSpeechSynthesisFallback(line, token);
    }

    return line;
  }

  public playAdHoc(
    id: string,
    speaker: VoiceSpeaker,
    text: string,
    durationSeconds?: number,
    onComplete?: () => void
  ): VoiceLineDefinition | null {
    const line = createAdHocVoiceLine(id, speaker, text, durationSeconds);
    return this.playDialogue(line, { onComplete });
  }

  public stopDialogue(): void {
    this.stopDialogueInternal(false);
  }

  public pauseDialogue(): void {
    if (!this.activeLine || this.paused) return;
    this.paused = true;

    const elapsed = Date.now() - this.startedAtMs;
    this.remainingMs = Math.max(250, this.remainingMs - elapsed);
    this.clearTimer();

    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
      } catch {
        // Ignore
      }
    }
    if (this.hasSpeechSynthesis()) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // Ignore
      }
    }
    this.emitSubtitle();
  }

  public resumeDialogue(): void {
    if (!this.activeLine || !this.paused) return;
    this.paused = false;
    const token = this.playbackToken;
    this.startedAtMs = Date.now();

    if (this.activeAudio) {
      this.activeAudio.play().catch(() => {});
    }
    if (this.hasSpeechSynthesis()) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
    }
    this.scheduleCompletionTimer(this.remainingMs, token);
    this.emitSubtitle();
  }

  public dispose(): void {
    this.stopDialogueInternal(false);
    this.subtitleListeners.clear();
    this.finishedListeners.clear();
  }

  private playAudioAsset(line: VoiceLineDefinition, token: number): void {
    this.activeBackend = 'audio_asset';
    const audio = new Audio(line.assetUrl!);
    audio.volume = this.getEffectiveVolume();
    this.activeAudio = audio;

    audio.addEventListener('ended', () => {
      if (this.playbackToken !== token) return;
      this.finishActiveLine(token);
    });
    audio.addEventListener('error', () => {
      if (this.playbackToken !== token) return;
      this.activeAudio = null;
      this.playSpeechSynthesisFallback(line, token);
    });

    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (this.playbackToken !== token) return;
        this.activeAudio = null;
        this.playSpeechSynthesisFallback(line, token);
      });
    }

    // Safety ceiling timer so dialogue never hangs indefinitely
    this.scheduleCompletionTimer(this.remainingMs + 2500, token);
  }

  private playSpeechSynthesisFallback(
    line: VoiceLineDefinition,
    token: number
  ): void {
    const vol = this.getEffectiveVolume();
    if (
      vol > 0 &&
      this.hasSpeechSynthesis() &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      this.activeBackend = 'speech_synthesis';
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(line.text);
        utterance.volume = vol;
        utterance.rate = line.speechProfile.rate;
        utterance.pitch = line.speechProfile.pitch;

        const chosenVoice = this.pickBestVoice(line.speechProfile.voiceHints);
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }

        utterance.onend = () => {
          if (this.playbackToken !== token) return;
          this.finishActiveLine(token);
        };
        utterance.onerror = () => {
          // Keep subtitle timer running gracefully
        };
        window.speechSynthesis.speak(utterance);
      } catch {
        this.activeBackend = 'subtitle_timer';
      }
    } else {
      this.activeBackend = 'subtitle_timer';
    }

    // Synchronized completion timer guarantees subtitles & events finish cleanly
    // even in headless environments where SpeechSynthesis voices do not fire onend.
    this.scheduleCompletionTimer(this.remainingMs, token);
  }

  private pickBestVoice(
    hints: readonly string[]
  ): SpeechSynthesisVoice | null {
    if (!this.hasSpeechSynthesis()) return null;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return null;
      const englishVoices = voices.filter((v) =>
        v.lang.toLowerCase().startsWith('en')
      );
      const pool = englishVoices.length > 0 ? englishVoices : voices;
      for (const hint of hints) {
        const match = pool.find((v) => v.name.toLowerCase().includes(hint));
        if (match) return match;
      }
      return pool[0] ?? null;
    } catch {
      return null;
    }
  }

  private scheduleCompletionTimer(ms: number, token: number): void {
    this.clearTimer();
    this.timerHandle = setTimeout(() => {
      if (this.playbackToken !== token || this.paused) return;
      this.finishActiveLine(token);
    }, Math.max(100, ms));
  }

  private finishActiveLine(token: number): void {
    if (this.playbackToken !== token || !this.activeLine) return;
    const finishedId = this.activeLine.id;
    const onComplete = this.activeOnComplete;

    this.stopDialogueInternal(false);

    onComplete?.();
    for (const listener of this.finishedListeners) {
      listener(finishedId);
    }
  }

  private stopDialogueInternal(notifyFinished: boolean): void {
    const prevId = this.activeLine?.id ?? null;
    this.playbackToken++;
    this.clearTimer();

    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeAudio = null;
    }

    if (this.hasSpeechSynthesis()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }

    this.activeLine = null;
    this.paused = false;
    this.remainingMs = 0;
    this.activeOnComplete = null;
    this.emitSubtitle();

    if (notifyFinished && prevId) {
      for (const listener of this.finishedListeners) {
        listener(prevId);
      }
    }
  }

  private applyActiveAudioVolume(): void {
    if (this.activeAudio) {
      this.activeAudio.volume = this.getEffectiveVolume();
    }
  }

  private clearTimer(): void {
    if (this.timerHandle !== null) {
      clearTimeout(this.timerHandle);
      this.timerHandle = null;
    }
  }

  private emitSubtitle(): void {
    const state = this.getSubtitleState();
    for (const listener of this.subtitleListeners) {
      listener(state);
    }
  }

  private hasSpeechSynthesis(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.speechSynthesis !== 'undefined' &&
      typeof window.speechSynthesis.speak === 'function'
    );
  }
}
