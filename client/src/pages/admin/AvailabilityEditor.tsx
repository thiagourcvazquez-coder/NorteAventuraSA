import { useEffect, useMemo, useState } from 'react';
import { adminFetch } from '../../lib/api';
import { applyBlocked, applyIncrease, eachDay } from '../../lib/availabilityOps';
import { formatPrice } from '../../lib/format';
import { EMPTY_AVAILABILITY, adjustValue, parseAvailability, todayLocal, shortDate, type Availability, type PriceIncrease } from '../../lib/availability';
import type { AdminExcursion } from './Admin';

const field = 'rounded-lg border border-norte-green/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-norte-yellow-dark';
const pillBtn = 'rounded-full px-4 py-2 text-xs font-extrabold transition';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DAYS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];
const isoOf = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const longDate = (v: string) => {
  const [y, m, d] = v.split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]} de ${y}`;
};
const incText = (i: PriceIncrease) => adjustValue(i, (n) => formatPrice(n));
const whenText = (i: PriceIncrease) => (i.to && i.to !== i.from ? `del ${shortDate(i.from)} al ${shortDate(i.to)}` : i.to ? `el ${shortDate(i.from)}` : `desde el ${shortDate(i.from)}`);

type Sel = { from: string; to: string } | null;

/** Calendario grande: cada día muestra cuántas excursiones tiene bloqueadas y si hay cambios de precio. */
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
        <p className="text-center text-lg font-extrabold text-norte-green">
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
              aria-label={`${longDate(day)}${blocked.length ? ', con excursiones bloqueadas' : ''}${incs.length ? ', con cambio de precio' : ''}`}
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
                  {allBlocked ? 'Todas bloqueadas' : `${blockedCount} bloqueada${blockedCount === 1 ? '' : 's'}`}
                </span>
              )}
              {incs.length > 0 && (
                <span className="truncate rounded-full bg-norte-yellow px-1.5 py-0.5 text-[9px] font-extrabold text-norte-green sm:text-[11px]">
                  {incs.length === 1 ? incText(incs[0]) : `${incs.length} cambios`}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Calendario: al tocar un día se ve cada excursión y se la bloquea, habilita o se le pone un aumento. */
export default function AvailabilityEditor({ excursions }: { excursions: AdminExcursion[] }) {
  const today = todayLocal();
  const [ty, tm] = today.split('-').map(Number);
  const [av, setAv] = useState<Availability>(EMPTY_AVAILABILITY);
  const [saved, setSaved] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'ok'>('idle');
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState({ y: ty, m: tm - 1 });
  const [sel, setSel] = useState<Sel>(null);
  const [multi, setMulti] = useState(false);
  const [anchor, setAnchor] = useState<string | null>(null);
  // panel del día
  const [q, setQ] = useState('');
  const [listView, setListView] = useState<'todas' | 'elegidas' | 'faltan'>('todas');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState('');
  const [incKind, setIncKind] = useState<'up' | 'down'>('up');
  const [incType, setIncType] = useState<'percent' | 'amount'>('percent');
  const [incValue, setIncValue] = useState(10);
  const [incForever, setIncForever] = useState(true);

  const all = useMemo(() => excursions.map((e) => e.slug), [excursions]);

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
  const shown = useMemo(
    () => excursions.filter((e) => `${e.name} ${e.location}`.toLowerCase().includes(q.trim().toLowerCase())),
    [excursions, q],
  );
  const listed = shown.filter((e) => listView === 'todas' || (listView === 'elegidas') === picked.has(e.slug));
  const days = useMemo(() => (sel ? eachDay(sel.from, sel.to) : []), [sel]);

  function pick(day: string) {
    if (day < today) return;
    if (!multi) setSel({ from: day, to: day });
    else if (anchor === null) {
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

  /** Cuántos días del rango elegido tiene sin cupo una excursión. */
  const blockedDays = (slug: string) =>
    days.filter((d) => av.blocked.some((b) => d >= b.from && d <= b.to && (!b.slugs || b.slugs.includes(slug)))).length;
  const incsOf = (slug: string) =>
    sel ? av.increases.filter((i) => inEffect(i) && (!i.slugs || i.slugs.includes(slug))) : [];
  /** El cambio de precio rige en alguno de los días elegidos. */
  function inEffect(i: PriceIncrease) {
    return !!sel && i.from <= sel.to && (!i.to || i.to >= sel.from);
  }

  const setBlocked = (targets: string[], disable: boolean) => {
    if (!sel || !targets.length) return;
    setAv({ ...av, blocked: applyBlocked(av.blocked, sel.from, sel.to, targets, disable, note.trim().slice(0, 80), all) });
  };
  const setIncrease = (targets: string[], on: boolean) => {
    if (!sel || !targets.length) return;
    if (on && !(incValue > 0)) return;
    const spec = on
      ? {
          from: sel.from,
          to: incForever ? undefined : sel.to,
          type: incType,
          value: incKind === 'down' ? -incValue : incValue,
          note: note.trim().slice(0, 80),
        }
      : null;
    // al poner uno nuevo se reemplaza el que arrancaba ese mismo día; al quitar, los que rigen en las fechas elegidas
    setAv({ ...av, increases: applyIncrease(av.increases, targets, spec, all, on ? (r) => r.from === sel.from : inEffect) });
  };
  const togglePick = (slug: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(slug)) n.delete(slug);
      else n.add(slug);
      return n;
    });
  const selectShown = (on: boolean) =>
    setPicked((p) => {
      const n = new Set(p);
      for (const e of shown) on ? n.add(e.slug) : n.delete(e.slug);
      return n;
    });
  const targets = [...picked].filter((s) => all.includes(s));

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
        <h2 className="display text-2xl text-norte-green">Calendario: fechas sin cupo y cambios de precio</h2>
        <p className="mt-1 max-w-2xl text-sm text-norte-gray">
          Tocá un día del calendario. Abajo aparecen todas las excursiones para bloquearlas o cambiarles el precio (subirlo o bajarlo). Los cambios se ven
          en el sitio cuando tocás Guardar. El cambio de precio es solo un aviso: los precios se cambian en Excursiones.
        </p>
      </div>

      <div className="max-w-5xl space-y-6 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={save}
            disabled={state === 'saving' || !dirty}
            className="rounded-full bg-norte-green px-7 py-2.5 text-sm font-extrabold text-norte-cream transition hover:bg-norte-green-light disabled:opacity-50"
          >
            {state === 'saving' ? 'Guardando…' : 'Guardar'}
          </button>
          {dirty && state !== 'saving' && <span className="text-sm font-bold text-amber-700">Hay cambios sin guardar.</span>}
          {state === 'ok' && <span className="text-sm font-bold text-emerald-600">Guardado. Ya se ve en el sitio.</span>}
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
          <span className="rounded-full bg-red-100 px-3 py-1 text-red-700">Excursiones bloqueadas</span>
          <span className="rounded-full bg-norte-yellow px-3 py-1 text-norte-green">Cambio de precio desde ese día</span>
          <span className="rounded-full bg-norte-green px-3 py-1 text-norte-cream">Día elegido</span>
        </div>

        <div className="rounded-2xl bg-norte-cream/50 p-4 sm:p-5">
          {!sel ? (
            <p className="text-sm text-norte-gray">Elegí un día en el calendario para ver las excursiones de esa fecha.</p>
          ) : all.length === 0 ? (
            <p className="text-sm text-norte-gray">Cargando excursiones…</p>
          ) : (
            <div className="space-y-4">
              <h3 className="text-lg font-extrabold text-norte-green">
                {sel.from === sel.to ? longDate(sel.from) : `Del ${longDate(sel.from)} al ${longDate(sel.to)}`}
              </h3>

              <input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                    }}
                placeholder="Buscar excursión"
                className={`${field} w-full sm:w-80`}
              />

              <div className="space-y-3 rounded-2xl bg-white p-4">
                <label className="flex w-fit cursor-pointer items-center gap-3 text-sm font-bold text-norte-green">
                  <input
                    type="checkbox"
                    checked={shown.length > 0 && shown.every((e) => picked.has(e.slug))}
                    onChange={(e) => selectShown(e.target.checked)}
                    className="h-4 w-4 accent-[#1f3a1d]"
                  />
                  Seleccionar todo ({shown.length})
                </label>
                <p className="text-xs font-bold text-norte-gray">
                  {targets.length ? `${targets.length} elegidas. Aplicá a todas juntas:` : 'Tildá excursiones para aplicar una acción a varias a la vez.'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button disabled={!targets.length} onClick={() => setBlocked(targets, true)} className={`${pillBtn} bg-red-100 text-red-700 hover:bg-red-200 disabled:opacity-40`}>
                    Bloquear
                  </button>
                  <button disabled={!targets.length} onClick={() => setBlocked(targets, false)} className={`${pillBtn} bg-emerald-100 text-emerald-700 hover:bg-emerald-200 disabled:opacity-40`}>
                    Desbloquear
                  </button>
                  <input value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder="Motivo (opcional)" className={`${field} min-w-0 flex-1`} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-norte-green">Precio:</span>
                  <select value={incKind} onChange={(e) => setIncKind(e.target.value as 'up' | 'down')} className={field} aria-label="Subir o bajar">
                    <option value="up">Subir</option>
                    <option value="down">Bajar</option>
                  </select>
                  <select value={incType} onChange={(e) => setIncType(e.target.value as 'percent' | 'amount')} className={field} aria-label="Porcentaje o monto">
                    <option value="percent">Porcentaje (%)</option>
                    <option value="amount">Monto ($)</option>
                  </select>
                  <input type="number" min={1} value={incValue || ''} onChange={(e) => setIncValue(Number(e.target.value))} placeholder="Cantidad" className={`${field} w-28`} />
                  <select value={incForever ? 'forever' : 'only'} onChange={(e) => setIncForever(e.target.value === 'forever')} className={field} aria-label="Duración">
                    <option value="forever">Desde el {shortDate(sel.from)}, para siempre</option>
                    <option value="only">{sel.from === sel.to ? `Solo el ${shortDate(sel.from)}` : `Solo del ${shortDate(sel.from)} al ${shortDate(sel.to)}`}</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button disabled={!targets.length || !(incValue > 0)} onClick={() => setIncrease(targets, true)} className="rounded-full bg-norte-green px-5 py-2 text-xs font-extrabold text-norte-cream transition hover:bg-norte-green-light disabled:opacity-40">
                    Aplicar cambio de precio
                  </button>
                  <button disabled={!targets.length} onClick={() => setIncrease(targets, false)} className={`${pillBtn} bg-norte-green/10 text-norte-green hover:bg-norte-green/20 disabled:opacity-40`}>
                    Quitar cambio de precio
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['todas', `Todas (${shown.length})`],
                    ['elegidas', `Elegidas (${shown.filter((e) => picked.has(e.slug)).length})`],
                    ['faltan', `Sin elegir (${shown.filter((e) => !picked.has(e.slug)).length})`],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setListView(k)}
                    aria-pressed={listView === k}
                    className={`${pillBtn} ${listView === k ? 'bg-norte-green text-norte-cream' : 'bg-norte-green/10 text-norte-green hover:bg-norte-green/20'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-3">
                {listed.length === 0 && <p className="rounded-2xl bg-white p-4 text-sm text-norte-gray">No hay excursiones para mostrar con este filtro.</p>}
                {listed.map((e) => {
                  const n = blockedDays(e.slug);
                  const incs = incsOf(e.slug);
                  const full = n > 0 && n === days.length;
                  const status = n === 0 ? 'Se puede reservar' : full ? 'No se puede reservar' : `No se puede reservar ${n} de ${days.length} días`;
                  return (
                    <div key={e.slug} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-white px-4 py-3">
                      <input type="checkbox" checked={picked.has(e.slug)} onChange={() => togglePick(e.slug)} aria-label={`Elegir ${e.name}`} className="h-4 w-4 shrink-0 accent-[#1f3a1d]" />
                      <p className="min-w-0 flex-1 text-sm font-extrabold text-norte-green">{e.name}</p>
                      <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${n > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>{status}</span>
                      <div className="flex items-center gap-2 text-sm font-bold text-norte-green">
                        Bloquear
                        <button
                          type="button"
                          role="switch"
                          aria-checked={full}
                          aria-label={`Bloquear ${e.name}`}
                          onClick={() => setBlocked([e.slug], !full)}
                          className={`relative h-6 w-11 rounded-full transition ${full ? 'bg-norte-green' : 'bg-black/20'}`}
                        >
                          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${full ? 'left-[22px]' : 'left-0.5'}`} />
                        </button>
                      </div>
                      {incs.length > 0 && (
                        <div className="flex w-full flex-wrap items-center gap-2 border-t border-black/5 pt-3">
                          <span className="text-xs font-bold text-norte-gray">Precio:</span>
                          {incs.map((i) => (
                            <span key={`${i.from}${i.value}${i.type}`} className="rounded-full bg-norte-yellow px-3 py-1 text-xs font-extrabold text-norte-green">
                              {incText(i)} {whenText(i)}
                            </span>
                          ))}
                          <button
                            onClick={() => setAv({ ...av, increases: applyIncrease(av.increases, [e.slug], null, all, inEffect) })}
                            className={`${pillBtn} bg-norte-green/10 text-norte-green hover:bg-norte-green/20`}
                          >
                            Quitar cambio
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
