import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-brand-logo',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="brand-emblem" [style.width.px]="size" [style.height.px]="size">
      <svg [attr.width]="size" [attr.height]="size" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="120" height="120" rx="24" fill="#E9B44C"/>
        <rect x="34" y="34" width="18" height="64" fill="#4A0E27"/>
        <rect x="68" y="58" width="18" height="40" fill="#4A0E27"/>
        <circle cx="43" cy="21" r="8" fill="#FF7A6B"/>
      </svg>
    </div>
  `,
  styles: [`
    :host {
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .brand-emblem {
      display: flex;
      align-items: center;
      justify-content: center;
      filter: drop-shadow(0 4px 12px rgba(23, 26, 74, 0.28));
      transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
    }
    .brand-emblem:hover {
      transform: scale(1.08) rotate(2deg);
    }
  `]
})
export class BrandLogoComponent {
  @Input() size: number = 38;
}
