import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ScanFeedbackService } from './scan-feedback.service';

class FakeParam { setValueAtTime = vi.fn(); exponentialRampToValueAtTime = vi.fn(); value = 0; }
class FakeNode { connect = vi.fn((next: unknown) => next); }
class FakeOscillator extends FakeNode { type = 'sine'; frequency = new FakeParam(); start = vi.fn(); stop = vi.fn(); }
class FakeGain extends FakeNode { gain = new FakeParam(); }
const oscillators: FakeOscillator[] = [];
class FakeAudioContext {
  state = 'running'; currentTime = 0; destination = {};
  createOscillator() { const node = new FakeOscillator(); oscillators.push(node); return node; }
  createGain() { return new FakeGain(); }
  resume = vi.fn();
}

describe('ScanFeedbackService', () => {
  const vibrate = vi.fn();

  beforeEach(() => {
    oscillators.length = 0; vibrate.mockReset(); localStorage.removeItem('ihm.scanSound');
    vi.stubGlobal('AudioContext', FakeAudioContext);
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    TestBed.resetTestingModule();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (navigator as Partial<Navigator>).vibrate;
    localStorage.removeItem('ihm.scanSound');
  });

  it('plays a rising two-note chirp and a short buzz for a save', () => {
    const service = TestBed.inject(ScanFeedbackService);
    service.prepare();
    service.play('saved');
    expect(oscillators.map((node) => node.frequency.value)).toEqual([880, 1320]);
    expect(vibrate).toHaveBeenCalledWith([60]);
  });

  it('uses a low tone and a long buzz for a problem', () => {
    const service = TestBed.inject(ScanFeedbackService);
    service.prepare();
    service.play('problem');
    expect(oscillators.map((node) => node.frequency.value)).toEqual([220]);
    expect(oscillators[0].type).toBe('square');
    expect(vibrate).toHaveBeenCalledWith([250]);
  });

  it('stays silent but still vibrates when sound is off', () => {
    localStorage.setItem('ihm.scanSound', 'off');
    const service = TestBed.inject(ScanFeedbackService);
    service.prepare();
    service.play('already-marked');
    expect(oscillators).toHaveLength(0);
    expect(vibrate).toHaveBeenCalledWith([40, 60, 40]);
  });

  it('does nothing harmful where audio and vibration are unavailable', () => {
    vi.stubGlobal('AudioContext', undefined);
    delete (navigator as Partial<Navigator>).vibrate;
    const service = TestBed.inject(ScanFeedbackService);
    expect(() => { service.prepare(); service.play('saved'); }).not.toThrow();
  });
});
