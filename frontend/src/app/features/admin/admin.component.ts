import { AfterViewInit, Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { gsap } from 'gsap';
import { Agency, AdminService, AiChatMsg, AiStatus, InboxItem, Overview, SiteAnalytics } from './admin.service';

/** Owner admin panel: all agencies, their plan and subscription status. Labels only, no billing. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="admin" #root>
      <div class="head">
        <div>
          <h2>لوحة المالك</h2>
          <p class="sub">كل وكالة على المنصة وخطتها وحالة اشتراكها. الفوترة غير مربوطة: هذه تسميات تضبطها يدوياً.</p>
        </div>
      </div>

      @if (error()) { <div class="err">{{ error() }}</div> }

      @if (overview(); as o) {
        <div class="kpis">
          <div class="kpi"><span class="k">الوكالات</span><strong class="n" [attr.data-n]="o.agencies">0</strong></div>
          <div class="kpi"><span class="k">النشطة</span><strong class="n" [attr.data-n]="o.by_subscription_status['active'] || 0">0</strong></div>
          <div class="kpi"><span class="k">في التجربة</span><strong class="n" [attr.data-n]="o.by_subscription_status['trial'] || 0">0</strong></div>
          <div class="kpi"><span class="k">بلا خطة</span><strong class="n" [attr.data-n]="o.by_subscription_status['none'] || 0">0</strong></div>
          <div class="kpi warn"><span class="k">بانتظار الموافقة</span><strong class="n" [attr.data-n]="o.by_subscription_status['pending'] || 0">0</strong></div>
          <div class="kpi"><span class="k">الحسابات الإعلانية</span><strong class="n" [attr.data-n]="o.connected_ad_accounts">0</strong></div>
        </div>
      }

      @if (site(); as st) {
        <div class="panel">
          <div class="panel-h">
            <h3>صفحة الهبوط، آخر {{ st.days }} يوماً</h3>
            <select [ngModel]="days" (ngModelChange)="setDays($event)">
              <option [ngValue]="7">7 أيام</option><option [ngValue]="30">30 يوماً</option><option [ngValue]="90">90 يوماً</option>
            </select>
          </div>
          @if (!st.tracking_enabled) {
            <p class="err">التتبع متوقف (PLATFORM_TRACKING_ENABLED). الموقع لا يعرض شريطاً ولا يجمع شيئاً. الأرقام أدناه من بيانات سابقة فقط.</p>
          } @else {
            <p class="sub">التتبع يعمل. تُحذف الأحداث بعد {{ st.retention_days }} يوماً.</p>
          }
          <p class="sub">{{ st.visitors }} زائر، {{ st.page_views }} مشاهدة صفحة. {{ st.note }}</p>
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
          <h3>مساعد الذكاء الاصطناعي</h3>
          <button type="button" class="btn" (click)="aiKeyOpen.set(!aiKeyOpen())">
            {{ aiStatus()?.configured ? 'مفتاح API ✓' : 'ضبط مفتاح API' }}
          </button>
        </div>
        <p class="sub">اسأل عن الوكالات والتسجيلات ومسار صفحة الهبوط. يقرأ بيانات الإدارة الحية بأدوات للقراءة فقط ويجيب بالعربية أو الإنجليزية. مفتاح الذكاء الاصطناعي الخاص بك يدفع تكلفة الاستدعاءات.</p>

        @if (aiKeyOpen()) {
          <div class="keyform">
            <select [(ngModel)]="aiKeyProvider">
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="gemini">Gemini</option>
            </select>
            <input type="password" placeholder="مفتاح API" [(ngModel)]="aiKeyValue" autocomplete="off" />
            <input type="text" placeholder="النموذج (اختياري)" [(ngModel)]="aiKeyModel" />
            <button type="button" class="btn go" [disabled]="aiKeyBusy() || !aiKeyValue" (click)="saveAiKey()">{{ aiKeyBusy() ? 'جارٍ الحفظ…' : 'حفظ واختبار' }}</button>
            @if (aiKeyMsg()) { <span class="kmsg" [class.bad]="aiKeyBad()">{{ aiKeyMsg() }}</span> }
          </div>
          <p class="sub">يُحفظ المفتاح مشفّراً في حسابك ولا يظهر مرة أخرى.</p>
        }

        @if (aiStatus() && !aiStatus()!.configured && !aiKeyOpen()) {
          <p class="err">لا يوجد مفتاح ذكاء اصطناعي بعد. اضبط واحداً لاستخدام المساعد.</p>
        }

        <div class="chat">
          @for (m of chat(); track $index) {
            <div class="msg" [class.me]="m.role === 'user'">{{ m.content }}</div>
          }
          @if (chatBusy()) { <div class="msg">…</div> }
        </div>
        <div class="chatbar">
          <input type="text" placeholder="مثال: كم وكالة قيد الانتظار؟ / أي الوكالات تنتهي هذا الأسبوع؟" [(ngModel)]="chatInput" (keydown.enter)="sendChat()" />
          <button type="button" class="btn go" [disabled]="chatBusy() || !chatInput.trim()" (click)="sendChat()">إرسال</button>
        </div>
      </div>

      @if (pending().length) {
        <div class="panel pending">
          <div class="panel-h"><h3>طلبات التسجيل المعلّقة</h3></div>
          <p class="sub">وكالات جديدة طلبت هذه الخطط. تواصل معها على WhatsApp واستلم الدفع ثم فعّل بخطة ومدة. يُفتح الحساب فوراً ويتوقف تلقائياً عند انتهاء المدة.</p>
          @for (a of pending(); track a.id) {
            <div class="prow2">
              <span class="who"><b>{{ a.name }}</b><small>{{ a.email }}</small></span>
              <span class="pw2">الخطة المطلوبة: <b>{{ planLabel(a.subscription?.plan) }}</b></span>
              @if (a.subscription?.whatsapp) {
                <a class="btn whats" [href]="whatsLink(a.subscription!.whatsapp!)" target="_blank" rel="noopener">WhatsApp {{ a.subscription!.whatsapp }}</a>
              }
              <span class="act">
                <select [ngModel]="a.subscription?.plan ?? 'starter'" #pPlan>
                  @for (p of planKeys(); track p) { <option [value]="p">{{ planLabel(p) }}</option> }
                </select>
                <select [ngModel]="1" #pMonths>
                  <option [ngValue]="1">شهر</option><option [ngValue]="2">شهران</option>
                  <option [ngValue]="3">3 أشهر</option><option [ngValue]="6">6 أشهر</option><option [ngValue]="12">12 شهراً</option>
                </select>
                <button type="button" class="btn go" (click)="activate(a, pPlan.value, +pMonths.value)">تفعيل</button>
              </span>
            </div>
          }
        </div>
      }

      <div class="panel">
        <div class="panel-h">
          <h3>الوارد @if (inboxNew() > 0) { <em class="pill due">{{ inboxNew() }} جديد</em> }</h3>
          <select [ngModel]="inboxFilter()" (ngModelChange)="inboxFilter.set($event); loadInbox()">
            <option value="">الكل</option><option value="new">جديد</option><option value="read">مقروء</option><option value="archived">مؤرشف</option>
          </select>
        </div>
        @for (it of inboxItems(); track it.id) {
          <div class="prow2 ibox">
            <span class="pw2"><b>{{ it.type === 'feature_suggestion' ? 'اقتراح ميزة' : 'استعادة كلمة المرور' }}</b><small class="dim">{{ it.created_at | date:'medium' }}</small></span>
            <span class="pw2">{{ it.name || 'مجهول' }}<small class="dim">{{ it.email }}</small></span>
            <span class="pw2 imsg">{{ it.message }}</span>
            <span class="act">
              <em [class]="'pill ' + (it.status === 'new' ? 'due' : it.status === 'read' ? 'ok' : 'none')">{{ it.status }}</em>
              @if (it.status === 'new') { <button type="button" class="btn sm" (click)="markInbox(it, 'read')">تعليم كمقروء</button> }
              @if (it.status !== 'archived') { <button type="button" class="btn sm" (click)="markInbox(it, 'archived')">أرشفة</button> }
            </span>
          </div>
        } @empty {
          <div class="empty">الوارد فارغ.</div>
        }
      </div>

      <div class="bar">
        <input type="search" placeholder="ابحث بالاسم أو البريد" [(ngModel)]="query" (ngModelChange)="load()" />
        <select [(ngModel)]="statusFilter" (ngModelChange)="load()">
          <option value="">كل الحالات</option>
          <option value="none">بلا خطة</option>
          @for (s of overview()?.statuses ?? []; track s) { <option [value]="s">{{ s }}</option> }
        </select>
      </div>

      <div class="table">
        <div class="row hd"><span>الوكالة</span><span>الخطة</span><span>حالة الدفع</span><span>الحسابات الإعلانية</span><span>نهاية المدة</span><span>الوصول</span><span></span></div>
        @for (a of agencies(); track a.id) {
          <div class="row item">
            <span class="who"><b>{{ a.name }}</b><small>{{ a.email }}</small>
              @if (a.subscription?.credits; as c) {
                <small class="cr" data-test="credits">رصيد الذكاء الاصطناعي: @if (c.unlimited) { غير محدود } @else { استُخدم {{ c.used }}، المتبقي {{ c.balance }} }</small>
                <span class="cradj">
                  <input type="number" #crDelta placeholder="+/- رصيد" aria-label="رصيد للإضافة أو الخصم" />
                  <input type="text" #crNote placeholder="السبب" aria-label="السبب" maxlength="300" />
                  <button type="button" class="btn sm" (click)="adjustCredits(a, +crDelta.value, crNote.value); crDelta.value=''; crNote.value=''">تعديل</button>
                </span>
              }
            </span>
            <span>
              <select [ngModel]="a.subscription?.plan ?? ''" (ngModelChange)="save(a, $event, a.subscription?.status ?? 'trial')">
                <option value="" disabled>غير محدد</option>
                @for (p of planKeys(); track p) { <option [value]="p">{{ overview()?.plans?.[p]?.label ?? p }}</option> }
              </select>
            </span>
            <span>
              <select [ngModel]="a.subscription?.status ?? ''" (ngModelChange)="save(a, a.subscription?.plan ?? 'trial', $event)">
                <option value="" disabled>غير محدد</option>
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
                  <option [ngValue]="1">+1 شهر</option><option [ngValue]="2">+2 شهر</option>
                  <option [ngValue]="3">+3 أشهر</option><option [ngValue]="6">+6 أشهر</option><option [ngValue]="12">+12 شهراً</option>
                </select>
                <button type="button" class="btn sm" (click)="setPeriod(a, +rowMonths.value)">تعيين</button>
              </span>
            </span>
            <span><em [class]="'pill ' + (a.account_status === 'active' ? 'ok' : 'off')">{{ a.account_status ?? 'active' }}</em></span>
            <span>
              <button type="button" class="btn" (click)="toggle(a)">{{ a.account_status === 'active' || !a.account_status ? 'إيقاف' : 'إعادة تفعيل' }}</button>
            </span>
          </div>
        } @empty {
          <div class="empty">لا توجد وكالات مطابقة.</div>
        }
      </div>
    </div>
  `,
  styles: [`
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
  private readonly api = inject(AdminService);
  private readonly host = inject(ElementRef<HTMLElement>);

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
            this.aiKeyMsg.set(`تم الحفظ والتحقق${ms}.`);
            this.aiKeyValue = '';
            this.loadAiStatus();
          },
          error: (err) => {
            this.aiKeyBusy.set(false);
            this.aiKeyBad.set(true);
            this.aiKeyMsg.set(err.error?.message || 'تم الحفظ لكن المزوّد رفض المفتاح.');
            this.loadAiStatus();
          },
        });
      },
      error: (err) => {
        this.aiKeyBusy.set(false);
        this.aiKeyBad.set(true);
        this.aiKeyMsg.set(err.error?.message || 'تعذّر حفظ المفتاح.');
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
          ? 'لم يُضبط مفتاح ذكاء اصطناعي بعد. استخدم زر مفتاح API بالأعلى.'
          : (err.error?.error?.message || 'تعذّر على المساعد الرد. حاول مجدداً.');
        this.chat.update((c) => [...c, { role: 'assistant', content: msg }]);
      },
    });
  }

  ngAfterViewInit(): void {
    this.animateIn();
  }

  planKeys(): string[] {
    return Object.keys(this.overview()?.plans ?? {});
  }

  planLabel(key: string | undefined): string {
    return (key && this.overview()?.plans?.[key]?.label) || key || 'غير محدد';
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
      error: () => this.error.set('تعذّر تفعيل الحساب.'),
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
    if (!end) return 'بلا مدة';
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
      error: () => this.error.set('تعذّر تعيين المدة.'),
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
      error: () => this.error.set('تعذّر تحميل أرقام صفحة الهبوط.')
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
      error: () => this.error.set('تعذّر تحميل النظرة العامة.')
    });
  }

  load(): void {
    this.api.agencies(this.query, this.statusFilter).subscribe({
      next: (a) => {
        this.agencies.set(a);
        setTimeout(() => this.animateRows());
      },
      error: () => this.error.set('تعذّر تحميل الوكالات.')
    });
  }

  private replace(a: Agency): void {
    this.agencies.update((list) => list.map((x) => (x.id === a.id ? a : x)));
    this.refreshOverview();
  }

  adjustCredits(a: Agency, delta: number, note: string): void {
    this.error.set('');
    if (!delta || !note.trim()) { this.error.set('أدخل مقدار الرصيد والسبب.'); return; }
    this.api.adjustCredits(a.id, delta, note.trim()).subscribe({
      next: () => this.load(),
      error: () => this.error.set('تعذّر تعديل الرصيد.')
    });
  }

  save(a: Agency, plan: string, status: string): void {
    this.error.set('');
    this.api.updateSubscription(a.id, { plan, status }).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set('تعذّر حفظ الاشتراك.')
    });
  }

  toggle(a: Agency): void {
    this.error.set('');
    const suspend = a.account_status === 'active' || !a.account_status;
    this.api.setSuspended(a.id, suspend).subscribe({
      next: (u) => this.replace(u),
      error: () => this.error.set('لا يمكن تغيير هذا الحساب.')
    });
  }
}
