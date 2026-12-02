import { Injectable, signal } from '@angular/core';

const MIN_MS = 450; // short on purpose: the loader never blocks longer than the navigation plus this floor

@Injectable({ providedIn: 'root' })
export class BrandLoaderService {
  readonly visible = signal(false);
  private shownAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  show(): void {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.visible()) { this.shownAt = Date.now(); this.visible.set(true); }
  }

  hide(): void {
    if (!this.visible()) return;
    const wait = Math.max(0, MIN_MS - (Date.now() - this.shownAt));
    this.timer = setTimeout(() => { this.visible.set(false); this.timer = null; }, wait);
  }
}
