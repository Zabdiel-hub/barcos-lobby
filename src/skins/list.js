// Skins del barco a la venta: solo los datos. Los dibujos pesan más y van aparte, en index.js.
import { priceOf } from '../economy/rarity.js';

// rarity: de ella sale el precio.
export const SKIN_LIST = [
  { id: 'ballenas', rarity: 'legendaria', name: 'Canto de Ballenas', about: 'Jorobadas con su cría. Farol azul mar.' },
  { id: 'girasoles', rarity: 'comun', name: 'Campo de Sol', about: 'Girasoles y mariposas. Farol dorado.' },
  { id: 'fuego', rarity: 'rara', name: 'Lengua de Fuego', about: 'Llamas de proa a popa. Farol rojo anaranjado.' },
  { id: 'medusas', rarity: 'epica', name: 'Marea de Medusas', about: 'Medusas y plancton que brillan. Farol morado.' },
].map((s) => ({ ...s, price: priceOf(s.rarity) }));
/** El mismo id si existe; si no, null: la panga clásica. */
export const skinId = (id) => (SKIN_LIST.some((s) => s.id === id) ? id : null);
