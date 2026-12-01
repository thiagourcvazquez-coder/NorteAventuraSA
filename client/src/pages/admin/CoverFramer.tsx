import { useRef, useState } from 'react';
import { DEFAULT_POS, coverStyles, formatCoverPos, parseCoverPos } from '../../lib/coverPos';

/**
 * Vista previa de la portada tal como se ve en el sitio (con el mapa encima).
 * Se arrastra la foto para encuadrarla y se acerca con el control de abajo, como una foto de perfil.
 */
export default function CoverFramer({
  src,
  slug,
  name,
  value,
  onChange,
}: {
  src: string;
  slug: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [mapOk, setMapOk] = useState(true);
  const [grabbing, setGrabbing] = useState(false);
  const pos = parseCoverPos(value);
  const st = coverStyles(pos);

  function move(e: React.PointerEvent) {
    const d = drag.current;
    const el = box.current;
    if (!d || !el || !size) return;
    const r = el.getBoundingClientRect();
    const ia = size.w / size.h;
    const ca = r.width / r.height;
    // Tamaño de la foto "cubriendo" el recuadro, antes del acercamiento
    const dw = ia > ca ? r.height * ia : r.width;
    const dh = ia > ca ? r.height : r.width / ia;
    const outX = pos.zoom * dw - r.width; // cuánto se puede correr en cada eje
    const outY = pos.zoom * dh - r.height;
    const nx = outX > 1 ? d.x - ((e.clientX - d.px) * 100) / outX : d.x;
    const ny = outY > 1 ? d.y - ((e.clientY - d.py) * 100) / outY : d.y;
    onChange(formatCoverPos({ ...pos, x: nx, y: ny }));
  }

  function end() {
    drag.current = null;
    setGrabbing(false);
  }

  return (
    <div>
      <div
        ref={box}
        onPointerDown={(e) => {
          drag.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y };
          e.currentTarget.setPointerCapture(e.pointerId);
          setGrabbing(true);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        className={`relative aspect-[16/9] w-full touch-none select-none overflow-hidden rounded-2xl bg-norte-green ring-1 ring-norte-green/20 ${
          grabbing ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="absolute inset-0" style={st.wrap}>
          <img
            src={src}
            alt=""
            draggable={false}
            onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            className="h-full w-full object-cover"
            style={st.img}
          />
        </div>
        {/* Igual que en el sitio: el mapa va encima de la foto, difuminado contra ella */}
        {mapOk && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 w-[54%] [mask-image:linear-gradient(to_right,transparent_24%,rgba(0,0,0,0.12)_28%,rgba(0,0,0,0.4)_32%,rgba(0,0,0,0.72)_36%,rgba(0,0,0,0.92)_40%,black_43%)]"
          >
            <img
              src={`/portadas/mapa/${slug}.webp`}
              alt=""
              onError={() => setMapOk(false)}
              className="absolute inset-y-0 right-0 h-full w-[76%] object-cover object-left"
            />
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/4 bg-gradient-to-b from-black/45 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent [mask-image:linear-gradient(to_right,black_35%,transparent_62%)]" />
        <p className="pointer-events-none absolute bottom-3 left-4 max-w-[50%] text-[clamp(14px,3vw,30px)] font-black uppercase leading-none text-white">
          {name || 'Título de la excursión'}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="flex flex-1 items-center gap-3 text-xs font-bold text-norte-green">
          Acercar
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={pos.zoom}
            onChange={(e) => onChange(formatCoverPos({ ...pos, zoom: Number(e.target.value) }))}
            className="min-w-32 flex-1 accent-norte-yellow-dark"
          />
          <span className="w-12 text-right tabular-nums text-norte-gray">{Math.round(pos.zoom * 100)}%</span>
        </label>
        <button
          type="button"
          onClick={() => onChange(formatCoverPos(DEFAULT_POS))}
          className="rounded-full border border-norte-green/25 px-4 py-2 text-xs font-bold text-norte-green transition hover:bg-norte-green/5"
        >
          Restablecer
        </button>
      </div>
      <p className="mt-2 text-xs text-norte-gray">
        Arrastrá la foto para encuadrarla; el mapa queda fijo encima. Es una vista aproximada de una pantalla de compu; en el
        celular el mapa va debajo de la foto.
      </p>
    </div>
  );
}
