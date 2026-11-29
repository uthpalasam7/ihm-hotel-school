import { Injectable, signal } from '@angular/core';

/** What happened to a scanned card, as the lecturer should hear and feel it. */
export type ScanFeedback = 'saved' | 'already-marked' | 'problem';

const SOUND_KEY = 'ihm.scanSound';

interface Tone {
  frequency: number;
  /** Seconds from the start of the cue. */
  start: number;
  duration: number;
}

// Short, distinct cues so a lecturer can tell results apart without looking.
const TONES: Record<ScanFeedback, { tones: Tone[]; wave: OscillatorType; vibrate: number[] }> = {
  // Rising two-note chirp: saved.
  saved: { wave: 'sine', vibrate: [60], tones: [{ frequency: 880, start: 0, duration: 0.09 }, { frequency: 1320, start: 0.1, duration: 0.12 }] },
  // One soft mid note: already marked, nothing changed.
  'already-marked': { wave: 'sine', vibrate: [40, 60, 40], tones: [{ frequency: 660, start: 0, duration: 0.16 }] },
  // Low buzz: look at the screen.
  problem: { wave: 'square', vibrate: [250], tones: [{ frequency: 220, start: 0, duration: 0.28 }] },
};

/**
 * Beep and vibration after a card scan (pilot extras, decision 31).
 * Uses generated tones, so there are no sound files. Phones only allow audio after
 * a tap, so call prepare() from a button press before scanning starts.
 * Vibration works on Android; iPhones ignore it.
 */
@Injectable({ providedIn: 'root' })
export class ScanFeedbackService {
  private context: AudioContext | null = null;
  readonly soundOn = signal(this.storedSoundOn());

  /** Unlocks audio; call from a user tap (Start camera, Scan card, Scan next). */
  prepare(): void {
    if (!this.soundOn()) return;
    const Context = typeof window === 'undefined' ? undefined
      : window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    try {
      this.context ??= new Context();
      if (this.context.state === 'suspended') void this.context.resume();
    } catch {
      this.context = null;
    }
  }

  play(feedback: ScanFeedback): void {
    const cue = TONES[feedback];
    try {
      navigator.vibrate?.(cue.vibrate);
    } catch {
      // Vibration is optional.
    }
    if (!this.soundOn() || !this.context) return;
    const now = this.context.currentTime;
    for (const tone of cue.tones) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = cue.wave;
      oscillator.frequency.value = tone.frequency;
      // Quick fade in and out so the beep does not click.
      gain.gain.setValueAtTime(0.0001, now + tone.start);
      gain.gain.exponentialRampToValueAtTime(cue.wave === 'square' ? 0.08 : 0.25, now + tone.start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.start + tone.duration);
      oscillator.connect(gain).connect(this.context.destination);
      oscillator.start(now + tone.start);
      oscillator.stop(now + tone.start + tone.duration + 0.02);
    }
  }

  toggleSound(): void {
    const on = !this.soundOn();
    this.soundOn.set(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
    } catch {
      // The choice then lasts for this visit only.
    }
    if (on) {
      this.prepare();
      this.play('saved');
    }
  }

  private storedSoundOn(): boolean {
    try {
      return localStorage.getItem(SOUND_KEY) !== 'off';
    } catch {
      return true;
    }
  }
}
