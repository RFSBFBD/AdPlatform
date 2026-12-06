import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { SiteTrackerService, TrackTarget } from './site-tracker.service';
import { PlanRow, PlansService } from '../../core/services/plans.service';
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
        <a routerLink="/register" class="btn primary">{{ t().createAccount }}</a>
      </header>

      <main>
      <section class="hero">
        <div class="hero-bg" aria-hidden="true">
          <video class="film" muted loop playsinline autoplay preload="auto" [attr.poster]="t().filmPoster" [attr.data-src]="t().filmSrc" [attr.aria-label]="t().filmAlt" width="1280" height="720"></video>
          <div class="hero-shade"></div>
        </div>
        <div class="hero-text">
          <span class="eyebrow rv">{{ t().eyebrow }}</span>
          <h1 class="split" [attr.aria-label]="t().heroTitle">@for (w of words(); track $index) {<span class="w" aria-hidden="true"><i>{{ w }}</i></span>{{ ' ' }}}</h1>
          <p class="tagline rv">{{ t().heroTag }}</p>
          <p class="sub rv">{{ t().heroSub }}</p>
          <div class="cta rv">
            @if (demoUrl) { <a [href]="demoUrl" class="btn primary" rel="noopener" target="_blank" (click)="track('demo_hero')">{{ t().demo }}</a> }
            <a routerLink="/register" class="btn" [class.primary]="!demoUrl">{{ t().createAccount }}</a>
            <a routerLink="/login" class="btn ghost" (click)="track('signin_hero')">{{ t().signIn }}</a>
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
              @if (p.featured) { <span class="badge-feat">{{ t().mostChosen }}</span> }
              <h3>{{ p.name }}</h3>
              <p class="who">{{ p.who }}</p>
              <div class="price">
                @if (p.amount !== null) {
                  <b>{{ p.amount | number }}</b><span class="cur">{{ cur() }}</span><small>{{ yearly() ? t().perYear : t().perMonth }}</small>
                } @else { <b class="cu">{{ t().custom }}</b> }
              </div>
              @if (p.perWs !== null) { <p class="pw">≈ {{ p.perWs | number:'1.0-0' }} {{ cur() }} {{ t().perWorkspace }}</p> }
              <ul>
                @for (g of p.gives; track $index) { <li><span class="ic" [innerHTML]="icon('check')"></span>{{ g }}</li> }
                @for (g of p.soon; track $index) { <li class="soon"><span class="ic" [innerHTML]="icon('clock')"></span>{{ g }} <em>{{ t().soonLabel }}</em></li> }
              </ul>
              @if (p.contactOnly) {
                <a class="btn plan-cta" [href]="demoUrl" target="_blank" rel="noopener">{{ t().contactPlan }}</a>
              } @else {
                <a class="btn plan-cta" [routerLink]="['/register']" [queryParams]="{ plan: p.key }">{{ t().choosePlan }}</a>
              }
            </article>
          }
        </div>
        <p class="allplans rv"><a [routerLink]="['/plans']">{{ t().allPlans }}</a></p>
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
          <a routerLink="/register" class="btn" [class.primary]="!demoUrl">{{ t().createAccount }}</a>
          <a routerLink="/login" class="btn ghost" (click)="track('signin_final')">{{ t().signIn }}</a>
        </div>
      </section>
      </main>

      <footer class="site-foot">
        <div class="foot-grid">
          <div class="foot-brand">
            <a routerLink="/" class="fbrand" aria-label="Qarrarat">
              <svg class="mk" viewBox="0 0 120 120" width="38" height="38" aria-hidden="true"><rect width="120" height="120" rx="24" fill="#E9B44C"/><rect x="34" y="34" width="18" height="64" fill="#4A0E27"/><rect x="68" y="58" width="18" height="40" fill="#4A0E27"/><circle cx="43" cy="21" r="8" fill="#FF7A6B"/></svg>
              <span class="fbname">{{ lang() === 'ar' ? 'قرارات' : 'Qarrarat' }}</span>
            </a>
            <p class="about">{{ t().footAbout }}</p>
            <a class="btn primary wa" href="https://wa.me/201055370118" target="_blank" rel="noopener">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.3-1.39c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.9-4.44 9.9-9.9S17.5 2 12.04 2zm5.8 14.03c-.24.68-1.4 1.3-1.93 1.35-.53.05-1.03.24-3.47-.72-2.94-1.16-4.78-4.2-4.92-4.4-.14-.2-1.17-1.56-1.17-2.98 0-1.42.75-2.12 1.01-2.41.26-.29.57-.36.76-.36l.55.01c.18 0 .41-.07.64.49.24.58.81 1.98.88 2.12.07.14.12.31.02.5-.1.19-.15.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.29-.12.57.17.29.75 1.24 1.61 2.01 1.11.99 2.04 1.3 2.33 1.44.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.38-.24.64-.14.26.1 1.65.78 1.94.92.29.14.48.22.55.34.07.12.07.7-.17 1.38z"/></svg>
              <span>{{ t().footWhatsapp }}</span>
              <bdi dir="ltr" class="num">0105 537 0118</bdi>
            </a>
          </div>

          <nav class="foot-col">
            <h4>{{ t().footNav }}</h4>
            <a href="#features">{{ t().navFeatures }}</a>
            @if (showPlans) { <a href="#plans">{{ t().navPlans }}</a> }
            <a routerLink="/register">{{ t().createAccount }}</a>
            <a routerLink="/login">{{ t().signIn }}</a>
          </nav>

          <div class="foot-col">
            <h4>{{ t().footPlatforms }}</h4>
            @for (n of platformNames; track n) { <span class="plat">{{ n }}</span> }
          </div>

          <div class="foot-col">
            <h4>{{ t().footContact }}</h4>
            <a href="https://wa.me/201055370118" target="_blank" rel="noopener">{{ t().footWhatsapp }}</a>
            <a routerLink="/privacy">{{ t().privacyLink }}</a>
            <a routerLink="/terms">{{ t().termsLink }}</a>
          </div>
        </div>
        <div class="foot-bar">
          <span>{{ t().footRights }}</span>
          <span class="made">{{ lang() === 'ar' ? 'صُنع في مصر' : 'Made in Egypt' }}</span>
        </div>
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
      case 'Meta': svg = '<svg viewBox="0 0 24 24"><path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z" fill="#0082FB"/></svg>'; break;
      case 'Google Ads': svg = '<svg viewBox="0 0 250.8 312.8"><path d="M85.9,28.6c2.4-6.3,5.7-12.1,10.6-16.8c19.6-19.1,52-14.3,65.3,9.7c10,18.2,20.6,36,30.9,54 c17.2,29.9,34.6,59.8,51.6,89.8c14.3,25.1-1.2,56.8-29.6,61.1c-17.4,2.6-33.7-5.4-42.7-21c-15.1-26.3-30.3-52.6-45.4-78.8 c-0.3-0.6-0.7-1.1-1.1-1.6c-1.6-1.3-2.3-3.2-3.3-4.9c-6.7-11.8-13.6-23.5-20.3-35.2c-4.3-7.6-8.8-15.1-13.1-22.7 c-3.9-6.8-5.7-14.2-5.5-22C83.6,36.2,84.1,32.2,85.9,28.6" fill="#3C8BD9"/><path d="M85.9,28.6c-0.9,3.6-1.7,7.2-1.9,11c-0.3,8.4,1.8,16.2,6,23.5C101,82,112,101,122.9,120c1,1.7,1.8,3.4,2.8,5 c-6,10.4-12,20.7-18.1,31.1c-8.4,14.5-16.8,29.1-25.3,43.6c-0.4,0-0.5-0.2-0.6-0.5c-0.1-0.8,0.2-1.5,0.4-2.3 c4.1-15,0.7-28.3-9.6-39.7c-6.3-6.9-14.3-10.8-23.5-12.1c-12-1.7-22.6,1.4-32.1,8.9c-1.7,1.3-2.8,3.2-4.8,4.2 c-0.4,0-0.6-0.2-0.7-0.5c4.8-8.3,9.5-16.6,14.3-24.9C45.5,98.4,65.3,64,85.2,29.7C85.4,29.3,85.7,29,85.9,28.6" fill="#FABC04"/><path d="M11.8,158c1.9-1.7,3.7-3.5,5.7-5.1c24.3-19.2,60.8-5.3,66.1,25.1c1.3,7.3,0.6,14.3-1.6,21.3 c-0.1,0.6-0.2,1.1-0.4,1.7c-0.9,1.6-1.7,3.3-2.7,4.9c-8.9,14.7-22,22-39.2,20.9C20,225.4,4.5,210.6,1.8,191 c-1.3-9.5,0.6-18.4,5.5-26.6c1-1.8,2.2-3.4,3.3-5.2C11.1,158.8,10.9,158,11.8,158" fill="#34A852"/><path d="M11.8,158c-0.4,0.4-0.4,1.1-1.1,1.2c-0.1-0.7,0.3-1.1,0.7-1.6L11.8,158" fill="#FABC04"/><path d="M81.6,201c-0.4-0.7,0-1.2,0.4-1.7c0.1,0.1,0.3,0.3,0.4,0.4L81.6,201" fill="#E1C025"/></svg>'; break;
      case 'TikTok Ads': svg = '<svg viewBox="0 0 24 24"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" fill="#25F4EE" transform="translate(-0.6 0.6)"/><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" fill="#FE2C55" transform="translate(0.6 -0.4)"/><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" fill="#010101"/></svg>'; break;
      case 'Snapchat': svg = '<svg viewBox="0 0 24 24"><path d="M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.299 4.847l-.003.06c-.012.18-.022.345-.03.51.075.045.203.09.401.09.3-.016.659-.12 1.033-.301.165-.088.344-.104.464-.104.182 0 .359.029.509.09.45.149.734.479.734.838.015.449-.39.839-1.213 1.168-.089.029-.209.075-.344.119-.45.135-1.139.36-1.333.81-.09.224-.061.524.12.868l.015.015c.06.136 1.526 3.475 4.791 4.014.255.044.435.27.42.509 0 .075-.015.149-.045.225-.24.569-1.273.988-3.146 1.271-.059.091-.12.375-.164.57-.029.179-.074.36-.134.553-.076.271-.27.405-.555.405h-.03c-.135 0-.313-.031-.538-.074-.36-.075-.765-.135-1.273-.135-.3 0-.599.015-.913.074-.6.104-1.123.464-1.723.884-.853.599-1.826 1.288-3.294 1.288-.06 0-.119-.015-.18-.015h-.149c-1.468 0-2.427-.675-3.279-1.288-.599-.42-1.107-.779-1.707-.884-.314-.045-.629-.074-.928-.074-.54 0-.958.089-1.272.149-.211.043-.391.074-.54.074-.374 0-.523-.224-.583-.42-.061-.192-.09-.389-.135-.567-.046-.181-.105-.494-.166-.57-1.918-.222-2.95-.642-3.189-1.226-.031-.063-.052-.15-.055-.225-.015-.243.165-.465.42-.509 3.264-.54 4.73-3.879 4.791-4.02l.016-.029c.18-.345.224-.645.119-.869-.195-.434-.884-.658-1.332-.809-.121-.029-.24-.074-.346-.119-1.107-.435-1.257-.93-1.197-1.273.09-.479.674-.793 1.168-.793.146 0 .27.029.383.074.42.194.789.3 1.104.3.234 0 .384-.06.465-.105l-.046-.569c-.098-1.626-.225-3.651.307-4.837C7.392 1.077 10.739.807 11.727.807l.419-.015h.06z" fill="#FFFC00" stroke="#000" stroke-width="0.6"/></svg>'; break;
      case 'X Ads': svg = '<svg viewBox="0 0 24 24"><path d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z" fill="#000000"/></svg>'; break;
      case 'Pinterest': svg = '<svg viewBox="0 0 24 24"><path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026L12.017 0z" fill="#BD081C"/></svg>'; break;
      case 'LinkedIn': svg = '<svg viewBox="0 0 24 24"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" fill="#0A66C2"/></svg>'; break;
      case 'Microsoft Ads': svg = '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="8.5" height="8.5" fill="#F25022"/><rect x="12.5" y="3" width="8.5" height="8.5" fill="#7FBA00"/><rect x="3" y="12.5" width="8.5" height="8.5" fill="#00A4EF"/><rect x="12.5" y="12.5" width="8.5" height="8.5" fill="#FFB900"/></svg>'; break;
      case 'Amazon Ads': svg = '<svg viewBox="0 0 24 24"><path d="M.045 18.02c.072-.116.187-.124.348-.022 3.636 2.11 7.594 3.166 11.87 3.166 2.852 0 5.668-.533 8.447-1.595l.315-.14c.138-.06.234-.1.293-.13.226-.088.39-.046.525.13.12.174.09.336-.12.48-.256.19-.6.41-1.006.654-1.244.743-2.64 1.316-4.185 1.726a17.617 17.617 0 01-10.951-.577 17.88 17.88 0 01-5.43-3.35c-.1-.074-.151-.15-.151-.22 0-.047.021-.09.051-.13zm6.565-6.218c0-1.005.247-1.863.743-2.577.495-.71 1.17-1.25 2.04-1.615.796-.335 1.756-.575 2.912-.72.39-.046 1.033-.103 1.92-.174v-.37c0-.93-.105-1.558-.3-1.875-.302-.43-.78-.65-1.44-.65h-.182c-.48.046-.896.196-1.246.46-.35.27-.575.63-.675 1.096-.06.3-.206.465-.435.51l-2.52-.315c-.248-.06-.372-.18-.372-.39 0-.046.007-.09.022-.15.247-1.29.855-2.25 1.82-2.88.976-.616 2.1-.975 3.39-1.05h.54c1.65 0 2.957.434 3.888 1.29.135.15.27.3.405.48.12.165.224.314.283.45.075.134.15.33.195.57.06.254.105.42.135.51.03.104.062.3.076.615.01.313.02.493.02.553v5.28c0 .376.06.72.165 1.036.105.313.21.54.315.674l.51.674c.09.136.136.256.136.36 0 .12-.06.226-.18.314-1.2 1.05-1.86 1.62-1.963 1.71-.165.135-.375.15-.63.045a6.062 6.062 0 01-.526-.496l-.31-.347a9.391 9.391 0 01-.317-.42l-.3-.435c-.81.886-1.603 1.44-2.4 1.665-.494.15-1.093.227-1.83.227-1.11 0-2.04-.343-2.76-1.034-.72-.69-1.08-1.665-1.08-2.94l-.05-.076zm3.753-.438c0 .566.14 1.02.425 1.364.285.34.675.512 1.155.512.045 0 .106-.007.195-.02.09-.016.134-.023.166-.023.614-.16 1.08-.553 1.424-1.178.165-.28.285-.58.36-.91.09-.32.12-.59.135-.8.015-.195.015-.54.015-1.005v-.54c-.84 0-1.484.06-1.92.18-1.275.36-1.92 1.17-1.92 2.43l-.035-.02zm9.162 7.027c.03-.06.075-.11.132-.17.362-.243.714-.41 1.05-.5a8.094 8.094 0 011.612-.24c.14-.012.28 0 .41.03.65.06 1.05.168 1.172.33.063.09.099.228.099.39v.15c0 .51-.149 1.11-.424 1.8-.278.69-.664 1.248-1.156 1.68-.073.06-.14.09-.197.09-.03 0-.06 0-.09-.012-.09-.044-.107-.12-.064-.24.54-1.26.806-2.143.806-2.64 0-.15-.03-.27-.087-.344-.145-.166-.55-.257-1.224-.257-.243 0-.533.016-.87.046-.363.045-.7.09-1 .135-.09 0-.148-.014-.18-.044-.03-.03-.036-.047-.02-.077 0-.017.006-.03.02-.063v-.06z" fill="#FF9900"/></svg>'; break;
      default: svg = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="#c9a227" stroke-width="3"/></svg>';
    }
    let v = this.plogoCache.get(n);
    if (!v) { v = this.san.bypassSecurityTrustHtml(svg); this.plogoCache.set(n, v); }
    return v;
  };
  note(p: (typeof PLATFORM_STRIP)[number]): string | undefined { return this.lang() === 'ar' ? p.ar : p.en; }
  readonly demoUrl = DEMO_CONTACT_URL;
  readonly showPlans = SHOW_PLANS;
  readonly platformNames = PLATFORM_NAMES;
  readonly extra = EXTRA_WORKSPACE;
  readonly wm = WORDMARK;
  readonly wmBox = WORDMARK_VIEWBOX;

  readonly yearly = signal(false);
  private readonly plansService = inject(PlansService);

  /** The catalogue the owner edits; the shipped four are the fallback when the API is unreachable. */
  private catalogRows(): PlanRow[] {
    const catalog = this.plansService.catalog();
    if (catalog && catalog.length) return catalog;
    return PLANS.map((p) => ({
      key: p.key,
      label_ar: p.key,
      label_en: p.key,
      price_egp: p.monthly,
      yearly_price_egp: p.monthly === null ? null : p.monthly * ANNUAL_MONTHS,
      workspaces: p.workspaces,
      seats: p.seats,
      platforms: p.platforms,
      ai_credits: p.credits,
      max_ad_accounts: null,
      features_ar: [],
      features_en: [],
      is_featured: p.featured,
    }));
  }

  readonly planList = computed(() => {
    const lang = this.lang();
    const copy = this.t().plans;
    const rows = this.catalogRows();
    const cards = rows.map((r, i) => {
      const shipped = PLANS.findIndex((p) => p.key === r.key);
      const text = shipped >= 0 ? copy[shipped] : undefined;
      const amount = this.yearly() ? r.yearly_price_egp : r.price_egp;
      const features = lang === 'ar' ? r.features_ar : r.features_en;
      return {
        key: r.key,
        featured: r.is_featured,
        amount,
        perWs: r.price_egp !== null && r.workspaces ? r.price_egp / r.workspaces : null,
        name: text?.name ?? (lang === 'ar' ? r.label_ar : r.label_en),
        who: text?.who ?? '',
        gives: text?.gives ?? features,
        soon: text?.soon ?? [],
        contactOnly: r.price_egp === null,
      };
    });
    // A plan the owner adds that the shipped copy does not know about still gets a card.
    return cards;
  });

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
    this.plansService.load();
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
