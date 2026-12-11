import { getSupabase } from './supabase.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

interface Blocked { from: string; to: string; note?: string; slugs?: string[] }
interface Increase { from: string; to?: string; type: 'percent' | 'amount'; value: number; note?: string; slugs?: string[] }

/** Deja solo datos válidos (fechas AAAA-MM-DD, montos positivos) y recorta los textos. */
export function sanitizeAvailability(raw: unknown): { blocked: Blocked[]; increases: Increase[] } {
  const o = (raw ?? {}) as { blocked?: unknown; increases?: unknown };
  const slugs = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).slice(0, 120)).slice(0, 300) : undefined);
  const note = (v: unknown) => (v ? String(v).trim().slice(0, 80) || undefined : undefined);
  const blocked = (Array.isArray(o.blocked) ? o.blocked : [])
    .slice(0, 500)
    .map((b: Blocked) => ({ from: String(b?.from), to: String(b?.to || b?.from), note: note(b?.note), slugs: slugs(b?.slugs) }))
    .filter((b) => DATE.test(b.from) && DATE.test(b.to) && b.to >= b.from && b.slugs?.length !== 0);
  const increases = (Array.isArray(o.increases) ? o.increases : [])
    .slice(0, 500)
    .map((i: Increase) => ({ from: String(i?.from), type: i?.type, value: Math.round(Number(i?.value) * 100) / 100, note: note(i?.note), slugs: slugs(i?.slugs), to: i?.to ? String(i.to) : undefined }))
    .filter(
      (i) =>
        DATE.test(i.from) &&
        (!i.to || (DATE.test(i.to) && i.to >= i.from)) &&
        (i.type === 'percent' || i.type === 'amount') &&
        i.value !== 0 &&
        Math.abs(i.value) < 1e7 &&
        !(i.type === 'percent' && i.value <= -100) &&
        i.slugs?.length !== 0,
    );
  return { blocked, increases };
}

let cache: { at: number; blocked: Blocked[] } = { at: 0, blocked: [] };

/** ¿La fecha está marcada como "sin cupo" en el panel? (se guarda 60 s en memoria) */
export async function isDateBlocked(iso: string, slug: string): Promise<boolean> {
  if (Date.now() - cache.at > 60_000) {
    const supabase = getSupabase();
    if (!supabase) return false;
    const { data } = await supabase.from('site_content').select('value').eq('key', 'availability').maybeSingle();
    let blocked: Blocked[] = [];
    try {
      blocked = sanitizeAvailability(data?.value ? JSON.parse(data.value) : null).blocked;
    } catch {
      /* sin fechas bloqueadas */
    }
    cache = { at: Date.now(), blocked };
  }
  return cache.blocked.some((b) => iso >= b.from && iso <= b.to && (!b.slugs || b.slugs.includes(slug)));
}

export function resetAvailabilityCache() {
  cache = { at: 0, blocked: [] };
}
