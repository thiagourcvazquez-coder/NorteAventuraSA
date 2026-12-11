import { supabase } from './supabase';

/** slugs vacío/ausente = todas las excursiones */
export interface BlockedRange { from: string; to: string; note?: string; slugs?: string[] }
/** Cambio de precio desde `from` (hasta `to` si es temporal, para siempre si no). value > 0 sube, value < 0 baja. */
export interface PriceIncrease { from: string; to?: string; type: 'percent' | 'amount'; value: number; note?: string; slugs?: string[] }
export interface Availability { blocked: BlockedRange[]; increases: PriceIncrease[] }

export const EMPTY_AVAILABILITY: Availability = { blocked: [], increases: [] };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const cleanSlugs = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.map((x) => String(x).slice(0, 120)).slice(0, 300) : undefined;

/** Lee el JSON guardado en site_content y descarta lo que no sea válido. */
export function parseAvailability(raw: unknown): Availability {
  try {
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const blocked = (Array.isArray(o?.blocked) ? o.blocked : [])
      .filter((b: BlockedRange) => DATE.test(b?.from) && DATE.test(b?.to) && b.to >= b.from)
      .map((b: BlockedRange) => ({ from: b.from, to: b.to, note: b.note ? String(b.note).slice(0, 80) : undefined, slugs: cleanSlugs(b.slugs) }));
    const increases = (Array.isArray(o?.increases) ? o.increases : [])
      .filter((i: PriceIncrease) => DATE.test(i?.from) && (!i.to || (DATE.test(i.to) && i.to >= i.from)) && (i.type === 'percent' || i.type === 'amount') && Number(i.value) !== 0 && !(i.type === 'percent' && Number(i.value) <= -100))
      .map((i: PriceIncrease) => ({ from: i.from, to: i.to || undefined, type: i.type, value: Number(i.value), note: i.note ? String(i.note).slice(0, 80) : undefined, slugs: cleanSlugs(i.slugs) }));
    return { blocked, increases };
  } catch {
    return EMPTY_AVAILABILITY;
  }
}

let pending: Promise<Availability> | null = null;

/** Se pide una sola vez por visita, aunque lo usen muchas tarjetas. */
export function getAvailability(): Promise<Availability> {
  pending ??= (async () => {
    if (!supabase) return EMPTY_AVAILABILITY;
    try {
      const { data } = await supabase.from('site_content').select('value').eq('key', 'availability').maybeSingle();
      return data?.value ? parseAvailability(data.value) : EMPTY_AVAILABILITY;
    } catch {
      return EMPTY_AVAILABILITY;
    }
  })();
  return pending;
}

/** ¿La regla vale para esta excursión? Sin lista = todas. */
export const appliesTo = (e: { slugs?: string[] }, slug: string) => !e.slugs || e.slugs.includes(slug);

/** "+15%", "-10%", "+$5.000" */
export const adjustValue = (i: PriceIncrease, money: (n: number) => string) =>
  `${i.value < 0 ? '-' : '+'}${i.type === 'percent' ? `${Math.abs(i.value)}%` : money(Math.abs(i.value))}`;

/** Un cambio temporal que ya terminó deja de mostrarse. */
export const adjustActive = (i: PriceIncrease, today: string) => !i.to || i.to >= today;

/** "1/1" o "1/1 al 15/1" */
export const adjustWhen = (i: PriceIncrease, to = 'al') => (i.to && i.to !== i.from ? `${shortDate(i.from)} ${to} ${shortDate(i.to)}` : shortDate(i.from));

export function isBlocked(av: Availability, iso: string, slug: string): boolean {
  return av.blocked.some((b) => iso >= b.from && iso <= b.to && appliesTo(b, slug));
}

/** AAAA-MM-DD → 24/12 */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
}

/** Hoy en hora local (AAAA-MM-DD). toISOString daría el día siguiente a la noche en Argentina. */
export function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
