// Ofertas visibles en Inicio con las imágenes reales de frontend/public/fotos/Ofertas.
// Solo se muestran los tres productos en oferta; cada imagen se relaciona con un
// producto real del catálogo (mismo nombre que usan las carpetas de fotos).
export const OFERTAS_FOTOS = [
  {
    id: 'lavaplatos-lozacream',
    img: '/fotos/Ofertas/Lozacream%20Olor%20limon.png',
    titulo: 'Lavaplatos Lozacream Limón',
    texto: 'Precio de oferta',
    producto: 'Lavaplatos Lozacream Liq 1500Ml Limon DB',
    categoria: 'Aseo',
  },
  {
    id: 'detergente-ariel',
    img: '/fotos/Ofertas/Detergente_Ariel_Doblepoder.png',
    titulo: 'Detergente Ariel Doble Poder',
    texto: 'Precio de oferta',
    producto: 'Detergente En Polvo Ariel Doble Poder Regular x 3500gr',
    categoria: 'Aseo',
  },
  {
    id: 'aceite-oleocali',
    img: '/fotos/Ofertas/aceite_de_girasol%20Oleicali.jpg',
    titulo: 'Aceite de Girasol Oleicali',
    texto: 'Precio de oferta',
    producto: 'Aceite De Girasol Oleocali x 3000ml',
    categoria: 'Mercado',
  },
];

// Nombres exactos de los productos que pertenecen al apartado de ofertas.
export const OFERTAS_PRODUCTOS = OFERTAS_FOTOS.map((oferta) => oferta.producto);

// INICIO FN: normalizarNombreOferta
function normalizarNombreOferta(valor) {
  return String(valor == null ? '' : valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
}
// FIN FN: normalizarNombreOferta

// INICIO FN: esProductoOferta
export function esProductoOferta(nombre) {
  const buscado = normalizarNombreOferta(nombre);
  return OFERTAS_PRODUCTOS.some((producto) => normalizarNombreOferta(producto) === buscado);
}
// FIN FN: esProductoOferta
