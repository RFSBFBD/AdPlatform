import { Component, OnInit, inject, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminService, TrialClaimRow } from '../admin.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ADMIN_UI } from '../admin-ui';

/** Trial claims the rule refused, with the reason, so a wrong refusal can be granted by hand. */
@Component({
  selector: 'app-admin-trials',
  standalone: true,
  imports: [CommonModule, TPipe],
  template: `
    <div class="stack">
      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.tr_title' | t }}</h3>
          <div class="side">
            <span class="pill off">{{ 'adm.tr_rejected' | t: { n: rejected() } }}</span>
            <span class="pill ok">{{ 'adm.tr_granted' | t: { n: granted() } }}</span>
            <button type="button" class="btn sm" (click)="load()">{{ 'adm.refresh' | t }}</button>
          </div>
        </div>
        <p class="hint">{{ 'adm.tr_hint' | t: { n: trialDays() } }}</p>

        @if (msg()) { <div class="msg" [class.ok]="!bad()" [class.bad]="bad()">{{ msg() }}</div> }

        @if (loading()) {
          <div class="loading">{{ 'adm.loading' | t }}</div>
        } @else if (rows().length) {
          <table class="t">
            <thead>
              <tr>
                <th>{{ 'adm.tr_account' | t }}</th>
                <th>{{ 'adm.tr_email' | t }}</th>
                <th>{{ 'adm.tr_phone' | t }}</th>
                <th>{{ 'adm.tr_domain' | t }}</th>
                <th>{{ 'adm.tr_reason' | t }}</th>
                <th>{{ 'adm.tr_date' | t }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (c of rows(); track c.id) {
                <tr>
                  <td>{{ c.name || '—' }}</td>
                  <td class="ltr small">{{ c.email || '—' }}</td>
                  <td class="ltr small">{{ c.phone || '—' }}</td>
                  <td class="ltr small">{{ c.website_domain || c.email_domain || '—' }}</td>
                  <td class="small">{{ c.reason_ar || c.reason || '—' }}</td>
                  <td class="small muted num ltr">{{ c.created_at | date: 'd MMM y' }}</td>
                  <td>
                    <button type="button" class="btn gold sm" [disabled]="busy()" (click)="grant(c)">{{ 'adm.tr_grant' | t }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        } @else {
          <div class="empty">{{ 'adm.tr_empty' | t }}</div>
        }
      </section>
    </div>
  `,
  styles: [ADMIN_UI],
})
export class AdminTrialsPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly changed = output<void>();

  readonly rows = signal<TrialClaimRow[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly msg = signal('');
  readonly bad = signal(false);
  readonly rejected = signal(0);
  readonly granted = signal(0);
  readonly trialDays = signal(0);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.trialClaims('rejected').subscribe({
      next: (r) => {
        this.rows.set(r.claims);
        this.rejected.set(r.counts.rejected);
        this.granted.set(r.counts.granted);
        this.trialDays.set(r.trial_days);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.bad.set(true);
        this.msg.set(this.i18n.t('adm.err_trials'));
      },
    });
  }

  grant(c: TrialClaimRow): void {
    this.busy.set(true);
    this.msg.set('');
    this.api.grantTrialClaim(c.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.bad.set(false);
        this.msg.set(this.i18n.t('adm.tr_granted_ok'));
        this.load();
        this.changed.emit();
      },
      error: () => {
        this.busy.set(false);
        this.bad.set(true);
        this.msg.set(this.i18n.t('adm.err_grant'));
      },
    });
  }
}
