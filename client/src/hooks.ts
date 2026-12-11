import { useEffect, useState } from 'react';
import type { Excursion } from './types';
import { getExcursions } from './lib/supabase';
import { sortExcursions } from './data/catalogMeta';
import { getAvailability, EMPTY_AVAILABILITY, type Availability } from './lib/availability';

export function useExcursions() {
  const [excursions, setExcursions] = useState<Excursion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    getExcursions().then((data) => {
      if (alive) {
        setExcursions(sortExcursions(data));
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  return { excursions, loading };
}

/** Fechas sin cupo y aumentos de precio cargados desde el panel. */
export function useAvailability() {
  const [av, setAv] = useState<Availability>(EMPTY_AVAILABILITY);
  useEffect(() => {
    getAvailability().then(setAv);
  }, []);
  return av;
}
