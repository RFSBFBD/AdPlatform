/**
 * The Operations Research API answers in English. These helpers put its user-facing
 * sentences into the active locale. Where the API mixes an English sentence into a
 * localized string, only the English run is replaced and the rest is kept.
 */
import type { Lang } from './i18n.service';

/** [English sentence start, Arabic replacement] */
const SENTENCES: [string, string][] = [
  ['fewer than two channels pass the data-quality gates',
    'أقل من قناتين بتعدّي بوابات جودة البيانات (إنفاق وإيراد، بيانات على كل أيام الفترة، مزامنة خلال 3 أيام، عملة واحدة). مفيش سيناريو اتحسب.'],
  ['fewer than two channels produced a validated fitted curve',
    'أقل من قناتين أنتجوا منحنى مقدَّر صالح، فمفيش سيناريو اتحسب.'],
  ['assembled from the same gates',
    'مجمّعة من نفس البوابات اللي أنتجت التشغيل ده. بتعيد عرض الأدلة بأمانة، ومش مراجعة خارجية ولا بتضيف إثبات من عندها.'],
  ['assumed response curve',
    'منحنى مفترض مش مقدَّر من سجلك: السيناريو توضيحي ومش مقيس.'],
  ['reported-credit selection is not a common business estim',
    'اختيار «فضل منسوب من المنصة» مش تقدير تجاري مشترك. التحسين بين المنصات غير مدعوم في المسار الحالي، ومجموعات المصادر الوصفية مش توصية توزيع.'],
  ['selection recorded',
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

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function orBackendText(text: string | null | undefined, lang: Lang): string {
  if (!text) return '';
  if (lang !== 'ar') return text;
  let out = text;
  for (const [en, ar] of SENTENCES) {
    // The English run ends where the API switches to Arabic, so a mixed string keeps its Arabic part.
    out = out.replace(new RegExp(escape(en) + '[^\\u0600-\\u06FF]*', 'i'), ar);
  }
  return out;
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
