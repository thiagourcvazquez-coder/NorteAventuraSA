import { useEffect } from 'react';

const DEFAULT_TITLE = 'Norte Aventura — Excursiones en Salta y Jujuy';

/** Título de la pestaña (y descripción para buscadores) propios de cada página. */
export function usePageTitle(title?: string, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} — Norte Aventura` : DEFAULT_TITLE;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const prev = meta?.content;
    if (meta && description) meta.content = description.slice(0, 160);
    return () => {
      document.title = DEFAULT_TITLE;
      if (meta && prev !== undefined) meta.content = prev;
    };
  }, [title, description]);
}
