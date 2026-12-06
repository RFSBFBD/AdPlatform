import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';

export interface AssistantStatus {
  configured: boolean;
  provider: string | null;
  model: string | null;
  source: 'environment' | 'ai_center';
}

export interface AssistantMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  tools: string[];
  created_at: string | null;
}

export interface AssistantConversation {
  id: number;
  title: string;
  message_count: number;
  preview: string;
  updated_at: string | null;
}

export interface AssistantConversationDetail {
  id: number;
  title: string;
  created_at: string | null;
  updated_at: string | null;
  messages: AssistantMessage[];
}

/** The owner's assistant. Every call goes to /platform/assistant, which answers 404 to anyone but the owner. */
@Injectable({ providedIn: 'root' })
export class AdminAssistantService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/v1/platform/assistant';

  status(): Observable<AssistantStatus> {
    return this.http.get<{ data: AssistantStatus }>(`${this.base}/status`).pipe(map((r) => r.data));
  }

  list(): Observable<AssistantConversation[]> {
    return this.http.get<{ data: AssistantConversation[] }>(`${this.base}/conversations`).pipe(map((r) => r.data));
  }

  create(): Observable<{ id: number; title: string }> {
    return this.http.post<{ data: { id: number; title: string } }>(`${this.base}/conversations`, {}).pipe(map((r) => r.data));
  }

  get(id: number): Observable<AssistantConversationDetail> {
    return this.http.get<{ data: AssistantConversationDetail }>(`${this.base}/conversations/${id}`).pipe(map((r) => r.data));
  }

  remove(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/conversations/${id}`);
  }

  send(id: number, message: string): Observable<{ message: AssistantMessage; provider: string; model: string | null }> {
    return this.http
      .post<{ data: { message: AssistantMessage; provider: string; model: string | null } }>(
        `${this.base}/conversations/${id}/messages`,
        { message }
      )
      .pipe(map((r) => r.data));
  }
}
