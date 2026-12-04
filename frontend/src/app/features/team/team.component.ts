import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ClientWorkspaceService } from '../../core/services/client-workspace.service';
import { PlanUsageComponent } from '../../shared/components/plan-usage/plan-usage.component';

export interface TeamMember { id: number; name: string; email: string; status: string; role: string | null; client_ids: number[]; }
export interface TeamInvitation { id: number; email: string; name: string | null; role: string; client_ids: number[]; expires_at: string; }
interface TeamData {
  owner: { id: number; name: string; email: string };
  members: TeamMember[]; invitations: TeamInvitation[]; roles: string[];
  seats: { limit: number | null; used: number };
}

export const ROLE_HELP: Record<string, string> = {
  Agency: 'مدير: يربط الحسابات ويزامن ويستخدم الذكاء الاصطناعي ويرى التقارير',
  Analyst: 'محلل: يرى التقارير ويزامن البيانات',
  Viewer: 'مشاهد: يرى التقارير فقط',
};

/** The agency's own team: invite people, set their role, and limit them to chosen client workspaces. */
@Component({
  selector: 'app-team-feature',
  standalone: true,
  imports: [CommonModule, FormsModule, PlanUsageComponent],
  template: `
    <section class="team">
      @if (forbidden()) {
        <p class="hint" role="alert">مالك الوكالة فقط يستطيع إدارة الفريق.</p>
      } @else {
      <p class="hint">أضف أشخاصاً إلى وكالتك. كل شخص يسجّل الدخول بحسابه ويرى مساحات العملاء التي تمنحها له فقط.</p>
      @if (data(); as d) {
        <p class="seats" data-test="seats">
          المقاعد: {{ d.seats.used }} من {{ d.seats.limit ?? 'غير محدود' }} مستخدمة (أنت والأعضاء والدعوات المفتوحة).
        </p>

        <form class="add" (ngSubmit)="invite()">
          <input name="email" type="email" [(ngModel)]="email" placeholder="البريد الإلكتروني" required maxlength="190" />
          <input name="name" [(ngModel)]="name" placeholder="الاسم (اختياري)" maxlength="150" />
          <select name="role" [(ngModel)]="role">
            @for (r of d.roles; track r) { <option [value]="r">{{ roleHelp(r) }}</option> }
          </select>
          <button type="submit" [disabled]="!email.trim() || busy()">إنشاء دعوة</button>
        </form>
        @if (workspace.clients().length) {
          <fieldset class="clients">
            <legend>مساحات العملاء للشخص الجديد (بدون تحديد = كل العملاء)</legend>
            @for (c of workspace.clients(); track c.id) {
              <label><input type="checkbox" [checked]="picked().includes(c.id)" (change)="toggle(c.id)" /> {{ c.name }}</label>
            }
          </fieldset>
        }
        @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
        @if (link()) {
          <p class="ok" data-test="invite-link">
            الدعوة جاهزة. لا يُرسل بريد: انسخ هذا الرابط وأرسله إلى {{ lastEmail() }} (صالح 7 أيام، يظهر مرة واحدة):
            <code>{{ link() }}</code>
          </p>
        }

        <h3>الفريق</h3>
        <div class="row"><strong>{{ d.owner.name }}</strong><span>{{ d.owner.email }} · المالك (أنت)</span></div>
        @for (m of d.members; track m.id) {
          <div class="row" data-test="member">
            <strong>{{ m.name }}</strong>
            <span>{{ m.email }} · {{ statusName(m.status) }} · {{ scope(m.client_ids) }}</span>
            <select [ngModel]="m.role" (ngModelChange)="setRole(m, $event)" [name]="'role' + m.id" [disabled]="busy()">
              @for (r of d.roles; track r) { <option [value]="r">{{ roleName(r) }}</option> }
            </select>
            <button type="button" (click)="toggleStatus(m)" [disabled]="busy()">{{ m.status === 'active' ? 'إيقاف' : 'إعادة تفعيل' }}</button>
            <button type="button" (click)="remove(m)" [disabled]="busy()">إزالة</button>
          </div>
        } @empty {
          <p class="hint">لا يوجد أعضاء في الفريق بعد.</p>
        }

        @if (d.invitations.length) {
          <h3>دعوات معلّقة</h3>
          @for (i of d.invitations; track i.id) {
            <div class="row" data-test="invitation">
              <strong>{{ i.email }}</strong>
              <span>{{ roleName(i.role) }} · {{ scope(i.client_ids) }} · تنتهي {{ i.expires_at | date: 'mediumDate' }}</span>
              <button type="button" (click)="revoke(i)" [disabled]="busy()">إلغاء</button>
            </div>
          }
        }
      } @else if (loading()) {
        <p class="hint">جارٍ تحميل الفريق...</p>
      }
      }
      <app-plan-usage section="limits"></app-plan-usage>
    </section>
  `,
  styles: [`
    .team { display: grid; gap: 12px; max-width: 820px; }
    .add, .clients { display: flex; gap: 8px; flex-wrap: wrap; }
    .clients { border: 1px solid var(--border, #e4e7ec); padding: 8px 12px; border-radius: 8px; }
    .row { display: flex; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--border, #e4e7ec); flex-wrap: wrap; }
    .row span { flex: 1; opacity: .75; }
    .hint, .seats { opacity: .75; margin: 0; }
    .err { color: #b42318; margin: 0; }
    .ok { color: #067647; margin: 0; word-break: break-all; }
  `]
})
export class TeamFeatureComponent implements OnInit {
  private readonly http = inject(HttpClient);
  readonly workspace = inject(ClientWorkspaceService);
  readonly data = signal<TeamData | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly forbidden = signal(false);
  readonly error = signal('');
  readonly link = signal('');
  readonly lastEmail = signal('');
  readonly picked = signal<number[]>([]);
  email = '';
  name = '';
  role = 'Analyst';

  ngOnInit(): void {
    this.workspace.load();
    this.load();
  }

  roleHelp(r: string): string { return ROLE_HELP[r] ?? r; }

  scope(ids: number[]): string {
    if (!ids?.length) return 'كل العملاء';
    const names = this.workspace.clients().filter(c => ids.includes(c.id)).map(c => c.name);
    return names.length ? names.join(', ') : `${ids.length} client(s)`;
  }

  toggle(id: number): void {
    this.picked.update(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  }

  load(): void {
    this.http.get<{ success: boolean; data: TeamData }>('/api/v1/team').subscribe({
      next: r => { this.data.set(r.data); this.loading.set(false); },
      error: e => { this.loading.set(false); if (e?.status === 403) this.forbidden.set(true); else this.error.set(this.msg(e)); }
    });
  }

  private msg(e: any): string {
    return e?.error?.error?.message || 'حدث خطأ. حاول مرة أخرى.';
  }

  invite(): void {
    this.busy.set(true); this.error.set(''); this.link.set('');
    const body = { email: this.email.trim(), name: this.name.trim() || null, role: this.role, client_ids: this.picked() };
    this.http.post<{ data: { path: string; email: string } }>('/api/v1/team/invitations', body).subscribe({
      next: r => {
        this.link.set(location.origin + r.data.path);
        this.lastEmail.set(r.data.email);
        this.email = ''; this.name = ''; this.picked.set([]); this.busy.set(false); this.load();
      },
      error: e => { this.error.set(this.msg(e)); this.busy.set(false); }
    });
  }

  private act(req: import('rxjs').Observable<unknown>): void {
    this.busy.set(true); this.error.set('');
    req.subscribe({ next: () => { this.busy.set(false); this.load(); }, error: e => { this.error.set(this.msg(e)); this.busy.set(false); this.load(); } });
  }

  setRole(m: TeamMember, role: string): void { this.act(this.http.put(`/api/v1/team/members/${m.id}`, { role })); }
  toggleStatus(m: TeamMember): void { this.act(this.http.put(`/api/v1/team/members/${m.id}`, { status: m.status === 'active' ? 'suspended' : 'active' })); }
  roleName(r: string): string { return ({ Agency: 'مدير', Analyst: 'محلل', Viewer: 'مشاهد' } as Record<string, string>)[r] ?? r; }
  statusName(s: string): string { return ({ active: 'نشط', suspended: 'موقوف' } as Record<string, string>)[s] ?? s; }

  remove(m: TeamMember): void { if (confirm(`إزالة ${m.name} من فريقك؟`)) this.act(this.http.delete(`/api/v1/team/members/${m.id}`)); }
  revoke(i: TeamInvitation): void { this.act(this.http.delete(`/api/v1/team/invitations/${i.id}`)); }
}
