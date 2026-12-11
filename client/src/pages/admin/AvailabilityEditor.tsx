import { useEffect, useMemo, useState } from 'react';
import { adminFetch } from '../../lib/api';
import { formatPrice } from '../../lib/format';
import { EMPTY_AVAILABILITY, parseAvailability, todayLocal, shortDate, type Availability, type BlockedRange, type PriceIncrease } from '../../lib/availability';
import type { AdminExcursion } from './Admin';

const PAGE = 10;
const field = 'rounded-lg border border-norte-green/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-norte-yellow-dark';
const pillBtn = 'rounded-full px-4 py-2 text-xs font-extrabold transition';

/** Elige a qué excursiones aplica una regla: todas, o las que se tilden (con buscador). */
function ExcursionPicker({
  excursions,
  value,
  onChange,
}: {
  excursions: AdminExcursion[];
  value: string[] | undefined;
  onChange: (v: string[] | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const all = useMemo(() => excursions.map((e) => e.slug), [excursions]);
  const shown = useMemo(
    () => excursions.filter((e) => `${e.name} ${e.location}`.toLowerCase().includes(q.trim().toLowerCase())),
    [excursions, q],
  );
  const selected = new Set(value ?? all);

  function set(next: Set<string>) {
    onChange(next.size >= all.length ? undefined : [...next]);
  }
  function toggle(slug: string) {
    const next = new Set(selected);
    if (next.has(slug)) next.delete(slug);
    else next.add(slug);
    set(next);
  }
  function setShown(on: boolean) {
    const next = new Set(selected);
    for (const e of shown) on ? next.add(e.slug) : next.delete(e.slug);
    set(next);
  }

  const summary = !value ? 'Todas las excursiones' : value.length === 0 ? 'Ninguna elegida' : `${value.length} de ${all.length} excursiones`;

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`${pillBtn} ${value?.length === 0 ? 'bg-red-50 text-red-600' : 'bg-norte-green/10 text-norte-green hover:bg-norte-green/20'}`}
      >
        {summary}
      </button>
      {open && (
        <div className="mt-3 rounded-2xl bg-norte-cream/60 p-4 ring-1 ring-black/5">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar excursión" className={`${field} w-full`} />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setShown(true)} className={`${pillBtn} bg-norte-green text-norte-cream hover:bg-norte-green-light`}>
              {q.trim() ? `Seleccionar las ${shown.length} filtradas` : 'Seleccionar todas'}
            </button>
            <button type="button" onClick={() => setShown(false)} className={`${pillBtn} bg-white text-norte-green ring-1 ring-norte-green/20`}>
              {q.trim() ? 'Quitar las filtradas' : 'Quitar todas'}
            </button>
            <span className="text-xs font-bold text-norte-gray">{selected.size} seleccionadas</span>
          </div>
          <div className="mt-3 max-h-56 space-y-1 overflow-y-auto pr-1">
            {shown.length === 0 && <p className="text-sm text-norte-gray">No hay excursiones con ese nombre.</p>}
            {shown.map((e) => (
              <label key={e.slug} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm text-norte-green hover:bg-white">
                <input type="checkbox" checked={selected.has(e.slug)} onChange={() => toggle(e.slug)} className="h-4 w-4 accent-[#1f3a1d]" />
                {e.name}
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Botones de página: 10 reglas por página. */
function Pager({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE));
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center gap-3">
      <button disabled={page <= 0} onClick={() => onPage(page - 1)} className={`${pillBtn} bg-norte-green/10 text-norte-green disabled:opacity-40`}>
        Anterior
      </button>
      <span className="text-xs font-bold text-norte-gray">
        Página {page + 1} de {pages} · {total} en total
      </span>
      <button disabled={page >= pages - 1} onClick={() => onPage(page + 1)} className={`${pillBtn} bg-norte-green/10 text-norte-green disabled:opacity-40`}>
        Siguiente
      </button>
    </div>
  );
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAYS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
const isoOf = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const longDate = (v: string) => {
  const [y, m, d] = v.split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
};
const rangeText = (from: string, to: string) => (from === to ? shortDate(from) : `${shortDate(from)} al ${shortDate(to)}`);
const incText = (i: PriceIncrease) => `+${i.type === 'percent' ? `${i.value}%` : formatPrice(i.value)}`;

type Sel = { from: string; to: string } | null;

/** Calendario grande: cada día muestra si tiene fechas sin cupo o aumentos. */
function BigCalendar({
  av,
  today,
  sel,
  view,
  setView,
  onPick,
}: {
  av: Availability;
  today: string;
  sel: Sel;
  view: { y: number; m: number };
  setView: (v: { y: number; m: number }) => void;
  onPick: (iso: string) => void;
}) {
  const offset = (new Date(view.y, view.m, 1).getDay() + 6) % 7;
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(offset).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const [ty, tm] = today.split('-').map(Number);
  const atCurrent = view.y === ty && view.m === tm - 1;

  function nav(dir: number) {
    const m = view.m + dir;
    setView({ y: view.y + Math.floor(m / 12), m: ((m % 12) + 12) % 12 });
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <button type="button" disabled={atCurrent} onClick={() => nav(-1)} className={`${pillBtn} bg-norte-green/10 text-norte-green disabled:opacity-40`}>
          Mes anterior
        </button>
        <p className="text-center text-lg font-extrabold capitalize text-norte-green">
          {MONTHS[view.m]} <span className="text-norte-gray">{view.y}</span>
        </p>
        <button type="button" onClick={() => nav(1)} className={`${pillBtn} bg-norte-green/10 text-norte-green`}>
          Mes siguiente
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {DAYS.map((d) => (
          <span key={d} className="pb-1 text-center text-[10px] font-extrabold tracking-wider text-norte-gray sm:text-xs">
            {d}
          </span>
        ))}
        {cells.map((d, k) => {
          if (d === null) return <span key={`e${k}`} />;
          const day = isoOf(view.y, view.m, d);
          const past = day < today;
          const blocked = av.blocked.filter((b) => day >= b.from && day <= b.to);
          const incs = av.increases.filter((i) => i.from === day);
          const allBlocked = blocked.some((b) => !b.slugs);
          const blockedCount = new Set(blocked.flatMap((b) => b.slugs ?? [])).size;
          const inSel = !!sel && day >= sel.from && day <= sel.to;
          return (
            <button
              key={day}
              type="button"
              disabled={past}
              onClick={() => onPick(day)}
              aria-label={`${longDate(day)}${blocked.length ? ', con fecha sin cupo' : ''}${incs.length ? ', con aumento' : ''}`}
              aria-pressed={inSel}
              className={`flex min-h-16 flex-col items-stretch gap-1 rounded-xl p-1.5 text-left transition sm:min-h-24 sm:p-2 ${
                inSel
                  ? 'bg-norte-green text-norte-cream'
                  : past
                    ? 'bg-black/[0.03] text-norte-gray/40'
                    : 'bg-norte-cream/60 text-norte-green hover:bg-norte-yellow/40'
              } ${day === today && !inSel ? 'ring-2 ring-norte-yellow' : ''}`}
            >
              <span className="text-sm font-extrabold sm:text-base">{d}</span>
              {blocked.length > 0 && (
                <span className="truncate rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-extrabold text-red-700 sm:text-[11px]">
                  Sin cupo{allBlocked ? '' : ` · ${blockedCount}`}
                </span>
              )}
              {incs.length > 0 && (
                <span className="truncate rounded-full bg-norte-yellow px-1.5 py-0.5 text-[9px] font-extrabold text-norte-green sm:text-[11px]">
                  {incs.length === 1 ? incText(incs[0]) : `${incs.length} aumentos`}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Fechas sin cupo y avisos de aumento, por excursión (todas o algunas), cargados desde un calendario. */
export default function AvailabilityEditor({ excursions }: { excursions: AdminExcursion[] }) {
  const today = todayLocal();
  const [ty, tm] = today.split('-').map(Number);
  const [av, setAv] = useState<Availability>(EMPTY_AVAILABILITY);
  const [saved, setSaved] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'ok'>('idle');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [pb, setPb] = useState(0);
  const [pi, setPi] = useState(0);
  const [view, setView] = useState({ y: ty, m: tm - 1 });
  const [sel, setSel] = useState<Sel>(null);
  const [multi, setMulti] = useState(false);
  const [anchor, setAnchor] = useState<string | null>(null);
  // formularios del día elegido
  const [blkSlugs, setBlkSlugs] = useState<string[] | undefined>(undefined);
  const [blkNote, setBlkNote] = useState('');
  const [incSlugs, setIncSlugs] = useState<string[] | undefined>(undefined);
  const [incNote, setIncNote] = useState('');
  const [incType, setIncType] = useState<'percent' | 'amount'>('percent');
  const [incValue, setIncValue] = useState(10);

  const names = useMemo(() => new Map(excursions.map((e) => [e.slug, e.name])), [excursions]);

  useEffect(() => {
    adminFetch<Record<string, string>>('/site')
      .then((s) => {
        const a = parseAvailability(s.availability);
        setAv(a);
        setSaved(JSON.stringify(a));
        setLoaded(true);
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  const dirty = loaded && JSON.stringify(av) !== saved;
  const empty = [...av.blocked, ...av.increases].some((r) => r.slugs?.length === 0);
  const pageOf = <T,>(list: T[], p: number) => list.slice(p * PAGE, p * PAGE + PAGE);
  const scope = (slugs?: string[]) =>
    !slugs ? 'Todas las excursiones' : slugs.length <= 2 ? slugs.map((s) => names.get(s) ?? s).join(', ') : `${slugs.length} excursiones`;

  function pick(day: string) {
    if (day < today) return;
    if (!multi) {
      setSel({ from: day, to: day });
    } else if (anchor === null) {
      setAnchor(day);
      setSel({ from: day, to: day });
    } else {
      setSel({ from: day < anchor ? day : anchor, to: day < anchor ? anchor : day });
      setAnchor(null);
    }
  }
  function toggleMulti() {
    setMulti((m) => !m);
    setAnchor(null);
  }

  const setBlocked = (i: number, patch: Partial<BlockedRange>) =>
    setAv({ ...av, blocked: av.blocked.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const setInc = (i: number, patch: Partial<PriceIncrease>) =>
    setAv({ ...av, increases: av.increases.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const removeBlocked = (i: number) => {
    setAv({ ...av, blocked: av.blocked.filter((_, j) => j !== i) });
    if (pb > 0 && av.blocked.length - 1 <= pb * PAGE) setPb(pb - 1);
  };
  const removeInc = (i: number) => {
    setAv({ ...av, increases: av.increases.filter((_, j) => j !== i) });
    if (pi > 0 && av.increases.length - 1 <= pi * PAGE) setPi(pi - 1);
  };

  function addBlocked() {
    if (!sel || blkSlugs?.length === 0) return;
    setAv({ ...av, blocked: [...av.blocked, { from: sel.from, to: sel.to, note: blkNote.trim() || undefined, slugs: blkSlugs }] });
    setBlkNote('');
    setBlkSlugs(undefined);
    setPb(Math.floor(av.blocked.length / PAGE));
  }
  function addIncrease() {
    if (!sel || incSlugs?.length === 0 || !(incValue > 0)) return;
    setAv({ ...av, increases: [...av.increases, { from: sel.from, type: incType, value: incValue, note: incNote.trim() || undefined, slugs: incSlugs }] });
    setIncNote('');
    setIncSlugs(undefined);
    setPi(Math.floor(av.increases.length / PAGE));
  }

  function goTo(day: string) {
    const [y, m] = day.split('-').map(Number);
    setView({ y, m: m - 1 });
    setSel({ from: day, to: day });
    setMulti(false);
    setAnchor(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function save() {
    setState('saving');
    setError('');
    try {
      await adminFetch('/site', { method: 'PUT', body: JSON.stringify({ availability: av }) });
      setSaved(JSON.stringify(av));
      setState('ok');
      setTimeout(() => setState('idle'), 2500);
    } catch (e) {
      setError((e as Error).message);
      setState('idle');
    }
  }

  // reglas que tocan el día o rango elegido
  const here = sel
    ? {
        blocked: av.blocked.map((b, i) => ({ b, i })).filter(({ b }) => b.from <= sel.to && b.to >= sel.from),
        incs: av.increases.map((x, i) => ({ x, i })).filter(({ x }) => x.from >= sel.from && x.from <= sel.to),
      }
    : null;

  return (
    <>
      <div className="pt-4">
        <h2 className="display text-2xl text-norte-green">Calendario: fechas sin cupo y aumentos</h2>
        <p className="mt-1 max-w-2xl text-sm text-norte-gray">
          Tocá un día del calendario para marcarlo sin cupo o para cargar un aumento de precios desde esa fecha. Cada regla puede valer para todas las
          excursiones o solo para las que elijas. Los cambios se aplican en el sitio cuando tocás Guardar. El aumento es solo un aviso: los precios se cambian en Excursiones.
        </p>
      </div>

      <div className="max-w-5xl space-y-6 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={save}
            disabled={state === 'saving' || empty || !dirty}
            className="rounded-full bg-norte-green px-7 py-2.5 text-sm font-extrabold text-norte-cream transition hover:bg-norte-green-light disabled:opacity-50"
          >
            {state === 'saving' ? 'Guardando…' : 'Guardar'}
          </button>
          {dirty && state !== 'saving' && <span className="text-sm font-bold text-amber-700">Hay cambios sin guardar.</span>}
          {state === 'ok' && <span className="text-sm font-bold text-emerald-600">Guardado. Ya se ve en el sitio.</span>}
          {empty && <span className="text-sm font-medium text-red-600">Hay reglas sin ninguna excursión elegida. Elegí al menos una o quitalas.</span>}
          {error && <span className="text-sm font-medium text-red-600">{error}</span>}
          <button
            type="button"
            onClick={toggleMulti}
            aria-pressed={multi}
            className={`${pillBtn} ml-auto ${multi ? 'bg-norte-green text-norte-cream' : 'bg-norte-green/10 text-norte-green hover:bg-norte-green/20'}`}
          >
            {multi ? 'Elegir varios días: activado' : 'Elegir varios días'}
          </button>
          <button
            type="button"
            onClick={() => {
              setView({ y: ty, m: tm - 1 });
              setSel({ from: today, to: today });
            }}
            className={`${pillBtn} bg-norte-green/10 text-norte-green hover:bg-norte-green/20`}
          >
            Hoy
          </button>
        </div>

        {multi && (
          <p className="text-sm text-norte-gray">
            {anchor ? `Primer día: ${shortDate(anchor)}. Tocá el último día del rango.` : 'Tocá el primer día y después el último día del rango.'}
          </p>
        )}

        {!loaded && !error ? (
          <p className="text-sm text-norte-gray">Cargando…</p>
        ) : (
          <BigCalendar av={av} today={today} sel={sel} view={view} setView={setView} onPick={pick} />
        )}

        <div className="flex flex-wrap gap-3 text-xs font-bold text-norte-gray">
          <span className="rounded-full bg-red-100 px-3 py-1 text-red-700">Sin cupo</span>
          <span className="rounded-full bg-norte-yellow px-3 py-1 text-norte-green">Aumento desde ese día</span>
          <span className="rounded-full bg-norte-green px-3 py-1 text-norte-cream">Día elegido</span>
        </div>

        <div className="rounded-2xl bg-norte-cream/50 p-4 sm:p-5">
          {!sel || !here ? (
            <p className="text-sm text-norte-gray">Elegí un día en el calendario para cargar una fecha sin cupo o un aumento.</p>
          ) : (
            <div className="space-y-6">
              <h3 className="text-lg font-extrabold text-norte-green">
                {sel.from === sel.to ? longDate(sel.from) : `Del ${longDate(sel.from)} al ${longDate(sel.to)}`}
              </h3>

              {(here.blocked.length > 0 || here.incs.length > 0) && (
                <div className="space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-norte-gray">Ya cargado en estas fechas</p>
                  {here.blocked.map(({ b, i }) => (
                    <div key={`b${i}`} className="flex flex-wrap items-center gap-3 rounded-xl bg-white px-4 py-2.5 text-sm text-norte-green">
                      <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-extrabold text-red-700">Sin cupo</span>
                      <span className="font-bold">{rangeText(b.from, b.to)}</span>
                      <span className="text-norte-gray">{scope(b.slugs)}{b.note ? ` · ${b.note}` : ''}</span>
                      <button onClick={() => removeBlocked(i)} className={`${pillBtn} ml-auto bg-red-50 text-red-600 hover:bg-red-100`}>Quitar</button>
                    </div>
                  ))}
                  {here.incs.map(({ x, i }) => (
                    <div key={`i${i}`} className="flex flex-wrap items-center gap-3 rounded-xl bg-white px-4 py-2.5 text-sm text-norte-green">
                      <span className="rounded-full bg-norte-yellow px-3 py-1 text-xs font-extrabold text-norte-green">{incText(x)}</span>
                      <span className="font-bold">Desde el {shortDate(x.from)}</span>
                      <span className="text-norte-gray">{scope(x.slugs)}{x.note ? ` · ${x.note}` : ''}</span>
                      <button onClick={() => removeInc(i)} className={`${pillBtn} ml-auto bg-red-50 text-red-600 hover:bg-red-100`}>Quitar</button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-2">
                <div className="space-y-3 rounded-2xl bg-white p-4">
                  <h4 className="text-sm font-extrabold text-norte-green">Marcar sin cupo</h4>
                  <input value={blkNote} maxLength={80} onChange={(e) => setBlkNote(e.target.value)} placeholder="Motivo (opcional)" className={`${field} w-full`} />
                  <ExcursionPicker excursions={excursions} value={blkSlugs} onChange={setBlkSlugs} />
                  <button
                    onClick={addBlocked}
                    disabled={blkSlugs?.length === 0}
                    className="rounded-full bg-norte-green px-6 py-2.5 text-sm font-extrabold text-norte-cream transition hover:bg-norte-green-light disabled:opacity-50"
                  >
                    {sel.from === sel.to ? 'Sin cupo este día' : 'Sin cupo en estos días'}
                  </button>
                </div>

                <div className="space-y-3 rounded-2xl bg-white p-4">
                  <h4 className="text-sm font-extrabold text-norte-green">Aumento desde el {shortDate(sel.from)}</h4>
                  <div className="flex flex-wrap gap-3">
                    <select value={incType} onChange={(e) => setIncType(e.target.value as 'percent' | 'amount')} className={field}>
                      <option value="percent">Porcentaje (%)</option>
                      <option value="amount">Monto ($)</option>
                    </select>
                    <input type="number" min={1} value={incValue || ''} onChange={(e) => setIncValue(Number(e.target.value))} placeholder="Cantidad" className={`${field} w-28`} />
                    <input value={incNote} maxLength={80} onChange={(e) => setIncNote(e.target.value)} placeholder="Motivo (opcional)" className={`${field} min-w-0 flex-1`} />
                  </div>
                  <ExcursionPicker excursions={excursions} value={incSlugs} onChange={setIncSlugs} />
                  <button
                    onClick={addIncrease}
                    disabled={incSlugs?.length === 0 || !(incValue > 0)}
                    className="rounded-full bg-norte-green px-6 py-2.5 text-sm font-extrabold text-norte-cream transition hover:bg-norte-green-light disabled:opacity-50"
                  >
                    Agregar aumento
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-norte-green">Todas las fechas sin cupo</h3>
          <div className="mt-3 space-y-4">
            {av.blocked.length === 0 && <p className="text-sm text-norte-gray">No hay fechas cargadas.</p>}
            {pageOf(av.blocked, pb).map((b, k) => {
              const i = pb * PAGE + k;
              return (
                <div key={i} className="flex flex-wrap items-center gap-3 border-b border-black/5 pb-4 last:border-0">
                  <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-extrabold text-red-700">{rangeText(b.from, b.to)}</span>
                  <input value={b.note ?? ''} maxLength={80} placeholder="Motivo (opcional)" onChange={(e) => setBlocked(i, { note: e.target.value })} className={`${field} min-w-0 flex-1`} />
                  <button onClick={() => goTo(b.from)} className={`${pillBtn} bg-norte-green/10 text-norte-green hover:bg-norte-green/20`}>Ver en el calendario</button>
                  <button onClick={() => removeBlocked(i)} className={`${pillBtn} bg-red-50 text-red-600 hover:bg-red-100`}>Quitar</button>
                  <ExcursionPicker excursions={excursions} value={b.slugs} onChange={(v) => setBlocked(i, { slugs: v })} />
                </div>
              );
            })}
          </div>
          <Pager page={pb} total={av.blocked.length} onPage={setPb} />
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-norte-green">Todos los aumentos de precios</h3>
          <div className="mt-3 space-y-4">
            {av.increases.length === 0 && <p className="text-sm text-norte-gray">No hay aumentos cargados.</p>}
            {pageOf(av.increases, pi).map((inc, k) => {
              const i = pi * PAGE + k;
              return (
                <div key={i} className="flex flex-wrap items-center gap-3 border-b border-black/5 pb-4 last:border-0">
                  <span className="rounded-full bg-norte-yellow px-3 py-1 text-xs font-extrabold text-norte-green">Desde el {shortDate(inc.from)}</span>
                  <select value={inc.type} onChange={(e) => setInc(i, { type: e.target.value as 'percent' | 'amount' })} className={field}>
                    <option value="percent">Porcentaje (%)</option>
                    <option value="amount">Monto ($)</option>
                  </select>
                  <input type="number" min={1} value={inc.value || ''} onChange={(e) => setInc(i, { value: Number(e.target.value) })} className={`${field} w-28`} />
                  <input value={inc.note ?? ''} maxLength={80} placeholder="Motivo (opcional)" onChange={(e) => setInc(i, { note: e.target.value })} className={`${field} min-w-0 flex-1`} />
                  <button onClick={() => goTo(inc.from)} className={`${pillBtn} bg-norte-green/10 text-norte-green hover:bg-norte-green/20`}>Ver en el calendario</button>
                  <button onClick={() => removeInc(i)} className={`${pillBtn} bg-red-50 text-red-600 hover:bg-red-100`}>Quitar</button>
                  <ExcursionPicker excursions={excursions} value={inc.slugs} onChange={(v) => setInc(i, { slugs: v })} />
                </div>
              );
            })}
          </div>
          <Pager page={pi} total={av.increases.length} onPage={setPi} />
        </div>
      </div>
    </>
  );
}
