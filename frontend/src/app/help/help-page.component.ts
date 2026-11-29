import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatExpansionModule } from '@angular/material/expansion';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { PageHeaderComponent } from '../shared/page-header.component';
import { HELP_GROUP_DESCRIPTIONS, HELP_GUIDES, HELP_QUICK_PATHS, HelpGuide, HelpQuickPath } from './help-content';
import { HelpTextPipe } from './help-text.pipe';

interface HelpGroup {
  name: string;
  description: string;
  guides: HelpGuide[];
}

@Component({
  selector: 'app-help-page',
  imports: [MatCardModule, MatExpansionModule, PageHeaderComponent, HelpTextPipe],
  templateUrl: './help-page.component.html',
  styleUrl: './help-page.component.scss',
})
export class HelpPageComponent {
  private readonly auth = inject(AuthService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);

  /** The guide named by ?topic=…, opened and scrolled to when the page loads. */
  readonly openTopic = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('topic'));

  /** Guides for the signed-in user's roles, grouped in the order they are written. */
  readonly groups = computed<HelpGroup[]>(() => {
    const groups: HelpGroup[] = [];
    for (const guide of HELP_GUIDES.filter((item) => this.auth.hasAnyRole(item.roles))) {
      const group = groups.find((item) => item.name === guide.group);
      if (group) group.guides.push(guide);
      else groups.push({ name: guide.group, description: HELP_GROUP_DESCRIPTIONS[guide.group] ?? '', guides: [guide] });
    }
    return groups;
  });

  /**
   * The route at the top: the first one for the user's roles whose guides they can open
   * (a new student for administrators, a class day for lecturers).
   */
  readonly quickPath = computed<HelpQuickPath | null>(() => {
    const available = new Set(this.groups().flatMap((group) => group.guides.map((guide) => guide.id)));
    return HELP_QUICK_PATHS.find((path) => this.auth.hasAnyRole(path.roles)
      && path.steps.every((step) => step.topics.every((topic) => available.has(topic.id)))) ?? null;
  });

  constructor() {
    const topic = this.openTopic();
    if (topic) this.revealTopic(topic, false);
  }

  /** A guide opened from the quick path, scrolled to once it has finished opening. */
  private pendingScroll: string | null = null;

  /** Opens a guide from the quick path and brings it into view. */
  showTopic(topic: string): void {
    if (this.panel(topic)?.classList.contains('mat-expanded')) {
      this.scrollTo(topic, true);
      return;
    }
    this.pendingScroll = topic;
    this.openTopic.set(topic);
  }

  /** Called when a panel finishes opening; scrolling earlier is lost while it grows. */
  guideOpened(topic: string): void {
    if (this.pendingScroll !== topic) return;
    this.pendingScroll = null;
    this.scrollTo(topic, true);
  }

  private revealTopic(topic: string, animate: boolean): void {
    afterNextRender(() => this.scrollTo(topic, animate), { injector: this.injector });
  }

  private scrollTo(topic: string, animate: boolean): void {
    const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.panel(topic)?.scrollIntoView?.({ block: 'start', behavior: animate && !reduceMotion ? 'smooth' : 'auto' });
  }

  private panel(topic: string): HTMLElement | undefined {
    return [...(this.host.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-topic]')]
      .find((item) => item.dataset['topic'] === topic);
  }
}
