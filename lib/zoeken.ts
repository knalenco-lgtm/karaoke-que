/**
 * Het zoeken in de catalogus (fase 22.1 van de Showcomposer, na de avond van 29 november 2026).
 * Zonder imports, zodat `scripts/test-zoek.mjs` dit bestand rechtstreeks kan testen.
 *
 * - Hoofdletters, accenten en leestekens tellen niet: "ymca", "Y.M.C.A." en "y m c a" zijn hetzelfde
 *   (losse letters achter elkaar worden één woord), "dont" vindt "Don't", "blof" vindt "BLØF".
 * - De hele catalogus wordt doorzocht en daarna pas gesorteerd (eerder stopte het zoeken na 500
 *   treffers in alfabetische volgorde).
 * - Tikfouten: een woord mag één letter afwijken (vanaf 4 letters), twee vanaf 8 letters.
 * - Titel en artiest door elkaar; de beste overeenkomst bovenaan.
 */

/** [id, titel, artiest, vlag, jaar]: het jaar (0 = onbekend) zet bij gelijke stand het origineel voor de covers; vlag "n" Nederlands, "e" Engels, "c" community (met taal erachter), anders "". */
export type Rij = [string, string, string, string?, number?];

export interface Gevonden {
  id: string;
  titel: string;
  artiest: string;
  community?: true;
}

const LETTERS: Record<string, string> = { ø: 'o', æ: 'ae', œ: 'oe', ß: 'ss', đ: 'd', ð: 'd', ł: 'l', þ: 'th', ı: 'i' };

/** Kleine letters, zonder accenten en leestekens; losse letters achter elkaar worden één woord. */
export function normalize(input: string): string {
  const woorden = input
    .toLowerCase()
    .replace(/[øæœßđðłþı]/g, (c) => LETTERS[c] ?? c)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    // P!nk en A$AP: een teken midden in een woord dat voor een letter staat.
    .replace(/(?<=[a-z])!(?=[a-z])/g, 'i')
    .replace(/(?<=[a-z])\$(?=[a-z])/g, 's')
    // Een apostrof hoort bij het woord: "don't" wordt "dont".
    .replace(/['’‘`´]/g, '')
    .replace(/&/g, ' en ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  // Y.M.C.A. en "y m c a": losse letters achter elkaar zijn samen één woord.
  const uit: string[] = [];
  let los = '';
  for (const w of woorden) {
    if (w.length === 1 && /[a-z]/.test(w)) {
      los += w;
      continue;
    }
    if (los) uit.push(los);
    los = '';
    uit.push(w);
  }
  if (los) uit.push(los);
  return uit.join(' ');
}

/** Bewerkingsafstand (met verwisselde buren als één fout), hoogstens `max`; anders `max + 1`. */
export function afstand(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let vorigVorig: number[] = [];
  let vorig = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nu = [i];
    let laagste = i;
    for (let j = 1; j <= b.length; j++) {
      const kost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(vorig[j] + 1, nu[j - 1] + 1, vorig[j - 1] + kost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, vorigVorig[j - 2] + 1);
      nu[j] = v;
      if (v < laagste) laagste = v;
    }
    if (laagste > max) return max + 1;
    vorigVorig = vorig;
    vorig = nu;
  }
  return vorig[b.length];
}

/** Hoeveel fouten een woord van deze lengte mag hebben. */
function fouten(lengte: number): number {
  return lengte >= 10 ? 3 : lengte >= 6 ? 2 : lengte >= 4 ? 1 : 0;
}

/** Hoe een woord klinkt: wie op het gehoor spelt ("rapsodie", "bakstreet", "kwien") komt op dezelfde sleutel uit. */
export function klank(woord: string): string {
  return woord
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu/g, 'kw')
    .replace(/x/g, 'ks')
    .replace(/ij|ei|ey|ie|ee|ea/g, 'y')
    .replace(/ou/g, 'au')
    .replace(/[rtg]h/g, (m) => m[0])
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/z/g, 's')
    .replace(/v/g, 'f')
    .replace(/i/g, 'y')
    .replace(/(.)\1+/g, '$1');
}

interface Regel {
  rij: Rij;
  /** Woorden van de titel en van de artiest (genormaliseerd). */
  titel: string[];
  artiest: string[];
  veld: string;
}

export interface Zoeker {
  zoek(query: string, limiet?: number): Gevonden[];
  grootte: number;
}

/** Bouwt de index één keer (per serverless-instantie): van elk woord naar de regels waar het in staat. */
export function maakZoeker(rijen: Rij[]): Zoeker {
  const regels: Regel[] = rijen.map((rij) => {
    const titel = normalize(rij[1]).split(' ').filter(Boolean);
    const artiest = normalize(rij[2]).split(' ').filter(Boolean);
    return { rij, titel, artiest, veld: [...titel, ...artiest].join(' ') };
  });
  const index = new Map<string, number[]>();
  regels.forEach((r, i) => {
    for (const w of new Set([...r.titel, ...r.artiest])) {
      const l = index.get(w);
      if (l) l.push(i);
      else index.set(w, [i]);
    }
  });
  const woorden = [...index.keys()];
  const klanken = new Map<string, string[]>();
  for (const w of woorden) {
    if (w.length < 3) continue;
    const k = klank(w);
    const l = klanken.get(k);
    if (l) l.push(w);
    else klanken.set(k, [w]);
  }

  /** Per regel de beste score voor één zoekwoord: heel woord 3, begin 2,2, tikfout 1,2 tot 1,6, midden in een woord 1. */
  function voorTerm(term: string, strikt: boolean): Map<number, number> {
    const scores = new Map<number, number>();
    const zet = (woord: string, score: number) => {
      for (const i of index.get(woord) ?? []) if ((scores.get(i) ?? 0) < score) scores.set(i, score);
    };
    const max = strikt ? 0 : fouten(term.length);
    // Op het gehoor gespeld: bijna zo goed als het begin van een woord.
    if (!strikt && term.length >= 3) for (const w of klanken.get(klank(term)) ?? []) zet(w, 2);
    for (const w of woorden) {
      if (w === term) zet(w, 3);
      else if (w.startsWith(term)) zet(w, 2.2);
      else if (term.length >= 3 && w.includes(term)) zet(w, 1);
      else if (max > 0 && w.length >= 3) {
        // Het hele woord met een tikfout, of het begin ervan (je bent nog aan het typen).
        const heel = afstand(term, w, max);
        if (heel <= max) zet(w, 1.7 - 0.2 * heel);
        else if (w.length > term.length && afstand(term, w.slice(0, term.length), max) <= max) zet(w, 1.2);
      }
    }
    return scores;
  }

  function metTermen(termen: string[], strikt: boolean): Map<number, number> {
    let samen: Map<number, number> | null = null;
    // Het zeldzaamste woord eerst zou sneller zijn; de catalogus is klein genoeg om dat te laten.
    for (const term of termen) {
      const s = voorTerm(term, strikt);
      if (!samen) samen = s;
      else {
        const door = new Map<number, number>();
        for (const [i, v] of samen) {
          const w = s.get(i);
          if (w !== undefined) door.set(i, v + w);
        }
        samen = door;
      }
      if (!samen.size) break;
    }
    return samen ?? new Map();
  }

  function zoek(query: string, limiet = 20): Gevonden[] {
    const q = normalize(query);
    if (q.length < 2) return [];
    const termen = q.split(' ').filter(Boolean);
    // De varianten: zoals getypt, en twee woorden aan elkaar ("dak terras" vindt "Dakterras").
    const varianten: string[][] = [termen];
    for (let i = 0; i + 1 < termen.length; i++) varianten.push([...termen.slice(0, i), termen[i] + termen[i + 1], ...termen.slice(i + 2)]);

    const beste = new Map<number, number>();
    const neem = (strikt: boolean) => {
      for (const v of varianten) {
        const per = v.length;
        for (const [i, s] of metTermen(v, strikt)) {
          // Gemiddeld per woord, zodat een variant met minder woorden niet achterloopt.
          const score = s / per;
          if ((beste.get(i) ?? 0) < score) beste.set(i, score);
        }
      }
    };
    // Eerst zonder tikfouten; alleen als dat weinig oplevert ook met (dat kost meer rekenwerk).
    neem(true);
    if (beste.size < limiet) neem(false);
    // Nog steeds weinig, en minstens drie woorden: dan mag een deel van de woorden ontbreken ("hit me baby
    // one more time" vindt "...Baby One More Time"). Zo'n treffer staat altijd onder een treffer met alle woorden.
    if (beste.size < limiet && termen.length >= 3) {
      const nodig = Math.max(2, Math.ceil(termen.length / 2));
      const som = new Map<number, [number, number]>();
      for (const term of termen) {
        for (const [i, v] of voorTerm(term, false)) {
          const x = som.get(i);
          if (x) { x[0] += 1; x[1] += v; }
          else som.set(i, [1, v]);
        }
      }
      for (const [i, [aantal, s]] of som) {
        if (aantal < nodig || aantal === termen.length || beste.has(i)) continue;
        // Staat de hele titel in de zoekopdracht, dan is dit waarschijnlijk het bedoelde nummer.
        const r = regels[i];
        const gedekt = r.titel.length ? r.titel.filter((w) => termen.some((t) => w === t || afstand(t, w, 1) <= 1 || klank(t) === klank(w))).length / r.titel.length : 0;
        beste.set(i, s / termen.length - 0.6 * (termen.length - aantal) + 1.2 * gedekt);
      }
    }

    const lijst = [...beste].map(([i, score]) => {
      const r = regels[i];
      let s = score;
      const titel = r.titel.join(' ');
      // De titel is precies wat er gezocht wordt, of begint ermee.
      if (titel === q) s += 1.5;
      else if (titel.startsWith(q)) s += 0.8;
      else if (r.veld.includes(q)) s += 0.4;
      // Hoe meer van de zoekwoorden in de titel staan, hoe beter (anders de artiest).
      s += 0.3 * (termen.filter((t) => r.titel.some((w) => w.startsWith(t))).length / termen.length);
      // Bij gelijke stand eerst Nederlands, dan Engels (het publiek van een Nederlandse avond).
      const vlag = r.rij[3] ?? '';
      if (vlag.includes('n')) s += 0.2;
      else if (vlag.includes('e')) s += 0.1;
      return { r, s };
    });
    const jaar = (r: Regel) => r.rij[4] || 9999;
    lijst.sort((a, b) => b.s - a.s || jaar(a.r) - jaar(b.r) || a.r.veld.length - b.r.veld.length || (a.r.veld < b.r.veld ? -1 : 1));
    return lijst.slice(0, limiet).map(({ r }) => ({
      id: r.rij[0],
      titel: r.rij[1],
      artiest: r.rij[2],
      ...((r.rij[3] ?? '').includes('c') ? { community: true as const } : {}),
    }));
  }

  return { zoek, grootte: regels.length };
}
