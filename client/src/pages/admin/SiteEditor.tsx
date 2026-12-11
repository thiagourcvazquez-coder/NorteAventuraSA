import { useEffect, useState } from 'react';
import { adminFetch } from '../../lib/api';
import { ImageUpload } from './ContentFields';
import DatePicker from '../../components/ui/DatePicker';
import { EMPTY_AVAILABILITY, parseAvailability, type Availability } from '../../lib/availability';

export const DEFAULT_HERO = '/img/2025/04/DJI_0686.webp';

/** Pestaña "Sitio": foto principal (hero) de la página de inicio. */
export default function SiteEditor() {
  const [hero, setHero] = useState<string | null>(null);
  const [saved, setSaved] = useState('');
  const [state, setState] = useState<'idle' | 'saving' | 'ok'>('idle');
  const [error, setError] = useState('');
  const [av, setAv] = useState<Availability>(EMPTY_AVAILABILITY);
  const [avSaved, setAvSaved] = useState('');
  const [avState, setAvState] = useState<'idle' | 'saving' | 'ok'>('idle');
  const today = new Date().toISOString().slice(0, 10);

  async function saveAv() {
    setAvState('saving');
    setError('');
    try {
      await adminFetch('/site', { method: 'PUT', body: JSON.stringify({ availability: av }) });
      setAvSaved(JSON.stringify(av));
      setAvState('ok');
      setTimeout(() => setAvState('idle'), 2500);
    } catch (e) {
      setError((e as Error).message);
      setAvState('idle');
    }
  }

  useEffect(() => {
    adminFetch<Record<string, string>>('/site')
      .then((s) => {
        setHero(s.hero_image ?? '');
        setSaved(s.hero_image ?? '');
        const a = parseAvailability(s.availability);
        setAv(a);
        setAvSaved(JSON.stringify(a));
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  async function save() {
    if (hero === null) return;
    setState('saving');
    setError('');
    try {
      await adminFetch('/site', { method: 'PUT', body: JSON.stringify({ hero_image: hero }) });
      setSaved(hero);
      setState('ok');
      setTimeout(() => setState('idle'), 2500);
    } catch (e) {
      setError((e as Error).message);
      setState('idle');
    }
  }

  if (hero === null && !error) return <p className="p-6 text-sm text-norte-gray">Cargando…</p>;

  return (
    <div className="space-y-6 p-5 sm:p-8">
      <div>
        <h2 className="display text-2xl text-norte-green">Foto principal de la home</h2>
        <p className="mt-1 max-w-2xl text-sm text-norte-gray">
          Es la foto grande de la portada del sitio. Conviene una foto horizontal, de buena calidad y con personas.
          Si la dejás vacía se usa la foto original.
        </p>
      </div>

      <div className="max-w-2xl rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
        <ImageUpload value={hero ?? ''} onChange={setHero} folder="hero" hint="Se achica sola al subirla." />
        <div className="relative mt-5 aspect-[16/7] overflow-hidden rounded-2xl bg-norte-green">
          <img src={hero || DEFAULT_HERO} alt="Vista previa del hero" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-norte-green-dark/80 via-norte-green-dark/20 to-norte-green-dark/40" />
          <p className="absolute bottom-3 left-4 text-xs font-extrabold uppercase tracking-widest text-norte-cream/80">Vista previa</p>
        </div>
        {error && <p className="mt-3 text-sm font-medium text-red-600">{error}</p>}
        <div className="mt-5 flex items-center gap-3">
          <button
            onClick={save}
            disabled={state === 'saving' || hero === saved}
            className="rounded-full bg-norte-green px-7 py-2.5 text-sm font-extrabold text-norte-cream transition hover:bg-norte-green-light disabled:opacity-50"
          >
            {state === 'saving' ? 'Guardando…' : 'Guardar'}
          </button>
          {state === 'ok' && <span className="text-sm font-bold text-emerald-600">✓ Guardado. Ya se ve en el sitio.</span>}
        </div>
      </div>

      <div>
        <h2 className="display text-2xl text-norte-green">Fechas sin cupo y aumentos</h2>
        <p className="mt-1 max-w-2xl text-sm text-norte-gray">
          Las fechas sin cupo no se pueden elegir al reservar. Los dos avisos se ven como pastillas amarillas arriba del catálogo.
          El aumento es solo un aviso: los precios de cada excursión se cambian en la pestaña Excursiones.
        </p>
      </div>

      <div className="max-w-2xl space-y-8 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
        <div>
          <h3 className="text-sm font-extrabold text-norte-green">Fechas sin cupo</h3>
          <div className="mt-3 space-y-3">
            {av.blocked.length === 0 && <p className="text-sm text-norte-gray">No hay fechas cargadas.</p>}
            {av.blocked.map((b, i) => (
              <div key={i} className="flex flex-wrap items-end gap-3">
                <label className="text-xs font-bold text-norte-gray">
                  Desde
                  <DatePicker light value={b.from} min={today} onChange={(v) => setAv({ ...av, blocked: av.blocked.map((x, j) => (j === i ? { ...x, from: v, to: x.to < v ? v : x.to } : x)) })} />
                </label>
                <label className="text-xs font-bold text-norte-gray">
                  Hasta
                  <DatePicker light value={b.to} min={b.from} onChange={(v) => setAv({ ...av, blocked: av.blocked.map((x, j) => (j === i ? { ...x, to: v } : x)) })} />
                </label>
                <input
                  value={b.note ?? ''}
                  maxLength={80}
                  placeholder="Motivo (opcional)"
                  onChange={(e) => setAv({ ...av, blocked: av.blocked.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)) })}
                  className="min-w-0 flex-1 rounded-lg border border-norte-green/20 px-3 py-2.5 text-sm outline-none focus:border-norte-yellow-dark"
                />
                <button
                  onClick={() => setAv({ ...av, blocked: av.blocked.filter((_, j) => j !== i) })}
                  className="rounded-full bg-red-50 px-4 py-2 text-xs font-extrabold text-red-600 transition hover:bg-red-100"
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>
          <button
            onClick={() => setAv({ ...av, blocked: [...av.blocked, { from: today, to: today }] })}
            className="mt-4 rounded-full bg-norte-green/10 px-5 py-2 text-xs font-extrabold text-norte-green transition hover:bg-norte-green/20"
          >
            Agregar fecha
          </button>
        </div>

        <div>
          <h3 className="text-sm font-extrabold text-norte-green">Aumento de precios</h3>
          <div className="mt-3 space-y-3">
            {av.increases.length === 0 && <p className="text-sm text-norte-gray">No hay aumentos cargados.</p>}
            {av.increases.map((inc, i) => {
              const set = (patch: Partial<typeof inc>) => setAv({ ...av, increases: av.increases.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
              return (
                <div key={i} className="flex flex-wrap items-end gap-3">
                  <label className="text-xs font-bold text-norte-gray">
                    A partir del
                    <DatePicker light value={inc.from} min={today} onChange={(v) => set({ from: v })} />
                  </label>
                  <label className="text-xs font-bold text-norte-gray">
                    Tipo
                    <select
                      value={inc.type}
                      onChange={(e) => set({ type: e.target.value as 'percent' | 'amount' })}
                      className="mt-1 block rounded-lg border border-norte-green/20 bg-white px-3 py-2.5 text-sm outline-none"
                    >
                      <option value="percent">Porcentaje (%)</option>
                      <option value="amount">Monto ($)</option>
                    </select>
                  </label>
                  <label className="text-xs font-bold text-norte-gray">
                    Cantidad
                    <input
                      type="number"
                      min={1}
                      value={inc.value || ''}
                      onChange={(e) => set({ value: Number(e.target.value) })}
                      className="mt-1 block w-28 rounded-lg border border-norte-green/20 px-3 py-2.5 text-sm outline-none focus:border-norte-yellow-dark"
                    />
                  </label>
                  <input
                    value={inc.note ?? ''}
                    maxLength={80}
                    placeholder="Motivo (opcional)"
                    onChange={(e) => set({ note: e.target.value })}
                    className="min-w-0 flex-1 rounded-lg border border-norte-green/20 px-3 py-2.5 text-sm outline-none focus:border-norte-yellow-dark"
                  />
                  <button
                    onClick={() => setAv({ ...av, increases: av.increases.filter((_, j) => j !== i) })}
                    className="rounded-full bg-red-50 px-4 py-2 text-xs font-extrabold text-red-600 transition hover:bg-red-100"
                  >
                    Quitar
                  </button>
                </div>
              );
            })}
          </div>
          <button
            onClick={() => setAv({ ...av, increases: [...av.increases, { from: today, type: 'percent', value: 10 }] })}
            className="mt-4 rounded-full bg-norte-green/10 px-5 py-2 text-xs font-extrabold text-norte-green transition hover:bg-norte-green/20"
          >
            Agregar aumento
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={saveAv}
            disabled={avState === 'saving' || JSON.stringify(av) === avSaved}
            className="rounded-full bg-norte-green px-7 py-2.5 text-sm font-extrabold text-norte-cream transition hover:bg-norte-green-light disabled:opacity-50"
          >
            {avState === 'saving' ? 'Guardando…' : 'Guardar'}
          </button>
          {avState === 'ok' && <span className="text-sm font-bold text-emerald-600">✓ Guardado. Ya se ve en el sitio.</span>}
        </div>
      </div>
    </div>
  );
}
