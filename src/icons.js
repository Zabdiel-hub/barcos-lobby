// Iconos de los botones: trazos SVG del color del texto. El nombre va siempre en title y aria-label.
const SHAPES = {
  map: '<path d="M9 4 3.5 6.2v13.6L9 17.6l6 2.4 5.5-2.2V4.2L15 6.4 9 4Z"/><path d="M9 4v13.6M15 6.4V20"/>',
  awards: '<path d="M7.5 4h9v5.2a4.5 4.5 0 0 1-9 0V4Z"/><path d="M7.5 5.5H4.2c0 3 1.3 4.9 3.7 5.3M16.5 5.5h3.3c0 3-1.3 4.9-3.7 5.3M12 13.7V17M8.5 20h7M9.8 20c0-1.8.8-3 2.2-3s2.2 1.2 2.2 3"/>',
  bag: '<path d="M5 9.5h14l-.8 10.500H5.800L5 9.500Z"/><path d="M8.500 12V7.500a3.500 3.500 0 0 1 7 0V12"/>',
  cart: '<path d="M2.500 4h2.700l2.500 11h10.100l2.200-8H6"/><circle cx="9" cy="19" r="1.500"/><circle cx="16.500" cy="19" r="1.500"/>',
  music: '<path d="M9 17.5V6.2l10-2v11.3"/><ellipse cx="6.6" cy="17.5" rx="2.4" ry="2"/><ellipse cx="16.6" cy="15.5" rx="2.4" ry="2"/>',
  musicOff: '<path d="M9 17.5V10M9 6.2l10-2v8.6"/><ellipse cx="6.6" cy="17.5" rx="2.4" ry="2"/><path d="m4 4 16 16"/>',
  quality: '<path d="M4 7h8M17 7h3M4 12h2M11 12h9M4 17h10M19 17h1"/><circle cx="14.5" cy="7" r="2.3"/><circle cx="8.5" cy="12" r="2.3"/><circle cx="16.5" cy="17" r="2.3"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  fish: '<path d="M14 3v11.5a4.5 4.5 0 0 1-9 0V11l3.2 3.2"/><circle cx="14" cy="3.6" r="1.1"/><path d="M17.5 9.5h3M17.5 13h2"/>',
  helm: '<circle cx="12" cy="12" r="5.2"/><circle cx="12" cy="12" r="1.4"/><path d="M12 2.8v7.8M12 13.4v7.8M2.8 12h7.8M13.4 12h7.8M5.5 5.5l5.5 5.5M13 13l5.5 5.5M18.5 5.5 13 11M11 13l-5.5 5.5"/>',
  anchor: '<circle cx="12" cy="4.8" r="2"/><path d="M12 6.8V20M8 10h8M4 13.5c.6 4 3.6 6.5 8 6.5s7.4-2.5 8-6.5M4 13.5l-1.2 2.3M4 13.5l2.3 1.3M20 13.5l1.2 2.3M20 13.5l-2.3 1.3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6"/>',
  micOff: '<path d="M9 9.5V6a3 3 0 0 1 6 0v5a3 3 0 0 1-.4 1.500M5.500 11.500A6.500 6.500 0 0 0 16 16.600M18.500 11.500c0 .9-.2 1.700-.5 2.500M12 18v3M9 21h6M4 4l16 16"/>',
  people: '<circle cx="9" cy="8" r="3.300"/><path d="M3 19.500c.3-3.600 2.600-5.700 6-5.700s5.700 2.100 6 5.700M15.500 5a3.200 3.200 0 0 1 0 6.200M17.300 14.200c2.200.6 3.500 2.400 3.700 5.300"/>',
  close: '<path d="m5.5 5.5 13 13M18.5 5.5l-13 13"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  locate: '<circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.2"/><path d="M12 2.8v3.7M12 17.5v3.7M2.8 12h3.7M17.5 12h3.7"/>',
  ruler: '<path d="M3 16.2 16.2 3 21 7.8 7.8 21 3 16.2Z"/><path d="m6.3 12.9 2 2M9.3 9.9l2.8 2.8M12.3 6.9l2 2"/>',
};

export const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SHAPES[name]}</svg>`;

/** Pone el icono y el nombre. label: lo que leen la ayuda emergente y el lector de pantalla. */
export function setIcon(button, name, label) {
  button.type = 'button';
  if (button.dataset.icon !== name) {
    button.dataset.icon = name;
    button.querySelector('svg')?.remove();
    button.insertAdjacentHTML('afterbegin', icon(name));
  }
  button.title = label;
  button.setAttribute('aria-label', label);
  return button;
}
