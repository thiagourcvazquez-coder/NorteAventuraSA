import { useEffect, useRef, useState } from 'react';
import { usePageTitle } from '../lib/seo';
import { coverStyles, parseCoverPos } from '../lib/coverPos';
import { Link, useParams } from 'react-router-dom';
import { motion, useScroll, useTransform } from 'motion/react';
import type { Excursion } from '../types';
import { SplitWords } from '../components/Motion';
import { getExcursion, getExcursions } from '../lib/supabase';
import { useLang } from '../i18n';
import { localizeExcursion } from '../data/i18n-en';
import BookingForm from '../components/BookingForm';
import ExcursionCard from '../components/ExcursionCard';
import InfiniteGallery from '../components/InfiniteGallery';
import { isConsult, originOf } from '../data/catalogMeta';
import { ChartIcon, CheckIcon, ClockIcon, MapPinIcon } from '../components/Icons';

function Gallery({ images, name }: { images: string[]; name: string }) {
  const { t } = useLang();

  return (
    <section className="pt-12">
      <div className="mx-auto mb-5 max-w-7xl px-5 sm:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-norte-yellow-dark">{t('gal.eyebrow')}</p>
        <h2 className="display mt-1 text-3xl text-norte-green sm:text-4xl">{t('gal.title')}</h2>
      </div>
      <InfiniteGallery images={images} name={name} />
    </section>
  );
}

function DetailHero({ excursion }: { excursion: Excursion }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '25%']);
  const scale = useTransform(scrollYProgress, [0, 1], [1, 1.2]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);

  // Portada con mapa (public/portadas, generada con docs/portadas). Si no existe, foto original.
  const custom = excursion.coverUrl; // portada cargada desde el panel (reemplaza la del mapa)
  const [useCover, setUseCover] = useState(!custom);
  // Con foto propia el mapa va igual: capa de solo mapa (public/portadas/mapa) sobre cualquier foto.
  const [mapOk, setMapOk] = useState(true);
  const withMap = custom ? mapOk : useCover;
  const mapSrc = `/portadas/mapa/${excursion.slug}.webp`;
  // En celular (pantalla vertical) la portada compuesta 2.1:1 queda recortada a una tira: se usa la foto original.
  const [tall, setTall] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-aspect-ratio: 6/5)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-aspect-ratio: 6/5)');
    const on = () => setTall(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const photoOnly = !custom && tall && !!excursion.imageUrl;
  const src = custom ?? (useCover && !photoOnly ? `/portadas/${excursion.slug}.webp` : excursion.imageUrl);
  const cs = coverStyles(parseCoverPos(excursion.coverPos)); // encuadre elegido en el panel
  const { t, tok } = useLang();

  return (
    <>
    <section ref={ref} className="relative isolate h-[100svh] min-h-[640px] overflow-hidden bg-norte-green">
      {src && (
        <div className="absolute inset-0" style={custom ? cs.wrap : undefined}>
        <motion.img
          src={src}
          alt={excursion.name}
          onError={() => setUseCover(false)}
          style={custom ? { y, scale, ...cs.img } : { y, scale }}
          // La portada es foto (izq.) + mapa (der.), 2.1:1. Pantalla vertical (celular): se encuadra
          // sobre la foto. Pantalla horizontal: se corre a la derecha lo justo para que el mapa entre
          // entero (en 2.1:1 o más ancha no hay recorte lateral y se ve todo).
          className={`absolute inset-0 h-full w-full object-cover ${
            custom ? '' : useCover && !photoOnly ? 'object-[30%_50%] [@media(min-aspect-ratio:6/5)]:object-[85%_50%]' : ''
          }`}
        />
        </div>
      )}
      {withMap ? (
        <>
          {/* Arriba, apenas para el menú. Abajo, solo del lado del título: el mapa queda limpio. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-norte-green-dark/45 to-transparent" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-norte-green-dark/85 via-norte-green-dark/25 via-35% to-transparent lg:[mask-image:linear-gradient(to_right,black_35%,transparent_62%)]" />
        </>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-norte-green-dark/85 via-norte-green-dark/25 to-norte-green-dark/45" />
      )}
      {/* Con foto propia: la foto queda al fondo y el mapa va ENCIMA de todo (también de los degradés), con el borde
          izquierdo difuminado de a poco contra la foto (empieza justo en el borde del mapa y llega a opaco antes del recorrido, sin corte). */}
      {custom && mapOk && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 z-[5] hidden w-[54%] [@media(min-aspect-ratio:6/5)]:block [mask-image:linear-gradient(to_right,transparent_24%,rgba(0,0,0,0.12)_28%,rgba(0,0,0,0.4)_32%,rgba(0,0,0,0.72)_36%,rgba(0,0,0,0.92)_40%,black_43%)]"
        >
          <img
            src={mapSrc}
            alt=""
            onError={() => setMapOk(false)}
            className="absolute inset-y-0 right-0 h-full w-[76%] object-cover object-left"
          />
        </div>
      )}
      <motion.div style={{ opacity: fade }} className="absolute inset-x-0 bottom-0 z-10">
        <div className="mx-auto max-w-7xl px-5 pb-12 sm:px-8 sm:pb-16">
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            <p className="inline-flex items-center gap-2 rounded-full bg-norte-cream/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.2em] text-norte-cream ring-1 ring-white/20 backdrop-blur">
              <MapPinIcon className="h-3.5 w-3.5 text-norte-yellow-dark" /> {excursion.location}
            </p>
            <p className="inline-flex items-center gap-2 rounded-full bg-norte-yellow-dark px-4 py-2 text-xs font-extrabold uppercase tracking-[0.2em] text-norte-green">
              {tok(originOf(excursion))}
            </p>
            {isConsult(excursion) && (
              <p className="inline-flex items-center gap-2 rounded-full bg-norte-yellow px-4 py-[6px] text-xs font-extrabold uppercase tracking-[0.2em] text-norte-green">
                {t('card.consult_badge')}
              </p>
            )}
          </div>
          {/* Con portada, el título no pasa de la mitad para no pisar el mapa. */}
          <h1
            className={`display max-w-5xl text-[clamp(2rem,5.6vw,4.8rem)] text-norte-cream ${
              withMap ? 'lg:max-w-[50vw]' : ''
            }`}
          >
            <SplitWords text={excursion.name} onMount delay={0.15} />
          </h1>
        </div>
      </motion.div>
    </section>
    {/* Pantalla vertical: el hero se encuadra sobre la foto, así que el mapa (lado derecho de la portada) va aparte. */}
    {withMap && (
      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 [@media(min-aspect-ratio:6/5)]:hidden">
        <div
          role="img"
          aria-label={`Mapa — ${excursion.location}`}
          className={`mx-auto aspect-[7/8] max-w-md rounded-[28px] bg-norte-green bg-no-repeat shadow-lg ${
            custom ? 'bg-cover bg-center' : 'bg-[length:auto_100%] bg-right'
          }`}
          style={{ backgroundImage: `url(${custom ? mapSrc : `/portadas/${excursion.slug}.webp`})` }}
        />
      </div>
    )}
    </>
  );
}

export default function ExcursionDetail() {
  const { t, tok, lang } = useLang();
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<{
    slug: string;
    excursion: Excursion | null;
    related: Excursion[];
  } | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const loading = data?.slug !== slug;
  const excursion = loading ? null : data!.excursion;
  const related = loading ? [] : data!.related;

  useEffect(() => {
    let alive = true;
    Promise.all([getExcursion(slug ?? ''), getExcursions()]).then(([e, all]) => {
      if (!alive) return;
      setData({
        slug: slug ?? '',
        excursion: e,
        related: all.filter((x) => x.slug !== slug && x.category === e?.category).slice(0, 3),
      });
    });
    return () => {
      alive = false;
    };
  }, [slug]);

  usePageTitle(excursion?.name, excursion?.shortDesc);

  if (loading) {
    return <div className="h-[100svh] animate-pulse bg-norte-green" />;
  }

  if (!excursion) {
    return (
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-44 text-center sm:px-6">
        <h1 className="text-2xl font-extrabold text-norte-green">{t('det.notfound')}</h1>
        <Link to="/excursiones" className="mt-4 inline-block font-bold text-norte-yellow-dark underline">
          {t('det.back')}
        </Link>
      </div>
    );
  }

  const ex = localizeExcursion(excursion, lang);
  const mapsQ = excursion.mapsQuery ?? `${excursion.location}, Argentina`;
  const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQ)}`;
  const mapsEmbed = `https://www.google.com/maps?q=${encodeURIComponent(mapsQ)}&output=embed`;

  return (
    <>
      {/* Hero de la excursión */}
      <DetailHero key={excursion.slug} excursion={excursion} />

      {!!excursion.images?.length && excursion.images.length > 1 && (
        <Gallery images={excursion.images} name={excursion.name} />
      )}

      <section className="mx-auto max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid lg:grid-cols-[1fr_380px]">
        {/* Columna principal */}
        <div>
          <div className="flex flex-wrap gap-3">
            <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-norte-green ring-1 ring-norte-green/15">
              <ClockIcon className="h-4 w-4 text-norte-yellow-dark" /> {t('det.duration')} {tok(excursion.duration)}
            </span>
            {excursion.schedule && (
              <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-norte-green ring-1 ring-norte-green/15">
                <ClockIcon className="h-4 w-4 text-norte-yellow-dark" /> {tok(excursion.schedule)}
              </span>
            )}
            <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-norte-green ring-1 ring-norte-green/15">
              <ChartIcon className="h-4 w-4 text-norte-yellow-dark" /> {t('det.difficulty')} {tok(excursion.difficulty)}
            </span>
          </div>

          {excursion.sections?.length ? (
            excursion.sections.map((sec, i) => (
              <div key={i} className="mt-10">
                <h2 className="text-xl font-extrabold text-norte-green">{sec.title}</h2>
                <p className="mt-4 whitespace-pre-line leading-relaxed text-norte-gray">{sec.body}</p>
              </div>
            ))
          ) : (
            <div className="mt-10">
              <h2 className="text-2xl font-black leading-tight text-norte-green sm:text-3xl">{t('det.enjoy')}</h2>
              <p className="mt-4 leading-relaxed text-norte-gray">{ex.description}</p>
            </div>
          )}

          {excursion.included && (
            <div className="mt-8 rounded-2xl bg-white p-6 ring-1 ring-norte-green/10">
              <h3 className="text-sm font-bold uppercase tracking-wider text-norte-green">{t('det.included')}</h3>
              <p className="mt-2 flex items-start gap-2 text-sm text-norte-gray">
                <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-norte-whatsapp" />
                {tok(excursion.included)}
              </p>
            </div>
          )}

          {excursion.bookingLead && (
            <p className="mt-6 text-sm text-norte-gray">
              <strong className="text-norte-green">{t('det.when')}</strong> {tok(excursion.bookingLead)}{' '}
              {t('det.when_cta')}
            </p>
          )}
          <p className="mt-2 text-sm text-norte-gray">
            <strong className="text-norte-green">{t('det.voucher')}</strong> {t('det.voucher_text')}
          </p>
          <p className="mt-2 text-sm text-norte-gray">
            <strong className="text-norte-green">{t('det.sustain')}</strong> {t('det.sustain_text')}
          </p>

          {!!ex.faqs?.length && (
            <div className="mt-10">
              <h2 className="text-xl font-extrabold text-norte-green">{t('det.faqs')}</h2>
              <div className="mt-4 space-y-3">
                {ex.faqs.map((f, i) => (
                  <div key={i} className="overflow-hidden rounded-xl bg-white ring-1 ring-norte-green/10">
                    <button
                      onClick={() => setOpenFaq(openFaq === i ? null : i)}
                      className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-bold text-norte-green"
                    >
                      {f.question}
                      <span className={`ml-4 transition-transform ${openFaq === i ? 'rotate-45' : ''}`}>+</span>
                    </button>
                    {openFaq === i && (
                      <p className="border-t border-norte-green/10 px-5 py-4 text-sm leading-relaxed text-norte-gray">
                        {f.answer}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Mapa */}
          <div className="mt-10">
            <h2 className="text-xl font-extrabold text-norte-green">{t('det.map')}</h2>
            <div className="mt-4 overflow-hidden rounded-2xl ring-1 ring-norte-green/10">
              <iframe
                src={mapsEmbed}
                title={`Mapa — ${excursion.location}`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="h-72 w-full border-0"
                allowFullScreen
              />
            </div>
            <a
              href={mapsLink}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-norte-yellow-dark underline underline-offset-4 hover:text-norte-green"
            >
              <MapPinIcon className="h-4 w-4" /> {t('det.map_open')}
            </a>
          </div>
        </div>

        {/* Columna reserva */}
        <aside className="mt-10 lg:mt-0">
          <div className="lg:sticky lg:top-24">
            {/* Las "a consultar" no se reservan ni se pagan online: solo consulta por WhatsApp */}
            <BookingForm excursion={isConsult(excursion) ? { ...excursion, price: null } : excursion} />
          </div>
        </aside>
      </section>

      {!!related.length && (
        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
          <h2 className="text-2xl font-extrabold text-norte-green">{t('det.related')}</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((e) => (
              <ExcursionCard key={e.slug} excursion={e} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
