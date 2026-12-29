// Oznake staršev so v imenovalniku (Mama, Oče, Ana). Za stavke, kot sta »pri mami« ali »k očetu«,
// znane oznake sklanjamo; za imena, ki jih ne znamo sklanjati, uporabimo »drugi starš (Ana)«.
const KNOWN: Record<string, { mestnik: string; dajalnik: string }> = {
  mama: { mestnik: 'mami', dajalnik: 'mami' },
  mami: { mestnik: 'mami', dajalnik: 'mami' },
  mamica: { mestnik: 'mamici', dajalnik: 'mamici' },
  mati: { mestnik: 'materi', dajalnik: 'materi' },
  oče: { mestnik: 'očetu', dajalnik: 'očetu' },
  oce: { mestnik: 'očetu', dajalnik: 'očetu' },
  ati: { mestnik: 'atiju', dajalnik: 'atiju' },
  oči: { mestnik: 'očiju', dajalnik: 'očiju' },
  babica: { mestnik: 'babici', dajalnik: 'babici' },
  babi: { mestnik: 'babi', dajalnik: 'babi' },
  dedek: { mestnik: 'dedku', dajalnik: 'dedku' },
  dedi: { mestnik: 'dediju', dajalnik: 'dediju' },
};

const known = (label: string) => KNOWN[label.trim().toLowerCase()];

/** »pri mami«, »pri očetu«, sicer »pri drugem staršu (Ana)«. */
export function pri(label: string): string {
  const k = known(label);
  return k ? `pri ${k.mestnik}` : `pri drugem staršu (${label})`;
}

/** »k mami«, »k očetu«, sicer »k drugemu staršu (Ana)«. */
export function k(label: string): string {
  const x = known(label);
  return x ? `k ${x.dajalnik}` : `k drugemu staršu (${label})`;
}

/** Velika začetnica za začetek gumba ali naslova: »Pri mami«. */
export const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
