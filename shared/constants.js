// Constantes compartidas entre cliente y servidor.

export const PROTOCOL = 1;
export const GAME_NAME = 'Isla Nube';

// Tamaño de la isla principal (en bloques).
export const WORLD_X = 64;
export const WORLD_Y = 32;
export const WORLD_Z = 64;
export const CHUNK = 16;

export const MAX_PLAYERS = 2;
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin I ni O para no confundir
export const ROOM_CODE_LEN = 4;

export const POS_HZ = 15; // frecuencia de envío de posición
export const MG_HZ = 15; // frecuencia de estado de minijuegos

// Ciclo de día y noche (minutos por defecto, configurable en ajustes de la isla).
export const DEFAULT_DAY_MIN = 10;
export const DEFAULT_NIGHT_MIN = 3;

// Lugares fijos de la isla principal (coordenadas de bloque).
export const SPAWN = { x: 32.5, y: 13, z: 36.5 };
export const PLAZA = { x: 32, z: 34 };
export const LUCERO = { x: 32, y: 12, z: 32 };

// Rincón especial: el corazón de madera vive aquí siempre.
// Está en una cuevita detrás de la cascada de la colina del noreste.
export const HEART = { x: 48, y: 12, z: 16 }; // celda del tocón donde descansa
export const HEART_ZONE = { x0: 43, y0: 9, z0: 13, x1: 53, y1: 26, z1: 22 };

// Estaciones fijas (minijuegos y servicios). Su huella está protegida.
export const STATIONS = {
  padel: { x: 53, z: 40, r: 2, label: 'Cancha de pádel' },
  asado: { x: 32, z: 51, r: 2, label: 'Asador' },
  portal: { x: 10, z: 36, r: 2, label: 'Portal de expedición' },
  escondidas: { x: 25, z: 40, r: 1, label: 'Tablero de escondidas' },
  campana: { x: 29, z: 31, r: 1, label: 'Campanita de la noche' },
  lucero: { x: 32, z: 32, r: 1, label: 'Lucero de la isla' },
  carrera: { x: 40, z: 27, r: 1, label: 'Carrera de nubes' },
  karts: { x: 20, z: 27, r: 1, label: 'Carrera de carritos' },
  buzon: { x: 36, z: 37, r: 0, label: 'Buzón' },
};

export const PROTECTED_ZONES = [
  HEART_ZONE,
  ...Object.values(STATIONS).map((s) => ({
    x0: s.x - s.r, x1: s.x + s.r, z0: s.z - s.r, z1: s.z + s.r, y0: 10, y1: 18,
  })),
];

export function isProtected(x, y, z) {
  for (const zn of PROTECTED_ZONES) {
    if (x >= zn.x0 && x <= zn.x1 && y >= zn.y0 && y <= zn.y1 && z >= zn.z0 && z <= zn.z1) return true;
  }
  return false;
}
