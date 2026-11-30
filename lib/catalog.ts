import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { maakZoeker, type Rij, type Zoeker } from './zoeken';
import type { CatalogSong } from './types';

/** [id, titel, artiest, vlag] — zie scripts/prepare-catalog.mjs en lib/zoeken.ts */
type Row = Rij;

export class CatalogusOntbreekt extends Error {
  constructor() {
    super(
      'data/catalog.json ontbreekt. Draai `npm run prepare-catalog` om de KaraFun-CSV om te zetten.'
    );
    this.name = 'CatalogusOntbreekt';
  }
}

let rows: Row[] | null = null;
let byId: Map<string, number> | null = null;
let zoeker: Zoeker | null = null;

/**
 * Laadt de catalogus één keer per serverless-instantie (module scope), zodat
 * warme requests geen 7 MB opnieuw hoeven te parsen.
 */
function laad(): Row[] {
  if (rows) return rows;

  let raw: string;
  try {
    raw = readFileSync(join(process.cwd(), 'data', 'catalog.json'), 'utf8');
  } catch {
    throw new CatalogusOntbreekt();
  }

  rows = JSON.parse(raw) as Row[];
  byId = new Map(rows.map((r, i) => [r[0], i]));
  return rows;
}

export function catalogusGrootte(): number {
  return laad().length;
}

export function getSongById(id: string): CatalogSong | null {
  laad();
  const index = byId!.get(id);
  if (index === undefined) return null;
  const row = rows![index];
  return { id: row[0], titel: row[1], artiest: row[2], ...((row[3] ?? '').includes('c') ? { community: true as const } : {}) };
}

/**
 * Zoekt in titel en artiest, zonder hoofdletters, accenten en leestekens, met tikfouten en de
 * beste overeenkomst bovenaan (lib/zoeken.ts). De index wordt één keer per instantie gebouwd.
 */
export function zoek(query: string, limiet = 20): CatalogSong[] {
  zoeker ??= maakZoeker(laad());
  return zoeker.zoek(query, limiet);
}
