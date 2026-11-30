'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client';
import type { CatalogSong } from '@/lib/types';

/**
 * Een nummer kiezen uit de catalogus (fase 22.2 van de Showcomposer): het zoekveld met de resultaten,
 * voor "Ander nummer" op de hostpagina en de gastenpagina. Alleen kiezen, geen vrije invoer.
 */
export function NummerKiezer({ onKies, bezig }: { onKies: (song: CatalogSong) => void; bezig?: boolean }) {
  const [query, setQuery] = useState('');
  const [antwoord, setAntwoord] = useState<{ term: string; songs: CatalogSong[] } | null>(null);
  const teller = useRef(0);
  const term = query.trim();
  const resultaten = antwoord?.term === term ? antwoord.songs : [];
  const zoekt = term.length >= 2 && antwoord?.term !== term;

  useEffect(() => {
    if (term.length < 2) return;
    const nummer = ++teller.current;
    const timer = setTimeout(async () => {
      try {
        const res = await api<{ resultaten: CatalogSong[] }>(`/api/songs?q=${encodeURIComponent(term)}`);
        if (nummer === teller.current) setAntwoord({ term, songs: res.resultaten });
      } catch {
        if (nummer === teller.current) setAntwoord({ term, songs: [] });
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [term]);

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Zoek het andere nummer"
        autoFocus
        className="min-h-12 w-full rounded-xl border border-white/15 bg-white/5 px-4 placeholder:text-tekst/40
                   focus:ring-2 focus:ring-roze/60 focus:outline-none"
      />
      {zoekt && <p className="puls mt-2 px-1 text-sm text-tekst/60">Zoeken…</p>}
      {term.length >= 2 && !zoekt && resultaten.length === 0 && (
        <p className="mt-2 px-1 text-sm text-tekst/60">Niks gevonden. Probeer een andere spelling.</p>
      )}
      {resultaten.length > 0 && (
        <ul className="mt-2 flex max-h-72 flex-col gap-1.5 overflow-y-auto">
          {resultaten.map((song) => (
            <li key={song.id}>
              <button
                type="button"
                disabled={bezig}
                onClick={() => onKies(song)}
                className="flex min-h-12 w-full items-center rounded-lg border border-white/10 bg-white/5 px-3 py-2
                           text-left active:bg-roze/20 disabled:opacity-50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{song.titel}</span>
                  <span className="block truncate text-sm text-tekst/60">
                    {song.artiest}
                    {song.community && (
                      <span className="ml-2 rounded border border-white/25 px-1.5 py-px text-[10px] tracking-wider uppercase">
                        Community
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
