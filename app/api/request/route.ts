import { NextResponse } from 'next/server';
import { maakAanvraag, trekIn, wisselNummer, QueueError } from '@/lib/queue';
import { foutRespons, leesBody, tekst } from '@/lib/api';
import { codeUit } from '@/lib/shows';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Nieuw nummer aanvragen. Alleen met een songId uit de KaraFun-catalogus. */
export async function POST(request: Request) {
  try {
    const body = await leesBody(request);
    const resultaat = await maakAanvraag(codeUit(request, body), {
      songId: tekst(body.songId),
      zangerNaam: tekst(body.zangerNaam),
      extraSingers: body.extraSingers,
      deviceId: tekst(body.deviceId),
    });
    return NextResponse.json({ ok: true, ...resultaat });
  } catch (error) {
    return foutRespons(error);
  }
}

/** Het nummer van je eigen aanvraag wisselen (niet meer als je bij de volgende drie hoort). */
export async function PATCH(request: Request) {
  try {
    const body = await leesBody(request);
    const deviceId = tekst(body.deviceId);
    if (!deviceId) throw new QueueError('Onbekend apparaat. Herlaad de pagina.');
    const nummer = await wisselNummer(codeUit(request, body), tekst(body.requestId), tekst(body.songId), deviceId);
    return NextResponse.json({ ok: true, ...nummer });
  } catch (error) {
    return foutRespons(error);
  }
}

/** Eigen aanvraag intrekken. */
export async function DELETE(request: Request) {
  try {
    const body = await leesBody(request);
    await trekIn(codeUit(request, body), tekst(body.requestId), tekst(body.deviceId));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return foutRespons(error);
  }
}
