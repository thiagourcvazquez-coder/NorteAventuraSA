import { useEffect, useState } from 'react';
import { adminFetch } from '../../lib/api';
import type { AdminExcursion } from './Admin';
import MonthFilter, { periodLabel } from './MonthFilter';
import { downloadCsv, printTable } from '../../lib/exportData';

interface Period {
  views: number;
  visitors: number;
  clicks: Record<string, number>;
  daily: { d: string; views: number; visitors: number }[];
  pages: { path: string; views: number }[];
  sources: { name: string; n: number }[];
  countries: { name: string; n: number }[];
  devices: Record<string, number>;
}
interface Data {
  month: string;
  current: Period;
  previous: Period;
  reservations: { count: number; paid: number };
  previousReservations: { count: number; paid: number };
}

const card = 'rounded-2xl bg-norte-green p-6 sm:p-7';
const nf = new Intl.NumberFormat('es-AR');
const money = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

const CLICK_LABEL: Record<string, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  email: 'Mail',
  telefono: 'Teléfono',
  mapa: 'Mapa / cómo llegar',
};

function monthLabel(m: string) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
}

function countryName(code: string) {
  try {
    return new Intl.DisplayNames(['es'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

function Delta({ now, before }: { now: number; before: number }) {
  if (!before && !now) return <span className="text-xs text-norte-cream/40">sin datos</span>;
  if (!before) return <span className="text-xs font-bold text-[#bfdb26]">nuevo</span>;
  const p = Math.round(((now - before) / before) * 100);
  return (
    <span className={`text-xs font-bold ${p >= 0 ? 'text-[#bfdb26]' : 'text-[#fb950e]'}`}>
      {p >= 0 ? '▲' : '▼'} {Math.abs(p)}% <span className="font-semibold text-norte-cream/45">vs. mes anterior</span>
    </span>
  );
}

function Kpi({ label, value, now, before }: { label: string; value: string; now: number; before: number }) {
  return (
    <div className={card}>
      <p className="text-[11px] font-bold uppercase tracking-wider text-norte-cream/50">{label}</p>
      <p className="display mt-2 text-4xl text-norte-cream">{value}</p>
      <div className="mt-1.5">
        <Delta now={now} before={before} />
      </div>
    </div>
  );
}

function Bars({ items, empty }: { items: { label: string; n: number }[]; empty: string }) {
  const max = Math.max(1, ...items.map((i) => i.n));
  if (!items.length) return <p className="mt-4 text-sm text-norte-cream/50">{empty}</p>;
  return (
    <div className="mt-4 space-y-3">
      {items.map((i) => (
        <div key={i.label}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="truncate font-semibold text-norte-cream">{i.label}</span>
            <span className="font-extrabold text-norte-cream">{nf.format(i.n)}</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[#bfdb26]" style={{ width: `${(i.n / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Barras por día del mes (visitas); las barras de días sin datos quedan vacías. */
function DailyChart({ month, daily }: { month: string; daily: Period['daily'] }) {
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const byDay = new Map(daily.map((d) => [Number(d.d.slice(8, 10)), d]));
  const max = Math.max(1, ...daily.map((d) => d.views));
  const [hover, setHover] = useState<number | null>(null);
  const sel = hover ? byDay.get(hover) : null;
  return (
    <div>
      <p className="h-5 text-xs font-semibold text-norte-cream/70">
        {hover ? `${hover} de ${monthLabel(month).split(' ')[0]}: ${sel?.views ?? 0} visitas · ${sel?.visitors ?? 0} visitantes` : 'Pasá el mouse o tocá una barra para ver el día'}
      </p>
      <div className="mt-2 flex h-40 items-end gap-[3px]">
        {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
          const v = byDay.get(d)?.views ?? 0;
          return (
            <button
              key={d}
              type="button"
              onMouseEnter={() => setHover(d)}
              onMouseLeave={() => setHover(null)}
              onClick={() => setHover(d)}
              aria-label={`Día ${d}: ${v} visitas`}
              className="group flex h-full flex-1 items-end"
            >
              <span
                className={`block w-full rounded-t transition ${v ? 'bg-[#bfdb26] group-hover:bg-[#fb950e]' : 'bg-white/10'}`}
                style={{ height: v ? `${Math.max(4, (v / max) * 100)}%` : '3px' }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[10px] font-semibold text-norte-cream/40">
        <span>1</span>
        <span>{Math.round(days / 2)}</span>
        <span>{days}</span>
      </div>
    </div>
  );
}

export default function Analytics({ excursions }: { excursions: AdminExcursion[] | null }) {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    setError('');
    adminFetch<Data>(`/analytics?month=${month}`).then(setData).catch((e) => setError(e.message));
  }, [month]);

  const names = new Map((excursions ?? []).map((e) => [e.slug, e.name]));
  const pageName = (p: string) => {
    if (p === '/') return 'Inicio';
    const slug = p.match(/^\/excursion\/([^/?#]+)/)?.[1];
    if (slug) return names.get(slug) ?? slug;
    return { '/excursiones': 'Todas las excursiones', '/nosotros': 'Nosotros', '/contacto': 'Contacto', '/pago': 'Resultado de pago' }[p] ?? p;
  };

  const cur = data?.current;
  const prev = data?.previous;
  const clickTotal = (p?: Period) => Object.values(p?.clicks ?? {}).reduce((a, n) => a + n, 0);
  const total = (o?: Record<string, number>) => Object.values(o ?? {}).reduce((a, n) => a + n, 0);
  const devices = cur?.devices ?? {};
  const devTotal = total(devices);
  const empty = cur && !cur.views && !clickTotal(cur);

  /** Filas planas del mes para Excel y PDF. */
  function reportRows(): (string | number)[][] {
    if (!data || !cur || !prev) return [];
    const r: (string | number)[][] = [
      ['Resumen', 'Visitas', cur.views],
      ['Resumen', 'Visitantes', cur.visitors],
      ['Resumen', 'Clics para contactar', clickTotal(cur)],
      ['Resumen', 'Reservas', data.reservations.count],
      ['Resumen', 'Cobrado online', data.reservations.paid],
      ['Mes anterior', 'Visitas', prev.views],
      ['Mes anterior', 'Visitantes', prev.visitors],
      ['Mes anterior', 'Reservas', data.previousReservations.count],
    ];
    cur.pages.forEach((p) => r.push(['Páginas más vistas', pageName(p.path), p.views]));
    Object.entries(cur.clicks).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => r.push(['Clics para contactar', CLICK_LABEL[k] ?? k, n]));
    cur.sources.forEach((s) => r.push(['De dónde llegan', s.name === 'directo' ? 'Directo' : s.name, s.n]));
    cur.countries.forEach((c) => r.push(['País', countryName(c.name), c.n]));
    Object.entries(devices).forEach(([k, n]) => r.push(['Dispositivo', k, n]));
    cur.daily.forEach((d) => r.push(['Visitas por día', d.d, d.views]));
    return r;
  }

  return (
    <div className="grid gap-5 p-5 sm:p-7 lg:grid-cols-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:col-span-4">
        <h3 className="display text-xl capitalize text-norte-green">{monthLabel(month)}</h3>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <MonthFilter value={month} onChange={setMonth} />
          {data && cur && (
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button
                onClick={() => downloadCsv(`estadisticas-${month}`, ['Sección', 'Concepto', 'Valor'], reportRows())}
                className="rounded-full bg-norte-yellow px-4 py-2 text-center text-xs font-extrabold text-norte-green transition hover:bg-norte-yellow-dark"
              >
                Descargar Excel
              </button>
              <button
                onClick={() =>
                  printTable({
                    title: 'Estadísticas',
                    subtitle: `${periodLabel(month)} · visitas, clics y reservas`,
                    headers: ['Sección', 'Concepto', 'Valor'],
                    rows: reportRows(),
                    rightCols: [2],
                  })
                }
                className="rounded-full bg-norte-green px-4 py-2 text-center text-xs font-extrabold text-norte-cream transition hover:bg-norte-green-light"
              >
                Imprimir / PDF
              </button>
            </div>
          )}
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-600 lg:col-span-4">{error}</p>}
      {!data && !error && <p className="text-sm text-norte-gray lg:col-span-4">Cargando</p>}

      {data && cur && prev && (
        <>
          <Kpi label="Visitas" value={nf.format(cur.views)} now={cur.views} before={prev.views} />
          <Kpi label="Visitantes" value={nf.format(cur.visitors)} now={cur.visitors} before={prev.visitors} />
          <Kpi label="Clics para contactar" value={nf.format(clickTotal(cur))} now={clickTotal(cur)} before={clickTotal(prev)} />
          <Kpi label="Reservas" value={nf.format(data.reservations.count)} now={data.reservations.count} before={data.previousReservations.count} />

          {empty && (
            <p className="rounded-lg bg-white px-4 py-3 text-sm font-medium text-norte-gray ring-1 ring-norte-green/10 lg:col-span-4">
              Todavía no hay datos de este mes. Las visitas se empiezan a contar desde que se activó el contador; no hay historial anterior.
            </p>
          )}

          <div className={`${card} lg:col-span-4`}>
            <h3 className="display text-lg uppercase tracking-wide text-norte-cream">Visitas por día</h3>
            <div className="mt-4">
              <DailyChart month={month} daily={cur.daily} />
            </div>
          </div>

          <div className={`${card} lg:col-span-2`}>
            <h3 className="display text-lg uppercase tracking-wide text-norte-cream">Páginas más vistas</h3>
            <Bars items={cur.pages.map((p) => ({ label: pageName(p.path), n: p.views }))} empty="Sin visitas este mes." />
          </div>

          <div className={`${card} lg:col-span-2`}>
            <h3 className="display text-lg uppercase tracking-wide text-norte-cream">Clics para contactar</h3>
            <Bars
              items={Object.entries(cur.clicks)
                .sort((a, b) => b[1] - a[1])
                .map(([k, n]) => ({ label: CLICK_LABEL[k] ?? k, n }))}
              empty="Sin clics este mes."
            />
          </div>

          <div className={`${card} lg:col-span-2`}>
            <h3 className="display text-lg uppercase tracking-wide text-norte-cream">De dónde llegan</h3>
            <Bars
              items={cur.sources.map((s) => ({ label: s.name === 'directo' ? 'Directo (escribieron la dirección)' : s.name, n: s.n }))}
              empty="Sin datos todavía."
            />
          </div>

          <div className={`${card} lg:col-span-2`}>
            <h3 className="display text-lg uppercase tracking-wide text-norte-cream">Desde qué país</h3>
            <Bars items={cur.countries.map((c) => ({ label: countryName(c.name), n: c.n }))} empty="Sin datos todavía." />
            {devTotal > 0 && (
              <p className="mt-5 border-t border-white/10 pt-4 text-sm text-norte-cream/70">
                Dispositivo:{' '}
                {Object.entries(devices)
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, n]) => `${Math.round((n / devTotal) * 100)}% ${k}`)
                  .join(' · ')}
              </p>
            )}
          </div>

          <p className="text-xs text-norte-gray lg:col-span-4">
            Las visitas del equipo no se cuentan (las que entran al panel desde ese navegador). Un visitante es un navegador distinto;
            si la misma persona entra desde el celular y la compu, cuenta como dos. Reservas: las que se cargaron en el mes
            {data.reservations.paid ? ` (cobradas online: ${money(data.reservations.paid)})` : ''}.
          </p>
        </>
      )}
    </div>
  );
}
