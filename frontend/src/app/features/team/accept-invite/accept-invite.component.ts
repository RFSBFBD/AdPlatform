import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';

interface Invite { email: string; name: string | null; role: string; agency: string | null; }

/** Public page behind a team invitation link: the invitee picks a password and joins the agency. */
@Component({
  selector: 'app-accept-invite',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="box">
      @if (state() === 'loading') { <p>Loading invitation...</p> }
      @if (state() === 'missing') { <p role="alert">This invitation is not valid any more. Ask your agency for a new one.</p> }
      @if (state() === 'done') { <p data-test="done">Your account is ready. <a href="/login">Sign in</a></p> }
      @if (state() === 'form' && invite(); as i) {
        <h1>Join {{ i.agency || 'the agency' }}</h1>
        <p>You are invited as <strong>{{ i.role === 'Agency' ? 'Manager' : i.role }}</strong> with the email {{ i.email }}.</p>
        <form (ngSubmit)="accept()">
          <input name="name" [(ngModel)]="name" placeholder="Your name" required maxlength="150" />
          <input name="password" type="password" [(ngModel)]="password" placeholder="Password (12+ chars, upper and lower case, a number, a symbol)" required minlength="12" autocomplete="new-password" />
          <button type="submit" [disabled]="busy() || !name.trim() || !strongPassword(password)">Create my account</button>
        </form>
        @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
      }
    </main>
  `,
  styles: [`
    .box { max-width: 420px; margin: 8vh auto; padding: 24px; display: grid; gap: 12px; font-family: inherit; }
    form { display: grid; gap: 10px; }
    .err { color: #b42318; }
  `]
})
export class AcceptInviteComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly route = inject(ActivatedRoute);
  readonly state = signal<'loading' | 'form' | 'missing' | 'done'>('loading');
  readonly invite = signal<Invite | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  name = '';
  password = '';

  /** Mirrors the API rule: 12 characters, upper and lower case, a digit and a symbol. */
  strongPassword(value: string): boolean {
    return value.length >= 12 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value);
  }
  private token = '';

  ngOnInit(): void {
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    this.http.get<{ data: Invite }>(`/api/v1/team/invitations/${encodeURIComponent(this.token)}`).subscribe({
      next: r => { this.invite.set(r.data); this.name = r.data.name ?? ''; this.state.set('form'); },
      error: () => this.state.set('missing')
    });
  }

  accept(): void {
    this.busy.set(true); this.error.set('');
    this.http.post(`/api/v1/team/invitations/${encodeURIComponent(this.token)}/accept`, { name: this.name.trim(), password: this.password }).subscribe({
      next: () => { this.busy.set(false); this.state.set('done'); },
      error: e => { this.busy.set(false); this.error.set(e?.error?.error?.message || e?.error?.message || 'Could not create the account.'); }
    });
  }
}
