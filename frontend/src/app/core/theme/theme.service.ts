import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

/** "system" follows the device setting; "light" and "dark" override it on this device. */
export type ThemePreference = 'system' | 'light' | 'dark';

const THEME_KEY = 'ihm.theme';
const THEME_CLASSES: Record<Exclude<ThemePreference, 'system'>, string> = {
  light: 'ihm-theme-light',
  dark: 'ihm-theme-dark',
};

/**
 * Applies the Light/Dark/System choice by setting a class on <html>; the colour
 * tokens in styles.scss resolve through light-dark() from the resulting color-scheme.
 * index.html applies a saved choice before the app starts to avoid a flash.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly preferenceSignal = signal<ThemePreference>(this.stored());

  /** Whether the device itself is set to dark; updates when the device setting changes. */
  private readonly deviceDark = signal(false);

  readonly preference = this.preferenceSignal.asReadonly();
  /** The theme actually on screen. */
  readonly isDark = computed(() => {
    const preference = this.preferenceSignal();
    return preference === 'system' ? this.deviceDark() : preference === 'dark';
  });

  constructor() {
    this.apply(this.preferenceSignal());
    const media = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
    if (media) {
      this.deviceDark.set(media.matches);
      const update = (event: MediaQueryListEvent) => this.deviceDark.set(event.matches);
      media.addEventListener?.('change', update);
      inject(DestroyRef).onDestroy(() => media.removeEventListener?.('change', update));
    }
  }

  /** Header button: switch to the opposite of what is on screen and remember it on this device. */
  toggle(): void {
    this.setPreference(this.isDark() ? 'light' : 'dark');
  }

  setPreference(preference: ThemePreference): void {
    this.preferenceSignal.set(preference);
    this.apply(preference);
    try {
      if (preference === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, preference);
    } catch {
      // Storage can be unavailable (private mode); the choice then lasts for this visit only.
    }
  }

  private apply(preference: ThemePreference): void {
    const root = this.document.documentElement;
    root.classList.remove(...Object.values(THEME_CLASSES));
    if (preference !== 'system') root.classList.add(THEME_CLASSES[preference]);
  }

  private stored(): ThemePreference {
    try {
      const value = localStorage.getItem(THEME_KEY);
      return value === 'light' || value === 'dark' ? value : 'system';
    } catch {
      return 'system';
    }
  }
}
