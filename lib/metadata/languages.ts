// Language detection from standard ISO codes returned by metadata providers.
// MusicBrainz uses ISO 639-3 (e.g. "tam"), TMDB uses ISO 639-1 (e.g. "ta").
// This is a standard code→name mapping, not song-specific data.

const ISO_639_3_TO_NAME: Record<string, string> = {
  tam: 'Tamil',
  tel: 'Telugu',
  hin: 'Hindi',
  mal: 'Malayalam',
  kan: 'Kannada',
  ben: 'Bengali',
  mar: 'Marathi',
  pan: 'Punjabi',
  urd: 'Urdu',
  nep: 'Nepali',
  san: 'Sanskrit',
  eng: 'English',
  spa: 'Spanish',
  ara: 'Arabic',
  por: 'Portuguese',
  rus: 'Russian',
  kor: 'Korean',
  jpn: 'Japanese',
  zho: 'Chinese',
  deu: 'German',
  fra: 'French',
  ita: 'Italian',
  tha: 'Thai',
  tgl: 'Filipino',
  ind: 'Indonesian',
};

const ISO_639_1_TO_NAME: Record<string, string> = {
  ta: 'Tamil',
  te: 'Telugu',
  hi: 'Hindi',
  ml: 'Malayalam',
  kn: 'Kannada',
  bn: 'Bengali',
  mr: 'Marathi',
  pa: 'Punjabi',
  ur: 'Urdu',
  ne: 'Nepali',
  sa: 'Sanskrit',
  en: 'English',
  es: 'Spanish',
  ar: 'Arabic',
  pt: 'Portuguese',
  ru: 'Russian',
  ko: 'Korean',
  ja: 'Japanese',
  zh: 'Chinese',
  de: 'German',
  fr: 'French',
  it: 'Italian',
  th: 'Thai',
  tl: 'Filipino',
  id: 'Indonesian',
};

/** Map either ISO 639-3 or ISO 639-1 to a display language name. */
export function languageNameFromCode(code: string | null | undefined): string | undefined {
  if (!code) return undefined;
  const c = code.trim().toLowerCase();
  return ISO_639_3_TO_NAME[c] ?? ISO_639_1_TO_NAME[c] ?? undefined;
}