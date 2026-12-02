// Contador de visitas y clics propio: sin cookies, sin datos personales (id anónimo al azar en el navegador).
const API_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const ID_KEY = 'na-vid';
const NO_TRACK = 'na-no-track';

/** El equipo no se cuenta a sí mismo: se llama al ingresar al panel. */
export function skipTracking() {
  try {
    localStorage.setItem(NO_TRACK, '1');
  } catch {
    /* sin storage: no importa */
  }
}

function visitorId(): string | null {
  try {
    if (localStorage.getItem(NO_TRACK)) return null;
    let id = localStorage.getItem(ID_KEY);
    if (!id) {
      id = Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

function send(body: Record<string, unknown>) {
  const v = visitorId();
  if (!v) return;
  try {
    fetch(`${API_URL}/api/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, v }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* nunca debe romper el sitio */
  }
}

/** Origen de la visita (solo en la primera página de la sesión). */
function source(): string {
  try {
    if (sessionStorage.getItem('na-src')) return '';
    sessionStorage.setItem('na-src', '1');
    const utm = new URLSearchParams(location.search).get('utm_source');
    if (utm) return utm.toLowerCase();
    if (!document.referrer) return 'directo';
    const h = new URL(document.referrer).hostname.replace(/^www\.|^l\.|^m\./, '');
    return h === location.hostname.replace(/^www\./, '') ? '' : h;
  } catch {
    return '';
  }
}

export function trackView(path: string) {
  if (path.startsWith('/admin')) return;
  const r = source();
  send({ k: 'view', p: path, ...(r ? { r } : {}) });
}

function clickTarget(href: string): string | null {
  if (href.startsWith('mailto:')) return 'email';
  if (href.startsWith('tel:')) return 'telefono';
  let h: string;
  try {
    h = new URL(href, location.href).hostname;
  } catch {
    return null;
  }
  if (/(^|\.)wa\.me$|whatsapp\.com$/.test(h)) return 'whatsapp';
  if (/instagram\.com$/.test(h)) return 'instagram';
  if (/facebook\.com$|(^|\.)fb\.com$/.test(h)) return 'facebook';
  if (/tiktok\.com$/.test(h)) return 'tiktok';
  if (/maps\.app\.goo\.gl$|google\.[a-z.]+$/.test(h) && /maps/.test(href)) return 'mapa';
  return null;
}

/** Cuenta los clics en WhatsApp, redes, mail, teléfono y mapa, en cualquier botón del sitio. */
let clicksOn = false;
export function initClickTracking() {
  if (clicksOn) return;
  clicksOn = true;
  document.addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element | null)?.closest?.('a[href]');
      if (!a) return;
      const t = clickTarget(a.getAttribute('href') ?? '');
      if (t && !location.pathname.startsWith('/admin')) send({ k: 'click', p: location.pathname, t });
    },
    true,
  );
}

/** Clic que no es un link (ej: el botón de contacto que abre WhatsApp con window.open). */
export function trackClick(t: string) {
  if (!location.pathname.startsWith('/admin')) send({ k: 'click', p: location.pathname, t });
}
