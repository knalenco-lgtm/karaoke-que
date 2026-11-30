'use client';

import { useState } from 'react';
import { QueueRow } from './QueueRow';
import { NummerKiezer } from './NummerKiezer';
import type { CatalogSong, QueueEntry } from '@/lib/types';
import { MAX_EXTRA_ZANGER_LENGTE, MAX_ZANGER_LENGTE } from '@/lib/constants';
import { zangersTekst } from '@/lib/zangers';

/** Wat de host met een aanvraag kan doen; `extra` gaat mee in de body van de host-actie. */
export type RijActie = (actie: string, requestId: string, extra?: Record<string, unknown>) => Promise<boolean>;

type Stand = 'acties' | 'start' | 'weg' | 'naam' | 'nummer';

/**
 * Eén aanvraag op de hostpagina (fase 22.2 van de Showcomposer). Tik de rij aan: alles wat je ermee
 * kunt, en elke bevestiging, staat direct onder dat nummer en niet onder aan de rij.
 */
export function HostRij({
  entry,
  positie,
  aantal,
  open,
  onOpen,
  actie,
  bezig,
  greep,
  versleept,
}: {
  entry: QueueEntry;
  positie: number;
  aantal: number;
  open: boolean;
  onOpen: (open: boolean) => void;
  actie: RijActie;
  bezig: boolean;
  /** De greep om te slepen (rechts in de rij). */
  greep?: React.ReactNode;
  versleept?: boolean;
}) {
  const [stand, setStand] = useState<Stand>('acties');
  const [naam, setNaam] = useState(entry.zangerNaam);
  const [tweede, setTweede] = useState(entry.extraSingers[0] ?? '');
  const [nieuw, setNieuw] = useState<CatalogSong | null>(null);

  const sluit = () => {
    setStand('acties');
    setNieuw(null);
    onOpen(false);
  };
  const doe = async (naamActie: string, extra?: Record<string, unknown>) => {
    if (await actie(naamActie, entry.id, extra)) sluit();
  };
  const knop = 'min-h-11 rounded-lg border px-3 text-sm font-semibold disabled:opacity-40';
  const gewoon = `${knop} border-white/15 text-tekst/80 active:bg-white/10`;
  const veld =
    'min-h-12 w-full rounded-xl border border-white/15 bg-white/5 px-4 placeholder:text-tekst/40 focus:ring-2 focus:ring-roze/60 focus:outline-none';

  return (
    <QueueRow
      entry={entry}
      positie={positie}
      eerstvolgende={positie === 1}
      versleept={versleept}
      acties={greep}
      onKlik={() => {
        setStand('acties');
        setNaam(entry.zangerNaam);
        setTweede(entry.extraSingers[0] ?? '');
        onOpen(!open);
      }}
      onderActies={
        !open ? undefined : (
          <div className="w-full" onClick={(e) => e.stopPropagation()}>
            {stand === 'acties' && (
              <div className="flex flex-col gap-2">
                <button type="button" onClick={() => setStand('start')} className="knop-verloop min-h-12 w-full rounded-xl text-base font-black text-white active:brightness-90">
                  Starten ▶
                </button>
                <div className="grid grid-cols-4 gap-2">
                  <button type="button" disabled={bezig || positie === 1} onClick={() => doe('verplaats', { positie: positie - 1 })} className={gewoon} aria-label="Omhoog">
                    ↑
                  </button>
                  <button type="button" disabled={bezig || positie === aantal} onClick={() => doe('verplaats', { positie: positie + 1 })} className={gewoon} aria-label="Omlaag">
                    ↓
                  </button>
                  <button type="button" disabled={bezig || positie === 1} onClick={() => doe('verplaats', { positie: 1 })} className={`${gewoon} col-span-2`}>
                    Als volgende
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setStand('naam')} className={gewoon}>
                    Naam aanpassen
                  </button>
                  <button type="button" onClick={() => setStand('nummer')} className={gewoon}>
                    Ander nummer
                  </button>
                  <button type="button" disabled={bezig || positie === aantal} onClick={() => doe('skip')} className={gewoon}>
                    Achteraan
                  </button>
                  <button type="button" onClick={() => setStand('weg')} className={`${knop} border-rose-400/40 text-rose-200 active:bg-rose-500/20`}>
                    Verwijder
                  </button>
                </div>
              </div>
            )}

            {stand === 'start' && (
              <Bevestig
                vraag="Starten?"
                uitleg="Het nummer dat nu speelt, is dan klaar."
                ja="Ja, starten ▶"
                bezig={bezig}
                onJa={() => doe('start')}
                onNee={() => setStand('acties')}
              />
            )}
            {stand === 'weg' && (
              <Bevestig
                vraag="Uit de rij halen?"
                uitleg={`${entry.titel} van ${zangersTekst(entry.zangerNaam, entry.extraSingers)} verdwijnt uit de rij.`}
                ja="Ja, verwijderen"
                rood
                bezig={bezig}
                onJa={() => doe('verwijder')}
                onNee={() => setStand('acties')}
              />
            )}

            {stand === 'naam' && (
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  doe('wijzig', { zangerNaam: naam, extraSingers: tweede.trim() ? [tweede] : [] });
                }}
              >
                <input className={veld} value={naam} onChange={(e) => setNaam(e.target.value)} maxLength={MAX_ZANGER_LENGTE} placeholder="Naam van de zanger" autoFocus />
                <input className={veld} value={tweede} onChange={(e) => setTweede(e.target.value)} maxLength={MAX_EXTRA_ZANGER_LENGTE} placeholder="Tweede zanger (mag leeg)" />
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => setStand('acties')} className={gewoon}>
                    Annuleren
                  </button>
                  <button type="submit" disabled={bezig || !naam.trim()} className={`${knop} knop-verloop border-transparent text-white`}>
                    Bewaren
                  </button>
                </div>
              </form>
            )}

            {stand === 'nummer' &&
              (nieuw ? (
                <Bevestig
                  vraag="Dit nummer in plaats van het oude?"
                  uitleg={`${nieuw.titel} · ${nieuw.artiest}. ${entry.zangerNaam} houdt de plek in de rij.`}
                  ja="Ja, wisselen"
                  bezig={bezig}
                  onJa={() => doe('wissel', { songId: nieuw.id })}
                  onNee={() => setNieuw(null)}
                />
              ) : (
                <div className="flex flex-col gap-2">
                  <NummerKiezer onKies={setNieuw} bezig={bezig} />
                  <button type="button" onClick={() => setStand('acties')} className={gewoon}>
                    Annuleren
                  </button>
                </div>
              ))}
          </div>
        )
      }
    />
  );
}

/** De bevestiging, direct onder het nummer waar het om gaat. */
export function Bevestig({
  vraag,
  uitleg,
  ja,
  rood,
  bezig,
  onJa,
  onNee,
}: {
  vraag: string;
  uitleg?: string;
  ja: string;
  rood?: boolean;
  bezig?: boolean;
  onJa: () => void;
  onNee: () => void;
}) {
  return (
    <div className="rounded-xl border border-white/15 bg-black/30 p-3 text-center" onClick={(e) => e.stopPropagation()}>
      <p className="kop text-base tracking-[0.16em] text-tekst/80 uppercase">{vraag}</p>
      {uitleg && <p className="mt-1 text-sm text-tekst/60">{uitleg}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={onNee} className="min-h-12 rounded-xl border border-white/15 text-sm text-tekst/70 active:bg-white/10">
          Annuleren
        </button>
        <button
          type="button"
          onClick={onJa}
          disabled={bezig}
          className={`min-h-12 rounded-xl text-base font-black text-white active:brightness-90 disabled:opacity-50 ${rood ? 'bg-rose-600' : 'knop-verloop'}`}
        >
          {bezig ? 'Bezig…' : ja}
        </button>
      </div>
    </div>
  );
}
