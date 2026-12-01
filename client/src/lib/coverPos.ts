/** Encuadre de la portada: punto de foco (x, y en %) y acercamiento. Se guarda como texto "x y zoom". */
export interface CoverPos {
  x: number;
  y: number;
  zoom: number;
}

export const DEFAULT_POS: CoverPos = { x: 35, y: 50, zoom: 1 };

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

export function parseCoverPos(s?: string | null): CoverPos {
  const m = (s ?? '').trim().split(/\s+/).map(Number);
  if (m.length !== 3 || m.some((n) => !Number.isFinite(n))) return DEFAULT_POS;
  return { x: clamp(m[0], 0, 100), y: clamp(m[1], 0, 100), zoom: clamp(m[2], 1, 3) };
}

export function formatCoverPos(p: CoverPos): string {
  const r = (n: number, d: number) => String(Math.round(n * 10 ** d) / 10 ** d);
  return `${r(clamp(p.x, 0, 100), 1)} ${r(clamp(p.y, 0, 100), 1)} ${r(clamp(p.zoom, 1, 3), 2)}`;
}

/** Estilos del encuadre: el foco se mantiene fijo al acercar (la foto se agranda desde ese punto). */
export function coverStyles(p: CoverPos) {
  const origin = `${p.x}% ${p.y}%`;
  return {
    wrap: p.zoom !== 1 ? { transform: `scale(${p.zoom})`, transformOrigin: origin } : undefined,
    img: { objectPosition: origin },
  };
}
