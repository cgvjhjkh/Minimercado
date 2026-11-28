// Catálogo de demostración compartido por el inicio y la pantalla del cliente.
// Así las categorías, las ofertas destacadas y el catálogo siempre coinciden.

export const PRODUCTOS = [
  { id: 1, name: 'Arroz Premium 1kg', cat: 'Alimentos', price: 3200, oldPrice: 4000, discount: 20, img: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&q=80', desc: 'Arroz de grano largo de alta calidad, ideal para toda ocasión.' },
  { id: 2, name: 'Aceite de Girasol 900ml', cat: 'Alimentos', price: 6500, oldPrice: 8000, discount: 18, img: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&q=80', desc: 'Aceite vegetal puro de girasol, bajo en grasas saturadas.' },
  { id: 3, name: 'Pasta Espagueti 500g', cat: 'Alimentos', price: 2000, oldPrice: null, discount: 0, img: 'https://images.unsplash.com/photo-1551462147-ff29053bfc14?w=400&q=80', desc: 'Pasta de trigo duro de primera calidad, cocción perfecta en 8 minutos.' },
  { id: 4, name: 'Detergente Líquido 1L', cat: 'Limpieza', price: 5900, oldPrice: 7000, discount: 19, img: 'https://images.unsplash.com/photo-1585232352617-e5e0c4a5d7d7?w=400&q=80', desc: 'Detergente concentrado para ropa de colores y blanca.' },
  { id: 5, name: 'Leche Entera 1L', cat: 'Lácteos', price: 2800, oldPrice: 3100, discount: 10, img: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&q=80', desc: 'Leche entera pasteurizada, rica en calcio y vitaminas.' },
  { id: 6, name: 'Café Molido 500g', cat: 'Bebidas', price: 8800, oldPrice: 10000, discount: 12, img: 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?w=400&q=80', desc: 'Café 100% colombiano de origen, tostión media.' },
  { id: 7, name: 'Galletas Vainilla 300g', cat: 'Snacks', price: 3500, oldPrice: null, discount: 0, img: 'https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=400&q=80', desc: 'Galletas crujientes de vainilla, perfectas para el café.' },
  { id: 8, name: 'Papel Higiénico 4und', cat: 'Limpieza', price: 4200, oldPrice: 5000, discount: 16, img: 'https://images.unsplash.com/photo-1584556812952-905ffd0c611a?w=400&q=80', desc: 'Papel higiénico doble hoja, suave y resistente.' },
  { id: 9, name: 'Jugo de Naranja 1L', cat: 'Bebidas', price: 4500, oldPrice: null, discount: 0, img: 'https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?w=400&q=80', desc: 'Jugo de naranja natural sin azúcar añadida.' },
  { id: 10, name: 'Pan Integral 500g', cat: 'Panadería', price: 3800, oldPrice: 4200, discount: 9, img: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=400&q=80', desc: 'Pan de molde integral con semillas, alto en fibra.' },
  { id: 11, name: 'Jabón de Manos 250ml', cat: 'Limpieza', price: 2200, oldPrice: null, discount: 0, img: 'https://images.unsplash.com/photo-1584301646682-e83bb06d98b5?w=400&q=80', desc: 'Jabón líquido antibacterial con aloe vera.' },
  { id: 12, name: 'Chocolate en Polvo 400g', cat: 'Snacks', price: 6800, oldPrice: 8000, discount: 15, img: 'https://images.unsplash.com/photo-1606312619070-d48b4c652a52?w=400&q=80', desc: 'Mezcla de chocolate premium para bebidas calientes.' },
  { id: 13, name: 'Manzana Roja x kg', cat: 'Frutas', price: 2100, oldPrice: 3000, discount: 30, img: '/img/frutas.jpg', desc: 'Manzana roja fresca, ideal para meriendas y postres.' },
  { id: 14, name: 'Banano x kg', cat: 'Frutas', price: 1900, oldPrice: null, discount: 0, img: '/img/frutas.jpg', desc: 'Banano maduro en su punto, fuente natural de energía.' },
  { id: 15, name: 'Naranjas x kg', cat: 'Frutas', price: 2300, oldPrice: 2600, discount: 12, img: '/img/frutas.jpg', desc: 'Naranjas jugosas y frescas, ricas en vitamina C.' },
  { id: 16, name: 'Croissant x 4', cat: 'Panadería', price: 5200, oldPrice: null, discount: 0, img: '/img/panaderia.jpg', desc: 'Croissant de mantequilla recién horneado, paquete de 4 unidades.' },
  { id: 17, name: 'Pollo Entero x kg', cat: 'Carnes', price: 7900, oldPrice: 9300, discount: 15, img: '/img/carnes.jpg', desc: 'Pollo fresco entero, perfecto para almuerzos familiares.' },
  { id: 18, name: 'Carne de Res x kg', cat: 'Carnes', price: 12500, oldPrice: null, discount: 0, img: '/img/carnes.jpg', desc: 'Carne de res de primera calidad, corte para asar.' },
];

export const CATEGORIAS = [
  'Todas',
  'Ofertas',
  'Frutas',
  'Lácteos',
  'Limpieza',
  'Panadería',
  'Carnes',
  'Bebidas',
  'Alimentos',
  'Snacks',
];
