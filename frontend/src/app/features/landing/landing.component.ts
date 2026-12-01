import { Component, signal, computed, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SiteTrackerService, TrackTarget } from './site-tracker.service';
import { COPY, DEMO_CONTACT_URL, Lang, PLATFORM_NAMES } from './landing.content';

/** Public marketing page for agencies. No prices until the business model is chosen. */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="page" [attr.dir]="t().dir" [attr.lang]="lang()">
      <header class="nav">
        <strong class="brand">AdPlatform</strong>
        <span class="spacer"></span>
        <button type="button" class="link" (click)="toggle()">{{ t().switchTo }}</button>
        <a routerLink="/login" class="btn ghost" (click)="track('signin_nav')">{{ t().signIn }}</a>
      </header>

      <section class="hero">
        <h1>{{ t().heroTitle }}</h1>
        <p>{{ t().heroSub }}</p>
        <div class="cta">
          @if (demoUrl) { <a [href]="demoUrl" class="btn primary" rel="noopener" (click)="track('demo_hero')">{{ t().demo }}</a> }
          <a routerLink="/login" class="btn" [class.primary]="!demoUrl" (click)="track('signin_hero')">{{ t().signIn }}</a>
        </div>
        <div class="platforms" aria-label="{{ t().platformsLabel }}">
          <span class="plabel">{{ t().platformsLabel }}</span>
          @for (p of platforms; track p) { <span class="chip">{{ p }}</span> }
        </div>
      </section>

      <section class="band">
        <h2>{{ t().problemTitle }}</h2>
        <div class="grid3">
          @for (x of t().problems; track x.t) { <div class="card"><h3>{{ x.t }}</h3><p>{{ x.d }}</p></div> }
        </div>
      </section>

      <section>
        <h2>{{ t().stepsTitle }}</h2>
        <ol class="steps">
          @for (s of t().steps; track s.t; let i = $index) {
            <li><span class="num">{{ i + 1 }}</span><div><h3>{{ s.t }}</h3><p>{{ s.d }}</p></div></li>
          }
        </ol>
      </section>

      <section class="band">
        <h2>{{ t().featuresTitle }}</h2>
        <div class="grid4">
          @for (f of t().features; track f.t) { <div class="card"><h3>{{ f.t }}</h3><p>{{ f.d }}</p></div> }
        </div>
      </section>

      <section>
        <h2>{{ t().trustTitle }}</h2>
        <ul class="trust">
          @for (x of t().trust; track x) { <li>{{ x }}</li> }
        </ul>
      </section>

      <section class="band">
        <h2>{{ t().forTitle }}</h2>
        <p class="lead">{{ t().forText }}</p>
      </section>

      <section class="final">
        <h2>{{ t().finalTitle }}</h2>
        <p>{{ t().finalSub }}</p>
        <div class="cta">
          @if (demoUrl) { <a [href]="demoUrl" class="btn primary" rel="noopener" (click)="track('demo_final')">{{ t().demo }}</a> }
          <a routerLink="/login" class="btn" [class.primary]="!demoUrl" (click)="track('signin_final')">{{ t().signIn }}</a>
        </div>
      </section>

      <footer>{{ t().footer }} <a routerLink="/privacy" class="flink">{{ t().privacyLink }}</a></footer>

      @if (askConsent()) {
        <div class="consent" role="dialog" aria-live="polite">
          <p>{{ t().consentText }} <a routerLink="/privacy" class="clink">{{ t().privacyLink }}</a></p>
          <div class="cta">
            <button type="button" class="btn primary" (click)="answer(true)">{{ t().consentYes }}</button>
            <button type="button" class="btn" (click)="answer(false)">{{ t().consentNo }}</button>
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; background: #fff; color: #101828; }
    .page { max-width: 1040px; margin: 0 auto; padding: 0 24px 48px; font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; line-height: 1.55; }
    .nav { display: flex; align-items: center; gap: 12px; padding: 20px 0; }
    .brand { font-size: 20px; color: #1d4ed8; }
    .spacer { flex: 1; }
    .link { background: none; border: 0; color: #1d4ed8; cursor: pointer; font: inherit; }
    .btn { display: inline-block; padding: 10px 18px; border-radius: 10px; border: 1px solid #1d4ed8; color: #1d4ed8; text-decoration: none; font-weight: 600; background: #fff; }
    .btn.primary { background: #1d4ed8; color: #fff; }
    .btn.ghost { border-color: #d0d5dd; color: #344054; }
    .hero { padding: 56px 0 40px; }
    h1 { font-size: clamp(30px, 5vw, 48px); line-height: 1.15; margin: 0 0 16px; max-width: 20ch; }
    .hero p { font-size: 18px; max-width: 62ch; color: #475467; margin: 0 0 24px; }
    .cta { display: flex; gap: 12px; flex-wrap: wrap; }
    .platforms { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 28px; }
    .plabel { color: #667085; font-size: 14px; }
    .chip { padding: 4px 12px; border: 1px solid #d0d5dd; border-radius: 999px; font-size: 14px; }
    section { padding: 32px 0; }
    .band { background: #f5f8ff; margin: 0 -24px; padding: 40px 24px; }
    h2 { font-size: 28px; margin: 0 0 20px; }
    h3 { font-size: 17px; margin: 0 0 6px; }
    .card p, .steps p { margin: 0; color: #475467; }
    .grid3 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
    .grid4 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
    .card { background: #fff; border: 1px solid #e4e7ec; border-radius: 14px; padding: 18px; }
    .steps { list-style: none; padding: 0; display: grid; gap: 16px; }
    .steps li { display: flex; gap: 14px; align-items: flex-start; }
    .num { flex: none; width: 34px; height: 34px; border-radius: 50%; background: #1d4ed8; color: #fff; display: grid; place-items: center; font-weight: 700; }
    .trust { padding-inline-start: 20px; display: grid; gap: 8px; max-width: 70ch; }
    .lead { font-size: 18px; max-width: 70ch; color: #475467; margin: 0; }
    .final { text-align: center; }
    .final .cta { justify-content: center; }
    .final p { color: #475467; }
    .consent { position: fixed; inset-inline: 16px; bottom: 16px; max-width: 560px; margin-inline: auto; background: #101828; color: #fff; padding: 14px 16px; border-radius: 14px; box-shadow: 0 8px 30px rgba(0,0,0,.25); }
    .clink { color: #fff; text-decoration: underline; }
    .consent p { margin: 0 0 10px; font-size: 14px; }
    .consent .btn.primary { background: #fff; color: #101828; border-color: #fff; }
    .consent .btn:not(.primary) { background: transparent; color: #fff; border-color: #98a2b3; }
    .flink { color: #1d4ed8; margin-inline-start: 8px; }
    footer { text-align: center; color: #667085; font-size: 13px; padding-top: 24px; }
  `]
})
export class LandingComponent implements OnInit {
  private readonly tracker = inject(SiteTrackerService);
  readonly askConsent = signal(false);

  readonly lang = signal<Lang>('en');
  readonly t = computed(() => COPY[this.lang()]);
  readonly platforms = PLATFORM_NAMES;
  readonly demoUrl = DEMO_CONTACT_URL;

  ngOnInit(): void {
    this.tracker.setLang(this.lang());
    // Tracking is off unless the server enables it: then there is no banner and nothing is sent.
    this.tracker.isEnabled().then((on) => {
      this.askConsent.set(on && this.tracker.consent() === null);
      if (on) this.tracker.start();
    });
  }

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
