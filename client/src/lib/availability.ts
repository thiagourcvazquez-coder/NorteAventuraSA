import { supabase } from './supabase';

export interface BlockedRange { from: string; to: string; note?: string }
export interface PriceIncrease { from: string; type: 'percent' | 'amount'; value: number; note?: string }
export interface Availability { blocked: BlockedRange[]; increases: PriceIncrease[] }

export const EMPTY_AVAILABILITY: Availability = { blocked: [], increases: [] };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Lee el JSON guardado en site_content y descarta lo que no sea válido. */
export function parseAvailability(raw: unknown): Availability {
  try {
    const o = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const blocked = (Array.isArray(o?.blocked) ? o.blocked : [])
      .filter((b: BlockedRange) => DATE.test(b?.from) && DATE.test(b?.to) && b.to >= b.from)
      .map((b: BlockedRange) => ({ from: b.from, to: b.to, note: b.note ? String(b.note).slice(0, 80) : undefined }));
    const increases = (Array.isArray(o?.increases) ? o.increases : [])
      .filter((i: PriceIncrease) => DATE.test(i?.from) && (i.type === 'percent' || i.type === 'amount') && Number(i.value) > 0)
      .map((i: PriceIncrease) => ({ from: i.from, type: i.type, value: Number(i.value), note: i.note ? String(i.note).slice(0, 80) : undefined }));
    return { blocked, increases };
  } catch {
    return EMPTY_AVAILABILITY;
  }
}

export async function getAvailability(): Promise<Availability> {
  if (!supabase) return EMPTY_AVAILABILITY;
  try {
    const { data } = await supabase.from('site_content').select('value').eq('key', 'availability').maybeSingle();
    return data?.value ? parseAvailability(data.value) : EMPTY_AVAILABILITY;
  } catch {
    return EMPTY_AVAILABILITY;
  }
}

export function isBlocked(av: Availability, iso: string): boolean {
  return av.blocked.some((b) => iso >= b.from && iso <= b.to);
}

/** AAAA-MM-DD → 24/12 */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
}
