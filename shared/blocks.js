// Catálogo de bloques. Las texturas se pintan en el cliente (src/world/textures.js)
// a partir de los nombres de "tiles".

// pass: 'solid' cubo opaco | 'trans' cubo transparente | 'water' | 'cross' planta | 'model' mueble
const B = [];
function def(id, key, name, opts) {
  const o = {
    id, key, name,
    pass: 'solid', solid: true, tiles: [key], light: 0, drop: id, cat: 'construccion', color: '#ccc', breakable: true,
    ...opts,
  };
  if (o.pass === 'cross' || o.pass === 'model') o.opaque = false;
  else if (o.pass === 'solid') o.opaque = true;
  else o.opaque = false;
  if (o.pass === 'cross' || o.pass === 'water') o.solid = opts.solid ?? false;
  B[id] = o;
  return o;
}

def(0, 'aire', 'Aire', { pass: 'none', solid: false, tiles: [], drop: 0, breakable: false });
def(1, 'pasto', 'Pasto', { tiles: ['pasto_top', 'pasto_side', 'tierra'], drop: 2, cat: 'natural', color: '#9fe3b0' });
def(2, 'tierra', 'Tierra', { cat: 'natural', color: '#c9a27e' });
def(3, 'piedra', 'Piedra', { cat: 'natural', color: '#b9b4cc' });
def(4, 'arena', 'Arena', { cat: 'natural', color: '#f6e7c1' });
def(5, 'tronco', 'Tronco', { tiles: ['tronco_top', 'tronco_side', 'tronco_top'], cat: 'natural', color: '#b08463' });
def(6, 'hojas', 'Hojas', { cat: 'natural', color: '#8fd9a8' });
def(7, 'hojas_rosas', 'Hojas de cerezo', { cat: 'natural', color: '#ffb7d0' });
def(8, 'tablones', 'Tablones', { color: '#e0b98f' });
def(9, 'ladrillo_rosa', 'Ladrillo rosa', { color: '#ffb3c7' });
def(10, 'ladrillo_celeste', 'Ladrillo celeste', { color: '#a9d8ff' });
def(11, 'ladrillo_lavanda', 'Ladrillo lavanda', { color: '#cdb8f5' });
def(12, 'ladrillo_menta', 'Ladrillo menta', { color: '#a8ecd0' });
def(13, 'ladrillo_crema', 'Ladrillo crema', { color: '#fbecc8' });
def(14, 'vidrio', 'Vidrio', { pass: 'trans', color: '#e6f6ff' });
def(15, 'nube', 'Bloque de nube', { color: '#ffffff', cat: 'natural' });
def(16, 'algodon_rosa', 'Algodón rosa', { color: '#ffc6dc' });
def(17, 'algodon_celeste', 'Algodón celeste', { color: '#bfe4ff' });
def(18, 'algodon_amarillo', 'Algodón amarillo', { color: '#fff0a8' });
def(19, 'algodon_lavanda', 'Algodón lavanda', { color: '#ddccff' });
def(20, 'lampara', 'Lámpara', { light: 14, color: '#ffe7a3', cat: 'deco' });
def(21, 'lampara_estrella', 'Lámpara estrella', { light: 14, color: '#fff4b8', cat: 'deco' });
def(22, 'flor_rosa', 'Flor rosa', { pass: 'cross', color: '#ff9ec4', cat: 'natural' });
def(23, 'flor_amarilla', 'Flor amarilla', { pass: 'cross', color: '#ffe27a', cat: 'natural' });
def(24, 'flor_celeste', 'Flor celeste', { pass: 'cross', color: '#9fd4ff', cat: 'natural' });
def(25, 'florecita', 'Florecita', { pass: 'cross', color: '#fffaf0', cat: 'natural' });
def(26, 'pasto_alto', 'Pasto alto', { pass: 'cross', color: '#8fdca0', cat: 'natural', drop: 0 });
def(27, 'agua', 'Agua', { pass: 'water', color: '#9fd8ff', cat: 'natural', drop: 0, breakable: false });
def(28, 'tejas', 'Tejas', { color: '#ff9e9e' });
def(29, 'cristal_estelar', 'Cristal estelar', { light: 8, color: '#c7b8ff', cat: 'especial' });
def(30, 'miel', 'Bloque de miel', { color: '#ffd57a', cat: 'especial' });
def(31, 'hongo', 'Honguito', { pass: 'cross', color: '#ff8fa3', cat: 'natural', light: 4 });
def(32, 'piedra_lisa', 'Piedra lisa', { color: '#d9d4e8' });
def(33, 'tablones_blancos', 'Tablones blancos', { color: '#fbf5ee' });
def(34, 'caramelo', 'Caramelo', { color: '#ff9fd0', cat: 'especial' });
def(35, 'brote', 'Brote de árbol', { pass: 'cross', color: '#9ee6a0', cat: 'natural' });
def(36, 'piedra_musgo', 'Piedra con musgo', { tiles: ['piedra_musgo'], color: '#a9c7b4', cat: 'natural', drop: 3 });
def(37, 'hojas_lavanda', 'Hojas lavanda', { color: '#d4c2ff', cat: 'natural' });
def(38, 'vidrio_rosa', 'Vidrio rosa', { pass: 'trans', color: '#ffd6e6' });
def(39, 'nieve', 'Nieve dulce', { color: '#f4fbff', cat: 'natural' });
// las flores favoritas de Nayo
def(40, 'rosa_roja', 'Rosa roja', { pass: 'cross', color: '#e0314f', cat: 'natural' });
def(41, 'tulipan_rosa', 'Tulipán rosa', { pass: 'cross', color: '#ff8fb8', cat: 'natural' });

// Muebles y decoraciones (se dibujan como modelos 3D).
const M = (id, key, name, opts = {}) => def(id, key, name, { pass: 'model', solid: opts.solid ?? false, cat: 'mueble', ...opts });
M(64, 'banca', 'Banca', { color: '#f2c6a0', seat: 2, solid: false });
M(65, 'mesa', 'Mesa', { color: '#e8c39e', solid: true, table: 0.785 });
M(66, 'silla', 'Silla', { color: '#ffd0dc', seat: 1 });
M(67, 'sombrilla', 'Sombrilla', { color: '#ff9fbf' });
M(68, 'columpio', 'Columpio', { color: '#bfe4ff', seat: 1, swing: true });
M(69, 'letrero', 'Letrero', { color: '#e6c49c', sign: true });
M(70, 'maceta', 'Maceta', { color: '#ffb59e', solid: true });
M(71, 'farol', 'Farol', { color: '#fff1b8', light: 14, solid: true });
M(72, 'cerca', 'Cerquita', { color: '#fff7ea', solid: true });
M(73, 'alfombra', 'Alfombra', { color: '#ffc6dc' });
M(74, 'cama_mascota', 'Camita de mascota', { color: '#bfe4ff' });
M(75, 'estante', 'Estante', { color: '#dcb48c', solid: true });
M(76, 'replica_corazon', 'Corazón de madera (réplica)', { color: '#c98d5b', cat: 'especial', light: 6 });
M(77, 'parrillita', 'Parrillita', { color: '#8d8a9e', solid: true });
M(78, 'cojin', 'Cojín', { color: '#ffd1e3', seat: 1 });
M(79, 'arco_flores', 'Arco de flores', { color: '#ffc0d6' });
M(80, 'peluche', 'Peluche nube', { color: '#ffffff' });
M(81, 'cama', 'Cama doble', { color: '#ffd6e0', seat: 2, solid: false });
M(82, 'reloj', 'Reloj de sol', { color: '#f7e3b0', solid: true });
M(83, 'fuente', 'Fuentecita', { color: '#c9ecff', solid: true });
// antojos y detalles (se pueden poner sobre una mesa)
M(84, 'fettuccine', 'Fettuccine Alfredo', { color: '#fbe7b0', food: true });
M(85, 'helado', 'Helado de galleta con crema', { color: '#f4f1ea', food: true });
M(86, 'brownies', 'Brownies', { color: '#6b4430', food: true });
M(87, 'chocolates', 'Caja de chocolates', { color: '#e0566f', food: true });
M(88, 'rollitos', 'Rollitos de fuego con queso crema', { color: '#d6342f', food: true });
M(89, 'cena', 'Mesa de cena romántica', { color: '#ffffff', solid: true, table: 0.8 });
M(90, 'mural_manitos', 'Letrero Manitos de Amor', { color: '#2a6fe0', solid: true, logo: true });
M(91, 'ramo_rosas', 'Ramo de rosas rojas', { color: '#e0314f', food: true });
M(92, 'ramo_tulipanes', 'Ramo de tulipanes rosas', { color: '#ff8fb8', food: true });
M(93, 'frasco', 'Frasco de notitas', { color: '#e6f6ff', food: true });

export const BLOCKS = B;
export const BLOCK_BY_KEY = Object.fromEntries(B.filter(Boolean).map((b) => [b.key, b]));
export const ID = Object.fromEntries(B.filter(Boolean).map((b) => [b.key, b.id]));

export function block(id) {
  return B[id] || B[0];
}
export function isValidBlock(id) {
  return Number.isInteger(id) && !!B[id];
}
export function isSolid(id) {
  const b = B[id];
  return !!(b && b.solid);
}
export function isOpaque(id) {
  const b = B[id];
  return !!(b && b.opaque);
}
export function isModel(id) {
  const b = B[id];
  return !!(b && b.pass === 'model');
}
export function lightOf(id) {
  const b = B[id];
  return b ? b.light : 0;
}
