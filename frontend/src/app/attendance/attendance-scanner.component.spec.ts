import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AttendanceScannerComponent } from './attendance-scanner.component';
import { AttendanceService } from './attendance.service';
import { ScanFeedbackService } from './scan-feedback.service';

const camera = vi.hoisted(() => ({ decode: vi.fn(), stop: vi.fn() }));
vi.mock('@zxing/browser', () => ({ BrowserQRCodeReader: class { decodeFromConstraints = camera.decode; } }));
const token = 'A'.repeat(43);
const saved = { result: 'SAVED', enrollmentId: 2, studentId: 3, studentName: 'Student One',
  registrationNumber: '2026/CK01/0001', photoUrl: null, overdueWarning: { currencyCode: 'LKR', totalAmount: 750 },
  attendance: { id: 4, status: 'PRESENT', checkInTime: '09:10:00', markedAt: '2026-10-08T03:40:00Z', captureSource: 'QR_USB_SCANNER' } };

describe('AttendanceScannerComponent', () => {
  let fixture: ComponentFixture<AttendanceScannerComponent>;
  let component: AttendanceScannerComponent;
  let api: { scan: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    camera.decode.mockReset(); camera.stop.mockReset();
    api = { scan: vi.fn(() => of(saved)) };
    await TestBed.configureTestingModule({ imports: [AttendanceScannerComponent],
      providers: [provideRouter([]), { provide: AttendanceService, useValue: api }] }).compileComponents();
    fixture = TestBed.createComponent(AttendanceScannerComponent);
    component = fixture.componentInstance; component.sessionId = 12;
    fixture.detectChanges();
  });
  afterEach(() => fixture.destroy());

  it('sends USB input once, clears the token, and shows only the server-confirmed result', async () => {
    await component.chooseMode('USB_SCANNER'); fixture.detectChanges();
    component.usbToken.setValue(token); component.submitUsb(); fixture.detectChanges();
    expect(api.scan).toHaveBeenCalledWith(12, token, 'USB_SCANNER');
    expect(component.usbToken.value).toBe('');
    expect(fixture.nativeElement.textContent).toContain('Present draft saved');
    expect(fixture.nativeElement.textContent).toContain('Student One');
    expect(fixture.nativeElement.textContent).toContain('Payment overdue · LKR 750.00');
    expect(fixture.nativeElement.textContent).not.toContain(token);
    component.usbToken.setValue(token); component.submitUsb();
    expect(api.scan).toHaveBeenCalledTimes(1);
    component.next(); expect(component.result()).toBeNull();
  });

  it('shows the saved status for a repeat instead of claiming a new save', async () => {
    api.scan.mockReturnValue(of({ ...saved, result: 'ALREADY_MARKED', attendance: { ...saved.attendance, status: 'LATE' } }));
    await component.chooseMode('USB_SCANNER');
    component.usbToken.setValue(token); component.submitUsb(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Already marked · LATE');
  });

  it('accepts a keyboard scanner Enter suffix and restores input focus after review', async () => {
    await component.chooseMode('USB_SCANNER'); fixture.detectChanges();
    component.usbToken.setValue(token);
    const input = fixture.nativeElement.querySelector('#usb-card') as HTMLInputElement;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(api.scan).toHaveBeenCalledWith(12, token, 'USB_SCANNER');
    component.next(); fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(document.activeElement).toBe(input);
  });

  it('retains an uncertain token only for safe retry and hides it from errors', async () => {
    api.scan.mockReturnValueOnce(throwError(() => ({ status: 0 }))).mockReturnValueOnce(of(saved));
    await component.chooseMode('USB_SCANNER');
    component.usbToken.setValue(token); component.submitUsb(); fixture.detectChanges();
    expect(component.canRetry()).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain(token);
    component.retry();
    expect(api.scan).toHaveBeenCalledTimes(2);
    expect(component.result()?.result).toBe('SAVED');
  });

  it('uses generic errors and clears details when access is lost', async () => {
    const accessLost = vi.fn(); component.accessLost.subscribe(accessLost);
    await component.chooseMode('USB_SCANNER');
    api.scan.mockReturnValueOnce(throwError(() => ({ status: 404 })));
    component.usbToken.setValue(token); component.submitUsb(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Card is not valid for this class');
    expect(fixture.nativeElement.textContent).not.toContain(token);
    api.scan.mockReturnValueOnce(throwError(() => ({ status: 403 })));
    component.usbToken.setValue(token); component.submitUsb();
    expect(accessLost).toHaveBeenCalledOnce(); expect(component.result()).toBeNull();
  });

  it('requests a roster reload after a scan conflict', async () => {
    const reload = vi.fn(); component.reload.subscribe(reload);
    await component.chooseMode('USB_SCANNER');
    api.scan.mockReturnValueOnce(throwError(() => ({ status: 409 })));
    component.usbToken.setValue(token); component.submitUsb();
    expect(reload).toHaveBeenCalledOnce();
    expect(component.result()).toBeNull();
  });

  it('starts a camera, pauses after decode, and stops camera tracks on destroy', async () => {
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } });
    let onDecode: (result: { getText: () => string }) => void = () => {};
    camera.decode.mockImplementation((_constraints, _video, callback) => {
      onDecode = callback; return Promise.resolve({ stop: camera.stop });
    });
    await component.startCamera();
    expect(component.cameraRunning()).toBe(true);
    onDecode({ getText: () => token }); fixture.detectChanges();
    expect(camera.stop).toHaveBeenCalled();
    expect(api.scan).toHaveBeenCalledWith(12, token, 'CAMERA');
    expect(component.result()?.result).toBe('SAVED');
    fixture.destroy();
  });

  it('explains denied camera permission and leaves USB/manual fallback available', async () => {
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn() } });
    camera.decode.mockRejectedValue(Object.assign(new Error('denied'), { name: 'NotAllowedError' }));
    await component.startCamera(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Camera permission was denied');
    expect(component.cameraRunning()).toBe(false);
  });

  it('plays a distinct cue for a save, a repeat and a problem', async () => {
    const feedback = TestBed.inject(ScanFeedbackService);
    const play = vi.spyOn(feedback, 'play').mockImplementation(() => undefined);
    await component.chooseMode('USB_SCANNER');

    component.usbToken.setValue(token); component.submitUsb();
    expect(play).toHaveBeenLastCalledWith('saved');

    component.next();
    api.scan.mockReturnValue(of({ ...saved, result: 'ALREADY_MARKED' }));
    component.usbToken.setValue(token); component.submitUsb();
    expect(play).toHaveBeenLastCalledWith('already-marked');

    component.next();
    api.scan.mockReturnValue(throwError(() => ({ status: 404 })));
    component.usbToken.setValue(token); component.submitUsb();
    expect(play).toHaveBeenLastCalledWith('problem');

    component.next();
    component.usbToken.setValue('not-a-card'); component.submitUsb();
    expect(play).toHaveBeenLastCalledWith('problem');
    expect(play).toHaveBeenCalledTimes(4);
  });

  it('lets staff turn the sound off for the scanner', () => {
    localStorage.removeItem('ihm.scanSound');
    const feedback = TestBed.inject(ScanFeedbackService);
    feedback.soundOn.set(true);
    vi.spyOn(feedback, 'play').mockImplementation(() => undefined);
    const button = fixture.nativeElement.querySelector('.sound-toggle') as HTMLButtonElement;
    expect(button.textContent?.trim()).toBe('Sound on');
    button.click(); fixture.detectChanges();
    expect(button.textContent?.trim()).toBe('Sound off');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem('ihm.scanSound')).toBe('off');
    localStorage.removeItem('ihm.scanSound');
  });
});
