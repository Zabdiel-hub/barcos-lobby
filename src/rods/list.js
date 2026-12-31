// Cañas: qué ofrece cada una. Solo datos: el aspecto está en looks.js, los modelos en model.js y lo que hacen, en effects.js.
//
// rarity: de ella sale el precio (src/economy/rarity.js) · stats, de 1 a 10 (la clásica tiene 5 en todo):
// force: tensión que aguanta la cuerda · cast: distancia de lance · reel: rapidez al recoger · bite: tiempo para apretar tras la picada
import { priceOf } from '../economy/rarity.js';

const rod = (id, rarity, model, name, about, perk, force, cast, reel, bite) => ({ id, rarity, price: priceOf(rarity), model, name, about, perk, stats: { force, cast, reel, bite } });

export const STATS = { force: 'Resistencia', cast: 'Lance', reel: 'Recogida', bite: 'Reflejos' };

export const ROD_SKINS = [
  rod('bambu', 'comun', 'spinning', 'Bambú de Abuelo', 'Seis tiras de bambú pegadas en hexágono, hilo de seda roja y carrete de latón.', 'Punta blanda: la tensión sube más despacio en los tirones.', 6, 4, 4, 9),
  rod('carbono', 'epica', 'spinning', 'Carbono Titanio', 'Fibra de carbono a la vista, mango de espuma EVA y carrete gris titanio.', 'La más ligera: recoge más rápido.', 5, 7, 9, 5),
  rod('marlin', 'epica', 'spinning', 'Marlín Azul', 'Azul cobalto metálico con las franjas del marlín y rombos de hilo de plata.', 'Los marlines y el pez vela se cansan antes.', 8, 6, 5, 4),
  rod('dorado', 'rara', 'spinning', 'Dorado del Golfo', 'Verde, oro y motas azules, como el dorado recién sacado del agua.', 'Los peces que saltan sueltan menos el anzuelo.', 5, 8, 6, 6),
  rod('vidrio', 'comun', 'spinning', 'Vidrio 1965', 'Fibra de vidrio color miel, mango de nogal y carrete cromado de los años sesenta.', 'Muy elástica: avisa antes de romperse.', 7, 4, 4, 8),
  rod('noche', 'epica', 'spinning', 'Noche del Golfo', 'Negro mate con motas y punta luminosa, como el plancton que brilla en el Golfo Dulce.', 'De noche hay más tiempo para apretar.', 5, 6, 6, 8),
  rod('cocobolo', 'rara', 'spinning', 'Cocobolo', 'Mango torneado en cocobolo, la madera fina de Costa Rica, y herrajes de bronce.', 'Los peces de manglar pican antes.', 7, 5, 6, 6),
];

export const ROD_MODELS = [
  rod('altura', 'legendaria', 'trolling', 'Altura 80', 'Caña corta de curricán: anillas de rodillo, mango de aluminio y carrete dorado de palanca.', 'Hecha para gigantes: aguanta mucho más con marlines y atunes.', 10, 2, 5, 5),
  rod('rompiente', 'epica', 'surf', 'Rompiente', 'Caña larga de playa en dos tramos, con carrete de bobina alta y cónica.', 'Lanza más lejos que ninguna y llega a los bancos sin acercar el bote.', 6, 10, 5, 5),
  rod('manglar', 'legendaria', 'casting', 'Manglar Pro', 'Caña de casting con gatillo, mango partido y carrete bajo de doble manivela.', 'La más rápida: clava el anzuelo casi al instante.', 6, 5, 8, 10),
];
export const ROD_LIST = [...ROD_SKINS, ...ROD_MODELS];
/** El mismo id si existe; si no, null: la caña clásica. */
export const rodId = (id) => (ROD_LIST.some((r) => r.id === id) ? id : null);
