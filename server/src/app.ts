import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { getSupabase } from './supabase.js';
import { isDateBlocked } from './availability.js';
import { buildWhatsAppUrl, type ReservationPayload } from './whatsapp.js';
import { adminRouter } from './admin.js';
import { getReviews } from './reviews.js';
import { rateLimit, securityHeaders } from './security.js';
import { notifyReservation } from './mail.js';
import { createPreference, getPayment, mpEnabled, verifyWebhookSignature } from './mercadopago.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);

// Límites por IP (defensa de base contra spam y fuerza bruta)
const limitLogin = rateLimit({ name: 'login', windowMs: 15 * 60_000, max: 8, message: 'Demasiados intentos de ingreso. Esperá 15 minutos.' });
const limitReserve = rateLimit({ name: 'reserve', windowMs: 10 * 60_000, max: 15 });
const limitPay = rateLimit({ name: 'pay', windowMs: 10 * 60_000, max: 30 });
const limitComment = rateLimit({ name: 'comment', windowMs: 60 * 60_000, max: 6 });

const allowedOrigins = process.env.CORS_ORIGIN
  ?.split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
app.use(cors({ origin: allowedOrigins?.length ? allowedOrigins : true }));
// Solo la subida de fotos del panel necesita cuerpos grandes; el resto de la API, 50 KB.
app.use('/api/admin/uploads', express.json({ limit: '6mb' }));
app.use(express.json({ limit: '50kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'norte-aventura-api', db: getSupabase() ? 'supabase' : 'none' });
});

/**
 * POST /api/reservations
 * Registra la reserva en Supabase (si está configurado) y devuelve
 * el deep-link de WhatsApp para que el cliente confirme con la agencia.
 */
app.post('/api/reservations', limitReserve, async (req, res) => {
  const b = req.body as Partial<ReservationPayload>;

  const missing = ['excursionSlug', 'excursionName', 'customerName', 'phone', 'startDate', 'people']
    .filter((k) => b[k as keyof ReservationPayload] === undefined || b[k as keyof ReservationPayload] === '');
  if (missing.length) {
    res.status(400).json({ error: `Campos requeridos faltantes: ${missing.join(', ')}` });
    return;
  }
  const people = Number(b.people);
  if (!Number.isInteger(people) || people < 1 || people > 60) {
    res.status(400).json({ error: 'people debe ser un entero entre 1 y 60' });
    return;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.startDate)) || Number.isNaN(Date.parse(String(b.startDate)))) {
    res.status(400).json({ error: 'startDate debe ser AAAA-MM-DD' });
    return;
  }
  if (await isDateBlocked(String(b.startDate), String(b.excursionSlug))) {
    res.status(409).json({ error: 'Esa fecha no tiene cupo. Elegí otro día.' });
    return;
  }
  if (b.email && !/^[^\s@<>"]{1,64}@[^\s@<>"]{1,120}\.[^\s@<>"]{2,}$/.test(String(b.email).trim())) {
    res.status(400).json({ error: 'Email inválido' });
    return;
  }
  if (String(b.phone).replace(/\D/g, '').length < 6) {
    res.status(400).json({ error: 'Teléfono inválido' });
    return;
  }
  // Se recorta cada texto: nadie necesita mandar 5 MB en el campo "hotel".
  for (const k of Object.keys(b) as (keyof ReservationPayload)[]) {
    if (typeof b[k] === 'string') (b as Record<string, unknown>)[k] = (b[k] as string).slice(0, k === 'notes' ? 1000 : 160);
  }

  const payload: ReservationPayload = {
    excursionSlug: String(b.excursionSlug),
    excursionName: String(b.excursionName),
    customerName: String(b.customerName).trim(),
    lastName: b.lastName ? String(b.lastName).trim() : undefined,
    phone: String(b.phone).trim(),
    email: b.email ? String(b.email).trim() : undefined,
    startDate: String(b.startDate),
    people,
    notes: b.notes ? String(b.notes).trim() : undefined,
    country: b.country ? String(b.country).trim() : undefined,
    hotel: b.hotel ? String(b.hotel).trim() : undefined,
    nationality: b.nationality ? String(b.nationality).trim() : undefined,
    province: b.province ? String(b.province).trim() : undefined,
    documentId: b.documentId ? String(b.documentId).trim() : undefined,
    birthDate: b.birthDate ? String(b.birthDate).trim() : undefined,
    paymentMethod: b.paymentMethod ? String(b.paymentMethod).trim() : undefined,
  };

  const fullName = [payload.customerName, payload.lastName].filter(Boolean).join(' ');
  const detailLines = [
    payload.country && `País: ${payload.country}`,
    payload.hotel && `Hotel/Dirección: ${payload.hotel}`,
    payload.nationality && `Nacionalidad: ${payload.nationality}`,
    payload.province && `Provincia: ${payload.province}`,
    payload.documentId && `DNI/Pasaporte: ${payload.documentId}`,
    payload.birthDate && `Fecha de nacimiento: ${payload.birthDate}`,
    payload.paymentMethod && `Pago elegido: ${payload.paymentMethod}`,
  ].filter(Boolean);
  const notes = [payload.notes, detailLines.join(' · ')].filter(Boolean).join('\n') || null;

  let reservationId: string | null = null;
  const supabase = getSupabase();
  if (supabase) {
    const { data: excursion } = await supabase
      .from('excursions')
      .select('id, price')
      .eq('slug', payload.excursionSlug)
      .single();

    const { data, error } = await supabase
      .from('reservations')
      .insert({
        excursion_id: excursion?.id ?? null,
        customer_name: fullName,
        phone: payload.phone,
        email: payload.email ?? null,
        start_date: payload.startDate,
        people: payload.people,
        total: excursion?.price ? excursion.price * payload.people : null,
        notes,
      })
      .select('id')
      .single();

    if (error) {
      console.error('[reservations] Supabase insert error:', error.message);
    } else {
      reservationId = data?.id ?? null;
    }
    // Aviso al dueño por mail. Se espera acá porque en Vercel la función se congela al responder.
    await Promise.race([
      notifyReservation({
        excursion: payload.excursionName,
        startDate: payload.startDate,
        people: payload.people,
        total: excursion?.price ? excursion.price * payload.people : null,
        customer: fullName,
        phone: payload.phone,
        email: payload.email,
        notes,
        paid: false,
        kind: 'nueva',
      }),
      new Promise((r) => setTimeout(r, 9000)),
    ]);
  } else {
    console.log('[reservations] Sin Supabase — reserva solo vía WhatsApp:', payload.excursionSlug);
  }

  res.status(201).json({
    id: reservationId,
    whatsappUrl: buildWhatsAppUrl(payload),
  });
});

/**
 * POST /api/payments/preference
 * Genera el link de Checkout Pro de Mercado Pago para una reserva.
 * Body: { reservationId } (reserva ya creada en Supabase).
 */
app.post('/api/payments/preference', limitPay, async (req, res) => {
  if (!mpEnabled()) {
    res.status(503).json({ error: 'Mercado Pago no configurado (MP_ACCESS_TOKEN)' });
    return;
  }
  const supabase = getSupabase();
  const { reservationId } = (req.body ?? {}) as { reservationId?: string };
  if (!reservationId || !supabase) {
    res.status(400).json({ error: 'Se requiere reservationId' });
    return;
  }

  const { data: reservation, error } = await supabase
    .from('reservations')
    .select('*, excursions(name, price, price_note)')
    .eq('id', reservationId)
    .single();
  if (error || !reservation) {
    res.status(404).json({ error: 'Reserva no encontrada' });
    return;
  }
  const excursion = Array.isArray(reservation.excursions)
    ? reservation.excursions[0]
    : reservation.excursions;
  if (!excursion?.price) {
    res.status(400).json({ error: 'Esta excursión no tiene precio online (consultar)' });
    return;
  }

  // "Precio x2 personas" (base doble): cada unidad cubre 2 personas.
  const baseDoble = !!excursion.price_note?.includes('x2');
  const quantity = baseDoble ? Math.ceil(reservation.people / 2) : reservation.people;

  try {
    const initPoint = await createPreference({
      reservationId,
      title: `${excursion.name} — ${reservation.people} personas (${reservation.start_date})`,
      quantity,
      unitPrice: excursion.price,
      customerEmail: reservation.email ?? undefined,
    });
    res.json({ initPoint });
  } catch (e) {
    // El SDK de Mercado Pago trae el motivo real en message / cause / status.
    const err = e as { message?: string; status?: number; cause?: unknown };
    console.error('[payments] Error creando preferencia:', JSON.stringify({ message: err.message, status: err.status, cause: err.cause }));
    res.status(502).json({ error: 'No se pudo crear el link de pago' }); // el motivo real queda solo en el log
  }
});

/**
 * POST /api/payments/webhook
 * Notificaciones de Mercado Pago → marca la reserva como pagada.
 */
app.post('/api/payments/webhook', async (req, res) => {
  // En Vercel la función se congela al responder: se hace el trabajo y recién después se contesta.
  try {
    await handlePaymentWebhook(req);
  } finally {
    res.sendStatus(200); // a MP siempre se le responde 200
  }
});

async function handlePaymentWebhook(req: express.Request) {
  const body = (req.body ?? {}) as { type?: string; data?: { id?: string | number } };
  const dataId = body.data?.id ?? (req.query.id as string | undefined);
  if (!dataId || (body.type && body.type !== 'payment')) return;

  const ok = verifyWebhookSignature(
    req.headers['x-signature'] as string | undefined,
    req.headers['x-request-id'] as string | undefined,
    String(dataId),
  );
  if (!ok) {
    console.warn('[payments] Webhook con firma inválida');
    return;
  }

  try {
    const payment = await getPayment(dataId);
    if (!payment) return;
    const reservationId = payment.external_reference;
    const supabase = getSupabase();
    if (!reservationId || !supabase) return;

    // Mercado Pago reintenta los avisos: el mail del pago se manda una sola vez.
    const { data: before } = await supabase.from('reservations').select('payment_status').eq('id', reservationId).single();
    const yaAvisada = before?.payment_status === 'approved';

    await supabase
      .from('reservations')
      .update({
        payment_id: String(payment.id),
        payment_status: payment.status,
        paid_at: payment.status === 'approved' ? new Date().toISOString() : null,
        status: payment.status === 'approved' ? 'confirmed' : undefined,
      })
      .eq('id', reservationId);
    console.log(`[payments] Reserva ${reservationId} → ${payment.status}`);

    if (payment.status === 'approved' && !yaAvisada) {
      const { data: r } = await supabase
        .from('reservations')
        .select('customer_name, phone, email, start_date, people, total, notes, excursions(name)')
        .eq('id', reservationId)
        .single();
      if (r) {
        const ex = Array.isArray(r.excursions) ? r.excursions[0] : r.excursions;
        await notifyReservation({
          excursion: ex?.name ?? 'Excursión',
          startDate: r.start_date,
          people: r.people,
          total: r.total,
          customer: r.customer_name,
          phone: r.phone,
          email: r.email,
          notes: r.notes,
          paid: true,
          kind: 'pagada',
        });
      }
    }
  } catch (e) {
    console.error('[payments] Error en webhook:', e);
  }
}

/**
 * GET /api/comments
 * Testimonios aprobados para mostrar en el sitio.
 */
app.get('/api/comments', async (_req, res) => {
  const supabase = getSupabase();
  if (!supabase) {
    res.json([]);
    return;
  }
  const { data, error } = await supabase
    .from('comments')
    .select('id, author_name, author_location, rating, body, featured, created_at, excursions(name, slug)')
    .eq('status', 'approved')
    .order('featured', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) {
    console.error('[comments] select:', error.message);
    res.status(500).json({ error: 'No se pudieron cargar los comentarios' });
    return;
  }
  // El CDN de Vercel responde por nosotros: miles de visitas = 1 consulta por minuto a la base.
  res.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300').json(data);
});

/**
 * GET /api/reviews — reseñas de Google (Places API New): promedio, total y hasta 5 reseñas.
 * Va aparte de /api/comments para que el sitio distinga las de Google de las propias.
 * Sin GOOGLE_PLACES_API_KEY / GOOGLE_PLACE_ID devuelve 503 y el front oculta el bloque.
 */
app.get('/api/reviews', async (_req, res) => {
  try {
    const data = await getReviews(_req.query.lang === 'en' ? 'en' : 'es');
    if (!data) {
      res.status(503).json({ error: 'reseñas de Google no configuradas' });
      return;
    }
    res.set('Cache-Control', 'public, s-maxage=3600').json(data);
  } catch (e) {
    console.error('[reviews]', (e as Error).message);
    res.status(502).json({ error: 'no se pudo obtener las reseñas' });
  }
});

/**
 * POST /api/comments
 * El público deja su testimonio → queda 'pending' hasta moderación.
 */
app.post('/api/comments', limitComment, async (req, res) => {
  const b = (req.body ?? {}) as {
    authorName?: string;
    authorLocation?: string;
    excursionId?: string;
    rating?: number;
    body?: string;
  };
  const authorName = String(b.authorName ?? '').trim();
  const body = String(b.body ?? '').trim();
  if (!authorName || !body) {
    res.status(400).json({ error: 'Faltan nombre y comentario' });
    return;
  }
  if (authorName.length > 80 || body.length > 600) {
    res.status(400).json({ error: 'Texto demasiado largo' });
    return;
  }
  const rating = Number(b.rating);
  const supabase = getSupabase();
  if (!supabase) {
    res.status(503).json({ error: 'No se pueden guardar comentarios ahora' });
    return;
  }
  const { error } = await supabase.from('comments').insert({
    author_name: authorName,
    author_location: b.authorLocation ? String(b.authorLocation).trim().slice(0, 80) : null,
    excursion_id: /^[0-9a-f-]{36}$/i.test(String(b.excursionId ?? '')) ? b.excursionId : null,
    rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 5,
    body,
    status: 'pending',
  });
  if (error) {
    console.error('[comments] insert:', error.message);
    res.status(500).json({ error: 'No se pudo guardar el comentario' });
    return;
  }
  res.status(201).json({ ok: true });
});

/**
 * POST /api/track — contador de visitas y clics, sin cookies ni datos personales.
 * Body: { k: 'view'|'click', p: ruta, t?: destino del clic, v?: id anónimo, r?: origen }
 * Responde siempre 204: si la tabla no existe todavía, simplemente no cuenta.
 */
const limitTrack = rateLimit({ name: 'track', windowMs: 10 * 60_000, max: 200 });
app.post('/api/track', limitTrack, async (req, res) => {
  res.sendStatus(204);
  const b = (req.body ?? {}) as { k?: string; p?: string; t?: string; v?: string; r?: string };
  const ua = String(req.headers['user-agent'] ?? '');
  if (!['view', 'click'].includes(String(b.k)) || /bot|crawl|spider|headless|preview|facebookexternalhit|lighthouse/i.test(ua)) return;
  const path = String(b.p ?? '').slice(0, 200);
  if (!path.startsWith('/') || path.startsWith('/admin')) return;
  const supabase = getSupabase();
  if (!supabase) return;
  const clean = (s: unknown, n: number) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, n) : null);
  const country = String(req.headers['x-vercel-ip-country'] ?? '').toUpperCase();
  const { error } = await supabase.from('site_events').insert({
    kind: b.k,
    path,
    target: b.k === 'click' ? clean(b.t, 30) : null,
    visitor: clean(b.v, 40),
    referrer: b.k === 'view' ? clean(b.r, 60) : null,
    country: /^[A-Z]{2}$/.test(country) ? country : null,
    device: /mobile|android|iphone|ipad/i.test(ua) ? 'celular' : 'compu',
  });
  if (error) console.warn('[track]', error.message);
});

app.use('/api/admin/login', limitLogin);
app.use('/api/admin', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use('/api/admin', adminRouter);

export default app;
