import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { Excursion, CategorySlug, TipoSlug } from '../types';
import { FALLBACK_EXCURSIONS, MAPS_QUERY } from '../data/excursions';
import { GALLERIES } from '../data/galleries';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey) : null;

interface ExcursionRow {
  id: string;
  cover_url?: string | null;
  cover_pos?: string | null;
  slug: string;
  name: string;
  location: string;
  tipo: TipoSlug | null;
  price: number | null;
  price_note: string | null;
  duration: string;
  schedule: string | null;
  difficulty: 'Baja' | 'Media' | 'Alta';
  short_desc: string;
  description: string;
  included: string | null;
  booking_lead: string | null;
  image_url: string | null;
  maps_query: string | null;
  display_order: number;
  categories: { slug: string } | { slug: string }[] | null;
  excursion_faqs: { question: string; answer: string; sort_order: number }[];
  excursion_images: { url: string; sort_order: number }[];
}

/**
 * El sitio siempre muestra los nombres completos, aunque en la base estén
 * abreviados (ej. "Q. de las Señoritas" → "Quebrada de las Señoritas").
 */
const ABREVIATURAS: [RegExp, string][] = [
  [/\bQ\.\s*(?=de\b)/g, 'Quebrada '],
  [/\bP\.\s*N\.\s*/g, 'Parque Nacional '],
  [/\bGral\.\s*/g, 'General '],
  [/\bS\.\s*S\.\s*de\b/g, 'San Salvador de'],
];
export const fullName = (s: string) => ABREVIATURAS.reduce((t, [re, full]) => t.replace(re, full), s);

type SectionMap = Map<string, { title: string; body: string }[]>;

function rowToExcursion(r: ExcursionRow, sections: SectionMap): Excursion {
  const cat = Array.isArray(r.categories) ? r.categories[0] : r.categories;
  return {
    slug: r.slug,
    name: fullName(r.name),
    location: fullName(r.location),
    category: (cat?.slug ?? 'salta') as CategorySlug,
    tipo: r.tipo ?? 'clasica',
    price: r.price,
    priceNote: r.price_note ?? undefined,
    duration: r.duration,
    schedule: r.schedule ?? undefined,
    difficulty: r.difficulty,
    shortDesc: r.short_desc,
    description: r.description,
    included: r.included ?? undefined,
    bookingLead: r.booking_lead ?? undefined,
    imageUrl: r.image_url ?? undefined,
    coverUrl: r.cover_url ?? undefined,
    coverPos: r.cover_pos ?? undefined,
    sections: sections.get(r.id),
    images:
      (r.excursion_images?.length
        ? r.excursion_images.sort((a, b) => a.sort_order - b.sort_order).map((i) => i.url)
        : GALLERIES[r.slug]) ??
      (r.image_url ? [r.image_url] : []),
    faqs: r.excursion_faqs
      ?.sort((a, b) => a.sort_order - b.sort_order)
      .map(({ question, answer }) => ({ question, answer })),
    mapsQuery: r.maps_query ?? MAPS_QUERY[r.slug],
  };
}

/**
 * Trae las excursiones desde Supabase.
 * Si no hay credenciales o falla la query → datos de respaldo locales.
 */
const withGallery = (list: Excursion[]): Excursion[] =>
  list.map((e) => ({
    ...e,
    images: e.images?.length ? e.images : (GALLERIES[e.slug] ?? (e.imageUrl ? [e.imageUrl] : [])),
    mapsQuery: e.mapsQuery ?? MAPS_QUERY[e.slug],
  }));

/** Bloques de texto por excursión. Si la tabla todavía no existe devuelve vacío (el sitio sigue igual). */
async function loadSections(): Promise<SectionMap> {
  const map: SectionMap = new Map();
  if (!supabase) return map;
  try {
    const { data, error } = await supabase
      .from('excursion_sections')
      .select('excursion_id, title, body, sort_order')
      .order('sort_order');
    if (error || !data) return map;
    for (const r of data as { excursion_id: string; title: string; body: string }[]) {
      map.set(r.excursion_id, [...(map.get(r.excursion_id) ?? []), { title: r.title, body: r.body }]);
    }
  } catch {
    /* sin bloques */
  }
  return map;
}

/** Foto principal de la home cargada desde el panel (null = usar la original). */
export async function getHeroImage(): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.from('site_content').select('value').eq('key', 'hero_image').maybeSingle();
    return data?.value || null;
  } catch {
    return null;
  }
}

export async function getExcursions(): Promise<Excursion[]> {
  if (!supabase) return withGallery(FALLBACK_EXCURSIONS);
  const { data, error } = await supabase
    .from('excursions')
    .select('*, categories(slug), excursion_faqs(question, answer, sort_order), excursion_images(url, sort_order)')
    .eq('is_active', true)
    .order('display_order');
  if (error || !data?.length) {
    console.warn('[supabase] fallback a datos locales:', error?.message);
    return withGallery(FALLBACK_EXCURSIONS);
  }
  const sections = await loadSections();
  return (data as ExcursionRow[]).map((r) => rowToExcursion(r, sections));
}

export async function getExcursion(slug: string): Promise<Excursion | null> {
  const all = await getExcursions();
  return all.find((e) => e.slug === slug) ?? null;
}
