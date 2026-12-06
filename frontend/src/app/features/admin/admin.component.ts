import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TPipe } from '../../core/i18n/t.pipe';
import { I18nService } from '../../core/i18n/i18n.service';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { BrandLogoComponent } from '../../shared/components/brand-logo/brand-logo.component';
import { AdminService, Overview } from './admin.service';
import { AdminOverviewPage } from './pages/admin-overview.component';
import { AdminAnalyticsPage } from './pages/admin-analytics.component';
import { AdminAgenciesPage } from './pages/admin-agencies.component';
import { AdminPlansPage } from './pages/admin-plans.component';
import { AdminDiscountsPage } from './pages/admin-discounts.component';
import { AdminInboxPage } from './pages/admin-inbox.component';
import { AdminTrialsPage } from './pages/admin-trials.component';
import { AdminWhatsappPage } from './pages/admin-whatsapp.component';
import { AdminAssistantPage } from './pages/admin-assistant.component';
import { AdminAiPage } from './pages/admin-ai.component';
import { ADMIN_VIEWS, AdminView } from './admin-view';

interface NavItem {
  key: AdminView;
  labelKey: string;
  icon: string;
}

interface NavGroup {
  labelKey: string;
  items: NavItem[];
}

/**
 * The owner console: one shell (brand rail, page header, language and refresh) and one
 * page per job, so every function has its own place instead of one long scroll of tables.
 */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [
    CommonModule,
    TPipe,
    IconComponent,
    BrandLogoComponent,
    AdminOverviewPage,
    AdminAnalyticsPage,
    AdminAgenciesPage,
    AdminPlansPage,
    AdminDiscountsPage,
    AdminInboxPage,
    AdminTrialsPage,
    AdminWhatsappPage,
    AdminAssistantPage,
    AdminAiPage,
  ],
  template: `
    <div class="ac">
      <aside class="rail">
        <div class="brand">
          <app-brand-logo [size]="36"></app-brand-logo>
          <div class="brand-t">
            <b>قرارات</b>
            <span>{{ 'adm.brand_sub' | t }}</span>
          </div>
        </div>

        <nav class="nav" [attr.aria-label]="'adm.nav_aria' | t">
          @for (g of groups; track g.labelKey) {
            <div class="nav-g">
              <span class="nav-gt">{{ g.labelKey | t }}</span>
              @for (it of g.items; track it.key) {
                <button
                  type="button"
                  class="nav-i"
                  [class.on]="view() === it.key"
                  [attr.aria-current]="view() === it.key ? 'page' : null"
                  [title]="it.labelKey | t"
                  (click)="setView(it.key)"
                >
                  <app-icon [name]="it.icon" [size]="18"></app-icon>
                  <span class="nav-l">{{ it.labelKey | t }}</span>
                  @if (badge(it.key) > 0) {
                    <em class="nb" [attr.aria-label]="badge(it.key) + ' ' + ('adm.new_items' | t)">{{ badge(it.key) }}</em>
                  }
                </button>
              }
            </div>
          }
        </nav>

        <div class="rail-f">
          <span class="who ltr" [title]="email()">{{ email() }}</span>
          <button type="button" class="out" (click)="signOut()">
            <app-icon name="logout" [size]="16"></app-icon>
            <span>{{ 'adm.sign_out' | t }}</span>
          </button>
        </div>
      </aside>

      <main class="main">
        <header class="top">
          <div class="ttl">
            <h1>{{ titleKey() | t }}</h1>
            <p>{{ subKey() | t }}</p>
          </div>
          <div class="top-acts">
            <button type="button" class="btn sm" (click)="reload()" [title]="'adm.refresh_hint' | t">
              <app-icon name="refresh" [size]="15"></app-icon>
              <span>{{ 'adm.refresh' | t }}</span>
            </button>
            <button type="button" class="btn sm lang" (click)="i18n.toggle()" [title]="'adm.lang_hint' | t">
              {{ i18n.lang() === 'ar' ? 'English' : 'العربية' }}
            </button>
          </div>
        </header>

        <div class="body">
          @switch (view()) {
            @case ('overview') {
              <app-admin-overview [overview]="overview()" [loading]="loadingOverview()" [error]="error()" (go)="setView($event)" />
            }
            @case ('analytics') {
              <app-admin-analytics [overview]="overview()" />
            }
            @case ('agencies') {
              <app-admin-agencies (changed)="reload()" />
            }
            @case ('trials') {
              <app-admin-trials (changed)="reload()" />
            }
            @case ('plans') {
              <app-admin-plans (changed)="reload()" />
            }
            @case ('discounts') {
              <app-admin-discounts />
            }
            @case ('inbox') {
              <app-admin-inbox (changed)="reload()" />
            }
            @case ('whatsapp') {
              <app-admin-whatsapp />
            }
            @case ('ai') {
              <app-admin-ai />
            }
            @case ('assistant') {
              <app-admin-assistant />
            }
          }
        </div>
      </main>
    </div>
  `,
  styles: [`
    .ac { display: grid; grid-template-columns: 262px minmax(0, 1fr); min-height: 100vh; background: #f7f0e9; font-family: 'Readex Pro', system-ui, -apple-system, sans-serif; }

    .rail { position: sticky; top: 0; align-self: start; height: 100vh; display: flex; flex-direction: column; gap: 18px; padding: 20px 16px; background: linear-gradient(180deg, #4a0e27 0%, #3a0b1f 100%); color: #f6e9dc; overflow-y: auto; }
    .brand { display: flex; align-items: center; gap: 10px; padding: 2px 6px 6px; }
    .brand-t { display: grid; line-height: 1.25; }
    .brand-t b { font-size: 18px; font-weight: 700; color: #fff; letter-spacing: .01em; }
    .brand-t span { font-size: 11px; color: rgba(246, 233, 220, .72); }

    .nav { display: grid; gap: 16px; }
    .nav-g { display: grid; gap: 4px; }
    .nav-gt { font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: rgba(246, 233, 220, .5); padding: 0 8px 2px; }
    .nav-i { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 10px; border: 0; border-radius: 10px; background: transparent; color: rgba(246, 233, 220, .82); font: inherit; font-size: 13.5px; text-align: start; cursor: pointer; transition: background .15s ease, color .15s ease; }
    .nav-i:hover { background: rgba(246, 233, 220, .1); color: #fff; }
    .nav-i.on { background: #f6e9dc; color: #4a0e27; font-weight: 600; }
    .nav-i.on app-icon { color: #4a0e27; }
    .nav-l { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .nb { font-style: normal; min-width: 20px; padding: 1px 6px; border-radius: 999px; background: #e9b44c; color: #3a0b1f; font-size: 11px; font-weight: 700; text-align: center; }

    .rail-f { margin-top: auto; display: grid; gap: 8px; padding-top: 14px; border-top: 1px solid rgba(246, 233, 220, .16); }
    .who { font-size: 11.5px; color: rgba(246, 233, 220, .72); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .out { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; border: 1px solid rgba(246, 233, 220, .22); background: transparent; color: #f6e9dc; font: inherit; font-size: 13px; cursor: pointer; }
    .out:hover { background: rgba(246, 233, 220, .12); }

    .main { display: flex; flex-direction: column; min-width: 0; }
    .top { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 26px; background: rgba(247, 240, 233, .92); backdrop-filter: blur(6px); border-bottom: 1px solid #eddfd2; flex-wrap: wrap; }
    .ttl h1 { margin: 0; font-size: 21px; font-weight: 700; letter-spacing: -0.01em; color: #2a1620; }
    .ttl p { margin: 3px 0 0; font-size: 12.5px; color: #7a6670; }
    .top-acts { display: flex; gap: 8px; align-items: center; }
    .lang { min-width: 74px; justify-content: center; }

    .body { padding: 20px 26px 44px; }

    @media (max-width: 960px) {
      .ac { grid-template-columns: minmax(0, 1fr); }
      .rail { position: static; height: auto; flex-direction: row; align-items: center; gap: 12px; padding: 12px; overflow-x: auto; }
      .brand { padding: 0; }
      .brand-t span { display: none; }
      .nav { display: flex; gap: 8px; }
      .nav-g { display: flex; gap: 6px; }
      .nav-gt { display: none; }
      .nav-i { width: auto; white-space: nowrap; padding: 7px 10px; }
      .nav-l { flex: none; }
      .rail-f { margin: 0; padding: 0; border: 0; display: flex; }
      .who { display: none; }
      .out span { display: none; }
      .top { padding: 14px 16px; }
      .ttl h1 { font-size: 18px; }
      .body { padding: 16px 16px 36px; }
    }
  `]
})
export class AdminComponent implements OnInit {
  readonly i18n = inject(I18nService);
  private readonly api = inject(AdminService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly groups: NavGroup[] = [
    { labelKey: 'adm.group_main', items: [
      { key: 'overview', labelKey: 'adm.nav_overview', icon: 'dashboard' },
      { key: 'analytics', labelKey: 'adm.nav_analytics', icon: 'chart' },
    ] },
    { labelKey: 'adm.group_manage', items: [
      { key: 'agencies', labelKey: 'adm.nav_agencies', icon: 'users' },
      { key: 'trials', labelKey: 'adm.nav_trials', icon: 'target' },
      { key: 'plans', labelKey: 'adm.nav_plans', icon: 'settings' },
      { key: 'discounts', labelKey: 'adm.nav_discounts', icon: 'campaigns' },
    ] },
    { labelKey: 'adm.group_reach', items: [
      { key: 'inbox', labelKey: 'adm.nav_inbox', icon: 'chat' },
      { key: 'whatsapp', labelKey: 'adm.nav_whatsapp', icon: 'send' },
    ] },
    { labelKey: 'adm.group_ai', items: [
      { key: 'ai', labelKey: 'adm.nav_ai_center', icon: 'ai' },
      { key: 'assistant', labelKey: 'adm.nav_assistant', icon: 'sparkles' },
    ] },
  ];

  readonly view = signal<AdminView>(this.initialView());
  readonly overview = signal<Overview | null>(null);
  readonly loadingOverview = signal(false);
  readonly error = signal('');
  private readonly pendingCount = signal(0);
  private readonly rejectedTrials = signal(0);
  private readonly inboxNew = signal(0);

  readonly email = () => this.auth.currentUser()?.email ?? '';

  ngOnInit(): void {
    this.reload();
    // Deep links (a refresh on /admin#analytics, or a link from elsewhere) move the console too.
    if (typeof window !== 'undefined') {
      window.addEventListener('hashchange', () => this.view.set(this.initialView()));
    }
  }

  private initialView(): AdminView {
    const hash = typeof location === 'undefined' ? '' : location.hash.replace(/^#/, '');
    return (ADMIN_VIEWS as string[]).includes(hash) ? (hash as AdminView) : 'overview';
  }

  setView(next: AdminView): void {
    this.view.set(next);
    try { history.replaceState(null, '', `#${next}`); } catch { /* file:// or blocked history: the view still changes */ }
  }

  titleKey(): string {
    return `adm.${this.view()}_title`;
  }

  subKey(): string {
    return `adm.${this.view()}_sub`;
  }

  badge(key: AdminView): number {
    if (key === 'agencies') return this.pendingCount();
    if (key === 'trials') return this.rejectedTrials();
    if (key === 'inbox') return this.inboxNew();
    return 0;
  }

  /** Refresh the numbers the rail badges and the overview page show. */
  reload(): void {
    this.loadingOverview.set(true);
    this.api.overview().subscribe({
      next: (o) => {
        this.overview.set(o);
        this.pendingCount.set(o.by_subscription_status['pending'] ?? 0);
        this.loadingOverview.set(false);
      },
      error: () => {
        this.loadingOverview.set(false);
        this.error.set(this.i18n.t('adm.err_overview'));
      },
    });
    this.api.inbox().subscribe({
      next: (r) => this.inboxNew.set(r.new_count),
      error: () => undefined,
    });
    this.api.trialClaims().subscribe({
      next: (r) => this.rejectedTrials.set(r.counts.rejected),
      error: () => undefined,
    });
  }

  signOut(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
