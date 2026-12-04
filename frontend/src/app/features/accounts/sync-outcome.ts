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
      return { kind: 'unknown', records: null, message: 'أفاد الخادم بالاكتمال لكنه لم يذكر عدد السجلات.' };
    }
    if (run.status === 'failed') {
      return { kind: 'failed', records: null, message: `فشلت: ${run.error_message || 'لم تصل رسالة خطأ'}` };
    }
    if (run.status === 'pending' || run.status === 'running') {
      return { kind: 'pending', records: null, message: `لم تنتهِ بعد (الحالة: ${run.status}). عدد السجلات غير متاح.` };
    }
    return { kind: 'unknown', records: null, message: `حالة مزامنة غير معروفة: ${String(run.status)}.` };
  }
  if (httpStatus === 202 || body?.status === 'queued') {
    return { kind: 'queued', records: null, message: 'في الانتظار. لم تعمل المزامنة بعد ولم تُعالج أي سجلات.' };
  }
  return { kind: 'unknown', records: null, message: 'لم يُرجع الخادم نتيجة المزامنة، لذلك لا نعلن النجاح.' };
}

export const SYNC_PILL: Record<SyncKind | 'running', string> = {
  running: 'بانتظار الرد...',
  completed: 'اكتملت المزامنة',
  failed: 'فشلت المزامنة',
  queued: 'في الانتظار ولم تعمل بعد',
  pending: 'لم تنتهِ',
  unknown: 'النتيجة غير معروفة',
};
