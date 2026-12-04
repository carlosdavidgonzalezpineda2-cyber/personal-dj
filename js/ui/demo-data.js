// Datos de ejemplo para revisar el diseño con ?demo (y ?demo&modo=ahorro).
// Artistas y canciones inventados: no vienen de Spotify.

const T = (id, title, artist, why) => ({ id, title, artist, why });

const playing = T('d1', 'Luz de sodio', 'Los Faros del Puerto', 'Indie que ya escuchas, guitarra limpia y voz cansada');
const queued = T('d2', 'Domingo en pausa', 'Marea Baja', 'Parecido a Los Faros, energía un poco menor');
const selected = [
  T('d3', 'Cartas sin sello', 'Nube Ocre', 'Artista nuevo para ti, mismo ánimo melancólico'),
  T('d4', 'Andén 4', 'Club Sierra', 'Sube apenas el tempo para no aplanar la sesión'),
];

export const demoState = {
  messages: [
    {
      role: 'dj',
      text: 'Hola. Dime qué quieres escuchar como si me escribieras por WhatsApp.',
      chips: ['Algo tranqui', 'Parecido a Frank Ocean', 'Sorpréndeme'],
    },
    { role: 'user', text: 'Ponme indie con vibra melancólica, pero que no sea lento' },
    {
      role: 'dj',
      text: [
        'Va. Indie con ánimo melancólico y energía media: nada de baladas que se arrastren.',
        'Empiezo con algo que ya conoces y voy metiendo artistas nuevos.',
      ],
      tracks: [
        { ...playing, status: 'playing' },
        { ...queued, status: 'queued' },
        { ...selected[0], status: 'selected' },
      ],
    },
    { role: 'user', text: 'pero más tranquilo' },
    {
      role: 'dj',
      text: 'Bajo la energía sin salirme del indie. Lo que ya está en la cola de Spotify se queda; cambio lo que aún no he enviado.',
      tracks: [{ ...selected[1], status: 'selected' }],
      note: 'Contexto conservado: indie, melancólico. Cambio: energía de media a baja.',
    },
  ],
  player: {
    connection: 'ready',
    device: { id: 'demo', name: 'Personal DJ', type: 'Computer', isThisApp: true },
    playing,
    paused: false,
    positionMs: 72_000,
    durationMs: 214_000,
    volume: 0.6,
  },
  queue: { queued: [queued], selected },
};
