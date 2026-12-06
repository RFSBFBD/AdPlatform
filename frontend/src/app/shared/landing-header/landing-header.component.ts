import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WORDMARK, WORDMARK_VIEWBOX } from '../../features/landing/lp-brand';

export interface HeaderCopy {
  switchTo: string;
  signIn: string;
  createAccount: string;
  navFeatures: string;
  navPlans: string;
}

const HEADER_COPY: Record<'ar' | 'en', HeaderCopy> = {
  ar: { switchTo: 'English', signIn: 'تسجيل الدخول', createAccount: 'إنشاء حساب', navFeatures: 'المزايا', navPlans: 'الخطط' },
  en: { switchTo: 'العربية', signIn: 'Sign in', createAccount: 'Create account', navFeatures: 'Features', navPlans: 'Plans' },
};

/**
 * The landing header, shared by the landing page and the auth screens so a visitor can always get
 * back to the landing page. One component, one set of styles.
 */
@Component({
  selector: 'app-landing-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <header class="nav">
      <a class="brand" routerLink="/" [attr.aria-label]="'قرارات Qarrarat'">
        <svg class="mk" viewBox="0 0 120 120" width="34" height="34" aria-hidden="true"><rect width="120" height="120" rx="24" fill="#E9B44C"/><rect x="34" y="34" width="18" height="64" fill="#4A0E27"/><rect x="68" y="58" width="18" height="40" fill="#4A0E27"/><circle cx="43" cy="21" r="8" fill="#FF7A6B"/></svg>
        @if (lang() === 'ar') {
          <svg class="wm" [attr.viewBox]="wmBox" height="30" aria-hidden="true">@for (p of wm; track $index) {<path [attr.d]="p.d" [attr.class]="'w-' + p.k"/>}</svg>
        } @else {
          <span class="wm wm-latin" aria-hidden="true">Qarrarat</span>
        }
      </a>
      <nav class="links">
        <a routerLink="/" fragment="features">{{ c().navFeatures }}</a>
        @if (showPlans()) { <a routerLink="/" fragment="plans">{{ c().navPlans }}</a> }
      </nav>
      <span class="spacer"></span>
      <button type="button" class="lang" (click)="toggleLang.emit()">{{ c().switchTo }}</button>
      <a routerLink="/login" class="btn ghost" (click)="signInClick.emit()">{{ c().signIn }}</a>
      <a routerLink="/register" class="btn primary">{{ c().createAccount }}</a>
    </header>
  `,
  styles: [`
    :host { display: block; position: relative; z-index: 40; }
    .nav { position: sticky; top: 0; z-index: 40; display: flex; align-items: center; gap: 18px; padding: 12px 5vw; background: #4a0e27; color: #f6e9dc; border-bottom: 1px solid rgba(246,233,220,.14); font-family: Almarai, 'Segoe UI', Tahoma, system-ui, sans-serif; }
    .brand { display: flex; align-items: center; gap: 12px; text-decoration: none; }
    .wm { width: auto; height: 30px; }
    .w-body { fill: #f6e9dc; }
    .w-alef { fill: #e9b44c; }
    .w-dot { fill: #ff7a6b; }
    .wm-latin { font-family: Syne, system-ui, sans-serif; font-weight: 800; font-size: 26px; letter-spacing: .01em; color: #f6e9dc; line-height: 1; display: inline-block; }
    .links { display: flex; gap: 22px; margin-inline-start: 18px; font-weight: 700; font-size: 15px; }
    .links a { color: inherit; text-decoration: none; }
    .links a:hover { color: #e9b44c; }
    .spacer { flex: 1; }
    .lang { background: none; border: 0; color: #d9c0b3; cursor: pointer; font: inherit; padding: 8px; }
    .lang:hover { color: #f6e9dc; }
    .btn { white-space: nowrap; display: inline-flex; align-items: center; gap: 8px; padding: 12px 24px; border-radius: 99px; border: 2px solid rgba(246,233,220,.4); background: transparent; color: #f6e9dc; font-weight: 800; cursor: pointer; font-size: 16px; text-decoration: none; transition: transform .15s, background .2s, border-color .2s; }
    .btn:hover { border-color: #f6e9dc; transform: translateY(-2px); }
    .btn.ghost { border-color: transparent; }
    .btn.primary { background: #e9b44c; color: #4a0e27; border-color: #e9b44c; }
    @media (max-width: 1000px) { .links { display: none; } }
    @media (max-width: 600px) {
      .nav { gap: 4px; padding-inline: 3vw; }
      .btn, .btn.ghost, .btn.primary { padding: 7px 10px; font-size: 12px; }
      .lang { padding: 6px 2px; font-size: 12px; }
      .mk { display: none; }
      .wm { height: 22px; }
    }
  `],
})
export class LandingHeaderComponent {
  readonly lang = input<'ar' | 'en'>('ar');
  readonly copy = input<HeaderCopy | null>(null);
  readonly showPlans = input<boolean>(true);
  readonly toggleLang = output<void>();
  readonly signInClick = output<void>();

  readonly c = computed<HeaderCopy>(() => this.copy() ?? HEADER_COPY[this.lang()]);

  readonly wm = WORDMARK;
  readonly wmBox = WORDMARK_VIEWBOX;
}
