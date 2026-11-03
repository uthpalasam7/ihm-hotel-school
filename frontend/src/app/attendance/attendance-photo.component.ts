import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-attendance-photo',
  templateUrl: './attendance-photo.component.html',
  styleUrl: './attendance-photo.component.scss',
})
export class AttendancePhotoComponent {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly url = input<string | null>(null);
  readonly name = input.required<string>();
  readonly source = signal<string | null>(null);
  private objectUrl: string | null = null;

  constructor() {
    effect(onCleanup => {
      const url = this.url();
      this.release();
      if (!url) return;
      const request = this.http.get(url, { responseType: 'blob' })
        .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: blob => {
          this.release();
          this.objectUrl = URL.createObjectURL(blob);
          this.source.set(this.objectUrl);
        } });
      onCleanup(() => { request.unsubscribe(); this.release(); });
    });
  }

  private release(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
    this.source.set(null);
  }
}
