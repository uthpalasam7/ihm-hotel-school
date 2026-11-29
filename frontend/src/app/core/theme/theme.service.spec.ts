import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  const root = document.documentElement;

  beforeEach(() => {
    localStorage.clear();
    root.classList.remove('ihm-theme-light', 'ihm-theme-dark');
    TestBed.resetTestingModule();
  });

  afterEach(() => {
    localStorage.clear();
    root.classList.remove('ihm-theme-light', 'ihm-theme-dark');
  });

  it('follows the device by default and sets no theme class', () => {
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('system');
    expect(root.classList.contains('ihm-theme-light')).toBe(false);
    expect(root.classList.contains('ihm-theme-dark')).toBe(false);
  });

  it('applies and remembers a Dark or Light choice, and Match device clears it', () => {
    const service = TestBed.inject(ThemeService);
    service.setPreference('dark');
    expect(root.classList.contains('ihm-theme-dark')).toBe(true);
    expect(localStorage.getItem('ihm.theme')).toBe('dark');

    service.setPreference('light');
    expect(root.classList.contains('ihm-theme-light')).toBe(true);
    expect(root.classList.contains('ihm-theme-dark')).toBe(false);

    service.setPreference('system');
    expect(root.classList.contains('ihm-theme-light')).toBe(false);
    expect(localStorage.getItem('ihm.theme')).toBeNull();
  });

  it('restores a saved choice on start', () => {
    localStorage.setItem('ihm.theme', 'dark');
    const service = TestBed.inject(ThemeService);
    expect(service.preference()).toBe('dark');
    expect(root.classList.contains('ihm-theme-dark')).toBe(true);
  });

  it('toggles to the opposite of the theme on screen', () => {
    const service = TestBed.inject(ThemeService);
    service.setPreference('light');
    service.toggle();
    expect(service.isDark()).toBe(true);
    expect(localStorage.getItem('ihm.theme')).toBe('dark');
    service.toggle();
    expect(service.isDark()).toBe(false);
    expect(root.classList.contains('ihm-theme-light')).toBe(true);
  });
});
