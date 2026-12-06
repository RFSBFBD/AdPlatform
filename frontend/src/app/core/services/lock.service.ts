import { Injectable, signal } from '@angular/core';

export interface LockState {
  code: string;
  message: string;
  whatsapp: string;
}

/**
 * The server's answer when an account may no longer use the API (trial run out,
 * subscription ended or canceled, account suspended). The API is the only source
 * of this state: the screen exists to explain a refusal that already happened.
 */
@Injectable({ providedIn: 'root' })
export class LockService {
  readonly state = signal<LockState | null>(null);

  set(state: LockState): void { this.state.set(state); }
  clear(): void { this.state.set(null); }
}
