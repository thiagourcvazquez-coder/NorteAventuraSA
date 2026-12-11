import type { BlockedRange, PriceIncrease } from './availability';

/** Operaciones sobre las reglas: el panel trabaja "por excursión y por día" y acá se vuelve a reglas compactas. */

const DAY = 86400000;
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 800; d = addDays(d, 1)) out.push(d);
  return out;
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const norm = (slugs: string[], all: string[]) => (all.length > 0 && all.every((s) => slugs.includes(s)) ? undefined : slugs);

/** Junta reglas iguales que se tocan o se pisan, para que no queden fragmentos sueltos. */
function mergeBlocked(rules: BlockedRange[]): BlockedRange[] {
  const out: BlockedRange[] = [];
  for (const r of [...rules].sort((a, b) => a.from.localeCompare(b.from))) {
    const prev = out.find(
      (p) =>
        (p.note ?? '') === (r.note ?? '') &&
        (p.slugs ? !!r.slugs && sameSet(p.slugs, r.slugs) : !r.slugs) &&
        r.from <= addDays(p.to, 1) &&
        r.to >= p.from,
    );
    if (prev) {
      if (r.to > prev.to) prev.to = r.to;
      if (r.from < prev.from) prev.from = r.from;
    } else out.push({ ...r });
  }
  return out;
}

/** Habilita o deshabilita `targets` en los días de [from, to]. */
export function applyBlocked(
  rules: BlockedRange[],
  from: string,
  to: string,
  targets: string[],
  disable: boolean,
  note: string,
  all: string[],
): BlockedRange[] {
  const keep: BlockedRange[] = [];
  const inside = new Map<string, Map<string, string>>(); // slug → día → motivo
  const put = (slug: string, day: string, n: string) => {
    if (!inside.has(slug)) inside.set(slug, new Map());
    inside.get(slug)!.set(day, n);
  };
  for (const r of rules) {
    if (r.to < from || r.from > to) {
      keep.push(r);
      continue;
    }
    if (r.from < from) keep.push({ ...r, to: addDays(from, -1) });
    if (r.to > to) keep.push({ ...r, from: addDays(to, 1) });
    for (const day of eachDay(r.from < from ? from : r.from, r.to > to ? to : r.to)) {
      for (const s of r.slugs ?? all) put(s, day, r.note ?? '');
    }
  }
  for (const s of targets) for (const day of eachDay(from, to)) disable ? put(s, day, note) : inside.get(s)?.delete(day);

  // vuelve a reglas: por excursión, tramos de días seguidos con el mismo motivo
  const groups = new Map<string, { from: string; to: string; note: string; slugs: string[] }>();
  for (const [slug, days] of inside) {
    const sorted = [...days.keys()].sort();
    let run: { from: string; to: string; note: string } | null = null;
    const flush = () => {
      if (!run) return;
      const key = `${run.from}|${run.to}|${run.note}`;
      const g = groups.get(key) ?? { ...run, slugs: [] };
      g.slugs.push(slug);
      groups.set(key, g);
    };
    for (const d of sorted) {
      const n = days.get(d)!;
      if (run && run.note === n && addDays(run.to, 1) === d) run.to = d;
      else {
        flush();
        run = { from: d, to: d, note: n };
      }
    }
    flush();
  }
  const rebuilt: BlockedRange[] = [...groups.values()].map((g) => ({
    from: g.from,
    to: g.to,
    note: g.note || undefined,
    slugs: norm(g.slugs, all),
  }));
  return mergeBlocked([...keep, ...rebuilt]);
}

/** Cambio de precio: quita los que cumplan `match` para `targets` y, si hay `spec`, pone el nuevo. */
export function applyIncrease(
  rules: PriceIncrease[],
  targets: string[],
  spec: Omit<PriceIncrease, 'slugs'> | null,
  all: string[],
  match: (r: PriceIncrease) => boolean,
): PriceIncrease[] {
  const next: PriceIncrease[] = [];
  for (const r of rules) {
    if (!match(r)) {
      next.push(r);
      continue;
    }
    const rest = (r.slugs ?? all).filter((s) => !targets.includes(s));
    if (rest.length) next.push({ ...r, slugs: norm(rest, all) });
  }
  if (spec) next.push({ ...spec, note: spec.note || undefined, slugs: norm(targets, all) });
  // junta los iguales (mismas fechas, tipo, monto y motivo)
  const out: PriceIncrease[] = [];
  for (const r of next) {
    const same = out.find(
      (p) => p.from === r.from && (p.to ?? '') === (r.to ?? '') && p.type === r.type && p.value === r.value && (p.note ?? '') === (r.note ?? ''),
    );
    if (!same) out.push({ ...r });
    else if (!same.slugs || !r.slugs) same.slugs = undefined;
    else same.slugs = [...new Set([...same.slugs, ...r.slugs])];
  }
  return out.map((r) => ({ ...r, slugs: r.slugs ? norm(r.slugs, all) : undefined }));
}
