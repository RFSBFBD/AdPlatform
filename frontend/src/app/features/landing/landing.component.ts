import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { SiteTrackerService, TrackTarget } from './site-tracker.service';
import { BrandLoaderService } from '../../shared/brand-loader/brand-loader.service';
import { ANNUAL_MONTHS, COPY, CURRENCY, DEMO_CONTACT_URL, EXTRA_WORKSPACE, Lang, PLANS, PLATFORM_NAMES, PLATFORM_STRIP, SHOW_PLANS } from './landing.content';
import { LP_ICONS } from './lp-icons';
import { WORDMARK, WORDMARK_VIEWBOX } from './lp-brand';

/** Public landing page for قرارات (Qarrarat). Arabic first, English on toggle. */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule],
  styleUrl: './landing.component.scss',
  template: `
    <div class="page" [attr.dir]="t().dir" [attr.lang]="lang()">
      <div class="progress" aria-hidden="true"><i></i></div>

      <header class="nav">
        <a class="brand" routerLink="/" aria-label="قرارات Qarrarat">
          <svg class="mk" viewBox="0 0 120 120" width="34" height="34" aria-hidden="true"><rect width="120" height="120" rx="24" fill="#E9B44C"/><rect x="34" y="34" width="18" height="64" fill="#4A0E27"/><rect x="68" y="58" width="18" height="40" fill="#4A0E27"/><circle cx="43" cy="21" r="8" fill="#FF7A6B"/></svg>
          @if (lang() === 'ar') {<svg class="wm" [attr.viewBox]="wmBox" height="30" aria-hidden="true">@for (p of wm; track $index) {<path [attr.d]="p.d" [attr.class]="'w-' + p.k"/>}</svg>} @else {<span class="wm wm-latin" aria-hidden="true">Qarrarat</span>}
        </a>
        <nav class="links"><a href="#features">{{ t().navFeatures }}</a>@if (showPlans) {<a href="#plans">{{ t().navPlans }}</a>}</nav>
        <span class="spacer"></span>
        <button type="button" class="lang" (click)="toggle()">{{ t().switchTo }}</button>
        <a routerLink="/login" class="btn ghost" (click)="track('signin_nav')">{{ t().signIn }}</a>
      </header>

      <main>
      <section class="hero">
        <div class="hero-bg" aria-hidden="true">
          <video class="film" muted loop playsinline autoplay preload="auto" [attr.poster]="t().filmPoster" [attr.data-src]="t().filmSrc" [attr.aria-label]="t().filmAlt" width="1280" height="720"></video>
          <div class="hero-shade"></div>
        </div>
        <div class="hero-text">
          <span class="eyebrow rv">{{ t().eyebrow }}</span>
          <h1 class="split" [attr.aria-label]="t().heroTitle">@for (w of words(); track $index) {<span class="w" aria-hidden="true"><i>{{ w }}</i></span>}</h1>
          <p class="tagline rv">{{ t().heroTag }}</p>
          <p class="sub rv">{{ t().heroSub }}</p>
          <div class="cta rv">
            @if (demoUrl) { <a [href]="demoUrl" class="btn primary" rel="noopener" target="_blank" (click)="track('demo_hero')">{{ t().demo }}</a> }
            <a routerLink="/login" class="btn" [class.primary]="!demoUrl" (click)="track('signin_hero')">{{ t().signIn }}</a>
          </div>
          <p class="note hero-note rv">{{ t().sampleNote }}</p>
        </div>
      </section>

      <section class="chips" aria-label="{{ t().platformsLabel }}">
        <div class="plogos">
          @for (p of stripItems; track p.n) {
            <span class="plogo" [class.soon]="p.s === 'soon'">
              <small class="pmark" [class.ok]="p.s === 'ready'" [class.part]="p.s === 'partial'">{{ p.s === 'soon' ? t().soonRowLabel : p.s === 'partial' ? note(p) : t().readyLabel }}</small>
              <span class="lg" [innerHTML]="plogo(p.n)" [attr.aria-label]="p.n" role="img"></span>
            </span>
          }
        </div>
      </section>

      <section class="story" id="services">
        <div class="story-head"><h2 class="rv">{{ t().servicesTitle }}</h2><p class="lead rv">{{ t().servicesLead }}</p></div>
        <div class="story-grid">
          <div class="vis" aria-hidden="true">
            @if (lang() === 'ar') {<svg class="big" [attr.viewBox]="wmBox">@for (p of wm; track $index) {<path [attr.d]="p.d" [attr.class]="'w-' + p.k"/>}</svg>} @else {<svg class="big wm-latin-svg" viewBox="0 0 600 130" aria-hidden="true"><text x="300" y="100" text-anchor="middle" textLength="540" lengthAdjust="spacingAndGlyphs">Qarrarat</text></svg>}
          </div>
          <div class="chap-list">
            @for (c of t().services; track $index; let i = $index) {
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

      <section class="block scenes-sec">
        <h2 class="rv">{{ t().scenesTitle }}</h2>
        <p class="lead rv">{{ t().scenesLead }}</p>
        <div class="scenes">
          @for (sc of t().scenes; track $index) {
            <figure class="scene rv"><img [src]="'/media/ill-' + sc.img + illSuffix() + '.svg'" [alt]="sc.t" loading="lazy" width="960" height="540"><figcaption><h3>{{ sc.t }}</h3><p>{{ sc.d }}</p></figcaption></figure>
          }
        </div>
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
              @if (p.key === 'enterprise') {
                <a class="btn plan-cta" [href]="demoUrl" target="_blank" rel="noopener">{{ t().contactPlan }}</a>
              } @else {
                <a class="btn plan-cta" [routerLink]="['/register']" [queryParams]="{ plan: p.key }">{{ t().choosePlan }}</a>
              }
            </article>
          }
        </div>
        <p class="usage rv"><b>{{ t().usageTitle }}</b> {{ t().usage }} · {{ extra | number }} {{ cur() }} / {{ t().extraWs }}</p>
      </section>
      }

      <section class="block suggest" id="suggest">
        <h2 class="rv">{{ t().suggestTitle }}</h2>
        <p class="lead rv">{{ t().suggestLead }}</p>
        @if (suggestDone()) {
          <p class="suggest-thanks rv">{{ t().suggestThanks }}</p>
        } @else {
          <form class="suggest-form rv" (ngSubmit)="sendSuggestion()">
            <input class="hp" type="text" name="website" [(ngModel)]="suggestHp" tabindex="-1" autocomplete="off" aria-hidden="true" />
            <input type="text" name="sname" [(ngModel)]="suggestName" [placeholder]="t().suggestName" maxlength="100" />
            <input type="email" name="semail" [(ngModel)]="suggestEmail" [placeholder]="t().suggestEmail" maxlength="190" />
            <textarea name="smessage" [(ngModel)]="suggestMessage" [placeholder]="t().suggestMessage" rows="4" maxlength="2000" required></textarea>
            @if (suggestError()) { <p class="suggest-err">{{ suggestError() }}</p> }
            <button type="submit" class="btn primary" [disabled]="suggestBusy()">{{ suggestBusy() ? t().suggestSending : t().suggestSend }}</button>
          </form>
        }
      </section>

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

  private readonly loader = inject(BrandLoaderService);
  readonly lang = signal<Lang>(readLang());
  readonly t = computed(() => COPY[this.lang()]);
  readonly cur = computed(() => CURRENCY[this.lang()]);
  readonly words = computed(() => this.t().heroTitle.split(' '));
  readonly illSuffix = computed(() => (this.lang() === 'ar' ? '-rtl' : ''));
  /** Poster first; the 410 KB film loads only after window load, when visible, and never on reduced motion, Save-Data or 2G/3G. */
  private lazyFilm(w: Window): void {
    const v = this.host.nativeElement.querySelector('video.film') as HTMLVideoElement | null;
    const c = (w.navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (!v || w.matchMedia('(prefers-reduced-motion: reduce)').matches || c?.saveData || /^(slow-2g|2g|3g)$/.test(c?.effectiveType ?? '') || typeof IntersectionObserver === 'undefined') return;
    v.muted = true; v.defaultMuted = true;
    // The hero film is the section background: start it right away and autoplay while visible.
    if (!v.src) { v.src = v.dataset['src'] ?? ''; }
    v.play().catch(() => undefined);
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { v.play().catch(() => undefined); } else { v.pause(); }
    }, { threshold: 0.25 });
    io.observe(v);
  }
  readonly platforms = PLATFORM_NAMES;
  readonly stripItems = PLATFORM_STRIP;
  /** Static, trusted brand-mark SVG strings; bypassed like icon(). */
  readonly plogo = (n: string): SafeHtml => {
    let svg: string;
    switch (n) {
      case 'Meta': svg = '<svg viewBox="0 0 40 24"><circle cx="11" cy="12" r="7" fill="none" stroke="#0866FF" stroke-width="3.2"/><circle cx="29" cy="12" r="7" fill="none" stroke="#0866FF" stroke-width="3.2"/></svg>'; break;
      case 'Google Ads': svg = '<svg viewBox="0 0 24 24"><path d="M5 19.5L11.5 8" stroke="#FBBC04" stroke-width="4" stroke-linecap="round"/><path d="M18 19.5L11.5 8" stroke="#4285F4" stroke-width="4" stroke-linecap="round"/><circle cx="12" cy="17.5" r="3.4" fill="#34A853"/></svg>'; break;
      case 'TikTok Ads': svg = '<svg viewBox="0 0 24 24"><path d="M15.5 4.5v9a3.8 3.8 0 1 1-2.9-3.7" fill="none" stroke="#FE2C55" stroke-width="2.4" stroke-linecap="round"/><path d="M13.6 3v9a3.8 3.8 0 1 1-2.9-3.7" fill="none" stroke="#25F4EE" stroke-width="2.4" stroke-linecap="round"/></svg>'; break;
      case 'Snapchat': svg = '<svg viewBox="0 0 24 24"><path d="M12 3c3.3 0 5.5 2.4 5.5 5.7v2c.9.2 1.6.7 1.6 1.3 0 .8-1.2 1.2-2.1 1.5.3 1 .9 1.9 2 2.3-1.6.7-2.8.7-3.5 1.3-.6.5-1.8 1.3-3.5 1.3s-2.9-.8-3.5-1.3c-.7-.6-1.9-.6-3.5-1.3 1.1-.4 1.7-1.3 2-2.3-.9-.3-2.1-.7-2.1-1.5 0-.6.7-1.1 1.6-1.3v-2C6.5 5.4 8.7 3 12 3z" fill="#FFFC00" stroke="#111" stroke-width="1"/></svg>'; break;
      case 'X Ads': svg = '<svg viewBox="0 0 24 24"><rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="#000"/><path d="M6.8 6.2l10.4 11.6M17.2 6.2L6.8 17.8" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/></svg>'; break;
      case 'Pinterest': svg = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#E60023"/><path d="M9.5 20.5l2-8.5M12 6.5c-2.9 0-4.7 2-4.7 4.1 0 1.2.5 2.2 1.5 2.6.2.1.4 0 .4-.2l.3-1c.1-.3 0-.5-.1-.7-.3-.3-.5-.9-.5-1.4 0-1.8 1.3-3.1 3.2-3.1 1.7 0 2.9 1 2.9 2.6 0 1.9-.9 3.6-2.3 3.6-.8 0-1.4-.6-1.2-1.4.2-.9.7-1.8.7-2.4 0-.6-.3-1-.9-1-.7 0-1.3.7-1.3 1.8 0 .6.2 1 .2 1.1l-.8 3.4c-.2 1-.1 2.4-.1 2.6" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'; break;
      case 'LinkedIn': svg = '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="4" fill="#0A66C2"/><circle cx="7.6" cy="7.7" r="1.5" fill="#fff"/><rect x="6.2" y="10.2" width="2.8" height="7.4" fill="#fff"/><path d="M11.4 17.6v-7.4h2.8v1.1c.4-.7 1.2-1.3 2.5-1.3 1.9 0 3.1 1.1 3.1 3.6v4h-2.8v-3.7c0-1-.3-1.8-1.3-1.8-1.1 0-1.5.8-1.5 1.8v3.7z" fill="#fff"/></svg>'; break;
      case 'Microsoft Ads': svg = '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8.5" height="8.5" fill="#F25022"/><rect x="12.5" y="3" width="8.5" height="8.5" fill="#7FBA00"/><rect x="3" y="12.5" width="8.5" height="8.5" fill="#00A4EF"/><rect x="12.5" y="12.5" width="8.5" height="8.5" fill="#FFB900"/></svg>'; break;
      case 'Amazon Ads': svg = '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="4" fill="#232F3E"/><path d="M5.5 13.5c2.4 2.6 10.6 2.6 13-1" fill="none" stroke="#FF9900" stroke-width="2.2" stroke-linecap="round"/><path d="M16.6 11.4l2.1 1.1-1.1 2.1" fill="none" stroke="#FF9900" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'; break;
      default: svg = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="#c9a227" stroke-width="3"/></svg>';
    }
    let v = this.plogoCache.get(n);
    if (!v) { v = this.san.bypassSecurityTrustHtml(svg); this.plogoCache.set(n, v); }
    return v;
  };
  note(p: (typeof PLATFORM_STRIP)[number]): string | undefined { return this.lang() === 'ar' ? p.ar : p.en; }
  readonly demoUrl = DEMO_CONTACT_URL;
  readonly showPlans = SHOW_PLANS;
  readonly extra = EXTRA_WORKSPACE;
  readonly wm = WORDMARK;
  readonly wmBox = WORDMARK_VIEWBOX;

  readonly yearly = signal(false);
  readonly planList = computed(() => PLANS.map((p) => {
    const amount = p.monthly === null ? null : (this.yearly() ? p.monthly * ANNUAL_MONTHS : p.monthly);
    const perWs = p.monthly !== null && p.workspaces ? p.monthly / p.workspaces : null;
    return { key: p.key, featured: p.featured, amount, perWs };
  }));

  private readonly cache = new Map<string, SafeHtml>();
  private readonly plogoCache = new Map<string, SafeHtml>();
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
    this.lazyFilm(w);
    if (w.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { gsap } = await import('gsap');
    const { ScrollTrigger } = await import('gsap/ScrollTrigger');
    gsap.registerPlugin(ScrollTrigger);
    const root = this.host.nativeElement;
    const q = (s: string) => Array.from(root.querySelectorAll<HTMLElement>(s));

    this.ctx = gsap.context(() => {
      // Hero: film plays as the full background; the copy reveals on load so the
      // headline is visible over the film right away, and the film scales gently
      // as you scroll past it.
      const heroTl = gsap.timeline();
      heroTl
        .from('.hero .eyebrow', { y: 24, opacity: 0, duration: .5, ease: 'power3.out' })
        .from('h1.split i', { yPercent: 110, opacity: 0, duration: .8, ease: 'power4.out', stagger: .09 }, '-=.15')
        .from('.hero .tagline', { y: 26, opacity: 0, duration: .5, ease: 'power3.out' }, '-=.3')
        .from('.hero .sub', { y: 26, opacity: 0, duration: .5, ease: 'power3.out' }, '-=.25')
        .from('.hero .cta', { y: 26, opacity: 0, duration: .5, ease: 'power3.out' }, '-=.2')
        .from('.hero .hero-note', { opacity: 0, duration: .4 }, '-=.15');
      gsap.to('.hero-bg .film', { scale: 1.08, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.4 } });
      gsap.to('.progress i', { scaleX: 1, ease: 'none', scrollTrigger: { scrub: .2, start: 0, end: 'max' } });

      q('.block .rv, .final .rv, .story-head .rv').forEach((el) => {
        gsap.from(el, { y: 34, opacity: 0, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
      });
      gsap.from('.eng-card .bars u', { scaleX: 0, transformOrigin: 'inline-start center', duration: 1.2, ease: 'power3.out', stagger: .1, scrollTrigger: { trigger: '.eng-card', start: 'top 80%', once: true } });

      q('.chap').forEach((el) => {
        gsap.from(el, { opacity: .25, y: 24, duration: .7, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
      });
      gsap.from('.vis .big', { scale: .92, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.story-grid', start: 'top 80%', once: true } });
    }, root);
  }

  ngOnDestroy(): void { this.ctx?.revert(); }

  /** Language switch = a fresh page: remember the choice, show the loader, reload from the top in the new language. */
  toggle(): void {
    const next: Lang = this.lang() === 'en' ? 'ar' : 'en';
    this.tracker.click('lang_toggle');
    try { localStorage.setItem('q-lang', next); sessionStorage.setItem('q-fresh', '1'); } catch { this.lang.set(next); return; }
    this.loader.show();
    setTimeout(() => { window.scrollTo(0, 0); window.location.reload(); }, 350);
  }

  track(target: TrackTarget): void { this.tracker.click(target); }

  private readonly http = inject(HttpClient);
  suggestName = '';
  suggestEmail = '';
  suggestMessage = '';
  suggestHp = '';
  readonly suggestBusy = signal(false);
  readonly suggestDone = signal(false);
  readonly suggestError = signal('');

  sendSuggestion(): void {
    if (this.suggestBusy()) return;
    const message = this.suggestMessage.trim();
    if (message.length < 10) { this.suggestError.set(this.t().suggestError); return; }
    this.suggestBusy.set(true);
    this.suggestError.set('');
    this.http.post('/api/v1/suggestions', {
      name: this.suggestName.trim() || null,
      email: this.suggestEmail.trim() || null,
      message,
      website: this.suggestHp,
    }).subscribe({
      next: () => { this.suggestBusy.set(false); this.suggestDone.set(true); },
      error: (err) => {
        this.suggestBusy.set(false);
        this.suggestError.set(err?.error?.message && err.status !== 422 ? err.error.message : this.t().suggestError);
      },
    });
  }

  answer(yes: boolean): void {
    this.tracker.setConsent(yes ? 'yes' : 'no');
    this.askConsent.set(false);
    if (yes) this.tracker.start();
  }
}

function readLang(): Lang {
  try { return localStorage.getItem('q-lang') === 'en' ? 'en' : 'ar'; } catch { return 'ar'; }
}
