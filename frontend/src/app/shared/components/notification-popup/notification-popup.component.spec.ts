import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { NotificationPopupComponent } from './notification-popup.component';

// This screen is Arabic-first: assert the copy people actually see.
beforeEach(() => { try { localStorage.setItem('q-lang', 'ar'); } catch { /* no storage */ } });


describe('NotificationPopupComponent', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ imports: [NotificationPopupComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
  });

  it('shows the go-to-notifications link and unread count on first open, then stays closed after dismissal', () => {
    const f = TestBed.createComponent(NotificationPopupComponent);
    f.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/v1/alerts').flush({ data: [{ id: 1, read: false }, { id: 2, read: true }] });
    TestBed.inject(HttpTestingController).expectOne('/api/v1/report-notices').flush({ data: [] });
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('الانتقال إلى الإشعارات');
    expect(el.textContent).toContain('لديك 1 تنبيهات جديدة');
    (el.querySelector('button.x') as HTMLButtonElement).click();
    f.detectChanges();
    expect(el.querySelector('[data-test=notif-popup]')).toBeNull();
    const f2 = TestBed.createComponent(NotificationPopupComponent);
    f2.detectChanges();
    expect(f2.nativeElement.querySelector('[data-test=notif-popup]')).toBeNull();
  });
});
