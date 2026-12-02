import nodemailer, { type Transporter } from 'nodemailer';

/**
 * Avisos por mail al dueño. Se envían por SMTP de Gmail desde la propia casilla del negocio hacia
 * ella misma: así el mensaje sale firmado por Gmail (SPF/DKIM propios) y no cae en spam.
 * Variables en Vercel: MAIL_USER (el Gmail), MAIL_APP_PASSWORD (contraseña de aplicación de 16 letras),
 * MAIL_TO (opcional, a dónde llegan los avisos; por defecto MAIL_USER).
 */
let transporter: Transporter | null = null;

export function mailEnabled(): boolean {
  return !!(process.env.MAIL_USER && process.env.MAIL_APP_PASSWORD);
}

function getTransporter(): Transporter {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: process.env.MAIL_USER, pass: (process.env.MAIL_APP_PASSWORD ?? '').replace(/\s+/g, '') },
      connectionTimeout: 8000,
      socketTimeout: 10000,
    });
  }
  return transporter;
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

function siteUrl(): string {
  const u = (process.env.CLIENT_URL ?? '').split(',')[0].trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(u) ? u : u ? `https://${u}` : 'https://norte-aventura-salta.vercel.app';
}

/** Número para wa.me: solo dígitos y, si es un celular argentino sin el 9, se lo agrega. */
export function waPhone(raw: string): string {
  let d = String(raw).replace(/\D/g, '').replace(/^00/, '');
  if (d.startsWith('54') && !d.startsWith('549') && d.length === 12) d = `549${d.slice(2)}`;
  return d;
}

function fechaLarga(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Argentina/Salta' });
}

const money = (n: number) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

export interface ReservationMail {
  excursion: string;
  startDate: string;
  people: number;
  total: number | null;
  customer: string;
  phone: string;
  email?: string | null;
  notes?: string | null;
  paid: boolean;
  /** 'nueva' al recibirse; 'pagada' cuando Mercado Pago confirma el cobro. */
  kind: 'nueva' | 'pagada';
}

function row(label: string, value: string) {
  return `<tr><td style="padding:9px 0;border-bottom:1px solid #e9ecd9;color:#6a6e58;font-size:13px;width:38%;vertical-align:top">${label}</td><td style="padding:9px 0;border-bottom:1px solid #e9ecd9;color:#0b0d05;font-size:14px;font-weight:600;vertical-align:top">${value}</td></tr>`;
}

function button(href: string, text: string, bg: string, color: string) {
  return `<a href="${href}" style="display:inline-block;background:${bg};color:${color};text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:999px;margin:4px 6px 4px 0">${text}</a>`;
}

export function buildReservationMail(r: ReservationMail): { subject: string; html: string; text: string } {
  const site = siteUrl();
  const wa = `https://wa.me/${waPhone(r.phone)}`;
  const title = r.kind === 'pagada' ? 'Reserva pagada y confirmada' : 'Nueva reserva recibida';
  const fecha = fechaLarga(r.startDate);
  const subject = `${r.kind === 'pagada' ? 'Reserva pagada' : 'Nueva reserva'}: ${r.excursion} - ${r.people} ${r.people === 1 ? 'persona' : 'personas'} - ${r.startDate}`;
  const pago = r.paid ? 'Pagada por Mercado Pago' : 'Todavía sin pagar';

  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#f4f6ea;font-family:Segoe UI,Helvetica,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(r.customer)} reservó ${esc(r.excursion)} para el ${esc(fecha)}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6ea;padding:24px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden">
    <tr><td style="background:#0b0d05;padding:22px 28px">
      <table role="presentation" width="100%"><tr>
        <td width="64"><img src="${site}/img/2026/05/cropped-Logo-NA-transp-270x270.png" width="56" height="56" alt="Norte Aventura" style="display:block;border-radius:50%;background:#f7f8ee"></td>
        <td style="color:#f7f8ee;font-size:15px;font-weight:800;letter-spacing:.14em;text-transform:uppercase">Norte Aventura</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:#bfdb26;padding:10px 28px;color:#0b0d05;font-size:12px;font-weight:800;letter-spacing:.14em;text-transform:uppercase">${esc(title)}</td></tr>
    <tr><td style="padding:26px 28px 8px">
      <h1 style="margin:0 0 6px;font-size:24px;line-height:1.2;color:#0b0d05">${esc(r.excursion)}</h1>
      <p style="margin:0;font-size:15px;color:#4d513f">${esc(r.customer)} reservó para el <b>${esc(fecha)}</b>.</p>
    </td></tr>
    <tr><td style="padding:6px 28px 4px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${row('Personas', String(r.people))}
        ${r.total ? row('Total', esc(money(r.total))) : ''}
        ${row('Pago', esc(pago))}
        ${row('Cliente', esc(r.customer))}
        ${row('Teléfono', `<a href="${wa}" style="color:#0b0d05">${esc(r.phone)}</a>`)}
        ${r.email ? row('Email', `<a href="mailto:${esc(r.email)}" style="color:#0b0d05">${esc(r.email)}</a>`) : ''}
        ${r.notes ? row('Detalles', esc(r.notes).replace(/\n/g, '<br>')) : ''}
      </table>
    </td></tr>
    <tr><td style="padding:18px 28px 26px">
      ${button(wa, 'Escribirle por WhatsApp', '#0b0d05', '#bfdb26')}
      ${button(`${site}/admin`, 'Ver en el panel', '#fb950e', '#0b0d05')}
    </td></tr>
    <tr><td style="background:#f7f8ee;padding:14px 28px;color:#7a7e68;font-size:12px;line-height:1.5">
      Aviso automático de la página web de Norte Aventura. Para confirmar la reserva, entrá al panel &gt; Reservas.
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  const text = [
    title,
    '',
    r.excursion,
    `Fecha: ${fecha}`,
    `Personas: ${r.people}`,
    r.total ? `Total: ${money(r.total)}` : null,
    `Pago: ${pago}`,
    '',
    `Cliente: ${r.customer}`,
    `Teléfono: ${r.phone}`,
    r.email ? `Email: ${r.email}` : null,
    r.notes ? `Detalles: ${r.notes}` : null,
    '',
    `WhatsApp: ${wa}`,
    `Panel: ${site}/admin`,
  ]
    .filter((l) => l !== null)
    .join('\n');

  return { subject, html, text };
}

/** Envía y devuelve si salió bien. Nunca lanza: un mail que falla no debe romper la reserva. */
export async function sendMail(opts: { subject: string; html: string; text: string; replyTo?: string }): Promise<{ ok: boolean; error?: string }> {
  if (!mailEnabled()) return { ok: false, error: 'Faltan MAIL_USER y MAIL_APP_PASSWORD en Vercel' };
  const user = process.env.MAIL_USER as string;
  try {
    await getTransporter().sendMail({
      from: `"Norte Aventura" <${user}>`,
      to: process.env.MAIL_TO || user,
      replyTo: opts.replyTo,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    });
    return { ok: true };
  } catch (e) {
    const msg = (e as Error).message;
    console.error('[mail] no se pudo enviar:', msg);
    return { ok: false, error: msg };
  }
}

export async function notifyReservation(r: ReservationMail) {
  const m = buildReservationMail(r);
  return sendMail({ ...m, replyTo: r.email || undefined });
}
