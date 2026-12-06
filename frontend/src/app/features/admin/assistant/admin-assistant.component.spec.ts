import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AdminAssistantChatComponent } from './admin-assistant.component';

describe('AdminAssistantChatComponent', () => {
  const setup = () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    return TestBed.createComponent(AdminAssistantChatComponent);
  };

  const flushInitial = (http: HttpTestingController, configured = true) => {
    http.expectOne('/api/v1/platform/assistant/status').flush({
      success: true,
      data: { configured, provider: configured ? 'gemini' : null, model: configured ? 'gemini-2.0-flash' : null, source: 'environment' },
    });
    http.expectOne('/api/v1/platform/assistant/conversations').flush({ success: true, data: [] });
  };

  it('tells the owner when no AI provider is connected', () => {
    const fixture = setup();
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    flushInitial(http, false);
    fixture.detectChanges();

    const notice = fixture.nativeElement.querySelector('[data-test="not-configured"]');
    expect(notice).toBeTruthy();
    expect(notice.textContent).toContain('ASSISTANT_PROVIDER');
    http.verify();
  });

  it('retries the status call once when the first one fails', async () => {
    const fixture = setup();
    fixture.componentInstance.statusRetryDelayMs = 0;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/v1/platform/assistant/status').error(new ProgressEvent('error'));
    http.expectOne('/api/v1/platform/assistant/conversations').flush({ success: true, data: [] });

    await new Promise((r) => setTimeout(r, 20));
    http.expectOne('/api/v1/platform/assistant/status').flush({
      success: true,
      data: { configured: false, provider: null, model: null, source: 'ai_center' },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-test="not-configured"]')).toBeTruthy();
    http.verify();
  });

  it('sends a question, opens a conversation, and shows the answer with the tools it used', () => {
    const fixture = setup();
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    flushInitial(http);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.draft = 'كم وكالة عندي؟';
    component.send();

    http.expectOne('/api/v1/platform/assistant/conversations').flush({ success: true, data: { id: 7, title: 'محادثة جديدة' } }, { status: 201, statusText: 'Created' });

    const post = http.expectOne('/api/v1/platform/assistant/conversations/7/messages');
    expect(post.request.body).toEqual({ message: 'كم وكالة عندي؟' });
    post.flush({
      success: true,
      data: {
        conversation_id: 7,
        title: 'كم وكالة عندي؟',
        message: { id: 2, role: 'assistant', content: 'عندك 12 وكالة.', tools: ['platform_overview'], created_at: null },
        provider: 'gemini',
        model: 'gemini-2.0-flash',
      },
    });
    http.expectOne('/api/v1/platform/assistant/conversations').flush({ success: true, data: [{ id: 7, title: 'كم وكالة عندي؟', message_count: 2, preview: 'عندك 12 وكالة.', updated_at: null }] });
    fixture.detectChanges();

    expect(component.messages().length).toBe(2);
    expect(component.messages()[1].content).toBe('عندك 12 وكالة.');
    const tools = fixture.nativeElement.querySelector('[data-test="tools"]');
    expect(tools.textContent).toContain('platform_overview');
    expect(fixture.nativeElement.querySelector('[data-test="model-tag"]').textContent).toContain('gemini');
    http.verify();
  });

  it('keeps the question when the endpoint refuses, and shows the reason', () => {
    const fixture = setup();
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    flushInitial(http);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.draft = 'مين قرب يخلص؟';
    component.send();

    http.expectOne('/api/v1/platform/assistant/conversations').flush({ success: true, data: { id: 9, title: 'x' } }, { status: 201, statusText: 'Created' });
    http.expectOne('/api/v1/platform/assistant/conversations/9/messages').flush(
      { success: false, error: { code: 'AI_NOT_CONFIGURED', message: 'No AI provider is connected yet.' } },
      { status: 422, statusText: 'Unprocessable' }
    );
    fixture.detectChanges();

    expect(component.busy()).toBe(false);
    expect(component.messages().length).toBe(0);
    expect(component.draft).toBe('مين قرب يخلص؟');
    expect(fixture.nativeElement.querySelector('[data-test="error"]').textContent).toContain('No AI provider is connected yet.');
    http.verify();
  });
});
