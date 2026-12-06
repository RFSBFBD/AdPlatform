import { Router } from '@angular/router';
import { TEnPipe } from '../../core/i18n/t.pipe';
import { AuthService } from '../../core/services/auth.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { AfterViewInit, Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { gsap } from 'gsap';
import { AdminPlan, Agency, AdminService, AiChatMsg, AiStatus, DiscountRow, InboxItem, Overview, SiteAnalytics, TrialClaimRow, WhatsappSettings } from './admin.service';

/** Owner admin panel: all agencies, their plan and subscription status. Labels only, no billing. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [TEnPipe, CommonModule, FormsModule, RouterModule],
  template: `
    <div class="admin" #root>
      <div class="head">
        <div>
          <h2>{{ 'admin.owner_admin' | tEn }}</h2>
          <p class="sub">{{ 'admin.every_agency_on_the_platform' | tEn }}</p>
        </div>
        <div class="head-actions">
          <a class="assistant-link" routerLink="/assistant">{{ 'admin.open_assistant' | tEn }}</a>
          <button type="button" class="signout" (click)="signOut()">{{ 'admin.sign_out' | tEn }}</button>
        </div>
      </div>

      @if (error()) { <div class="err">{{ error() }}</div> }

      @if (overview(); as o) {
        <div class="kpis">
          <div class="kpi"><span class="k">{{ 'admin.agencies' | tEn }}</span><strong class="n" [attr.data-n]="o.agencies">0</strong></div>
          <div class="kpi"><span class="k">{{ 'admin.active' | tEn }}</span><strong class="n" [attr.data-n]="o.by_subscription_status['active'] || 0">0</strong></div>
          <div class="kpi"><span class="k">{{ 'admin.on_trial' | tEn }}</span><strong class="n" [attr.data-n]="o.by_subscription_status['trial'] || 0">0</strong></div>
          <div class="kpi"><span class="k">{{ 'admin.no_plan_set' | tEn }}</span><strong class="n" [attr.data-n]="o.by_subscription_status['none'] || 0">0</strong></div>
          <div class="kpi warn"><span class="k">{{ 'admin.pending_approvals' | tEn }}</span><strong class="n" [attr.data-n]="o.by_subscription_status['pending'] || 0">0</strong></div>
          <div class="kpi"><span class="k">{{ 'admin.ad_accounts' | tEn }}</span><strong class="n" [attr.data-n]="o.connected_ad_accounts">0</strong></div>
        </div>
      }

      @if (site(); as st) {
        <div class="panel">
          <div class="panel-h">
            <h3>{{ 'admin.landing_page_last_days' | tEn:{p0: (st.days)} }}</h3>
            <select [ngModel]="days" (ngModelChange)="setDays($event)">
              <option [ngValue]="7">{{ 'admin.7_days' | tEn }}</option><option [ngValue]="30">{{ 'admin.30_days' | tEn }}</option><option [ngValue]="90">{{ 'admin.90_days' | tEn }}</option>
            </select>
          </div>
          @if (!st.tracking_enabled) {
            <p class="err">{{ 'admin.tracking_is_switched_off_platform' | tEn }}</p>
          } @else {
            <p class="sub">{{ 'admin.tracking_is_on_events_are' | tEn:{p0: (st.retention_days)} }}</p>
          }
          <p class="sub">{{ 'admin.visitors_page_views' | tEn:{p0: (st.visitors), p1: (st.page_views), p2: (st.note)} }}</p>
          <div class="funnel">
            @for (f of st.funnel; track f.step) {
              <div class="frow">
                <span class="fl">{{ f.step }}</span>
                <span class="fbar"><i class="fill" [attr.data-w]="pct(f.visitors, st.visitors)"></i></span>
                <span class="fn">{{ f.visitors }} ({{ pct(f.visitors, st.visitors) }}%)</span>
              </div>
            }
          </div>
          <div class="clicks">
            @for (c of clickList(st); track c.key) { <span class="chip">{{ c.key }}: {{ c.clicks }}</span> }
          </div>
        </div>
      }

      <div class="panel ai">
        <div class="panel-h">
          <h3>{{ 'admin.ai_assistant' | tEn }}</h3>
          <button type="button" class="btn" (click)="aiKeyOpen.set(!aiKeyOpen())">
            {{ aiStatus()?.configured ? ('admin.api_key' | tEn) : ('admin.set_api_key' | tEn) }}
          </button>
        </div>
        <p class="sub">{{ 'admin.ask_about_agencies_signups_and' | tEn }}</p>

        @if (aiKeyOpen()) {
          <div class="keyform">
            <select [(ngModel)]="aiKeyProvider">
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="gemini">Gemini</option>
            </select>
            <input type="password" [placeholder]="'admin.api_key_2' | tEn" [(ngModel)]="aiKeyValue" autocomplete="off" />
            <input type="text" [placeholder]="'admin.model_optional' | tEn" [(ngModel)]="aiKeyModel" />
            <button type="button" class="btn go" [disabled]="aiKeyBusy() || !aiKeyValue" (click)="saveAiKey()">{{ aiKeyBusy() ? ('admin.saving' | tEn) : ('admin.save_test' | tEn) }}</button>
            @if (aiKeyMsg()) { <span class="kmsg" [class.bad]="aiKeyBad()">{{ aiKeyMsg() }}</span> }
          </div>
          <p class="sub">{{ 'admin.the_key_is_stored_encrypted' | tEn }}</p>
        }

        @if (aiStatus() && !aiStatus()!.configured && !aiKeyOpen()) {
          <p class="err">{{ 'admin.no_ai_key_yet_set' | tEn }}</p>
        }

        <div class="chat">
          @for (m of chat(); track $index) {
            <div class="msg" [class.me]="m.role === 'user'">{{ m.content }}</div>
          }
          @if (chatBusy()) { <div class="msg">…</div> }
        </div>
        <div class="chatbar">
          <input type="text" [placeholder]="'admin.e_g_which_agencies_expire' | tEn" [(ngModel)]="chatInput" (keydown.enter)="sendChat()" />
          <button type="button" class="btn go" [disabled]="chatBusy() || !chatInput.trim()" (click)="sendChat()">{{ 'admin.send' | tEn }}</button>
        </div>
      </div>

      <div class="panel">
        <div class="panel-h">
          <h3>{{ 'admin.plans_editor' | tEn }}</h3>
          <button type="button" class="btn" (click)="addPlanOpen.set(!addPlanOpen())">{{ 'admin.add_plan' | tEn }}</button>
        </div>
        <p class="sub">{{ 'admin.plans_editor_hint' | tEn }} {{ 'admin.unlimited_hint' | tEn }}</p>

        @if (addPlanOpen()) {
          <div class="rowform">
            <input type="text" placeholder="key" [(ngModel)]="newPlan.key" dir="ltr" />
            <input type="text" [placeholder]="'admin.label_ar' | tEn" [(ngModel)]="newPlan.label_ar" />
            <input type="text" [placeholder]="'admin.label_en' | tEn" [(ngModel)]="newPlan.label_en" dir="ltr" />
            <input type="number" [placeholder]="'admin.price' | tEn" [(ngModel)]="newPlan.price_egp" />
            <button type="button" class="btn go" [disabled]="!newPlan.key || !newPlan.label_ar || !newPlan.label_en" (click)="createPlan()">{{ 'admin.create' | tEn }}</button>
          </div>
        }

        @if (planMsg()) { <p class="kmsg" [class.bad]="planBad()">{{ planMsg() }}</p> }

        <div class="table">
          <table class="grid-table">
            <thead>
              <tr>
                <th>{{ 'admin.key' | tEn }}</th><th>{{ 'admin.label_ar' | tEn }}</th><th>{{ 'admin.label_en' | tEn }}</th>
                <th>{{ 'admin.price' | tEn }}</th><th>{{ 'admin.workspaces' | tEn }}</th><th>{{ 'admin.seats' | tEn }}</th>
                <th>{{ 'admin.platforms' | tEn }}</th><th>{{ 'admin.credits' | tEn }}</th>
                <th>{{ 'admin.featured' | tEn }}</th><th>{{ 'admin.active' | tEn }}</th><th></th>
              </tr>
            </thead>
            <tbody>
              @if (loadingPlans()) {
                <tr><td colspan="11" class="loading" aria-live="polite">{{ 'admin.loading' | tEn }}</td></tr>
              }
              @for (p of plans(); track p.id) {
                <tr>
                  <td dir="ltr"><b>{{ p.key }}</b></td>
                  <td><input type="text" [(ngModel)]="p.label_ar" /></td>
                  <td><input type="text" [(ngModel)]="p.label_en" dir="ltr" /></td>
                  <td><input type="number" [(ngModel)]="p.price_egp" /></td>
                  <td class="lim"><input type="number" [(ngModel)]="p.workspaces" [disabled]="p.workspaces === null" /><button type="button" class="inf" [class.on]="p.workspaces === null" [title]="'admin.unlimited' | tEn" [attr.aria-pressed]="p.workspaces === null" (click)="toggleUnlimited(p, 'workspaces')">∞</button></td>
                  <td class="lim"><input type="number" [(ngModel)]="p.seats" [disabled]="p.seats === null" /><button type="button" class="inf" [class.on]="p.seats === null" [title]="'admin.unlimited' | tEn" [attr.aria-pressed]="p.seats === null" (click)="toggleUnlimited(p, 'seats')">∞</button></td>
                  <td class="lim"><input type="number" [(ngModel)]="p.platforms" [disabled]="p.platforms === null" /><button type="button" class="inf" [class.on]="p.platforms === null" [title]="'admin.unlimited' | tEn" [attr.aria-pressed]="p.platforms === null" (click)="toggleUnlimited(p, 'platforms')">∞</button></td>
                  <td class="lim"><input type="number" [(ngModel)]="p.ai_credits" [disabled]="p.ai_credits === null" /><button type="button" class="inf" [class.on]="p.ai_credits === null" [title]="'admin.unlimited' | tEn" [attr.aria-pressed]="p.ai_credits === null" (click)="toggleUnlimited(p, 'ai_credits')">∞</button></td>
                  <td><input type="checkbox" [(ngModel)]="p.is_featured" /></td>
                  <td><input type="checkbox" [(ngModel)]="p.is_active" /></td>
                  <td class="acts">
                    <button type="button" class="btn" (click)="savePlan(p)">{{ 'admin.save' | tEn }}</button>
                    <button type="button" class="btn danger" (click)="deletePlan(p)">✕</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-h">
          <h3>طلبات التجربة المرفوضة · Rejected trial requests</h3>
          <button type="button" class="btn" (click)="loadTrialClaims()">تحديث · Refresh</button>
        </div>
        <p class="sub">الحسابات اللي طلبت التجربة المجانية واترفضت وسبب الرفض. تقدر تمنحها تجربة يدويًا. · Accounts refused the free trial, with the reason. Grant the trial by hand when the rule got it wrong.</p>
        @if (trialMsg()) { <p class="kmsg" [class.bad]="trialBad()">{{ trialMsg() }}</p> }
        <div class="table">
          <table class="grid-table">
            <thead>
              <tr>
                <th>الحساب · Account</th><th>الإيميل · Email</th><th>الرقم · Phone</th>
                <th>الدومين · Domain</th><th>السبب · Reason</th><th>IP</th><th>التاريخ · Date</th><th></th>
              </tr>
            </thead>
            <tbody>
              @for (c of trialClaims(); track c.id) {
                <tr>
                  <td>{{ c.name || '—' }}</td>
                  <td dir="ltr">{{ c.email || '—' }}</td>
                  <td dir="ltr">{{ c.phone || '—' }}</td>
                  <td dir="ltr">{{ c.website_domain || c.email_domain || '—' }}</td>
                  <td>{{ c.reason_ar || c.reason || '—' }}</td>
                  <td dir="ltr">{{ c.ip || '—' }}</td>
                  <td dir="ltr">{{ c.created_at | date: 'short' }}</td>
                  <td class="acts"><button type="button" class="btn go" (click)="grantTrial(c)">امنح تجربة · Grant</button></td>
                </tr>
              } @empty {
                <tr><td colspan="8" class="empty">مفيش طلبات مرفوضة · No rejected requests</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel">
        <div class="panel-h">
          <h3>{{ 'admin.discounts_editor' | tEn }}</h3>
          <button type="button" class="btn" (click)="addDiscountOpen.set(!addDiscountOpen())">{{ 'admin.add_discount' | tEn }}</button>
        </div>
        <p class="sub">{{ 'admin.discounts_editor_hint' | tEn }}</p>

        @if (addDiscountOpen()) {
          <div class="rowform">
            <input type="text" [placeholder]="'admin.code' | tEn" [(ngModel)]="newDiscount.code" dir="ltr" />
            <input type="number" [placeholder]="'admin.percent' | tEn" [(ngModel)]="newDiscount.percent" />
            <input type="number" [placeholder]="'admin.max_uses' | tEn" [(ngModel)]="newDiscount.max_uses" />
            <input type="date" [(ngModel)]="newDiscount.expires_at" />
            <button type="button" class="btn go" [disabled]="!newDiscount.code || !newDiscount.percent" (click)="createDiscount()">{{ 'admin.create' | tEn }}</button>
          </div>
        }

        @if (discountMsg()) { <p class="kmsg" [class.bad]="discountBad()">{{ discountMsg() }}</p> }

        <div class="table">
          <table class="grid-table">
            <thead>
              <tr>
                <th>{{ 'admin.code' | tEn }}</th><th>{{ 'admin.percent' | tEn }}</th><th>{{ 'admin.expires' | tEn }}</th>
                <th>{{ 'admin.max_uses' | tEn }}</th><th>{{ 'admin.uses' | tEn }}</th><th>{{ 'admin.active' | tEn }}</th><th></th>
              </tr>
            </thead>
            <tbody>
              @for (d of discounts(); track d.id) {
                <tr>
                  <td dir="ltr"><b>{{ d.code }}</b></td>
                  <td><input type="number" [(ngModel)]="d.percent" /></td>
                  <td><input type="date" [ngModel]="dateOnly(d.expires_at)" (ngModelChange)="d.expires_at = $event" /></td>
                  <td><input type="number" [(ngModel)]="d.max_uses" /></td>
                  <td>{{ d.uses }}</td>
                  <td><input type="checkbox" [(ngModel)]="d.is_active" /></td>
                  <td class="acts">
                    <button type="button" class="btn" (click)="saveDiscount(d)">{{ 'admin.save' | tEn }}</button>
                    <button type="button" class="btn danger" (click)="deleteDiscount(d)">✕</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      @if (pending().length) {
        <div class="panel pending">
          <div class="panel-h"><h3>{{ 'admin.pending_signup_requests' | tEn }}</h3></div>
          <p class="sub">{{ 'admin.new_agencies_asked_for_these' | tEn }}</p>
          @for (a of pending(); track a.id) {
            <div class="prow2">
              <span class="who"><b>{{ a.name }}</b><small>{{ a.email }}</small></span>
              <span class="pw2">{{ 'admin.plan_asked' | tEn }} <b>{{ planLabel(a.subscription?.plan) }}</b></span>
              @if (a.subscription?.whatsapp) {
                <a class="btn whats" [href]="whatsLink(a.subscription!.whatsapp!)" target="_blank" rel="noopener">WhatsApp {{ a.subscription!.whatsapp }}</a>
              }
              <span class="act">
                <select [ngModel]="a.subscription?.plan ?? 'starter'" #pPlan>
                  @for (p of planKeys(); track p) { <option [value]="p">{{ planLabel(p) }}</option> }
                </select>
                <select [ngModel]="1" #pMonths>
                  <option [ngValue]="1">{{ 'admin.1_month' | tEn }}</option><option [ngValue]="2">{{ 'admin.2_months' | tEn }}</option>
                  <option [ngValue]="3">{{ 'admin.3_months' | tEn }}</option><option [ngValue]="6">{{ 'admin.6_months' | tEn }}</option><option [ngValue]="12">{{ 'admin.12_months' | tEn }}</option>
                </select>
                <button type="button" class="btn go" (click)="activate(a, pPlan.value, +pMonths.value)">{{ 'admin.activate' | tEn }}</button>
              </span>
            </div>
          }
        </div>
      }

      <div class="panel">
        <div class="panel-h">
          <h3>{{ 'admin.inbox' | tEn }} @if (inboxNew() > 0) { <em class="pill due">{{ 'admin.new' | tEn:{p0: (inboxNew())} }}</em> }</h3>
          <select [ngModel]="inboxFilter()" (ngModelChange)="inboxFilter.set($event); loadInbox()">
            <option value="">{{ 'admin.all' | tEn }}</option><option value="new">{{ 'admin.new_2' | tEn }}</option><option value="read">{{ 'admin.read' | tEn }}</option><option value="archived">{{ 'admin.archived' | tEn }}</option>
          </select>
        </div>
        @for (it of inboxItems(); track it.id) {
          <div class="prow2 ibox">
            <span class="pw2"><b>{{ it.type === 'feature_suggestion' ? ('admin.feature_suggestion' | tEn) : it.type === 'mail_transport' ? ('admin.mail_transport' | tEn) : ('admin.password_reset' | tEn) }}</b><small class="dim">{{ it.created_at | date:'medium' }}</small></span>
            <span class="pw2">{{ it.name || ('admin.anonymous' | tEn) }}<small class="dim">{{ it.email }}</small></span>
            <span class="pw2 imsg">{{ it.message }}</span>
            <span class="act">
              <em [class]="'pill ' + (it.status === 'new' ? 'due' : it.status === 'read' ? 'ok' : 'none')">{{ it.status }}</em>
              @if (it.status === 'new') { <button type="button" class="btn sm" (click)="markInbox(it, 'read')">{{ 'admin.mark_read' | tEn }}</button> }
              @if (it.status !== 'archived') { <button type="button" class="btn sm" (click)="markInbox(it, 'archived')">{{ 'admin.archive' | tEn }}</button> }
            </span>
          </div>
        } @empty {
          <div class="empty">{{ 'admin.inbox_is_empty' | tEn }}</div>
        }
      </div>

      <div class="bar">
        <input type="search" [placeholder]="'admin.search_name_or_email' | tEn" [(ngModel)]="query" (ngModelChange)="load()" />
        <select [(ngModel)]="statusFilter" (ngModelChange)="load()">
          <option value="">{{ 'admin.all_statuses' | tEn }}</option>
          <option value="none">{{ 'admin.no_plan_set' | tEn }}</option>
          @for (s of overview()?.statuses ?? []; track s) { <option [value]="s">{{ s }}</option> }
        </select>
      </div>

      <div class="table">
        @if (loadingAgencies()) { <div class="loading" aria-live="polite">{{ 'admin.loading' | tEn }}</div> }
        <div class="row hd"><span>{{ 'admin.agency' | tEn }}</span><span>{{ 'admin.plan' | tEn }}</span><span>{{ 'admin.payment_status' | tEn }}</span><span>{{ 'admin.ad_accounts' | tEn }}</span><span>{{ 'admin.period_ends' | tEn }}</span><span>{{ 'admin.access' | tEn }}</span><span></span></div>
        @for (a of agencies(); track a.id) {
          <div class="row item">
            <span class="who"><b>{{ a.name }}</b><small>{{ a.email }}</small>
              @if (a.subscription?.credits; as c) {
                <small class="cr" data-test="credits">{{ 'admin.ai_credits' | tEn }} @if (c.unlimited) { {{ 'admin.unlimited' | tEn }} } @else { {{ 'admin.used_left' | tEn:{p0: (c.used), p1: (c.balance)} }} }</small>
                <span class="cradj">
                  <input type="number" #crDelta [placeholder]="'admin.credits' | tEn" [attr.aria-label]="'admin.credits_to_add_or_remove' | tEn" />
                  <input type="text" #crNote [placeholder]="'admin.reason' | tEn" [attr.aria-label]="'admin.reason' | tEn" maxlength="300" />
                  <button type="button" class="btn sm" (click)="adjustCredits(a, +crDelta.value, crNote.value); crDelta.value=''; crNote.value=''">{{ 'admin.adjust' | tEn }}</button>
                </span>
              }
            </span>
            <span>
              <select [ngModel]="a.subscription?.plan ?? ''" (ngModelChange)="save(a, $event, a.subscription?.status ?? 'trial')">
                <option value="" disabled>{{ 'admin.not_set' | tEn }}</option>
                @for (p of planKeys(); track p) { <option [value]="p">{{ planLabel(p) }}</option> }
              </select>
            </span>
            <span>
              <select [ngModel]="a.subscription?.status ?? ''" (ngModelChange)="save(a, a.subscription?.plan ?? 'trial', $event)">
                <option value="" disabled>{{ 'admin.not_set' | tEn }}</option>
                @for (s of overview()?.statuses ?? []; track s) { <option [value]="s">{{ s }}</option> }
              </select>
            </span>
            <span [class.over]="a.subscription?.over_limit">
              {{ a.ad_accounts }}@if (a.subscription && a.subscription.max_ad_accounts !== null) { / {{ a.subscription.max_ad_accounts }} }
            </span>
            <span class="period">
              <em [class]="'pill ' + periodClass(a)">{{ periodLabel(a) }}</em>
              <span class="pset">
                <select #rowMonths>
                  <option [ngValue]="1">{{ 'admin.1_mo' | tEn }}</option><option [ngValue]="2">{{ 'admin.2_mo' | tEn }}</option>
                  <option [ngValue]="3">{{ 'admin.3_mo' | tEn }}</option><option [ngValue]="6">{{ 'admin.6_mo' | tEn }}</option><option [ngValue]="12">{{ 'admin.12_mo' | tEn }}</option>
                </select>
                <button type="button" class="btn sm" (click)="setPeriod(a, +rowMonths.value)">{{ 'admin.set' | tEn }}</button>
              </span>
            </span>
            <span><em [class]="'pill ' + (a.account_status === 'active' ? 'ok' : 'off')">{{ a.account_status ?? 'active' }}</em></span>
            <span>
              <button type="button" class="btn" (click)="toggle(a)">{{ a.account_status === 'active' || !a.account_status ? ('admin.suspend' | tEn) : ('admin.reactivate' | tEn) }}</button>
            </span>
          </div>
        } @empty {
          <div class="empty">{{ 'admin.no_agencies_match' | tEn }}</div>
        }
      </div>
    </div>
  `,
  styles: [`
    .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .head-actions { display: flex; align-items: center; gap: 8px; }
    .assistant-link { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 10px; background: #4a0e27; color: #f6e9dc; font-weight: 700; font-size: 12.5px; text-decoration: none; }
    .assistant-link:hover { background: #3a0b1f; }
    .signout { border: 1px solid #d0d5dd; background: #fff; color: #101828; border-radius: 8px; padding: 8px 14px; font-weight: 600; cursor: pointer; }
    .admin { display: grid; gap: 20px; }
    h2 { margin: 0 0 4px; }
    .sub { margin: 0; color: #667085; max-width: 70ch; }
    .err { background: #fef3f2; color: #b42318; padding: 10px 14px; border-radius: 10px; }
    .kpis { display: grid; gap: 14px; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
    .kpi { background: #fff; border: 1px solid #e4e7ec; border-radius: 14px; padding: 16px; display: grid; gap: 4px; }
    .k { color: #667085; font-size: 13px; }
    .kpi.warn { border-color: #fdb022; }
    .period { display: grid; gap: 4px; }
    .period .pill { justify-self: start; }
    .pill.due { background: #fffaeb; color: #b54708; }
    .pill.none { background: #f2f4f7; color: #667085; }
    .pset { display: flex; gap: 6px; align-items: center; }
    .pset select { padding: 4px 6px; font-size: 12px; }
    .btn.sm { padding: 4px 10px; font-size: 12px; }
    .n { font-size: 30px; }
    .panel { background: #fff; border: 1px solid #e4e7ec; border-radius: 14px; padding: 18px; display: grid; gap: 12px; }
    .panel-h { display: flex; justify-content: space-between; align-items: center; }
    .panel-h h3 { margin: 0; }
    .funnel { display: grid; gap: 8px; }
    .frow { display: grid; grid-template-columns: 180px 1fr 110px; gap: 12px; align-items: center; font-size: 14px; }
    .fbar { background: #f2f4f7; border-radius: 999px; height: 12px; overflow: hidden; }
    .fill { display: block; height: 100%; width: 0; background: #1d4ed8; border-radius: 999px; }
    .clicks { display: flex; gap: 8px; flex-wrap: wrap; }
    .chip { padding: 3px 10px; border: 1px solid #d0d5dd; border-radius: 999px; font-size: 13px; }
    .bar { display: flex; gap: 10px; flex-wrap: wrap; }
    input, select { padding: 8px 10px; border: 1px solid #d0d5dd; border-radius: 8px; font: inherit; background: #fff; }
    .waform { display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
    .waform label { display: grid; gap: 4px; font-size: 12px; color: #475467; }
    .waform label.check { display: flex; align-items: center; gap: 8px; grid-column: 1 / -1; }
    .waform input, .waform select { padding: 8px 10px; border: 1px solid #e4e7ec; border-radius: 8px; font: inherit; }
    .wabar { display: flex; gap: 8px; align-items: center; margin-top: 10px; flex-wrap: wrap; }
    .wabar input { padding: 8px 10px; border: 1px solid #e4e7ec; border-radius: 8px; font: inherit; }
    .rowform { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .rowform input { padding: 7px 9px; border: 1px solid #e4e7ec; border-radius: 8px; font: inherit; max-width: 180px; }
    .grid-table { width: 100%; border-collapse: collapse; font-size: 12px; }
    .grid-table th, .grid-table td { padding: 6px 8px; text-align: start; border-bottom: 1px solid #eef0f3; white-space: nowrap; }
    .grid-table input[type='text'], .grid-table input[type='number'], .grid-table input[type='date'] { width: 100%; max-width: 120px; padding: 4px 6px; border: 1px solid #e4e7ec; border-radius: 6px; font: inherit; }
    .grid-table .acts { display: flex; gap: 6px; }
    .grid-table .lim { display: flex; align-items: center; gap: 4px; }
    .grid-table .lim input[type='number'] { max-width: 74px; }
    .grid-table .inf { border: 1px solid #e4e7ec; background: #fff; border-radius: 6px; width: 26px; height: 26px; line-height: 1; cursor: pointer; font-size: 14px; color: #475467; }
    .grid-table .inf.on { background: #171A4A; border-color: #171A4A; color: #C9F26B; font-weight: 700; }
    .loading { padding: 14px 8px; font-size: 12px; color: #667085; }
    .loading::before { content: ''; display: inline-block; width: 10px; height: 10px; margin-inline-end: 8px; border: 2px solid #cbd5e1; border-top-color: #171A4A; border-radius: 50%; animation: spin .7s linear infinite; vertical-align: -1px; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .grid-table .btn.danger { color: #b42318; }
    .kmsg { font-size: 12px; color: #067647; margin: 8px 0 0; }
    .kmsg.bad { color: #b42318; }
    .table { background: #fff; border: 1px solid #e4e7ec; border-radius: 14px; overflow-x: auto; }
    .row { display: grid; grid-template-columns: 2fr 0.9fr 1fr 0.9fr 1.6fr 0.9fr 1fr; gap: 12px; padding: 12px 16px; align-items: center; min-width: 980px; }
    .row.hd { color: #667085; font-size: 13px; border-bottom: 1px solid #e4e7ec; }
    .row.item { border-bottom: 1px solid #f2f4f7; }
    .who { display: grid; }
    .who small { color: #667085; }
    .cr { color: #0b6b5c; }
    .cradj { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px; }
    .cradj input { width: 110px; font-size: 12px; }
    .over { color: #b42318; font-weight: 600; }
    .pill { font-style: normal; padding: 2px 10px; border-radius: 999px; font-size: 12px; }
    .pill.ok { background: #ecfdf3; color: #067647; }
    .pill.off { background: #fef3f2; color: #b42318; }
    .btn { padding: 6px 12px; border: 1px solid #d0d5dd; background: #fff; border-radius: 8px; cursor: pointer; }
    .empty { padding: 24px; text-align: center; color: #667085; }
    .panel.pending { border-color: #fdb022; }
    .prow2 { display: grid; grid-template-columns: 2fr 1.4fr 1.6fr 2.2fr; gap: 12px; align-items: center; border-top: 1px solid #f2f4f7; padding: 12px 0; }
    .pw2 { color: #667085; font-size: 14px; } .pw2 b { color: #101828; }
    .btn.whats { border-color: #12b76a; color: #027a48; text-decoration: none; display: inline-block; font-size: 13px; }
    .act { display: flex; gap: 8px; align-items: center; justify-content: flex-end; }
    .btn.go { background: #1d4ed8; border-color: #1d4ed8; color: #fff; }
    .panel.ai .keyform { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    .panel.ai .keyform input[type='password'] { min-width: 260px; }
    .kmsg { font-size: 13px; color: #067647; }
    .kmsg.bad { color: #b42318; }
    .chat { display: grid; gap: 8px; max-height: 320px; overflow-y: auto; }
    .msg { background: #f2f4f7; border-radius: 10px; padding: 8px 12px; font-size: 14px; max-width: 85%; white-space: pre-wrap; }
    .msg.me { background: #dbeafe; justify-self: end; }
    .chatbar { display: flex; gap: 8px; }
    .chatbar input { flex: 1; }
    .ibox .dim { display: block; color: #667085; font-size: 12px; }
    .ibox .imsg { white-space: pre-wrap; }
    .pill.due { background: #fffaeb; color: #b54708; }
  `]
})
export class AdminComponent implements OnInit, AfterViewInit {
  private readonly i18n = inject(I18nService);
  private readonly api = inject(AdminService);
  private readonly host = inject(ElementRef<HTMLElement>);
  signOut(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly overview = signal<Overview | null>(null);
  readonly agencies = signal<Agency[]>([]);
  readonly pending = computed(() => this.agencies().filter((a) => a.subscription?.status === 'pending' || a.account_status === 'pending'));
  readonly site = signal<SiteAnalytics | null>(null);
  readonly error = signal('');
  days = 30;
  query = '';
  statusFilter = '';

  readonly inboxItems = signal<InboxItem[]>([]);
  readonly inboxNew = signal(0);
  readonly inboxFilter = signal('');

  readonly trialClaims = signal<TrialClaimRow[]>([]);
  readonly trialMsg = signal('');
  readonly trialBad = signal(false);
  readonly loadingAgencies = signal(false);
  readonly loadingPlans = signal(false);
  readonly loadingTrials = signal(false);
  readonly plans = signal<AdminPlan[]>([]);
  readonly discounts = signal<DiscountRow[]>([]);
  readonly addPlanOpen = signal(false);
  readonly addDiscountOpen = signal(false);
  readonly planMsg = signal('');
  readonly planBad = signal(false);
  readonly discountMsg = signal('');
  readonly discountBad = signal(false);
  newPlan: Partial<AdminPlan> = { key: '', label_ar: '', label_en: '', price_egp: null };
  newDiscount: Partial<DiscountRow> = { code: '', percent: 10, max_uses: null, expires_at: null };

  readonly waSettings = signal<WhatsappSettings | null>(null);
  readonly waBusy = signal(false);
  readonly waMsg = signal('');
  readonly waBad = signal(false);
  waProvider = 'none';
  waTestMode = true;
  waMetaPhoneId = '';
  waMetaTemplate = '';
  waMetaLang = 'ar';
  waMetaToken = '';
  waTwilioSid = '';
  waTwilioToken = '';
  waTwilioFrom = '';
  waTtl = 10;
  waTestNumber = '';

  readonly aiStatus = signal<AiStatus | null>(null);
  readonly aiKeyOpen = signal(false);
  readonly aiKeyBusy = signal(false);
  readonly aiKeyMsg = signal('');
  readonly aiKeyBad = signal(false);
  aiKeyProvider = 'openai';
  aiKeyValue = '';
  aiKeyModel = '';

  readonly chat = signal<AiChatMsg[]>([]);
  readonly chatBusy = signal(false);
  chatInput = '';

  ngOnInit(): void {
    this.refreshOverview();
    this.load();
    this.loadSite();
    this.loadAiStatus();
    this.loadInbox();
    this.loadWhatsapp();
    this.loadPlans();
    this.loadDiscounts();
    this.loadTrialClaims();
  }

  loadTrialClaims(): void {
    this.loadingTrials.set(true);
    this.api.trialClaims().subscribe({
      next: (r) => { this.trialClaims.set(r.claims); this.loadingTrials.set(false); },
      error: () => this.loadingTrials.set(false),
    });
  }

  grantTrial(c: TrialClaimRow): void {
    this.trialMsg.set('');
    this.api.grantTrialClaim(c.id).subscribe({
      next: () => {
        this.trialBad.set(false);
        this.trialMsg.set('تم منح التجربة · Trial granted');
        this.loadTrialClaims();
        this.load();
      },
      error: () => {
        this.trialBad.set(true);
        this.trialMsg.set('تعذّر منح التجربة · Could not grant the trial');
      },
    });
  }

  loadPlans(): void {
    this.loadingPlans.set(true);
    this.api.plans().subscribe({
      next: (p) => { this.plans.set(p); this.loadingPlans.set(false); },
      error: () => { this.loadingPlans.set(false); this.error.set(this.i18n.en('admin.could_not_load_the_overview')); },
    });
  }

  loadDiscounts(): void {
    this.api.discounts().subscribe({ next: (d) => this.discounts.set(d), error: () => undefined });
  }

  createPlan(): void {
    this.planMsg.set('');
    this.api.createPlan(this.newPlan).subscribe({
      next: () => {
        this.addPlanOpen.set(false);
        this.newPlan = { key: '', label_ar: '', label_en: '', price_egp: null };
        this.planBad.set(false);
        this.planMsg.set(this.i18n.en('admin.plan_saved'));
        this.loadPlans();
      },
      error: (err) => {
        this.planBad.set(true);
        this.planMsg.set(err?.error?.error?.message || this.i18n.en('admin.could_not_save'));
      },
    });
  }

  savePlan(p: AdminPlan): void {
    this.planMsg.set('');
    this.api.updatePlan(p.id, p).subscribe({
      next: () => { this.planBad.set(false); this.planMsg.set(this.i18n.en('admin.plan_saved')); this.loadPlans(); },
      error: (err) => {
        this.planBad.set(true);
        this.planMsg.set(err?.error?.error?.message || this.i18n.en('admin.could_not_save'));
      },
    });
  }

  deletePlan(p: AdminPlan): void {
    this.planMsg.set('');
    this.api.deletePlan(p.id).subscribe({
      next: () => { this.planBad.set(false); this.planMsg.set(this.i18n.en('admin.plan_saved')); this.loadPlans(); },
      error: (err) => {
        this.planBad.set(true);
        this.planMsg.set(err?.error?.error?.message || this.i18n.en('admin.could_not_save'));
      },
    });
  }

  createDiscount(): void {
    this.discountMsg.set('');
    this.api.createDiscount(this.newDiscount).subscribe({
      next: () => {
        this.addDiscountOpen.set(false);
        this.newDiscount = { code: '', percent: 10, max_uses: null, expires_at: null };
        this.discountBad.set(false);
        this.discountMsg.set(this.i18n.en('admin.discount_saved'));
        this.loadDiscounts();
      },
      error: (err) => {
        this.discountBad.set(true);
        this.discountMsg.set(err?.error?.error?.message || this.i18n.en('admin.could_not_save'));
      },
    });
  }

  saveDiscount(d: DiscountRow): void {
    this.discountMsg.set('');
    this.api.updateDiscount(d.id, d).subscribe({
      next: () => { this.discountBad.set(false); this.discountMsg.set(this.i18n.en('admin.discount_saved')); this.loadDiscounts(); },
      error: (err) => {
        this.discountBad.set(true);
        this.discountMsg.set(err?.error?.error?.message || this.i18n.en('admin.could_not_save'));
      },
    });
  }

  deleteDiscount(d: DiscountRow): void {
    this.discountMsg.set('');
    this.api.deleteDiscount(d.id).subscribe({
      next: () => { this.discountBad.set(false); this.discountMsg.set(this.i18n.en('admin.discount_saved')); this.loadDiscounts(); },
      error: (err) => {
        this.discountBad.set(true);
        this.discountMsg.set(err?.error?.error?.message || this.i18n.en('admin.could_not_save'));
      },
    });
  }

  dateOnly(value: string | null): string {
    return value ? value.slice(0, 10) : '';
  }

  loadWhatsapp(): void {
    this.api.whatsappSettings().subscribe({
      next: (s) => {
        this.waSettings.set(s);
        this.waProvider = s.provider;
        this.waTestMode = s.test_mode;
        this.waMetaPhoneId = s.meta_phone_number_id ?? '';
        this.waMetaTemplate = s.meta_template_name ?? '';
        this.waMetaLang = s.meta_template_lang ?? 'ar';
        this.waTwilioSid = s.twilio_account_sid ?? '';
        this.waTwilioFrom = s.twilio_from ?? '';
        this.waTtl = s.code_ttl_minutes;
      },
      error: () => undefined,
    });
  }

  saveWhatsapp(): void {
    this.waBusy.set(true);
    this.waMsg.set('');
    this.api.saveWhatsappSettings({
      provider: this.waProvider as 'none' | 'meta' | 'twilio',
      test_mode: this.waTestMode,
      meta_phone_number_id: this.waMetaPhoneId || null,
      meta_template_name: this.waMetaTemplate || null,
      meta_template_lang: this.waMetaLang || null,
      meta_access_token: this.waMetaToken || null,
      twilio_account_sid: this.waTwilioSid || null,
      twilio_auth_token: this.waTwilioToken || null,
      twilio_from: this.waTwilioFrom || null,
      code_ttl_minutes: this.waTtl,
    }).subscribe({
      next: (s) => {
        this.waBusy.set(false);
        this.waSettings.set(s);
        this.waMetaToken = '';
        this.waTwilioToken = '';
        this.waBad.set(false);
        this.waMsg.set(this.i18n.en('admin.sender_saved'));
      },
      error: (err) => {
        this.waBusy.set(false);
        this.waBad.set(true);
        this.waMsg.set(err?.error?.error?.message || this.i18n.en('admin.could_not_save_sender'));
      },
    });
  }

  testWhatsapp(): void {
    this.waBusy.set(true);
    this.waMsg.set('');
    this.api.testWhatsapp(this.waTestNumber).subscribe({
      next: (res) => {
        this.waBusy.set(false);
        this.waBad.set(false);
        const code = res.data?.test_code ? ` (${res.data.test_code})` : '';
        this.waMsg.set(`${res.message}${code}`);
      },
      error: (err) => {
        this.waBusy.set(false);
        this.waBad.set(true);
        this.waMsg.set(err?.error?.message || err?.error?.error?.message || this.i18n.en('admin.could_not_save_sender'));
      },
    });
  }

  loadInbox(): void {
    this.api.inbox(this.inboxFilter()).subscribe({
      next: (r) => { this.inboxItems.set(r.data); this.inboxNew.set(r.new_count); },
      error: () => undefined,
    });
  }

  markInbox(it: InboxItem, status: string): void {
    this.api.markInbox(it.id, status).subscribe({ next: () => this.loadInbox(), error: () => undefined });
  }

  loadAiStatus(): void {
    this.api.aiStatus().subscribe({
      next: (st) => this.aiStatus.set(st),
      error: () => undefined,
    });
  }

  saveAiKey(): void {
    if (!this.aiKeyValue) return;
    this.aiKeyBusy.set(true);
    this.aiKeyMsg.set('');
    this.api.saveAiKey(this.aiKeyProvider, this.aiKeyValue, this.aiKeyModel).subscribe({
      next: () => {
        this.api.testAiKey(this.aiKeyProvider).subscribe({
          next: (res) => {
            this.aiKeyBusy.set(false);
            this.aiKeyBad.set(false);
            const ms = res.result?.latency_ms ? ` (${res.result.latency_ms}ms)` : '';
            this.aiKeyMsg.set(this.i18n.en('admin.key_saved',{ms}));
            this.aiKeyValue = '';
            this.loadAiStatus();
          },
          error: (err) => {
            this.aiKeyBusy.set(false);
            this.aiKeyBad.set(true);
            this.aiKeyMsg.set(err.error?.message || this.i18n.en('admin.saved_but_the_provider_rejected'));
            this.loadAiStatus();
          },
        });
      },
      error: (err) => {
        this.aiKeyBusy.set(false);
        this.aiKeyBad.set(true);
        this.aiKeyMsg.set(err.error?.message || this.i18n.en('admin.could_not_save_the_key'));
      },
    });
  }

  sendChat(): void {
    const text = this.chatInput.trim();
    if (!text || this.chatBusy()) return;
    this.chatInput = '';
    const history = this.chat().slice(-10);
    this.chat.update((c) => [...c, { role: 'user', content: text }]);
    this.chatBusy.set(true);
    this.api.aiChat(text, history).subscribe({
      next: (r) => {
        this.chatBusy.set(false);
        this.chat.update((c) => [...c, { role: 'assistant', content: r.answer }]);
      },
      error: (err) => {
        this.chatBusy.set(false);
        const msg = err.status === 422
          ? this.i18n.en('admin.no_ai_key_is_set')
          : (err.error?.error?.message || this.i18n.en('admin.the_assistant_could_not_answer'));
        this.chat.update((c) => [...c, { role: 'assistant', content: msg }]);
      },
    });
  }

  ngAfterViewInit(): void {
    this.animateIn();
  }

  /** An empty limit means unlimited: the ∞ button clears it, and a number brings it back. */
  toggleUnlimited(p: AdminPlan, field: 'workspaces' | 'seats' | 'platforms' | 'ai_credits'): void {
    const back: Record<string, number> = { workspaces: 10, seats: 3, platforms: 5, ai_credits: 250 };
    (p as unknown as Record<string, number | null>)[field] = (p as unknown as Record<string, number | null>)[field] === null ? back[field] : null;
  }

  planKeys(): string[] {
    return Object.keys(this.overview()?.plans ?? {});
  }

  planLabel(key: string | undefined): string {
    const row = key ? this.overview()?.plans?.[key] : undefined;
    const label = row ? (this.i18n.lang() === 'ar' ? row.label_ar : row.label_en) ?? row.label : undefined;
    return label || key || this.i18n.en('admin.not_set');
  }

  whatsLink(whats: string): string {
    return 'https://wa.me/' + whats.replace(/[^0-9]/g, '');
  }

  activate(a: Agency, plan: string, months: number): void {
    this.error.set('');
    const end = new Date();
    end.setMonth(end.getMonth() + months);
    this.api.updateSubscription(a.id, { plan, status: 'active', current_period_end: end.toISOString() }).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set(this.i18n.en('admin.could_not_activate_the_account')),
    });
  }

  private reduced(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private animateIn(): void {
    if (this.reduced()) return;
    const el = this.host.nativeElement as HTMLElement;
    gsap.from(el.querySelectorAll('.head, .bar'), { y: 14, opacity: 0, duration: 0.45, stagger: 0.08, ease: 'power2.out' });
  }

  private animateKpis(): void {
    const el = this.host.nativeElement as HTMLElement;
    const cards = el.querySelectorAll('.kpi');
    const nums = el.querySelectorAll<HTMLElement>('.n');
    if (this.reduced()) {
      nums.forEach((n) => (n.textContent = n.dataset['n'] ?? '0'));
      return;
    }
    gsap.from(cards, { y: 16, opacity: 0, duration: 0.5, stagger: 0.07, ease: 'power2.out' });
    nums.forEach((n) => {
      const target = Number(n.dataset['n'] ?? 0);
      const o = { v: 0 };
      gsap.to(o, { v: target, duration: 0.9, ease: 'power1.out', onUpdate: () => (n.textContent = String(Math.round(o.v))) });
    });
  }

  private animateRows(): void {
    if (this.reduced()) return;
    const rows = (this.host.nativeElement as HTMLElement).querySelectorAll('.row.item');
    gsap.from(rows, { y: 10, opacity: 0, duration: 0.35, stagger: 0.03, ease: 'power2.out' });
  }

  periodLabel(a: Agency): string {
    const end = a.subscription?.current_period_end;
    if (!end) return this.i18n.en('admin.no_period');
    return new Date(end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  periodClass(a: Agency): string {
    const end = a.subscription?.current_period_end;
    if (!end) return 'none';
    const ms = new Date(end).getTime() - Date.now();
    if (ms < 0) return 'off';
    if (ms < 7 * 24 * 3600 * 1000) return 'due';
    return 'ok';
  }

  /** Extend the paid period from today by the chosen months, keeping plan and payment status. */
  setPeriod(a: Agency, months: number): void {
    this.error.set('');
    const end = new Date();
    end.setMonth(end.getMonth() + months);
    this.api.updateSubscription(a.id, {
      plan: a.subscription?.plan ?? 'starter',
      status: a.subscription?.status ?? 'active',
      current_period_end: end.toISOString(),
    }).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set(this.i18n.en('admin.could_not_set_the_period')),
    });
  }

  pct(n: number, total: number): number {
    return total > 0 ? Math.round((n / total) * 100) : 0;
  }

  clickList(st: SiteAnalytics): { key: string; clicks: number }[] {
    return Object.entries(st.clicks).map(([key, v]) => ({ key, clicks: v.clicks }));
  }

  setDays(d: number): void {
    this.days = d;
    this.loadSite();
  }

  loadSite(): void {
    this.api.siteAnalytics(this.days).subscribe({
      next: (s) => {
        this.site.set(s);
        setTimeout(() => this.animateFunnel());
      },
      error: () => this.error.set(this.i18n.en('admin.could_not_load_landing_page'))
    });
  }

  private animateFunnel(): void {
    const fills = (this.host.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.fill');
    fills.forEach((f) => {
      const w = `${f.dataset['w'] ?? 0}%`;
      if (this.reduced()) f.style.width = w;
      else gsap.to(f, { width: w, duration: 0.8, ease: 'power2.out' });
    });
  }

  refreshOverview(): void {
    this.api.overview().subscribe({
      next: (o) => {
        this.overview.set(o);
        setTimeout(() => this.animateKpis());
      },
      error: () => this.error.set(this.i18n.en('admin.could_not_load_the_overview'))
    });
  }

  load(): void {
    this.loadingAgencies.set(true);
    this.api.agencies(this.query, this.statusFilter).subscribe({
      next: (a) => {
        this.agencies.set(a);
        this.loadingAgencies.set(false);
        setTimeout(() => this.animateRows());
      },
      error: () => { this.loadingAgencies.set(false); this.error.set(this.i18n.en('admin.could_not_load_agencies')); }
    });
  }

  private replace(a: Agency): void {
    this.agencies.update((list) => list.map((x) => (x.id === a.id ? a : x)));
    this.refreshOverview();
  }

  adjustCredits(a: Agency, delta: number, note: string): void {
    this.error.set('');
    if (!delta || !note.trim()) { this.error.set(this.i18n.en('admin.enter_a_credit_amount_and')); return; }
    this.api.adjustCredits(a.id, delta, note.trim()).subscribe({
      next: () => this.load(),
      error: () => this.error.set(this.i18n.en('admin.could_not_adjust_the_credits'))
    });
  }

  save(a: Agency, plan: string, status: string): void {
    this.error.set('');
    this.api.updateSubscription(a.id, { plan, status }).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set(this.i18n.en('admin.could_not_save_the_subscription'))
    });
  }

  toggle(a: Agency): void {
    this.error.set('');
    const suspend = a.account_status === 'active' || !a.account_status;
    this.api.setSuspended(a.id, suspend).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set(this.i18n.en('admin.this_account_cannot_be_changed'))
    });
  }
}
