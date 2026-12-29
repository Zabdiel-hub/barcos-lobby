// Personajes que se pueden elegir. Un aspecto nuevo es una entrada más aquí y su ropa en body.js.
export const CAPTAINS = {
  emma: {
    name: 'Emma', height: 0.95, skin: '#ad7350', light: 0.8, sleeve: '#c9b99a',
  },
  santiago: {
    name: 'Santiago', height: 1.01, skin: '#d3a086', sleeve: '#5d7f8c',
  },
};
export const DEFAULT = 'santiago';
export const captainId = (id) => (Object.hasOwn(CAPTAINS, id ?? '') ? id : DEFAULT);
