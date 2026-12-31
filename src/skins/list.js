// Skins del barco a la venta: solo los datos. Los dibujos pesan más y van aparte, en index.js.
export const SKIN_LIST = [
  { id: 'ballenas', name: 'Canto de Ballenas', about: 'Jorobadas con su cría. Farol azul mar.' },
  { id: 'girasoles', name: 'Campo de Sol', about: 'Girasoles y mariposas. Farol dorado.' },
  { id: 'fuego', name: 'Lengua de Fuego', about: 'Llamas de proa a popa. Farol rojo anaranjado.' },
  { id: 'medusas', name: 'Marea de Medusas', about: 'Medusas y plancton que brillan. Farol morado.' },
];
/** El mismo id si existe; si no, null: la panga clásica. */
export const skinId = (id) => (SKIN_LIST.some((s) => s.id === id) ? id : null);
