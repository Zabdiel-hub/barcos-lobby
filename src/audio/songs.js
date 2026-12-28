// Las canciones. La música se genera al vuelo: el acompañamiento es fijo y la melodía se
// improvisa sobre la escala, así que ninguna suena dos veces igual.
//
// beat: s por negra · meter: corcheas por compás · bars: compases que dura
// chords: bajo y cuatro notas para el punteo (MIDI) · picking: qué nota toca en cada corchea (null = silencio)
// rhythms: corcheas donde canta la melodía · lead: instrumento de la melodía · pad: volumen del colchón
const _ = null;

export const SONGS = [
  {
    name: 'Muelle viejo', beat: 60 / 66, meter: 8, bars: 24, lead: 'guitar', pad: 1,
    chords: [
      { bass: 38, notes: [57, 62, 66, 69] }, { bass: 35, notes: [57, 62, 66, 69] },
      { bass: 43, notes: [59, 62, 66, 69] }, { bass: 33, notes: [57, 62, 64, 69] },
      { bass: 38, notes: [57, 62, 66, 69] }, { bass: 42, notes: [57, 61, 66, 69] },
      { bass: 43, notes: [59, 62, 67, 71] }, { bass: 33, notes: [57, 61, 64, 69] },
    ],
    picking: [0, 1, 2, 3, 2, 1, 2, 1],
    scale: [69, 71, 74, 76, 78, 81, 83],
    rhythms: [[0, 3, 4], [2, 3, 5], [0, 2, 6], [1, 4], [4, 6, 7]],
  },
  {
    name: 'Marimba de la bahía', beat: 60 / 88, meter: 6, bars: 40, lead: 'marimba', pad: 0.5,
    chords: [
      { bass: 43, notes: [55, 59, 62, 67] }, { bass: 40, notes: [55, 59, 64, 67] },
      { bass: 36, notes: [55, 60, 64, 67] }, { bass: 38, notes: [54, 57, 62, 66] },
      { bass: 43, notes: [55, 59, 62, 67] }, { bass: 36, notes: [55, 60, 64, 67] },
      { bass: 38, notes: [54, 57, 62, 66] }, { bass: 43, notes: [55, 59, 62, 67] },
    ],
    picking: [0, 1, 2, 3, 2, 1],
    scale: [67, 69, 71, 74, 76, 79, 81],
    rhythms: [[0, 2, 3, 5], [0, 1, 2, 4], [0, 3, 4, 5], [2, 3, 5], [0, 3]],
  },
  {
    name: 'Luna sobre el golfo', beat: 60 / 54, meter: 8, bars: 16, lead: 'guitar', pad: 1.5,
    chords: [
      { bass: 33, notes: [57, 60, 64, 69] }, { bass: 41, notes: [57, 60, 65, 69] },
      { bass: 36, notes: [55, 60, 64, 67] }, { bass: 43, notes: [55, 59, 62, 67] },
      { bass: 33, notes: [57, 60, 64, 69] }, { bass: 41, notes: [57, 60, 65, 69] },
      { bass: 38, notes: [57, 62, 65, 69] }, { bass: 40, notes: [55, 59, 64, 67] },
    ],
    picking: [0, 2, 1, 3, 2, 1, 2, _],
    scale: [69, 72, 74, 76, 79, 81],
    rhythms: [[0, 4], [2, 3, 6], [0, 3], [4, 6], [0, 2, 4]],
  },
  {
    name: 'Brisa de la tarde', beat: 60 / 76, meter: 8, bars: 24, lead: 'marimba', pad: 0.8,
    chords: [
      { bass: 36, notes: [55, 59, 64, 67] }, { bass: 33, notes: [55, 60, 64, 67] },
      { bass: 38, notes: [57, 60, 65, 69] }, { bass: 43, notes: [55, 59, 62, 64] },
    ],
    picking: [0, 2, _, 3, 1, _, 2, 3],
    scale: [67, 69, 72, 74, 76, 79],
    rhythms: [[0, 3, 6], [1, 3, 4], [3, 6, 7], [0, 1, 3], [4, 7]],
  },
];
