import { Component, inject, OnInit } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { BrandLoaderComponent } from './shared/brand-loader/brand-loader.component';
import { BrandLoaderService } from './shared/brand-loader/brand-loader.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, BrandLoaderComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App implements OnInit {
  private readonly titleService = inject(Title);
  private readonly router = inject(Router);
  private readonly loader = inject(BrandLoaderService);
  private first = true;

  ngOnInit(): void {
    this.titleService.setTitle('Qarrarat — Cross-Channel Intelligence Hub');
    // A language switch reloads the page; keep the loader up until the fresh page is ready.
    const fresh = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('q-fresh') === '1';
    if (fresh) { sessionStorage.removeItem('q-fresh'); document.documentElement.classList.remove('q-fresh'); this.loader.show(); }
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationStart) { if (this.first) { this.first = false; return; } this.loader.show(); }
      else if (e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError) {
        this.first = false;
        this.loader.hide();
        (window as unknown as { qSplashDone?: () => void }).qSplashDone?.();
      }
    });
  }
}
