// Genera el catálogo local de respaldo a partir de las fotos reales del
// proyecto (frontend/public/fotos), usando el nombre de cada carpeta y los
// precios de los archivos .txt que acompañan a cada producto.
// Uso: node scripts/gen-catalogo-fotos.js
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const ROOT = path.join(RAIZ, 'frontend', 'public', 'fotos');
const OUT = path.join(RAIZ, 'frontend', 'src', 'lib', 'catalogoFotos.js');

// Carpeta de fotos -> nombre visible de la categoría.
const CATEGORIAS = {
  Aseo: 'Aseo',
  Bebidas: 'Bebidas',
  carnes: 'Carnes',
  dulces: 'Dulces',
  Frutas_y_Verduras: 'Frutas y Verduras',
  Lacteosyrefrescos: 'Lácteos y Refrescos',
  Mercado: 'Mercado',
};
const RE_IMG = /\.(jpe?g|png|webp|gif)$/i;

// Precios definidos para las ofertas visibles (no se inventan nombres).
const PRECIOS_OFERTA = {
  'Lavaplatos Lozacream Liq 1500Ml Limon DB': 15490,
  'Aceite De Girasol Oleocali x 3000ml': 28490,
  'Detergente En Polvo Ariel Doble Poder Regular x 3500gr': 25980,
};

// Valores permitidos para completar precios vacíos.
const PRECIOS_COMPLETAR = [2400, 4200, 8900, 16500, 7800];

function normalizarClaveNombre(nombre) {
  return limpiarNombre(nombre || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

// Devuelve un precio numérico para cada producto: conserva el precio del .txt,
// usa el precio fijo de las ofertas o asigna uno de los valores permitidos.
function precioFinal(nombre, precioTxt) {
  if (Number.isFinite(precioTxt) && precioTxt > 0) return precioTxt;

  const clave = normalizarClaveNombre(nombre);
  const oferta = Object.entries(PRECIOS_OFERTA)
    .find(([producto]) => normalizarClaveNombre(producto) === clave);
  if (oferta) return oferta[1];

  const indice = Math.abs(
    [...clave].reduce((suma, caracter) => suma + caracter.charCodeAt(0), 0)
  ) % PRECIOS_COMPLETAR.length;
  return PRECIOS_COMPLETAR[indice];
}

function limpiarNombre(valor) {
  return String(valor || '')
    .replace(/^\s*\[[0-9]+\]\s*/, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function leerTxts(dir) {
  return fs.readdirSync(dir)
    .filter((f) => /\.txt$/i.test(f))
    .map((f) => {
      try {
        return fs.readFileSync(path.join(dir, f), 'utf8');
      } catch {
        return '';
      }
    });
}

function nombreDesdeTxt(txts) {
  for (const txt of txts) {
    for (const linea of String(txt).split(/\r?\n/)) {
      const limpia = linea.trim();
      if (!limpia) continue;
      if (/^precio/i.test(limpia)) continue;
      if (/^\$/.test(limpia)) continue;
      if (/^[0-9]+$/.test(limpia)) continue;
      const sinEtiqueta = limpia
        .replace(/^nombre del producto\s*:\s*/i, '')
        .replace(/^t[ií]tulo\s*:\s*/i, '')
        .trim();
      if (sinEtiqueta.length > 2) return limpiarNombre(sinEtiqueta);
    }
  }
  return '';
}

function nombreDesdeImagen(archivo) {
  return limpiarNombre(archivo.replace(/\.[^.]+$/, ''));
}

function nombreProducto(dir, txts, imagenes) {
  const nombreTxt = nombreDesdeTxt(txts);
  if (nombreTxt) return nombreTxt;

  const carpeta = limpiarNombre(path.basename(dir));
  const imagen = nombreDesdeImagen(imagenes.slice().sort()[0]);
  const imagenUtil = imagen.length > 4 && /[a-záéíóúñ]/i.test(imagen) && !/^[\d\s]+$/.test(imagen);

  if (!imagenUtil) return carpeta;

  // En carnes/arepas el nombre del archivo arrastra detalles del corte entre
  // paréntesis (y a veces queda truncado); en esos casos la carpeta es más clara.
  if (imagen.includes('(') && carpeta.includes('(')) return carpeta;

  return imagen;
}

function precioDesdeTxt(txts) {
  for (const txt of txts) {
    for (const linea of String(txt).split(/\r?\n/)) {
      // La parte anterior a "Gramo a" trae el precio de la presentación.
      const antesGramo = linea.split(/gramo\s*a/i)[0];
      const conSigno = antesGramo.match(/\$\s*([\d][\d.]*)/);
      if (conSigno) {
        const valor = Number(conSigno[1].replace(/\./g, ''));
        if (Number.isFinite(valor) && valor > 0) return valor;
      }
      const conEtiqueta = antesGramo.match(/precio[^:\d]*:\s*\$?\s*([\d][\d.]*)/i);
      if (conEtiqueta) {
        const valor = Number(conEtiqueta[1].replace(/\./g, ''));
        if (Number.isFinite(valor) && valor > 0) return valor;
      }
    }
  }
  return null;
}

// Codifica la ruta pública como URL. Se usa encodeURI (no encodeURIComponent)
// porque el servidor de Vite decodifica con decodeURI: así acentos, ñ, espacios,
// [], comas y signos + quedan en una forma que el servidor sí encuentra.
function codificarRuta(rutaPublica) {
  return encodeURI(rutaPublica);
}

const productos = [];
let secuencia = 0;

function recorrer(dir, categoria) {
  const entradas = fs.readdirSync(dir, { withFileTypes: true });
  const archivos = entradas.filter((e) => e.isFile());
  const carpetas = entradas.filter((e) => e.isDirectory());
  const imagenes = archivos.filter((e) => RE_IMG.test(e.name)).map((e) => e.name);

  if (imagenes.length) {
    const txts = leerTxts(dir);
    const archivosTxt = archivos.filter((e) => /\.txt$/i.test(e.name));
    const normal = (s) => limpiarNombre(s).toLowerCase();
    const txtDeImagen = (imagen) => {
      const base = normal(imagen.replace(/\.[^.]+$/, ''));
      return archivosTxt.find((txt) => normal(txt.name.replace(/\.[^.]+$/, '')) === base);
    };

    // Algunas carpetas de ofertas agrupan varios productos (una imagen y un
    // .txt con el mismo nombre por producto). En ese caso se genera uno por
    // imagen para no perder productos ni repetir el nombre del primero.
    const separarPorImagen = imagenes.length > 1 && imagenes.every(txtDeImagen);

    if (separarPorImagen) {
      for (const imagen of imagenes) {
        const archivoTxt = txtDeImagen(imagen);
        const txtProducto = archivoTxt
          ? [fs.readFileSync(path.join(dir, archivoTxt.name), 'utf8')]
          : [];
        const nombre = nombreDesdeTxt(txtProducto) || nombreDesdeImagen(imagen);
        const precio = precioFinal(nombre, precioDesdeTxt(txtProducto));
        const relativa = path.relative(ROOT, path.join(dir, imagen)).split(path.sep).join('/');

        productos.push({
          id: `foto-${++secuencia}`,
          name: nombre,
          cat: categoria,
          price: precio,
          img: codificarRuta(`/fotos/${relativa}`),
          desc: '',
        });
      }
    } else {
      const nombre = nombreProducto(dir, txts, imagenes);
      const precio = precioFinal(nombre, precioDesdeTxt(txts));

      // Preferir la imagen cuyo nombre coincide con la carpeta del producto.
      const candidata = imagenes.find((img) => normal(img.replace(/\.[^.]+$/, '')) === normal(path.basename(dir)))
        || imagenes.slice().sort()[0];

      const relativa = path.relative(ROOT, path.join(dir, candidata)).split(path.sep).join('/');
      productos.push({
        id: `foto-${++secuencia}`,
        name: nombre,
        cat: categoria,
        price: precio,
        img: codificarRuta(`/fotos/${relativa}`),
        desc: '',
      });
    }
  }

  for (const carpeta of carpetas) {
    recorrer(path.join(dir, carpeta.name), categoria);
  }
}

for (const [carpeta, categoria] of Object.entries(CATEGORIAS)) {
  const ruta = path.join(ROOT, carpeta);
  if (fs.existsSync(ruta)) recorrer(ruta, categoria);
}

// Quitar duplicados por nombre (se conserva la primera foto encontrada).
const vistos = new Set();
const unicos = productos.filter((p) => {
  const clave = p.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (vistos.has(clave)) return false;
  vistos.add(clave);
  return true;
});

unicos.sort((a, b) => a.cat.localeCompare(b.cat, 'es') || a.name.localeCompare(b.name, 'es'));

const contenido = `// Catálogo local construido con las fotos reales de frontend/public/fotos.
// Se usa como respaldo cuando MySQL no tiene productos activos; los nombres y
// precios provienen de las carpetas y de los .txt que acompañan a cada foto.
// No editar a mano: regenerar con scripts/gen-catalogo-fotos.js si cambian las fotos.

export const PRODUCTOS_FOTOS = ${JSON.stringify(unicos, null, 2)};
`;

fs.writeFileSync(OUT, contenido, 'utf8');

const porCat = {};
for (const p of unicos) {
  porCat[p.cat] = porCat[p.cat] || { total: 0, conPrecio: 0 };
  porCat[p.cat].total += 1;
  if (p.price) porCat[p.cat].conPrecio += 1;
}
console.log('Productos:', unicos.length, 'con precio:', unicos.filter((p) => p.price).length);
console.log(JSON.stringify(porCat, null, 2));
