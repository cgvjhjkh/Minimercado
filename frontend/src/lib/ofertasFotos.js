// Ofertas visibles en Inicio con las imágenes reales de frontend/public/fotos/Ofertas.
// Cada oferta se relaciona con un producto real del catálogo; si el banner es
// genérico (no nombra un corte o presentación), se enlaza a su categoría real
// en lugar de inventar un producto.
export const OFERTAS_FOTOS = [
  {
    id: 'aceite-oleocali',
    img: '/fotos/Ofertas/aceite_de_girasol%20Oleicali.jpg',
    titulo: 'Aceite de Girasol Oleocali',
    texto: 'Oferta de la semana',
    producto: 'Aceite De Girasol Oleocali x 3000ml',
    categoria: 'Mercado',
  },
  {
    id: 'detergente-ariel',
    img: '/fotos/Ofertas/Detergente_Ariel_Doblepoder.png',
    titulo: 'Detergente Ariel Doble Poder',
    texto: 'Oferta de la semana',
    producto: 'Detergente En Polvo Ariel Doble Poder Regular x 3500gr',
    categoria: 'Aseo',
  },
  {
    id: 'lavaplatos-lozacream',
    img: '/fotos/Ofertas/Lozacream%20Olor%20limon.png',
    titulo: 'Lavaplatos Lozacream Limón',
    texto: 'Oferta de la semana',
    producto: 'Lavaplatos Lozacream Liq 1500Ml Limon DB',
    categoria: 'Aseo',
  },
  {
    id: 'pollo',
    img: '/fotos/Ofertas/pollooferta.png',
    titulo: 'Pollo en oferta',
    texto: 'Todos los lunes · 20% de descuento',
    producto: '',
    categoria: 'Carnes',
  },
];
