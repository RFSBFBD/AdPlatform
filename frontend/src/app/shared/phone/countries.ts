/** Arab-world dial codes, with the national-number length each one actually uses. */
export interface PhoneCountry {
  code: string;
  dial: string;
  ar: string;
  en: string;
  /** Digits in the national number, after the country code and without a leading zero. */
  min: number;
  max: number;
}

export const ARAB_COUNTRIES: PhoneCountry[] = [
  { code: 'EG', dial: '+20', ar: 'مصر', en: 'Egypt', min: 10, max: 10 },
  { code: 'SA', dial: '+966', ar: 'السعودية', en: 'Saudi Arabia', min: 9, max: 9 },
  { code: 'AE', dial: '+971', ar: 'الإمارات', en: 'United Arab Emirates', min: 9, max: 9 },
  { code: 'KW', dial: '+965', ar: 'الكويت', en: 'Kuwait', min: 8, max: 8 },
  { code: 'QA', dial: '+974', ar: 'قطر', en: 'Qatar', min: 8, max: 8 },
  { code: 'BH', dial: '+973', ar: 'البحرين', en: 'Bahrain', min: 8, max: 8 },
  { code: 'OM', dial: '+968', ar: 'عمان', en: 'Oman', min: 8, max: 8 },
  { code: 'JO', dial: '+962', ar: 'الأردن', en: 'Jordan', min: 9, max: 9 },
  { code: 'LB', dial: '+961', ar: 'لبنان', en: 'Lebanon', min: 7, max: 8 },
  { code: 'IQ', dial: '+964', ar: 'العراق', en: 'Iraq', min: 10, max: 10 },
  { code: 'SY', dial: '+963', ar: 'سوريا', en: 'Syria', min: 9, max: 9 },
  { code: 'PS', dial: '+970', ar: 'فلسطين', en: 'Palestine', min: 9, max: 9 },
  { code: 'YE', dial: '+967', ar: 'اليمن', en: 'Yemen', min: 9, max: 9 },
  { code: 'SD', dial: '+249', ar: 'السودان', en: 'Sudan', min: 9, max: 9 },
  { code: 'LY', dial: '+218', ar: 'ليبيا', en: 'Libya', min: 9, max: 9 },
  { code: 'TN', dial: '+216', ar: 'تونس', en: 'Tunisia', min: 8, max: 8 },
  { code: 'DZ', dial: '+213', ar: 'الجزائر', en: 'Algeria', min: 9, max: 9 },
  { code: 'MA', dial: '+212', ar: 'المغرب', en: 'Morocco', min: 9, max: 9 },
  { code: 'MR', dial: '+222', ar: 'موريتانيا', en: 'Mauritania', min: 8, max: 8 },
  { code: 'SO', dial: '+252', ar: 'الصومال', en: 'Somalia', min: 8, max: 9 },
  { code: 'DJ', dial: '+253', ar: 'جيبوتي', en: 'Djibouti', min: 8, max: 8 },
  { code: 'KM', dial: '+269', ar: 'جزر القمر', en: 'Comoros', min: 7, max: 7 },
];

export function countryByCode(code: string): PhoneCountry {
  return ARAB_COUNTRIES.find((c) => c.code === code) ?? ARAB_COUNTRIES[0];
}

/** Digits only, leading zeros dropped: what the user typed as a national number. */
export function nationalDigits(value: string): string {
  return String(value ?? '').replace(/\D/g, '').replace(/^0+/, '');
}

/** The stored form: dial code + national digits, no spaces. */
export function toE164(dial: string, value: string): string {
  return `${dial}${nationalDigits(value)}`;
}
