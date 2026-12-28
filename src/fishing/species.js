// Especies que se pueden pescar. Solo datos de juego: el aspecto está en view/fishLooks.js.
//
// length: talla en metros reales [mín, máx] · mass: peso = mass · talla³ (kg)
// weight: frecuencia con la que pica · speed y strength: respecto a un pez medio
// jump: probabilidad de saltar en cada sprint · tire: rapidez con la que se cansa
const make = (id, name, length, mass, weight, speed, strength, jump, tire) => ({ id, name, length, mass, weight, speed, strength, jump, tire });

export const SPECIES = [
  make('crevalle', 'Jurel común', [0.55, 1.0], 14, 3, 1.05, 1, 0, 0.9),
  make('snapper', 'Pargo rojo', [0.45, 0.9], 14, 3, 0.85, 0.9, 0, 1.2),
  make('rooster', 'Pez gallo', [0.7, 1.3], 11, 3, 1.1, 0.98, 0.12, 0.9),
  make('dorado', 'Dorado', [0.8, 1.5], 6.5, 1.4, 1.15, 0.92, 0.5, 1),
  make('sailfish', 'Pez vela', [2.0, 2.9], 2.6, 0.6, 1.25, 0.95, 0.65, 0.85),
  make('yellowfin', 'Atún aleta amarilla', [0.9, 1.8], 18, 0.9, 1.15, 1, 0, 0.8),
  make('bluefin', 'Atún rojo', [1.4, 2.4], 19, 0.16, 1.15, 1, 0, 0.75),
  make('blueMarlin', 'Marlín azul del Atlántico', [2.2, 3.4], 6.4, 0.12, 1.2, 1, 0.5, 0.75),
  make('blackMarlin', 'Marlín azul del Indo-Pacífico', [2.2, 3.4], 6.6, 0.4, 1.2, 1, 0.5, 0.75),
  make('stripedMarlin', 'Marlín rayado', [1.9, 2.8], 5, 0.5, 1.25, 0.96, 0.7, 0.85),
  make('corvina', 'Corvina rubia', [0.4, 0.85], 10, 1.6, 0.8, 0.85, 0, 1.3),
  make('pompano', 'Pámpano', [0.35, 0.6], 15, 1.4, 1, 0.85, 0, 1.2),
  make('lookdown', 'Jorobado', [0.25, 0.42], 17, 1.4, 0.8, 0.8, 0, 1.4),
  make('greatBarracuda', 'Gran barracuda', [0.9, 1.6], 6.2, 1, 1.25, 0.92, 0.25, 1.1),
  make('yellowJack', 'Jurel amarillo', [0.5, 0.9], 13, 1.4, 1.05, 0.95, 0, 1),
  make('bigeyeJack', 'Jurel ojón', [0.45, 0.85], 14, 1.4, 1, 0.95, 0, 1),
  make('pacificBarracuda', 'Barracuda del Pacífico', [0.6, 1.1], 4.8, 1.2, 1.15, 0.85, 0.12, 1.2),
  make('sawtoothBarracuda', 'Barracuda dentada', [0.7, 1.3], 5.4, 1.1, 1.2, 0.88, 0.15, 1.15),
];

/** Elige especie y tamaño. list permite que cada zona de pesca tenga las suyas. */
export function pickCatch(random, list = SPECIES) {
  let r = random() * list.reduce((sum, s) => sum + s.weight, 0);
  const species = list.find((s) => (r -= s.weight) < 0) ?? list[list.length - 1];
  const t = (random() + random()) / 2; // abundan los medianos
  const length = species.length[0] + (species.length[1] - species.length[0]) * t;
  return { species, length, weight: species.mass * length ** 3 };
}
