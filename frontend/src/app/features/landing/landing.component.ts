import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { SiteTrackerService, TrackTarget } from './site-tracker.service';
import { ANNUAL_MONTHS, COPY, CURRENCY, DEMO_CONTACT_URL, EXTRA_WORKSPACE, Lang, PLANS, PLATFORM_NAMES, SHOW_PLANS } from './landing.content';
import { LP_ICONS } from './lp-icons';
import { WORDMARK, WORDMARK_VIEWBOX } from './lp-brand';

/** Public landing page for قرارات (Qarrarat). Arabic first, English on toggle. */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink],
  styleUrl: './landing.component.scss',
  template: `
    <div class="page" [attr.dir]="t().dir" [attr.lang]="lang()">
      <div class="progress" aria-hidden="true"><i></i></div>

      <header class="nav">
        <a class="brand" routerLink="/" aria-label="قرارات Qarrarat">
          <svg class="mk" viewBox="0 0 120 120" width="34" height="34" aria-hidden="true"><rect width="120" height="120" rx="24" fill="#E9B44C"/><rect x="34" y="34" width="18" height="64" fill="#4A0E27"/><rect x="68" y="58" width="18" height="40" fill="#4A0E27"/><circle cx="43" cy="21" r="8" fill="#FF7A6B"/></svg>
          <svg class="wm" [attr.viewBox]="wmBox" height="30" aria-hidden="true">@for (p of wm; track $index) {<path [attr.d]="p.d" [attr.class]="'w-' + p.k"/>}</svg>
        </a>
        <nav class="links"><a href="#story">{{ t().navStory }}</a><a href="#features">{{ t().navFeatures }}</a>@if (showPlans) {<a href="#plans">{{ t().navPlans }}</a>}</nav>
        <span class="spacer"></span>
        <button type="button" class="lang" (click)="toggle()">{{ t().switchTo }}</button>
        <a routerLink="/login" class="btn ghost" (click)="track('signin_nav')">{{ t().signIn }}</a>
      </header>

      <main>
      <section class="hero">
        <div class="hero-text">
          <span class="eyebrow rv">{{ t().eyebrow }}</span>
          <h1 class="split" [attr.aria-label]="t().heroTitle">@for (w of words(); track $index) {<span class="w" aria-hidden="true"><i>{{ w }}</i></span>}</h1>
          <p class="tagline rv">{{ t().heroTag }}</p>
          <p class="sub rv">{{ t().heroSub }}</p>
          <div class="cta rv">
            @if (demoUrl) { <a [href]="demoUrl" class="btn primary" rel="noopener" target="_blank" (click)="track('demo_hero')">{{ t().demo }}</a> }
            <a routerLink="/login" class="btn" [class.primary]="!demoUrl" (click)="track('signin_hero')">{{ t().signIn }}</a>
            <a href="#story" class="btn ghost">{{ t().seeHow }}</a>
          </div>
        </div>
        <div class="hero-art rv" aria-hidden="true">
          <div class="chart">
            <div class="bar" style="--h:42%"><span>Snap</span></div>
            <div class="bar" style="--h:60%"><span>TikTok</span></div>
            <div class="bar" style="--h:78%"><span>Google</span></div>
            <div class="bar top" style="--h:100%"><i class="pt"></i><span>Meta</span></div>
          </div>
          <p class="note">{{ t().chartTitle }} · {{ t().sampleNote }}</p>
        </div>
      </section>

      <section class="chips" aria-label="{{ t().platformsLabel }}">
        <span class="plabel">{{ t().platformsLabel }}</span>
        @for (p of platforms; track p) { <span class="chip">{{ p }}</span> }
      </section>

      <section class="story" id="story">
        <div class="story-head"><h2 class="rv">{{ t().storyTitle }}</h2><p class="lead rv">{{ t().storyLead }}</p></div>
        <div class="story-grid">
          <div class="vis" [attr.data-ch]="chapter()" aria-hidden="true">
            <svg class="big" [attr.viewBox]="wmBox">@for (p of wm; track $index) {<path [attr.d]="p.d" [attr.class]="'w-' + p.k"/>}</svg>
            <div class="vis-cap">{{ chapter() }} / {{ t().chapters.length }}</div>
          </div>
          <div class="chap-list">
            @for (c of t().chapters; track $index; let i = $index) {
              <article class="chap" [attr.data-i]="i + 1"><span class="num">{{ c.k }}</span><h3>{{ c.t }}</h3><p>{{ c.d }}</p></article>
            }
          </div>
        </div>
      </section>

      <section class="block steps-sec">
        <h2 class="rv">{{ t().stepsTitle }}</h2>
        <ol class="steps">
          @for (s of t().steps; track $index; let i = $index) {
            <li class="rv"><span class="num">{{ i + 1 }}</span><h3>{{ s.t }}</h3><p>{{ s.d }}</p></li>
          }
        </ol>
      </section>

      <section class="block" id="features">
        <h2 class="rv">{{ t().featuresTitle }}</h2>
        <p class="lead rv">{{ t().featuresSub }}</p>
        <div class="bento">
          @for (f of t().features; track $index; let i = $index) {
            <article class="card rv" [class.wide]="i === 0 || i === 3 || i > 5">
              <span class="ic big" [innerHTML]="icon(f.icon)"></span><h3>{{ f.t }}</h3><p>{{ f.d }}</p>
            </article>
          }
        </div>
      </section>

      <section class="block engine">
        <div class="eng-text">
          <h2 class="rv">{{ t().engineTitle }}</h2>
          <p class="lead rv">{{ t().engineText }}</p>
          <ul class="ticks">
            @for (b of t().engineBullets; track $index) { <li class="rv"><span class="ic" [innerHTML]="icon('check')"></span>{{ b }}</li> }
          </ul>
        </div>
        <div class="eng-card rv" aria-hidden="true">
          <div class="badges"><span class="badge a">{{ t().badges.actual }}</span><span class="badge e">{{ t().badges.expected }}</span><span class="badge s">{{ t().badges.scenario }}</span></div>
          <div class="bars">
            <div><span>Meta</span><u style="--w:46%"></u></div><div><span>Google</span><u style="--w:30%"></u></div><div><span>TikTok</span><u style="--w:16%"></u></div><div><span>Snapchat</span><u style="--w:8%"></u></div>
          </div>
          <p class="note">{{ t().sampleNote }}</p>
        </div>
      </section>

      <section class="block">
        <h2 class="rv">{{ t().trustTitle }}</h2>
        <div class="grid4">
          @for (x of t().trust; track $index) {
            <article class="card rv"><span class="ic big" [innerHTML]="icon(x.icon)"></span><h3>{{ x.t }}</h3><p>{{ x.d }}</p></article>
          }
        </div>
      </section>

      @if (showPlans) {
      <section class="block plans" id="plans">
        <h2 class="rv">{{ t().plansTitle }}</h2>
        <p class="lead rv">{{ t().plansLead }}</p>
        <p class="draft rv">{{ t().draftNote }}</p>
        <div class="toggle rv" role="group">
          <button type="button" [class.on]="!yearly()" (click)="yearly.set(false)">{{ t().monthly }}</button>
          <button type="button" [class.on]="yearly()" (click)="yearly.set(true)">{{ t().yearly }}</button>
          <em>{{ t().yearlyHint }}</em>
        </div>
        <div class="plan-grid">
          @for (p of planList(); track p.key; let i = $index) {
            <article class="plan rv" [class.feat]="p.featured">
              <h3>{{ t().plans[i].name }}</h3>
              <p class="who">{{ t().plans[i].who }}</p>
              <div class="price">
                @if (p.amount !== null) {
                  <b>{{ p.amount | number }}</b><span class="cur">{{ cur() }}</span><small>{{ yearly() ? t().perYear : t().perMonth }}</small>
                } @else { <b class="cu">{{ t().custom }}</b> }
              </div>
              @if (p.perWs !== null) { <p class="pw">≈ {{ p.perWs | number:'1.0-0' }} {{ cur() }} {{ t().perWorkspace }}</p> }
              <ul>
                @for (g of t().plans[i].gives; track $index) { <li><span class="ic" [innerHTML]="icon('check')"></span>{{ g }}</li> }
                @for (g of t().plans[i].soon ?? []; track $index) { <li class="soon"><span class="ic" [innerHTML]="icon('clock')"></span>{{ g }} <em>{{ t().soonLabel }}</em></li> }
              </ul>
            </article>
          }
        </div>
        <p class="usage rv"><b>{{ t().usageTitle }}</b> {{ t().usage }} · {{ extra | number }} {{ cur() }} / {{ t().extraWs }}</p>
      </section>
      }

      <section class="final">
        <h2 class="rv">{{ t().finalTitle }}</h2>
        <p class="lead rv">{{ t().finalSub }}</p>
        <div class="cta rv">
          @if (demoUrl) { <a [href]="demoUrl" class="btn primary" rel="noopener" target="_blank" (click)="track('demo_final')">{{ t().demo }}</a> }
          <a routerLink="/login" class="btn" [class.primary]="!demoUrl" (click)="track('signin_final')">{{ t().signIn }}</a>
        </div>
      </section>
      </main>

      <footer class="foot"><span>{{ t().footer }}</span><a routerLink="/privacy">{{ t().privacyLink }}</a></footer>

      @if (askConsent()) {
        <div class="consent" role="dialog" aria-live="polite">
          <p>{{ t().consentText }} <a routerLink="/privacy" class="clink">{{ t().privacyLink }}</a></p>
          <div class="row">
            <button type="button" class="btn primary" (click)="answer(true)">{{ t().consentYes }}</button>
            <button type="button" class="btn" (click)="answer(false)">{{ t().consentNo }}</button>
          </div>
        </div>
      }
    </div>
  `,
})
export class LandingComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly tracker = inject(SiteTrackerService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly san = inject(DomSanitizer);
  readonly askConsent = signal(false);

  readonly lang = signal<Lang>('ar');
  readonly t = computed(() => COPY[this.lang()]);
  readonly cur = computed(() => CURRENCY[this.lang()]);
  readonly words = computed(() => this.t().heroTitle.split(' '));
  readonly platforms = PLATFORM_NAMES;
  readonly demoUrl = DEMO_CONTACT_URL;
  readonly showPlans = SHOW_PLANS;
  readonly extra = EXTRA_WORKSPACE;
  readonly wm = WORDMARK;
  readonly wmBox = WORDMARK_VIEWBOX;
  readonly chapter = signal(1);
  readonly yearly = signal(false);
  readonly planList = computed(() => PLANS.map((p) => {
    const amount = p.monthly === null ? null : (this.yearly() ? p.monthly * ANNUAL_MONTHS : p.monthly);
    const perWs = p.monthly !== null && p.workspaces ? p.monthly / p.workspaces : null;
    return { key: p.key, featured: p.featured, amount, perWs };
  }));

  private readonly cache = new Map<string, SafeHtml>();
  private ctx: { revert(): void } | null = null;

  /** Static, trusted SVG strings from lp-icons.ts. */
  icon(name: string): SafeHtml {
    let v = this.cache.get(name);
    if (!v) {
      v = this.san.bypassSecurityTrustHtml(
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LP_ICONS[name] ?? ''}</svg>`);
      this.cache.set(name, v);
    }
    return v;
  }

  ngOnInit(): void {
    this.tracker.setLang(this.lang());
    // Tracking is off unless the server enables it: then there is no banner and nothing is sent.
    this.tracker.isEnabled().then((on) => {
      this.askConsent.set(on && this.tracker.consent() === null);
      if (on) this.tracker.start();
    });
  }

  async ngAfterViewInit(): Promise<void> {
    const w = typeof window !== 'undefined' ? window : null;
    if (!w || typeof w.matchMedia !== 'function') return; // jsdom / SSR: static page
    if (w.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { gsap } = await import('gsap');
    const { ScrollTrigger } = await import('gsap/ScrollTrigger');
    gsap.registerPlugin(ScrollTrigger);
    const root = this.host.nativeElement;
    const q = (s: string) => Array.from(root.querySelectorAll<HTMLElement>(s));

    this.ctx = gsap.context(() => {
      gsap.from('h1.split i', { yPercent: 110, opacity: 0, duration: .9, ease: 'power4.out', stagger: .09, delay: .1 });
      gsap.from('.hero .rv', { y: 26, opacity: 0, duration: .9, ease: 'power3.out', stagger: .12, delay: .3 });
      gsap.from('.hero-art .bar', { scaleY: 0, transformOrigin: 'bottom', duration: 1.1, ease: 'power3.out', stagger: .14, delay: .6 });
      gsap.from('.hero-art .pt', { scale: 0, duration: .5, ease: 'back.out(3)', delay: 1.7 });
      gsap.to('.progress i', { scaleX: 1, ease: 'none', scrollTrigger: { scrub: .2, start: 0, end: 'max' } });

      q('.block .rv, .final .rv, .story-head .rv').forEach((el) => {
        gsap.from(el, { y: 34, opacity: 0, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
      });
      gsap.from('.eng-card .bars u', { scaleX: 0, transformOrigin: 'inline-start center', duration: 1.2, ease: 'power3.out', stagger: .1, scrollTrigger: { trigger: '.eng-card', start: 'top 80%', once: true } });

      // Story: the big wordmark highlights the part each chapter talks about.
      q('.chap').forEach((el) => {
        ScrollTrigger.create({ trigger: el, start: 'top 55%', end: 'bottom 55%', onToggle: (s) => { if (s.isActive) this.chapter.set(Number(el.dataset['i'])); } });
        gsap.from(el, { opacity: .25, x: 0, scrollTrigger: { trigger: el, start: 'top 85%', end: 'top 55%', scrub: true } });
      });
      gsap.from('.vis .big', { scale: .92, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.story-grid', start: 'top 80%', once: true } });
    }, root);
  }

  ngOnDestroy(): void { this.ctx?.revert(); }

  toggle(): void {
    this.lang.update((l) => (l === 'en' ? 'ar' : 'en'));
    this.tracker.setLang(this.lang());
    this.tracker.click('lang_toggle');
  }

  track(target: TrackTarget): void { this.tracker.click(target); }

  answer(yes: boolean): void {
    this.tracker.setConsent(yes ? 'yes' : 'no');
    this.askConsent.set(false);
    if (yes) this.tracker.start();
  }
}
