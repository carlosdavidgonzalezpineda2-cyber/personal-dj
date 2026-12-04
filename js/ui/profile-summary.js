// Convierte el perfil calculado en un mensaje del DJ («¿qué sabes de mí?»).
// Habla en lenguaje llano y dice cuándo un dato es estimado.

import { familyLabel } from '../music/taxonomy.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const pct = (x) => `${Math.round((x ?? 0) * 100)} %`;
const list = (items, n = 5) => {
  const names = items.slice(0, n);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
};

function energyWord(v) {
  if (v == null) return null;
  if (v < 0.4) return 'tranquila';
  if (v < 0.65) return 'de energía media';
  return 'enérgica';
}

function moodWord(v) {
  if (v == null) return null;
  if (v < 0.4) return 'más bien melancólica';
  if (v < 0.6) return 'ni alegre ni triste';
  return 'más bien alegre';
}

export function profileMessage(profile) {
  const s = profile?.snapshot;
  if (!s) {
    return {
      role: 'dj',
      text: profile?.status === 'syncing'
        ? 'Todavía estoy leyendo tu biblioteca. En un momento te cuento.'
        : 'Aún no te conozco. Conecta Spotify y leo tu biblioteca.',
    };
  }

  const text = [];
  const g = s.genres;

  if (g.primary.length) {
    const fams = g.families.slice(0, 3).map((f) => familyLabel(f.name));
    text.push(`Lo que más escuchas: ${list(g.primary.map((x) => x.name), 4)}. En familias: ${list(fams, 3)}.`);
  } else {
    text.push('Todavía no sé tus géneros: los estoy averiguando en MusicBrainz, artista por artista.');
  }
  if (g.coverage < 0.6) text.push(`Por ahora tengo géneros para el ${pct(g.coverage)} de lo que escuchas; el resto llega poco a poco.`);

  if (s.artists.length) text.push(`Tus artistas de siempre: ${list(s.artists.map((a) => a.name), 5)}.`);

  const t = s.trends;
  const trendBits = [];
  if (t.risingFamilies.length) trendBits.push(`le estás dando más a ${list(t.risingFamilies.map(familyLabel), 2)}`);
  if (t.fallingFamilies.length) trendBits.push(`menos a ${list(t.fallingFamilies.map(familyLabel), 2)}`);
  if (t.newArtists.length) trendBits.push(`nuevos en tu rotación: ${list(t.newArtists, 3)}`);
  if (trendBits.length) text.push(`Últimamente ${trendBits.join('; ')}.`);

  const f = s.features;
  const energy = energyWord(f.energy?.mean);
  const mood = moodWord(f.valence?.mean);
  if (energy && mood) {
    const bpm = f.tempo?.mean ? `, alrededor de ${Math.round(f.tempo.mean)} BPM` : '';
    const source = f.measuredShare >= 0.5
      ? ''
      : ` (dato medido para el ${pct(f.measuredShare)} de tus canciones; el resto lo estimo por género)`;
    text.push(`Tu música suele ser ${energy} y ${mood}${bpm}${source}.`);
  }

  if (s.repeats.length) {
    const r = s.repeats[0];
    text.push(`La que más repites este mes: «${r.title}» de ${r.artist} (${r.count} veces).`);
  }

  if (s.occasional.length) {
    text.push(`Guardadas que casi no pones: ${list(s.occasional.slice(0, 3).map((o) => `«${o.title}»`), 3)}.`);
  }

  if (s.suggestedArtists.length) {
    const sug = s.suggestedArtists.slice(0, 4).map((a) => `${a.name}${a.because?.[0] ? ` (por ${a.because[0]})` : ''}`);
    text.push(`Te podrían gustar: ${list(sug, 4)}.`);
  }

  const d = s.diversity;
  if (d.echoChamber) {
    text.push(d.reason === 'artista'
      ? `Ojo: el ${pct(d.topArtistShare)} de lo que escuchaste esta semana es de ${d.topArtist}. Cuando me pidas música meteré artistas parecidos para variar.`
      : `Ojo: el ${pct(d.topFamilyShare)} de lo que escuchas es ${familyLabel(d.topFamily)}. Meteré géneros vecinos para variar.`);
  } else if (d.familiesAbove5) {
    text.push(`Diversidad: escuchas ${d.familiesAbove5} familias de géneros con peso real.`);
  }

  return {
    role: 'dj',
    text,
    note: `Basado en ${plural(s.counts.tracks, 'canción', 'canciones')}, ${plural(s.counts.artists, 'artista', 'artistas')} y ${plural(s.counts.playlists, 'playlist tuya', 'playlists tuyas')}.`,
    chips: ['Actualizar mi perfil'],
  };
}
