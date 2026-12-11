import { useEffect, useMemo, useState } from 'react';
import { adminFetch } from '../../lib/api';
import DatePicker from '../../components/ui/DatePicker';
import { EMPTY_AVAILABILITY, parseAvailability, type Availability, type BlockedRange, type PriceIncrease } from '../../lib/availability';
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

/** Fechas sin cupo y avisos de aumento, por excursión (todas o algunas). */
export default function AvailabilityEditor({ excursions }: { excursions: AdminExcursion[] }) {
  const [av, setAv] = useState<Availability>(EMPTY_AVAILABILITY);
  const [saved, setSaved] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'ok'>('idle');
  const [error, setError] = useState('');
  const [pb, setPb] = useState(0);
  const [pi, setPi] = useState(0);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    adminFetch<Record<string, string>>('/site')
      .then((s) => {
        const a = parseAvailability(s.availability);
        setAv(a);
        setSaved(JSON.stringify(a));
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  const empty = [...av.blocked, ...av.increases].some((r) => r.slugs?.length === 0);
  const pageOf = <T,>(list: T[], p: number) => list.slice(p * PAGE, p * PAGE + PAGE);

  const setBlocked = (i: number, patch: Partial<BlockedRange>) =>
    setAv({ ...av, blocked: av.blocked.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const setInc = (i: number, patch: Partial<PriceIncrease>) =>
    setAv({ ...av, increases: av.increases.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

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

  return (
    <>
      <div className="pt-4">
        <h2 className="display text-2xl text-norte-green">Fechas sin cupo y aumentos</h2>
        <p className="mt-1 max-w-2xl text-sm text-norte-gray">
          Cada regla puede valer para todas las excursiones o solo para las que elijas. Las fechas sin cupo no se pueden reservar. Los avisos
          aparecen como pastillas amarillas en el catálogo. El aumento es solo un aviso: los precios se cambian en Excursiones.
        </p>
      </div>

      <div className="max-w-3xl space-y-8 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
        <div>
          <h3 className="text-sm font-extrabold text-norte-green">Fechas sin cupo</h3>
          <div className="mt-3 space-y-5">
            {av.blocked.length === 0 && <p className="text-sm text-norte-gray">No hay fechas cargadas.</p>}
            {pageOf(av.blocked, pb).map((b, k) => {
              const i = pb * PAGE + k;
              return (
                <div key={i} className="flex flex-wrap items-end gap-3 border-b border-black/5 pb-5 last:border-0">
                  <label className="text-xs font-bold text-norte-gray">
                    Desde
                    <DatePicker light value={b.from} min={today} onChange={(v) => setBlocked(i, { from: v, to: b.to < v ? v : b.to })} />
                  </label>
                  <label className="text-xs font-bold text-norte-gray">
                    Hasta
                    <DatePicker light value={b.to} min={b.from} onChange={(v) => setBlocked(i, { to: v })} />
                  </label>
                  <input value={b.note ?? ''} maxLength={80} placeholder="Motivo (opcional)" onChange={(e) => setBlocked(i, { note: e.target.value })} className={`${field} min-w-0 flex-1`} />
                  <button
                    onClick={() => {
                      setAv({ ...av, blocked: av.blocked.filter((_, j) => j !== i) });
                      if (pb > 0 && av.blocked.length - 1 <= pb * PAGE) setPb(pb - 1);
                    }}
                    className={`${pillBtn} bg-red-50 text-red-600 hover:bg-red-100`}
                  >
                    Quitar
                  </button>
                  <ExcursionPicker excursions={excursions} value={b.slugs} onChange={(v) => setBlocked(i, { slugs: v })} />
                </div>
              );
            })}
          </div>
          <Pager page={pb} total={av.blocked.length} onPage={setPb} />
          <button
            onClick={() => {
              setAv({ ...av, blocked: [...av.blocked, { from: today, to: today }] });
              setPb(Math.floor(av.blocked.length / PAGE));
            }}
            className={`${pillBtn} mt-4 bg-norte-green/10 text-norte-green hover:bg-norte-green/20`}
          >
            Agregar fecha
          </button>
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-norte-green">Aumento de precios</h3>
          <div className="mt-3 space-y-5">
            {av.increases.length === 0 && <p className="text-sm text-norte-gray">No hay aumentos cargados.</p>}
            {pageOf(av.increases, pi).map((inc, k) => {
              const i = pi * PAGE + k;
              return (
                <div key={i} className="flex flex-wrap items-end gap-3 border-b border-black/5 pb-5 last:border-0">
                  <label className="text-xs font-bold text-norte-gray">
                    A partir del
                    <DatePicker light value={inc.from} min={today} onChange={(v) => setInc(i, { from: v })} />
                  </label>
                  <label className="text-xs font-bold text-norte-gray">
                    Tipo
                    <select value={inc.type} onChange={(e) => setInc(i, { type: e.target.value as 'percent' | 'amount' })} className={`${field} mt-1 block`}>
                      <option value="percent">Porcentaje (%)</option>
                      <option value="amount">Monto ($)</option>
                    </select>
                  </label>
                  <label className="text-xs font-bold text-norte-gray">
                    Cantidad
                    <input type="number" min={1} value={inc.value || ''} onChange={(e) => setInc(i, { value: Number(e.target.value) })} className={`${field} mt-1 block w-28`} />
                  </label>
                  <input value={inc.note ?? ''} maxLength={80} placeholder="Motivo (opcional)" onChange={(e) => setInc(i, { note: e.target.value })} className={`${field} min-w-0 flex-1`} />
                  <button
                    onClick={() => {
                      setAv({ ...av, increases: av.increases.filter((_, j) => j !== i) });
                      if (pi > 0 && av.increases.length - 1 <= pi * PAGE) setPi(pi - 1);
                    }}
                    className={`${pillBtn} bg-red-50 text-red-600 hover:bg-red-100`}
                  >
                    Quitar
                  </button>
                  <ExcursionPicker excursions={excursions} value={inc.slugs} onChange={(v) => setInc(i, { slugs: v })} />
                </div>
              );
            })}
          </div>
          <Pager page={pi} total={av.increases.length} onPage={setPi} />
          <button
            onClick={() => {
              setAv({ ...av, increases: [...av.increases, { from: today, type: 'percent', value: 10 }] });
              setPi(Math.floor(av.increases.length / PAGE));
            }}
            className={`${pillBtn} mt-4 bg-norte-green/10 text-norte-green hover:bg-norte-green/20`}
          >
            Agregar aumento
          </button>
        </div>

        {empty && <p className="text-sm font-medium text-red-600">Hay reglas sin ninguna excursión elegida. Elegí al menos una o quitalas.</p>}
        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
        <div className="flex items-center gap-3">
          <button
            onClick={save}
            disabled={state === 'saving' || empty || JSON.stringify(av) === saved}
            className="rounded-full bg-norte-green px-7 py-2.5 text-sm font-extrabold text-norte-cream transition hover:bg-norte-green-light disabled:opacity-50"
          >
            {state === 'saving' ? 'Guardando…' : 'Guardar'}
          </button>
          {state === 'ok' && <span className="text-sm font-bold text-emerald-600">Guardado. Ya se ve en el sitio.</span>}
        </div>
      </div>
    </>
  );
}
