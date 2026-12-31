// Skin del bote compartido: la de quien conduce. Al soltar el timón se queda, y solo cambia cuando lo coge
// alguien que lleva otra skin, o cuando quien conduce la cambia en su inventario. Lo decide quien dirige la sala.
export function createCoat() {
  let skin = null;
  let worn = null; // la que llevaba el conductor la última vez que se miró
  return {
    get skin() { return skin; },
    /** Sale el bote, o se entra a mitad: lo que lleva ya. */
    begin(id) { skin = worn = id ?? null; },
    /** Alguien coge el timón. Con la panga clásica no cambia nada. */
    take(id) {
      worn = id ?? null;
      if (worn) skin = worn;
    },
    /** Cambió la ficha de quien conduce. Devuelve si hay que repintar el bote. */
    change(id) {
      const next = id ?? null;
      if (next === worn) return false;
      worn = next;
      if (skin === next) return false;
      skin = next;
      return true;
    },
  };
}
