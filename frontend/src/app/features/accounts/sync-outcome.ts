import { TPipe } from '../../core/i18n/t.pipe';
import { tr } from '../../core/i18n/i18n.service';
export type SyncKind = 'completed' | 'failed' | 'queued' | 'pending' | 'unknown';

export interface SyncOutcome {
  kind: SyncKind;
  /** Real records_processed from the server. null unless the run completed. */
  records: number | null;
  message: string;
}

/** Turns a sync response into an honest outcome. Success is only claimed for status=completed. */
export function classifySync(httpStatus: number | null, body: any): SyncOutcome {
  const run = body?.sync_run;
  if (run && typeof run.status === 'string') {
    if (run.status === 'completed') {
      const n = Number(run.records_processed);
      if (Number.isFinite(n) && n >= 0) {
        return { kind: 'completed', records: n, message: `اكتملت. تمت معالجة ${n} سجلاً.` };
      }
      return { kind: 'unknown', records: null, message: tr('accounts.the_server_said_completed_but') };
    }
    if (run.status === 'failed') {
      return { kind: 'failed', records: null, message: `فشلت: ${run.error_message || tr('accounts.no_error_message_was_returned')}` };
    }
    if (run.status === 'pending' || run.status === 'running') {
      return { kind: 'pending', records: null, message: `لم تنتهِ بعد (الحالة: ${run.status}). عدد السجلات غير متاح.` };
    }
    return { kind: 'unknown', records: null, message: `حالة مزامنة غير معروفة: ${String(run.status)}.` };
  }
  if (httpStatus === 202 || body?.status === 'queued') {
    return { kind: 'queued', records: null, message: tr('accounts.queued_the_sync_has_not') };
  }
  return { kind: 'unknown', records: null, message: tr('accounts.the_server_did_not_return_2') };
}

export const SYNC_PILL: Record<SyncKind | 'running', string> = {
  running: tr('accounts.waiting_for_response'),
  completed: tr('accounts.sync_completed'),
  failed: tr('accounts.sync_failed'),
  queued: tr('accounts.queued_not_run_yet'),
  pending: tr('accounts.not_finished'),
  unknown: tr('accounts.result_unknown'),
};
