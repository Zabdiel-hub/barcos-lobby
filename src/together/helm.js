// El timón del bote compartido. Decide quien dirige la sala; los demás piden y obedecen.
// Una petición no da el timón: solo lo da el mensaje de quien dirige, así que nunca hay dos conductores.
export function createHelm() {
  let driver = null;
  return {
    get driver() { return driver; },
    /** Quien dirige atiende una petición. want: coger o dejar. Devuelve si cambió algo. */
    ask(id, want) {
      if (want ? driver !== null : driver !== id) return false;
      driver = want ? id : null;
      return true;
    },
    /** Lo que dice quien dirige la sala. */
    obey(id) { driver = typeof id === 'string' ? id : null; },
    /** Alguien se fue. Devuelve si era quien manejaba. */
    left(id) {
      if (driver !== id) return false;
      driver = null;
      return true;
    },
    clear() { driver = null; },
  };
}
