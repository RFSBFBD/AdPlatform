import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../../core/i18n/t.pipe';
import { AdminService, WhatsappSettings } from '../admin.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { ADMIN_UI } from '../admin-ui';

/** The WhatsApp sender the signup verification codes go out from, plus a test send. */
@Component({
  selector: 'app-admin-whatsapp',
  standalone: true,
  imports: [CommonModule, FormsModule, TPipe],
  template: `
    <div class="stack">
      <section class="card">
        <div class="card-h">
          <h3>{{ 'adm.wa_title' | t }}</h3>
          @if (settings(); as s) {
            <span class="pill" [class.ok]="s.provider !== 'none'" [class.none]="s.provider === 'none'">
              {{ (s.provider === 'none' ? 'adm.wa_off' : 'adm.wa_on') | t }}
            </span>
          }
        </div>
        <p class="hint">{{ 'adm.wa_hint' | t }}</p>

        @if (msg()) { <div class="msg" [class.ok]="!bad()" [class.bad]="bad()">{{ msg() }}</div> }

        @if (loading()) {
          <div class="loading">{{ 'adm.loading' | t }}</div>
        } @else {
          <div class="form-grid">
            <label class="field"><span>{{ 'adm.wa_provider' | t }}</span>
              <select [(ngModel)]="provider">
                <option value="none">{{ 'adm.wa_provider_none' | t }}</option>
                <option value="meta">Meta WhatsApp Cloud API</option>
                <option value="twilio">Twilio</option>
              </select>
            </label>
            <label class="field"><span>{{ 'adm.wa_ttl' | t }}</span>
              <input type="number" [(ngModel)]="ttl" min="1" max="60" />
            </label>
            <label class="chk field"><span>{{ 'adm.wa_test_mode' | t }}</span>
              <input type="checkbox" [(ngModel)]="testMode" />
            </label>
          </div>

          @if (provider === 'meta') {
            <div class="form-grid block">
              <label class="field"><span>{{ 'adm.wa_phone_id' | t }}</span>
                <input type="text" [(ngModel)]="metaPhoneId" dir="ltr" />
              </label>
              <label class="field"><span>{{ 'adm.wa_template' | t }}</span>
                <input type="text" [(ngModel)]="metaTemplate" dir="ltr" />
              </label>
              <label class="field"><span>{{ 'adm.wa_lang' | t }}</span>
                <input type="text" [(ngModel)]="metaLang" dir="ltr" />
              </label>
              <label class="field"><span>{{ 'adm.wa_token' | t }}</span>
                <input type="password" [(ngModel)]="metaToken" autocomplete="off" [placeholder]="tokenHint('meta')" />
              </label>
            </div>
          }

          @if (provider === 'twilio') {
            <div class="form-grid block">
              <label class="field"><span>Account SID</span>
                <input type="text" [(ngModel)]="twilioSid" dir="ltr" />
              </label>
              <label class="field"><span>Auth token</span>
                <input type="password" [(ngModel)]="twilioToken" autocomplete="off" [placeholder]="tokenHint('twilio')" />
              </label>
              <label class="field"><span>{{ 'adm.wa_from' | t }}</span>
                <input type="text" [(ngModel)]="twilioFrom" dir="ltr" placeholder="whatsapp:+1..." />
              </label>
            </div>
          }

          <div class="foot">
            <button type="button" class="btn primary" [disabled]="busy()" (click)="save()">
              {{ busy() ? ('adm.wa_saving' | t) : ('adm.wa_save' | t) }}
            </button>
          </div>
        }
      </section>

      <section class="card">
        <div class="card-h"><h3>{{ 'adm.wa_test' | t }}</h3></div>
        <p class="hint">{{ 'adm.wa_test_hint' | t }}</p>
        <div class="form-grid">
          <label class="field"><span>{{ 'adm.wa_test_number' | t }}</span>
            <input type="text" [(ngModel)]="testNumber" dir="ltr" placeholder="+2010..." />
          </label>
          <button type="button" class="btn gold" [disabled]="busy() || !testNumber" (click)="test()">{{ 'adm.wa_send_test' | t }}</button>
        </div>
        @if (testMsg()) { <p class="msg" [class.bad]="bad()">{{ testMsg() }}</p> }
      </section>
    </div>
  `,
  styles: [ADMIN_UI, `
    .block { margin-top: 14px; padding-top: 14px; border-top: 1px solid #f2e6da; }
    .foot { margin-top: 16px; display: flex; justify-content: flex-end; }
    .chk { display: flex; flex-direction: column; gap: 8px; }
  `],
})
export class AdminWhatsappPage implements OnInit {
  private readonly api = inject(AdminService);
  private readonly i18n = inject(I18nService);

  readonly settings = signal<WhatsappSettings | null>(null);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly msg = signal('');
  readonly bad = signal(false);
  readonly testMsg = signal('');

  provider = 'none';
  testMode = true;
  metaPhoneId = '';
  metaTemplate = '';
  metaLang = 'ar';
  metaToken = '';
  twilioSid = '';
  twilioToken = '';
  twilioFrom = '';
  ttl = 10;
  testNumber = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.whatsappSettings().subscribe({
      next: (s) => {
        this.settings.set(s);
        this.provider = s.provider;
        this.testMode = s.test_mode;
        this.metaPhoneId = s.meta_phone_number_id ?? '';
        this.metaTemplate = s.meta_template_name ?? '';
        this.metaLang = s.meta_template_lang ?? 'ar';
        this.twilioSid = s.twilio_account_sid ?? '';
        this.twilioFrom = s.twilio_from ?? '';
        this.ttl = s.code_ttl_minutes;
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.bad.set(true);
        this.msg.set(this.i18n.t('adm.err_whatsapp'));
      },
    });
  }

  tokenHint(kind: 'meta' | 'twilio'): string {
    const s = this.settings();
    const set = kind === 'meta' ? s?.meta_access_token_set : s?.twilio_auth_token_set;
    const hint = kind === 'meta' ? s?.meta_access_token_hint : s?.twilio_auth_token_hint;
    if (!set) return this.i18n.t('adm.wa_token_new');
    return hint ? `${this.i18n.t('adm.wa_token_saved')} ${hint}` : this.i18n.t('adm.wa_token_saved');
  }

  save(): void {
    this.busy.set(true);
    this.msg.set('');
    this.api
      .saveWhatsappSettings({
        provider: this.provider as 'none' | 'meta' | 'twilio',
        test_mode: this.testMode,
        meta_phone_number_id: this.metaPhoneId || null,
        meta_template_name: this.metaTemplate || null,
        meta_template_lang: this.metaLang || null,
        meta_access_token: this.metaToken || null,
        twilio_account_sid: this.twilioSid || null,
        twilio_auth_token: this.twilioToken || null,
        twilio_from: this.twilioFrom || null,
        code_ttl_minutes: this.ttl,
      })
      .subscribe({
        next: (s) => {
          this.busy.set(false);
          this.settings.set(s);
          this.metaToken = '';
          this.twilioToken = '';
          this.bad.set(false);
          this.msg.set(this.i18n.t('adm.wa_saved'));
        },
        error: (err) => {
          this.busy.set(false);
          this.bad.set(true);
          this.msg.set(err?.error?.error?.message || this.i18n.t('adm.err_save'));
        },
      });
  }

  test(): void {
    this.busy.set(true);
    this.testMsg.set('');
    this.api.testWhatsapp(this.testNumber).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.bad.set(false);
        const code = res.data?.test_code ? ` (${res.data.test_code})` : '';
        this.testMsg.set(`${res.message}${code}`);
      },
      error: (err) => {
        this.busy.set(false);
        this.bad.set(true);
        this.testMsg.set(err?.error?.message || err?.error?.error?.message || this.i18n.t('adm.err_save'));
      },
    });
  }
}
