import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../core/auth/auth.service';
import { HELP_GUIDES } from './help-content';
import { HelpPageComponent } from './help-page.component';

async function setup(roles: string[], query: Record<string, string> = {}) {
  await TestBed.configureTestingModule({
    imports: [HelpPageComponent],
    providers: [
      { provide: AuthService, useValue: { hasAnyRole: (allowed: string[]) => roles.some((role) => allowed.includes(role)) } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(HelpPageComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe('HelpPageComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('gives a lecturer the attendance guides in workflow order, grouped by task', async () => {
    const fixture = await setup(['LECTURER']);
    const element = fixture.nativeElement as HTMLElement;
    const groups = [...element.querySelectorAll('.group-heading h2')].map((item) => item.textContent?.trim());
    expect(groups).toEqual(['Taking attendance', 'When something goes wrong', 'Checking attendance']);
    const titles = [...element.querySelectorAll('mat-panel-title')].map((item) => item.textContent?.trim());
    expect(titles.slice(0, 6)).toEqual([
      'Before your first class', 'Find your class', 'Mark attendance by scanning cards',
      'Mark attendance by hand', 'Submit attendance', 'Fix a mistake',
    ]);
    expect(element.textContent).toContain('Still stuck?');
  });

  it('opens the topic named in the link and scrolls it into view', async () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView });
    const fixture = await setup(['LECTURER'], { topic: 'attendance-problems' });
    TestBed.tick();
    const panel = (fixture.nativeElement as HTMLElement).querySelector('[data-topic="attendance-problems"]');
    expect(panel?.classList).toContain('mat-expanded');
    expect(panel?.textContent).toContain('Camera permission was denied');
    expect(scrollIntoView.mock.contexts[0]).toBe(panel);
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('mat-expansion-panel.mat-expanded').length).toBe(1);
    delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
  });

  it('keeps every guide reachable by a unique topic id and never mentions fee amounts', () => {
    const ids = HELP_GUIDES.map((guide) => guide.id);
    expect(new Set(ids).size).toBe(ids.length);
    const text = JSON.stringify(HELP_GUIDES);
    expect(text).not.toMatch(/LKR|\d+\.\d{2}/);
  });

  it('shows the class-day route and opens a guide from it', async () => {
    const fixture = await setup(['LECTURER']);
    const element = fixture.nativeElement as HTMLElement;
    const steps = [...element.querySelectorAll('.quick-path li strong')].map((item) => item.textContent?.trim());
    expect(steps).toEqual(['Find your class', 'Mark your students', 'Submit attendance']);
    const scan = [...element.querySelectorAll<HTMLButtonElement>('.quick-path button')].find((button) => button.textContent?.trim() === 'Scan cards');
    scan?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.openTopic()).toBe('scan-cards');
    expect(element.querySelector('[data-topic="scan-cards"]')?.classList).toContain('mat-expanded');
  });

  it('shows on-screen labels as chips inside the steps', async () => {
    const fixture = await setup(['LECTURER'], { topic: 'submit-attendance' });
    const panel = (fixture.nativeElement as HTMLElement).querySelector('[data-topic="submit-attendance"]');
    const chips = [...(panel?.querySelectorAll('.step-trail .ui-label') ?? [])].map((item) => item.textContent);
    expect(chips).toContain('Submit attendance');
    expect(chips).toContain('Mark absent and submit');
    expect(panel?.querySelector('.good-to-know h3')?.textContent).toBe('Good to know');
  });
});
