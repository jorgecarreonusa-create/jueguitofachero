// Registro de minijuegos: cada uno es una clase "modo" que el juego arranca.
// Cada clase trae `static info = { key, name, icon, desc, options: [...] }`.
export const MODES = {};

export function registerMode(cls) {
  MODES[cls.info.key] = cls;
}
