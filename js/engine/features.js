// Utilidades del motor para leer rasgos y familias de una candidata.

import { featuresFor } from '../music/features/feature-provider.js';

/** Familias de una candidata: las de su artista en el perfil o las que trae de su origen. */
export function familiesOfCandidate(c, profile) {
  const fromProfile = (c.artistIds ?? []).flatMap((id) => profile?.familiesByArtist?.[id] ?? []);
  if (fromProfile.length) return fromProfile;
  return c.familiesHint ?? [];
}

/** Rasgos de una candidata (medidos o estimados) con marca de origen. */
export function candidateFeatures(c, profile, measured) {
  const f = featuresFor(c.id, measured, familiesOfCandidate(c, profile));
  if (!f) return null;
  return { ...f, source: f.source ?? 'medido' };
}
