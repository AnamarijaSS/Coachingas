// Preprosto opozorilo na ton sporočila. Ne preprečuje pošiljanja, samo opozori.

// JavaScriptov \b ne pozna šumnikov, zato meje besed določimo z lastnim razredom črk
// (brez \p{L}, ki ga vsi pogoni JavaScripta na telefonih ne podpirajo).
const L = '[A-Za-zČŠŽĆĐčšžćđ]';
const words = (src: string) => new RegExp(`(?<!${L})(?:${src.replace(/@/g, L)})(?!${L})`, 'i');

const PATTERNS: { re: RegExp; why: string }[] = [
  { re: words('vedno|nikoli|spet|zopet|ves čas'), why: 'Posplošitve (»vedno«, »nikoli«, »spet«) drugi starš pogosto bere kot napad.' },
  { re: words('kriv[aio]?|krivda'), why: 'Iskanje krivde odpre prepir namesto rešitve.' },
  { re: words('neodgovorn@*|nesposobn@*|sebičn@*|lažnjiv@*|lažeš|lažnivec'), why: 'Oznake osebnosti prizadenejo in ne rešijo težave.' },
  { re: words('idiot@*|bedak@*|kreten@*|norec|nora|nor'), why: 'Žaljivka bo ostala v zapisu in jo lahko bere tudi tretja oseba.' },
  { re: /!{2,}|\?{2,}/, why: 'Več klicajev ali vprašajev zveni kot vpitje.' },
];

export type ToneResult = { ok: true } | { ok: false; reasons: string[] };

export function checkTone(text: string): ToneResult {
  const reasons = PATTERNS.filter((p) => p.re.test(text)).map((p) => p.why);
  const letters = text.replace(/[^A-Za-zČŠŽčšž]/g, '');
  if (letters.length >= 12 && letters === letters.toUpperCase()) {
    reasons.push('Besedilo z velikimi črkami zveni kot vpitje.');
  }
  return reasons.length ? { ok: false, reasons } : { ok: true };
}
