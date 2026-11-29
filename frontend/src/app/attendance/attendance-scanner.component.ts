import { DecimalPipe, SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { finalize } from 'rxjs';
import type { IScannerControls } from '@zxing/browser';
import { AttendancePhotoComponent } from './attendance-photo.component';
import { AttendanceScanResult, ScanCaptureMethod } from './attendance.models';
import { AttendanceService } from './attendance.service';
import { ScanFeedbackService } from './scan-feedback.service';

@Component({
  selector: 'app-attendance-scanner',
  imports: [DecimalPipe, SlicePipe, ReactiveFormsModule, RouterLink, MatButtonModule, MatInputModule, AttendancePhotoComponent],
  templateUrl: './attendance-scanner.component.html',
  styleUrl: './attendance-scanner.component.scss',
})
export class AttendanceScannerComponent implements OnDestroy {
  @Input({ required: true }) sessionId!: number;
  @Output() close = new EventEmitter<void>();
  @Output() saved = new EventEmitter<void>();
  @Output() reload = new EventEmitter<void>();
  @Output() accessLost = new EventEmitter<void>();
  @ViewChild('preview') preview?: ElementRef<HTMLVideoElement>;
  @ViewChild('usbInput') usbInput?: ElementRef<HTMLInputElement>;

  private readonly api = inject(AttendanceService);
  readonly feedback = inject(ScanFeedbackService);
  private controls?: IScannerControls;
  private pendingToken: string | null = null;
  private destroyed = false;
  private cameraAttempt = 0;
  readonly usbToken = new FormControl('', { nonNullable: true });
  readonly mode = signal<ScanCaptureMethod>('CAMERA');
  readonly cameraRunning = signal(false);
  readonly working = signal(false);
  readonly result = signal<AttendanceScanResult | null>(null);
  readonly error = signal<string | null>(null);
  readonly canRetry = signal(false);

  async chooseMode(mode: ScanCaptureMethod): Promise<void> {
    if (this.working()) return;
    this.feedback.prepare();
    this.stopCamera();
    this.mode.set(mode); this.clearResult();
    if (mode === 'CAMERA') await this.startCamera();
    else setTimeout(() => this.usbInput?.nativeElement.focus());
  }

  async startCamera(): Promise<void> {
    if (this.destroyed || this.working() || this.cameraRunning() || this.result()) return;
    this.feedback.prepare();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.error.set('Camera scanning needs HTTPS or localhost and a supported browser. Use USB scanning or manual marking.');
      return;
    }
    this.error.set(null);
    const attempt = ++this.cameraAttempt;
    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      if (this.destroyed || this.mode() !== 'CAMERA' || attempt !== this.cameraAttempt) return;
      const video = this.preview?.nativeElement;
      if (!video) return;
      const reader = new BrowserQRCodeReader();
      const controls = await reader.decodeFromConstraints({ audio: false, video: { facingMode: 'environment' } }, video,
        decoded => {
          if (!decoded || this.working() || this.result() || this.pendingToken) return;
          this.stopCamera();
          this.send(decoded.getText(), 'CAMERA');
        });
      if (this.destroyed || this.mode() !== 'CAMERA' || attempt !== this.cameraAttempt || this.working() || this.result()) controls.stop();
      else { this.controls = controls; this.cameraRunning.set(true); }
    } catch (error) {
      if (attempt !== this.cameraAttempt || this.destroyed) return;
      this.stopCamera();
      const name = error instanceof Error ? error.name : '';
      this.error.set(name === 'NotAllowedError' || name === 'PermissionDeniedError'
        ? 'Camera permission was denied. Allow camera access in your browser, or use USB scanning or manual marking.'
        : 'Camera could not start. Try another camera, USB scanning, or manual marking.');
    }
  }

  stopCamera(): void {
    this.cameraAttempt++;
    this.controls?.stop(); this.controls = undefined;
    const video = this.preview?.nativeElement;
    if (video?.srcObject && 'getTracks' in video.srcObject) {
      video.srcObject.getTracks().forEach(track => track.stop());
      video.srcObject = null;
    }
    this.cameraRunning.set(false);
  }

  submitUsb(): void {
    if (this.working() || this.result() || this.canRetry()) return;
    this.feedback.prepare();
    const token = this.usbToken.value.trim();
    this.usbToken.setValue('');
    this.send(token, 'USB_SCANNER');
  }

  retry(): void {
    if (this.pendingToken && !this.working()) this.send(this.pendingToken, this.mode());
  }

  next(): void {
    this.clearResult();
    if (this.mode() === 'CAMERA') void this.startCamera();
    else setTimeout(() => this.usbInput?.nativeElement.focus());
  }

  dismiss(): void {
    this.stopCamera(); this.clearResult(); this.close.emit();
  }

  private clearResult(): void {
    this.pendingToken = null; this.usbToken.setValue('');
    this.result.set(null); this.error.set(null); this.canRetry.set(false);
  }

  private send(token: string, captureMethod: ScanCaptureMethod): void {
    if (this.working()) return;
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      this.pendingToken = null;
      this.error.set('Card could not be read for this class. Try scanning again or mark attendance manually.');
      this.feedback.play('problem');
      return;
    }
    this.pendingToken = token;
    this.working.set(true); this.error.set(null); this.canRetry.set(false);
    this.api.scan(this.sessionId, token, captureMethod).pipe(finalize(() => this.working.set(false))).subscribe({
      next: response => {
        if (this.destroyed) return;
        this.pendingToken = null; this.result.set(response); this.saved.emit();
        this.feedback.play(response.result === 'SAVED' ? 'saved' : 'already-marked');
      },
      error: (error: HttpErrorResponse) => {
        if (this.destroyed) return;
        if (error.status === 401 || error.status === 403) {
          this.stopCamera(); this.clearResult(); this.accessLost.emit(); return;
        }
        this.feedback.play('problem');
        if (error.status === 0 || error.status >= 500) {
          this.canRetry.set(true);
          this.error.set('Could not confirm whether attendance was saved. Retry this card; a saved mark will be shown without being changed.');
        } else {
          this.pendingToken = null;
          if (error.status === 409) this.reload.emit();
          this.error.set(error.status === 404
            ? 'Card is not valid for this class. Check the selected class or mark attendance manually.'
            : 'This class cannot accept a new scan. Review the roster or mark attendance manually.');
        }
      },
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true; this.stopCamera(); this.pendingToken = null; this.usbToken.setValue('');
  }
}
