import { useEffect } from 'react';

const DEFAULT_TITLE = 'Norte Aventura — Excursiones en Salta y Jujuy';

/** Título de la pestaña (y descripción para buscadores) propios de cada página. */
export function usePageTitle(title?: string, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} — Norte Aventura` : DEFAULT_TITLE;
    let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = `https://www.norteaventura.com.ar${window.location.pathname.replace(/\/+$/, '')}`;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const prev = meta?.content;
    if (meta && description) meta.content = description.slice(0, 160);
    return () => {
      document.title = DEFAULT_TITLE;
      if (link) link.href = 'https://www.norteaventura.com.ar/';
      if (meta && prev !== undefined) meta.content = prev;
    };
  }, [title, description]);
}
