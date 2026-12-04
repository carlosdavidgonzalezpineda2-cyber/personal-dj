// Utilidades de texto compartidas.

/** Nombre simplificado para comparar artistas: sin acentos, sin «the», solo letras y números. */
export const simplifyName = (name) => String(name ?? '')
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/^the\s+/, '')
  .replace(/[^a-z0-9]+/g, '');
