import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Cabeceras de seguridad para toda la API (devuelve JSON, nunca HTML ni scripts). */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); // el front (otro dominio) lee estas respuestas
  next();
}

/** IP real del visitante detrás del proxy de Vercel. */
export function clientIp(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',')[0]?.trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}

/**
 * Límite de pedidos por IP, en memoria. En Vercel cada instancia tiene su propio contador,
 * así que es una defensa de base (frena scripts simples). Lo robusto es el Rate Limiting del
 * Firewall de Vercel: ver el informe de seguridad.
 */
export function rateLimit(opts: { name: string; windowMs: number; max: number; message?: string }) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    const key = `${opts.name}:${clientIp(req)}`;
    const cur = hits.get(key);
    if (!cur || cur.reset < now) {
      hits.set(key, { n: 1, reset: now + opts.windowMs });
      next();
      return;
    }
    cur.n += 1;
    if (cur.n > opts.max) {
      res.setHeader('Retry-After', String(Math.ceil((cur.reset - now) / 1000)));
      res.status(429).json({ error: opts.message ?? 'Demasiados intentos. Probá de nuevo en unos minutos.' });
      return;
    }
    next();
  };
}

/** Comparación en tiempo constante (no filtra por cuánto tarda en fallar). */
export function safeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}
