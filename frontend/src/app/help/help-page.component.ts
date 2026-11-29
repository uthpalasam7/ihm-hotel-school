import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatExpansionModule } from '@angular/material/expansion';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../core/auth/auth.service';
import { PageHeaderComponent } from '../shared/page-header.component';
import { HELP_GUIDES, HelpGuide } from './help-content';

interface HelpGroup {
  name: string;
  guides: HelpGuide[];
}

@Component({
  selector: 'app-help-page',
  imports: [MatCardModule, MatExpansionModule, PageHeaderComponent],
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
      else groups.push({ name: guide.group, guides: [guide] });
    }
    return groups;
  });

  constructor() {
    const topic = this.openTopic();
    if (topic) {
      afterNextRender(() => {
        const panel = [...(this.host.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-topic]')]
          .find((item) => item.dataset['topic'] === topic);
        panel?.scrollIntoView?.({ block: 'start' });
      }, { injector: this.injector });
    }
  }
}
