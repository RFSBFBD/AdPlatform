import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { SiteTrackerService, TrackTarget } from './site-tracker.service';
import { COPY, DEMO_CONTACT_URL, Lang, PLATFORM_NAMES } from './landing.content';
import { LP_ICONS } from './lp-icons';

/** Public marketing page for agencies. No prices until the business model is chosen. */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink],
  styleUrl: './landing.component.scss',
  template: `
    <div class="page" [attr.dir]="t().dir" [attr.lang]="lang()">
      <div class="progress" aria-hidden="true"><i></i></div>
      <div class="blob b1" aria-hidden="true"></div>
      <div class="blob b2" aria-hidden="true"></div>

      <header class="nav">
        <a class="brand" routerLink="/welcome" aria-label="AdPlatform">
          <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
            <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6ea8ff"/><stop offset=".6" stop-color="#9b6bff"/><stop offset="1" stop-color="#ff7ad9"/></linearGradient></defs>
            <rect width="32" height="32" rx="9" fill="url(#bg)"/>
            <path d="M8 22 14 10l4 8 2-4 4 8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span>AdPlatform</span>
        </a>
        <span class="spacer"></span>
        <button type="button" class="lang" (click)="toggle()">{{ t().switchTo }}</button>
        <a routerLink="/login" class="btn ghost" (click)="track('signin_nav')">{{ t().signIn }}</a>
      </header>

      <main>
      <section class="hero">
        <div class="hero-text">
          <span class="eyebrow rv">{{ t().eyebrow }}</span>
          <h1 class="split" [attr.aria-label]="t().heroTitle">@for (w of words(); track $index) {<span class="w" aria-hidden="true"><i>{{ w }}</i></span>}</h1>
          <p class="sub rv">{{ t().heroSub }}</p>
          <div class="cta rv">
            @if (demoUrl) { <a [href]="demoUrl" class="btn primary magnetic" rel="noopener" (click)="track('demo_hero')">{{ t().demo }}</a> }
            <a routerLink="/login" class="btn magnetic" [class.primary]="!demoUrl" (click)="track('signin_hero')">{{ t().signIn }} <span class="ic" [innerHTML]="icon('arrow')"></span></a>
            <a href="#how" class="btn ghost">{{ t().seeHow }}</a>
          </div>
        </div>

        <div class="hero-art rv" aria-hidden="true">
          <svg class="orbit" viewBox="0 0 520 520">
            <defs>
              <radialGradient id="hub" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#9b6bff" stop-opacity=".9"/><stop offset="1" stop-color="#9b6bff" stop-opacity="0"/></radialGradient>
              <linearGradient id="ln" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6ea8ff"/><stop offset="1" stop-color="#ff7ad9"/></linearGradient>
            </defs>
            <circle cx="260" cy="260" r="120" fill="url(#hub)"/>
            <circle class="ring" cx="260" cy="260" r="150" fill="none" stroke="#6ea8ff" stroke-opacity=".25" stroke-dasharray="3 7"/>
            <circle class="ring r2" cx="260" cy="260" r="215" fill="none" stroke="#9b6bff" stroke-opacity=".2" stroke-dasharray="2 9"/>
            @for (n of nodes; track $index) {
              <line class="wire" [attr.x1]="260" [attr.y1]="260" [attr.x2]="n.x" [attr.y2]="n.y" stroke="url(#ln)" stroke-width="1.4" [style.animation-delay.s]="$index * .4"/>
              <g class="node" [attr.transform]="'translate(' + n.x + ' ' + n.y + ')'">
                <circle r="30" fill="#0e1530" stroke="url(#ln)" stroke-width="1.5"/>
                <text text-anchor="middle" dy="5" font-size="15" font-weight="700" fill="#eaf0ff">{{ n.s }}</text>
              </g>
            }
            <g transform="translate(260 260)">
              <circle r="46" fill="#101a3d" stroke="url(#ln)" stroke-width="2"/>
              <path d="M-20 14-8-10l9 16 5-8 8 12" fill="none" stroke="url(#ln)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
            </g>
          </svg>

          <div class="mock glass">
            <div class="mock-top"><i></i><i></i><i></i><span>{{ t().mock.connected }}: 5</span></div>
            <div class="kpis">
              <div class="kpi"><small>{{ t().mock.spend }}</small><b>24,180</b></div>
              <div class="kpi"><small>{{ t().mock.clicks }}</small><b>61,402</b></div>
              <div class="kpi na"><small>{{ t().mock.conversions }}</small><b>{{ t().mock.notAvailable }}</b></div>
            </div>
            <svg class="chart" viewBox="0 0 300 90" preserveAspectRatio="none">
              <defs><linearGradient id="ar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ea8ff" stop-opacity=".45"/><stop offset="1" stop-color="#6ea8ff" stop-opacity="0"/></linearGradient></defs>
              <path class="area" d="M0 70 C30 60 50 66 80 46 S130 40 160 50 S220 20 250 28 S285 14 300 10 V90 H0Z" fill="url(#ar)"/>
              <path class="draw" d="M0 70 C30 60 50 66 80 46 S130 40 160 50 S220 20 250 28 S285 14 300 10" fill="none" stroke="url(#ln)" stroke-width="2.5" stroke-linecap="round"/>
              <path class="draw d2" d="M0 80 C40 76 70 72 110 68 S190 58 230 54 S280 44 300 40" fill="none" stroke="#9b6bff" stroke-opacity=".6" stroke-width="1.8" stroke-linecap="round"/>
            </svg>
            <div class="mock-foot"><span class="pill">{{ t().mock.chartTitle }}</span></div>
          </div>
          <div class="mini glass m1"><span class="ic" [innerHTML]="icon('link')"></span><div><b>{{ t().mock.reportLink }}</b><small>{{ t().mock.reportSub }}</small></div></div>
          <div class="mini glass m2"><span class="ic" [innerHTML]="icon('engine')"></span><div><b>{{ t().mock.suggested }}</b><small>EXPECTED</small></div></div>
          <p class="note">{{ t().sampleNote }}</p>
        </div>
      </section>

      <section class="marquee" aria-label="{{ t().platformsLabel }}">
        <span class="plabel">{{ t().platformsLabel }}</span>
        <div class="track">
          @for (k of [0, 1]; track k) {
            <div class="lane" [attr.aria-hidden]="k === 1 ? 'true' : null">
              @for (p of platforms; track p) { <span class="chip">{{ p }}</span> }
            </div>
          }
        </div>
      </section>

      <section class="block">
        <h2 class="rv">{{ t().problemTitle }}</h2>
        <div class="grid3">
          @for (x of t().problems; track $index) {
            <article class="card glow rv"><span class="ic big" [innerHTML]="icon(x.icon)"></span><h3>{{ x.t }}</h3><p>{{ x.d }}</p></article>
          }
        </div>
      </section>

      <section class="pin" id="how">
        <div class="pin-inner">
          <h2 class="rv">{{ t().stepsTitle }}</h2>
          <div class="stage">
            <ol class="rail">
              @for (s of t().steps; track $index; let i = $index) {
                <li class="step" [class.on]="i === 0"><span class="num">{{ i + 1 }}</span><div><h3>{{ s.t }}</h3><p>{{ s.d }}</p></div></li>
              }
            </ol>
            <div class="panels glass" aria-hidden="true">
              <div class="panel p1">
                <div class="plist">
                  @for (p of platforms; track p) { <div class="prow"><i></i><span>{{ p }}</span><em>{{ t().mock.connected }}</em></div> }
                </div>
              </div>
              <div class="panel p2">
                <div class="kpis"><div class="kpi"><small>{{ t().mock.spend }}</small><b>24,180</b></div><div class="kpi"><small>{{ t().mock.clicks }}</small><b>61,402</b></div><div class="kpi na"><small>{{ t().mock.conversions }}</small><b>{{ t().mock.notAvailable }}</b></div></div>
                <svg class="chart" viewBox="0 0 300 90" preserveAspectRatio="none"><path d="M0 60 C40 50 60 70 100 40 S170 50 200 30 S270 36 300 16" fill="none" stroke="url(#ln)" stroke-width="2.5"/><path d="M0 78 C50 70 120 74 180 60 S260 52 300 48" fill="none" stroke="#9b6bff" stroke-opacity=".6" stroke-width="1.8"/></svg>
              </div>
              <div class="panel p3">
                <div class="bars">
                  <div><span>Meta</span><u style="--w:46%"></u></div><div><span>Google</span><u style="--w:30%"></u></div><div><span>TikTok</span><u style="--w:16%"></u></div><div><span>Snapchat</span><u style="--w:8%"></u></div>
                </div>
                <span class="pill">{{ t().mock.suggested }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="block">
        <h2 class="rv">{{ t().featuresTitle }}</h2>
        <p class="lead rv">{{ t().featuresSub }}</p>
        <div class="bento">
          @for (f of t().features; track $index; let i = $index) {
            <article class="card glow rv" [class.wide]="i === 0 || i === 3 || i > 5">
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
        <div class="eng-card glass rv" aria-hidden="true">
          <div class="badges">
            <span class="badge a">{{ t().badges.actual }}</span>
            <span class="badge e">{{ t().badges.expected }}</span>
            <span class="badge s">{{ t().badges.scenario }}</span>
          </div>
          <div class="bars big">
            <div><span>Meta</span><u style="--w:46%"></u></div><div><span>Google</span><u style="--w:30%"></u></div><div><span>TikTok</span><u style="--w:16%"></u></div><div><span>Snapchat</span><u style="--w:8%"></u></div>
          </div>
          <p class="note">{{ t().sampleNote }}</p>
        </div>
      </section>

      <section class="block">
        <h2 class="rv">{{ t().trustTitle }}</h2>
        <div class="grid4">
          @for (x of t().trust; track $index) {
            <article class="card glow rv"><span class="ic big" [innerHTML]="icon(x.icon)"></span><h3>{{ x.t }}</h3><p>{{ x.d }}</p></article>
          }
        </div>
        <div class="forbox glass rv"><h3>{{ t().forTitle }}</h3><p>{{ t().forText }}</p></div>
      </section>

      <section class="final">
        <h2 class="rv">{{ t().finalTitle }}</h2>
        <p class="lead rv">{{ t().finalSub }}</p>
        <div class="cta rv">
          @if (demoUrl) { <a [href]="demoUrl" class="btn primary magnetic" rel="noopener" (click)="track('demo_final')">{{ t().demo }}</a> }
          <a routerLink="/login" class="btn magnetic" [class.primary]="!demoUrl" (click)="track('signin_final')">{{ t().signIn }} <span class="ic" [innerHTML]="icon('arrow')"></span></a>
        </div>
      </section>
      </main>

      <footer class="foot">
        <span>{{ t().footer }}</span>
        <a routerLink="/privacy">{{ t().privacyLink }}</a>
      </footer>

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

  readonly lang = signal<Lang>('en');
  readonly t = computed(() => COPY[this.lang()]);
  readonly words = computed(() => this.t().heroTitle.split(' '));
  readonly platforms = PLATFORM_NAMES;
  readonly demoUrl = DEMO_CONTACT_URL;
  readonly nodes = [
    { s: 'M', x: 260, y: 45 }, { s: 'G', x: 455, y: 190 }, { s: 'T', x: 385, y: 440 },
    { s: 'S', x: 135, y: 440 }, { s: 'X', x: 65, y: 190 },
  ];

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
      root.classList.add('anim');
      gsap.from('h1.split i', { yPercent: 110, opacity: 0, duration: .9, ease: 'power4.out', stagger: .07, delay: .15 });
      gsap.from('.hero .rv', { y: 28, opacity: 0, duration: .9, ease: 'power3.out', stagger: .12, delay: .35 });
      gsap.from('.mini', { scale: .8, opacity: 0, duration: .8, ease: 'back.out(1.6)', stagger: .15, delay: 1 });
      gsap.fromTo('.draw', { strokeDasharray: 700, strokeDashoffset: 700 }, { strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut', delay: .8 });
      gsap.from('.node', { scale: 0, transformOrigin: '50% 50%', duration: .7, ease: 'back.out(2)', stagger: .12, delay: .5 });
      gsap.to('.mock', { y: -10, duration: 3.2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      gsap.to('.mini.m1', { y: 8, duration: 2.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      gsap.to('.mini.m2', { y: -8, duration: 3.1, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      gsap.to('.b1', { yPercent: 25, ease: 'none', scrollTrigger: { scrub: true, start: 0, end: 'max' } });
      gsap.to('.b2', { yPercent: -30, ease: 'none', scrollTrigger: { scrub: true, start: 0, end: 'max' } });
      gsap.to('.progress i', { scaleX: 1, ease: 'none', scrollTrigger: { scrub: .2, start: 0, end: 'max' } });

      // Reveal on scroll (everything below the hero).
      q('.block .rv, .final .rv, .engine .rv').forEach((el) => {
        gsap.from(el, { y: 36, opacity: 0, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
      });
      gsap.from('.eng-card .bars u', { scaleX: 0, transformOrigin: 'left center', duration: 1.2, ease: 'power3.out', stagger: .1, scrollTrigger: { trigger: '.eng-card', start: 'top 80%', once: true } });

      // Pinned Connect / See / Decide sequence on wide screens only.
      const mm = gsap.matchMedia();
      mm.add('(min-width: 900px)', () => {
        const steps = q('.step'); const panels = q('.panel');
        gsap.set(panels, { autoAlpha: 0, y: 30 });
        gsap.set(panels[0], { autoAlpha: 1, y: 0 });
        const tl = gsap.timeline({ scrollTrigger: { trigger: '.pin', start: 'top top', end: '+=1800', scrub: .6, pin: '.pin-inner', anticipatePin: 1 } });
        const on = (i: number) => steps.forEach((s, k) => s.classList.toggle('on', k === i));
        tl.to({}, { duration: .6 });
        [1, 2].forEach((i) => {
          tl.call(() => on(i), [], '>').to(panels[i - 1], { autoAlpha: 0, y: -30, duration: .5 }, '<')
            .to(panels[i], { autoAlpha: 1, y: 0, duration: .5 }, '<').to({}, { duration: .6 });
        });
        tl.call(() => on(2), [], 0.01).eventCallback('onReverseComplete', () => on(0));
        tl.eventCallback('onUpdate', () => { const p = tl.progress(); on(p < .33 ? 0 : p < .72 ? 1 : 2); });
      });
      mm.add('(max-width: 899px)', () => { gsap.set('.panel', { autoAlpha: 1, y: 0 }); });

      // Cursor glow on cards, magnetic CTA (fine pointers only).
      if (w.matchMedia('(hover: hover)').matches) {
        q('.glow').forEach((c) => c.addEventListener('pointermove', (e: PointerEvent) => {
          const r = c.getBoundingClientRect();
          c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`);
        }));
        q('.magnetic').forEach((b) => {
          b.addEventListener('pointermove', (e: PointerEvent) => {
            const r = b.getBoundingClientRect();
            gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * .25, y: (e.clientY - r.top - r.height / 2) * .35, duration: .3 });
          });
          b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: .5, ease: 'elastic.out(1,.4)' }));
        });
      }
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
