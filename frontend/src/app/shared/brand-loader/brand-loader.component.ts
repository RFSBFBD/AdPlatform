import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { WORDMARK, WORDMARK_VIEWBOX } from '../../features/landing/lp-brand';
import { BrandLoaderService } from './brand-loader.service';

@Component({
  selector: 'app-brand-loader',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loader.visible()) {
      <div class="bl" role="status" aria-live="polite" aria-label="قرارات · Qarrarat">
        <svg [attr.viewBox]="vb" class="wm" aria-hidden="true">
          @for (p of paths; track $index) { <path [attr.d]="p.d" [class]="'k-' + p.k" /> }
        </svg>
        <span class="bar" aria-hidden="true"><i></i></span>
      </div>
    }
  `,
  styles: [`
    .bl { position: fixed; inset: 0; z-index: 1000; background: radial-gradient(120% 100% at 50% 0%, #4A0E27 0%, #2A0817 62%); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px; animation: in .18s ease-out; }
    .wm { width: min(260px, 56vw); height: auto; }
    .k-body { fill: #F6E9DC; } .k-alef { fill: #E9B44C; } .k-dot { fill: #FF7A6B; }
    .bar { width: min(200px, 50vw); height: 4px; border-radius: 4px; background: rgba(242,243,250,.16); overflow: hidden; }
    .bar i { display: block; width: 40%; height: 100%; background: #E9B44C; border-radius: 4px; animation: slide 1s ease-in-out infinite; }
    .k-alef { animation: pulse 1s ease-in-out infinite; }
    @keyframes slide { from { transform: translateX(-120%); } to { transform: translateX(260%); } }
    @keyframes pulse { 50% { opacity: .55; } }
    @keyframes in { from { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .bl, .bar i, .k-alef { animation: none; } .bar i { width: 100%; } }
  `],
})
export class BrandLoaderComponent {
  readonly loader = inject(BrandLoaderService);
  readonly vb = WORDMARK_VIEWBOX;
  readonly paths = WORDMARK;
}
