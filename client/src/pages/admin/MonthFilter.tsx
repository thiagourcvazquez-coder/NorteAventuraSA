const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** Etiqueta legible del período: "marzo de 2026", "2026" o "Todas las fechas". */
export function periodLabel(v: string): string {
  if (!v) return 'todas las fechas';
  const [y, m] = v.split('-');
  return m ? `${MONTHS[Number(m) - 1].toLowerCase()} de ${y}` : `todo ${y}`;
}

/**
 * Filtro por año y mes. El valor es "AAAA-MM" (un mes), "AAAA" (todo el año) o "" (todo).
 * - flexible: permite elegir "Todo el año" y "Todos los años".
 * - tone: 'dark' para tarjetas oscuras, 'light' para fondo claro.
 */
export default function MonthFilter({
  value,
  onChange,
  flexible = false,
  tone = 'light',
}: {
  value: string;
  onChange: (v: string) => void;
  flexible?: boolean;
  tone?: 'dark' | 'light';
}) {
  const now = new Date();
  const [y = '', m = ''] = value.split('-');
  const first = Math.min(2025, Number(y) || 2025);
  const years: number[] = [];
  for (let i = now.getFullYear() + 1; i >= first; i--) years.push(i);

  // sm:w-auto para que en pantallas anchas no se estiren
  const cls =
    tone === 'dark'
      ? 'w-full min-w-0 rounded-lg bg-white/10 sm:w-auto px-3 py-2 text-sm font-bold text-norte-cream outline-none transition hover:bg-white/15 focus:ring-2 focus:ring-norte-yellow/50 [&>option]:text-norte-green'
      : 'w-full min-w-0 rounded-lg border border-norte-green/20 bg-white sm:w-auto px-3 py-2 text-sm font-bold text-norte-green outline-none transition focus:border-norte-yellow-dark focus:ring-2 focus:ring-norte-yellow/40';

  function setYear(ny: string) {
    if (!ny) return onChange('');
    onChange(m ? `${ny}-${m}` : flexible ? ny : `${ny}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  }
  function setMonth(nm: string) {
    const yy = y || String(now.getFullYear());
    onChange(nm ? `${yy}-${nm}` : yy);
  }

  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
      <select value={m} onChange={(e) => setMonth(e.target.value)} className={cls} aria-label="Mes" disabled={flexible && !y}>
        {flexible && <option value="">Todo el año</option>}
        {MONTHS.map((n, i) => (
          <option key={n} value={String(i + 1).padStart(2, '0')}>
            {n}
          </option>
        ))}
      </select>
      <select value={y} onChange={(e) => setYear(e.target.value)} className={cls} aria-label="Año">
        {flexible && <option value="">Todos los años</option>}
        {years.map((yy) => (
          <option key={yy} value={String(yy)}>
            {yy}
          </option>
        ))}
      </select>
    </div>
  );
}
