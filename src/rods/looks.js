// Colores y acabados de cada caña. paint: cómo se pinta su textura (finish.js).
// metal: colores de las piezas metálicas · shine: 0 pintura, 1 metalizado bajo el barniz
export const LOOKS = {
  bambu: {
    paint: 'bamboo', hex: true, wrap: '#8e1f1c', trim: '#d9b25c', grip: 'cork', seat: 'wood', seatWood: ['#4a2413', '#7a4322'],
    body: '#b98d3f', bodyMetal: true, metal: '#c9a14e', spool: '#c9a14e', line: '#d8cfae', knob: '#3a1d10', knobKind: 'wood', guide: '#c9a14e', ceramic: '#5b2a12',
  },
  carbono: {
    paint: 'carbon', wrap: '#101214', trim: '#9aa4ad', grip: 'eva', gripColor: '#17191b', seat: 'carbon',
    body: '#5d656c', bodyMetal: true, metal: '#aab3ba', spool: '#30363b', line: '#d9e34f', knob: '#15171a', knobKind: 'eva', guide: '#7d868e', ceramic: '#0d0e10', holes: true,
  },
  marlin: {
    paint: 'marlin', shine: 0.75, wrap: '#0f2f7d', trim: '#dfe6ee', grip: 'eva', gripColor: '#141d33', seat: 'carbon',
    body: '#143d9c', bodyMetal: true, metal: '#d5dde6', spool: '#d5dde6', line: '#7fd0ff', knob: '#0e2a73', knobKind: 'metal', guide: '#cfd7df', ceramic: '#1b3f9b', holes: true,
  },
  dorado: {
    paint: 'dorado', shine: 0.6, wrap: '#0f6b4b', trim: '#f0c437', grip: 'cork', seat: 'carbon',
    body: '#0d5f4c', bodyMetal: true, metal: '#e3b83c', spool: '#e3b83c', line: '#f2e27a', knob: '#0b4a3b', knobKind: 'metal', guide: '#e0bb4d', ceramic: '#125d74', holes: true,
  },
  vidrio: {
    paint: 'glass', wrap: '#171412', trim: '#c8391f', grip: 'wood', gripWood: ['#3b2415', '#7d5432'], seat: 'wood', seatWood: ['#3b2415', '#7d5432'],
    body: '#c9cdd0', bodyMetal: true, metal: '#e2e5e7', spool: '#e2e5e7', line: '#e9e6da', knob: '#7a1d14', knobKind: 'gloss', guide: '#e2e5e7', ceramic: '#a93522',
  },
  noche: {
    paint: 'night', wrap: '#0c1518', trim: '#2fe0b8', grip: 'eva', gripColor: '#0c0f12', seat: 'carbon', glowTip: '#4dffce',
    body: '#101417', bodyMetal: false, metal: '#3a4449', spool: '#1a7f6c', line: '#7dffd9', knob: '#0b0e10', knobKind: 'eva', guide: '#2a3236', ceramic: '#22b897', holes: true,
  },
  cocobolo: {
    paint: 'wine', shine: 0.35, wrap: '#16382b', trim: '#d8b27a', grip: 'wood', gripWood: ['#2a0f08', '#a14a1e'], seat: 'wood', seatWood: ['#2a0f08', '#a14a1e'],
    body: '#5b3a22', bodyMetal: true, metal: '#a8703c', spool: '#a8703c', line: '#cfc6a0', knob: '#6b2b13', knobKind: 'wood', guide: '#b07c48', ceramic: '#2a0f08',
  },
  altura: {
    paint: 'offshore', shine: 0.5, wrap: '#10151c', trim: '#d9a93a', grip: 'eva', gripColor: '#14161a', metal: '#dba53a', dark: '#15181c', line: '#e8f07a', knob: '#111317', guide: '#c2c8cd',
  },
  rompiente: {
    paint: 'surf', shine: 0.3, wrap: '#d9e0e4', trim: '#d2492a', grip: 'shrink', seat: 'carbon',
    body: '#e4e7e8', bodyMetal: false, metal: '#b9c1c7', spool: '#1f6f8a', line: '#ff8a3c', knob: '#15181a', knobKind: 'eva', guide: '#4a5258', ceramic: '#0d0e10', holes: true,
  },
  manglar: {
    paint: 'casting', shine: 0.55, wrap: '#121512', trim: '#e07a22', grip: 'cork', metal: '#c2662a', dark: '#1a211c', line: '#5fbf62', knob: '#b08a5c', guide: '#3c4442', ceramic: '#0d0e10',
  },
};
