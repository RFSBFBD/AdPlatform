/**
 * The Operations Research API answers in English. These helpers put its user-facing
 * sentences into the active locale, keyed by the stable check ids where they exist and
 * by pattern where the API only returns free text. Anything unknown is returned as sent,
 * so a new backend message degrades to English instead of disappearing.
 */
import type { Lang } from './i18n.service';

type Pair = [RegExp, string];

const SENTENCES: Pair[] = [
  [/^fewer than two channels pass the data-quality gates/i,
    'أقل من قناتين بتعدّي بوابات جودة البيانات (إنفاق وإيراد، بيانات على كل أيام الفترة، مزامنة خلال 3 أيام، عملة واحدة). مفيش سيناريو اتحسب.'],
  [/^fewer than two channels produced a validated fitted curve/i,
    'أقل من قناتين أنتجوا منحنى مقدَّر صالح، فمفيش سيناريو اتحسب.'],
  [/^assembled from the same gates/i,
    'مجمّعة من نفس البوابات اللي أنتجت التشغيل ده. بتعيد عرض الأدلة بأمانة، ومش مراجعة خارجية ولا بتضيف إثبات من عندها.'],
  [/^assumed response curve/i,
    'منحنى مفترض مش مقدَّر من سجلك: السيناريو توضيحي ومش مقيس.'],
  [/^nothing was filled in/i, 'لم يتم تعبئة أي شيء.'],
  [/^reported-credit selection is not a common business estimate/i,
    'اختيار «فضل منسوب من المنصة» مش تقدير تجاري مشترك. التحسين بين المنصات غير مدعوم في المسار الحالي، ومجموعات المصادر الوصفية مش توصية توزيع.'],
  [/^selection recorded/i,
    'الاختيار مسجّل؛ بوابات المصدر والنموذج والجودة والقيود لسه شغالة.'],
];

const CHECKS: Record<string, string> = {
  units: 'عملة واحدة لكل قناة، فالمبالغ قابلة للمقارنة.',
  data_coverage: 'كل قناة داخلة عندها بيانات كاملة وحديثة في الفترة.',
  objective_source: 'الاختيار مسجّل؛ بوابات المصدر والنموذج والجودة والقيود لسه شغالة.',
  solver: 'لم يتم إنتاج سيناريو، فمفيش حاجة تتعتمد.',
  model_mode: 'منحنى مفترض مش مقدَّر من سجلك: السيناريو توضيحي ومش مقيس.',
};

const LABELS: Record<string, string> = {
  units: 'العملة',
  data_coverage: 'تغطية البيانات',
  objective_source: 'مصدر الهدف',
  solver: 'الحل',
  model_mode: 'نموذج الاستجابة',
};

export function orBackendText(text: string | null | undefined, lang: Lang): string {
  if (!text) return '';
  if (lang !== 'ar') return text;
  const trimmed = text.trim();
  for (const [re, ar] of SENTENCES) if (re.test(trimmed)) return ar;
  return text;
}

export function orCheckLabel(id: string, lang: Lang): string {
  if (lang !== 'ar') return id;
  return LABELS[id] ?? id;
}

export function orCheckText(id: string, detail: string | null | undefined, lang: Lang): string {
  if (lang !== 'ar') return detail ?? '';
  const mapped = CHECKS[id];
  if (mapped) return mapped;
  return orBackendText(detail, lang);
}
