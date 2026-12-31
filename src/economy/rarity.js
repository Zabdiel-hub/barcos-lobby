// Rareza de cañas y skins del barco. El precio sale de ella: para cambiarlos todos, basta con tocar esta tabla.
export const RARITY = {
  comun: { name: 'Común', price: 100000 },
  rara: { name: 'Rara', price: 200000 },
  epica: { name: 'Épica', price: 350000 },
  legendaria: { name: 'Legendaria', price: 600000 },
};
export const priceOf = (rarity) => RARITY[rarity].price;
