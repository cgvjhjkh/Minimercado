// INICIO BLOQUE: DATA
// El catálogo se consulta en MySQL (/api/productos). Si no hay productos activos, se usa respaldo local de fotos.
let PRODUCTS = [];
let catalogoCargado = false;
let cargandoCatalogo = false;

// Respaldo local (mismo catálogo que Inicio): se inyecta desde Cliente.jsx para
// reutilizar frontend/src/lib/catalogoFotos.js sin duplicar productos.
const PRODUCTOS_FOTOS_RESPALDO = Array.isArray(window.__PRODUCTOS_FOTOS__)
  ? window.__PRODUCTOS_FOTOS__
  : [];

// Nombres de los tres productos que forman el apartado de ofertas.
const OFERTAS_PRODUCTOS_RESPALDO = Array.isArray(window.__OFERTAS_PRODUCTOS__)
  ? window.__OFERTAS_PRODUCTOS__
  : [];

// INICIO FN: escaparHtml
function escaparHtml(valor) {
  return String(valor == null ? '' : valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
// FIN FN: escaparHtml

// INICIO FN: numeroSeguro
function numeroSeguro(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}
// FIN FN: numeroSeguro

// INICIO FN: urlImagen
function urlImagen(valor) {
  if (!valor) return '/img/logo.png';
  const texto = String(valor).trim();
  if (!texto) return '/img/logo.png';
  if (/^https?:\/\//i.test(texto) || texto.startsWith('/')) return texto;
  return `/img/${texto}`;
}
// FIN FN: urlImagen

// Valores permitidos para completar productos que llegan sin precio desde MySQL.
const PRECIOS_COMPLETAR = [2400, 4200, 8900, 16500, 7800];

// INICIO FN: precioConRespaldo
function precioConRespaldo(valor, nombre) {
  const numero = numeroSeguro(valor);
  if (numero > 0) return numero;
  const clave = normalizarNombre(nombre);
  const indice = [...clave].reduce((suma, caracter) => suma + caracter.charCodeAt(0), 0)
    % PRECIOS_COMPLETAR.length;
  return PRECIOS_COMPLETAR[indice];
}
// FIN FN: precioConRespaldo

// INICIO FN: normalizarProducto
function normalizarProducto(producto) {
  const nombre = String(producto.nombre ?? producto.name ?? '');
  // Nunca se deja el precio vacío: si MySQL no lo trae se usa un valor permitido.
  const precioBase = precioConRespaldo(producto.precio_venta ?? producto.precio, nombre);
  const descuento = Math.min(100, Math.max(0, numeroSeguro(producto.descuento ?? producto.discount)));
  // `precio_venta` es el precio de lista; el carrito y el pedido usan el precio
  // con descuento, por lo que la tarjeta debe mostrar ese mismo valor final.
  const precio = descuento > 0
    ? Math.round(precioBase * (1 - descuento / 100) * 100) / 100
    : precioBase;
  const activo = producto.estado
    ? producto.estado === 'activo'
    : producto.activo === 1 || producto.activo === true;

  return {
    id: producto.id_producto ?? producto.id,
    name: nombre,
    cat: String(producto.nombre_categoria ?? producto.categoria ?? producto.cat ?? 'Sin categoría'),
    price: precio,
    oldPrice: descuento > 0 ? precioBase : null,
    discount: descuento,
    img: urlImagen(producto.foto_portada ?? producto.imagen ?? producto.img),
    desc: String(producto.descripcion ?? producto.desc ?? ''),
    stock: Math.max(0, Math.round(numeroSeguro(producto.stock_actual ?? producto.stock))),
    activo,
  };
}
// FIN FN: normalizarProducto

// INICIO FN: idParaJs
function idParaJs(id) {
  // Los productos de respaldo usan id de texto ("foto-1"); MySQL usa números.
  // JSON.stringify permite ambos dentro de los onclick sin romper el HTML.
  return escaparHtml(JSON.stringify(id));
}
// FIN FN: idParaJs

// INICIO FN: normalizarNombre
function normalizarNombre(valor) {
  return String(valor == null ? '' : valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
}
// FIN FN: normalizarNombre

// INICIO FN: esProductoOfertaCliente
function esProductoOfertaCliente(nombre) {
  const buscado = normalizarNombre(nombre);
  return OFERTAS_PRODUCTOS_RESPALDO.some((producto) => normalizarNombre(producto) === buscado);
}
// FIN FN: esProductoOfertaCliente

// INICIO FN: etiquetaOferta
function etiquetaOferta(producto) {
  return (Number(producto.discount) > 0 || esProductoOfertaCliente(producto.name))
    ? '<span class="badge-oferta-catalogo">OFERTA</span>'
    : '';
}
// FIN FN: etiquetaOferta

// INICIO FN: precioVisible
function precioVisible(valor) {
  const numero = Number(valor || 0);
  if (!Number.isFinite(numero) || numero <= 0) return 'Precio en tienda';
  return '$' + numero.toLocaleString('es-CO');
}
// FIN FN: precioVisible

// INICIO FN: textoStock
function textoStock(valor) {
  const numero = Number(valor || 0);
  if (numero >= 999) return 'Disponible';
  return numero > 0 ? `${numero} en stock` : 'Agotado';
}
// FIN FN: textoStock

// INICIO FN: catalogoDesdeFotos
function catalogoDesdeFotos() {
  return PRODUCTOS_FOTOS_RESPALDO.map((producto) => normalizarProducto({
    ...producto,
    precio: producto.price,
    stock_actual: 999,
    activo: true,
  }));
}
// FIN FN: catalogoDesdeFotos

// Las ofertas siempre están disponibles aunque MySQL no las tenga cargadas.
// Se comparan por nombre para no duplicar productos.
// INICIO FN: conOfertasLocales
function conOfertasLocales(lista) {
  const faltantes = catalogoDesdeFotos().filter((oferta) => {
    if (!esProductoOfertaCliente(oferta.name)) return false;
    const buscado = normalizarNombre(oferta.name);
    return !lista.some((producto) => normalizarNombre(producto.name) === buscado);
  });
  return faltantes.length ? [...lista, ...faltantes] : lista;
}
// FIN FN: conOfertasLocales

// INICIO FN: aplicarCatalogo
function aplicarCatalogo() {
  catalogoCargado = true;

  // Un producto desactivado deja de estar disponible también en el carrito.
  cart = cart.filter((item) => PRODUCTS.some((producto) => producto.id === item.id));
  renderFiltros();
  renderProducts();
  renderInventario();
  updateCartUI();
  renderCart();
  renderFavorites();
}
// FIN FN: aplicarCatalogo

// INICIO FN: cargarProductos
async function cargarProductos() {
  if (cargandoCatalogo) return;
  cargandoCatalogo = true;

  try {
    const respuesta = await fetch('/api/productos', { cache: 'no-store' });
    if (!respuesta.ok) throw new Error(`Error ${respuesta.status}`);

    const datos = await respuesta.json();
    const desdeBD = (datos.productos || datos.data || [])
      .map(normalizarProducto)
      .filter((producto) => producto.activo);

    // Si MySQL no tiene productos activos se usa el mismo respaldo local que Inicio.
    // Las tres ofertas se agregan siempre si la base de datos no las tiene.
    PRODUCTS = conOfertasLocales(desdeBD.length ? desdeBD : catalogoDesdeFotos());
  } catch (error) {
    console.warn('No se pudo cargar el catálogo desde la base de datos:', error);
    PRODUCTS = catalogoDesdeFotos();
  } finally {
    aplicarCatalogo();
    cargandoCatalogo = false;
  }
}
// FIN FN: cargarProductos

let cart = [];
let favorites = [];
// El historial se lee desde MySQL (/api/cliente/pedidos). Un cliente nuevo empieza vacío.
let orders = [];

const ESTADOS_PEDIDO = {
  pendiente: {status:"Recibido",step:0},
  confirmado: {status:"Recibido",step:0},
  preparando: {status:"En Preparación",step:1},
  en_camino: {status:"En Camino",step:2},
  entregado: {status:"Entregado",step:3},
  cancelado: {status:"Cancelado",step:0}
};

// INICIO FN: headersConToken
function headersConToken() {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? {Authorization:`Bearer ${token}`} : {})
  };
}
// FIN FN: headersConToken

// INICIO FN: cargarPedidos
async function cargarPedidos() {
  const token = localStorage.getItem('token');
  if(!token) { orders = []; renderOrders(); return; }
  try {
    const respuesta = await fetch('/api/cliente/pedidos', {
      headers: {Authorization:`Bearer ${token}`},
      cache: 'no-store'
    });
    if(!respuesta.ok) throw new Error(`Error ${respuesta.status}`);
    const datos = await respuesta.json();
    orders = (datos.pedidos || []).map(p => {
      const estado = ESTADOS_PEDIDO[p.estado] || ESTADOS_PEDIDO.pendiente;
      return {
        id: '#' + p.numero_pedido,
        date: new Date(p.fecha_pedido).toLocaleDateString('es-CO'),
        total: Number(p.total_pagar),
        status: p.estado_visible || estado.status,
        step: estado.step,
        items: p.items || []
      };
    });
  } catch(error) {
    console.warn('No se pudo cargar el historial de pedidos:', error);
    orders = [];
  }
  renderOrders();
}
// FIN FN: cargarPedidos
let currentProduct = null;

// FIN BLOQUE: DATA
// INICIO BLOQUE: TABS
// INICIO FN: showTab
function showTab(name, el) {
  document.querySelectorAll('.tab-pane').forEach(t => t.style.display = 'none');
  document.querySelectorAll('.view-tabs .nav-link').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.sidebar .nav-link').forEach(b => b.classList.remove('active'));
  document.getElementById('tab-' + name).style.display = '';
  const tabBtn = document.getElementById('tab-' + name + '-btn');
  if(tabBtn) tabBtn.classList.add('active');
  if(el) el.classList.add('active');
  if(name === 'carrito') renderCart();
  if(name === 'checkout') renderCheckout();
  if(name === 'pedidos') renderOrders();
  if(name === 'favoritos') renderFavorites();
  if(name === 'inventario') renderInventario();
}
// FIN FN: showTab

// FIN BLOQUE: TABS
// INICIO BLOQUE: TOAST
// INICIO FN: showToast
function showToast(msg, type='success') {
  const id = 'toast-' + Date.now();
  const color = type === 'success' ? 'var(--color-exito)' : type === 'danger' ? 'var(--color-primario)' : 'var(--color-primario)';
  const icon = type === 'success' ? 'bi-check-circle-fill' : type === 'danger' ? 'bi-x-circle-fill' : 'bi-info-circle-fill';
  const html = `<div id="${id}" class="toast show align-items-center text-white border-0 mb-2" role="alert" style="background:${color};border-radius:12px;min-width:280px;">
    <div class="d-flex align-items-center gap-2 p-3">
      <i class="bi ${icon} fs-5"></i><span style="font-size:.9rem;font-weight:700;">${msg}</span>
      <button type="button" class="btn-close btn-close-white ms-auto" onclick="document.getElementById('${id}').remove()"></button>
    </div>
  </div>`;
  document.getElementById('toastContainer').insertAdjacentHTML('beforeend', html);
  setTimeout(() => { const t = document.getElementById(id); if(t) t.remove(); }, 3500);
}
// FIN FN: showToast

// FIN BLOQUE: TOAST
// INICIO BLOQUE: PRODUCTS
// INICIO FN: valorBusqueda
function valorBusqueda(id) {
  const elemento = document.getElementById(id);
  return elemento ? elemento.value : '';
}
// FIN FN: valorBusqueda

// INICIO FN: getFiltered
function getFiltered() {
  let list = [...PRODUCTS];
  const q = valorBusqueda('searchInput').trim().toLowerCase();
  if(q) list = list.filter(p => p.name.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q));

  const categoria = valorBusqueda('filtroCategoriaCliente');
  if(categoria) list = list.filter(p => p.cat === categoria);

  const ofertas = document.getElementById('soloOfertasCliente');
  // El apartado de ofertas muestra únicamente los tres productos definidos.
  if(ofertas && ofertas.checked) list = list.filter(p => Number(p.discount) > 0 || esProductoOfertaCliente(p.name));

  const orden = valorBusqueda('ordenCatalogoCliente');
  if(orden === 'price-asc') list.sort((a,b) => a.price - b.price);
  else if(orden === 'price-desc') list.sort((a,b) => b.price - a.price);
  else if(orden === 'name') list.sort((a,b) => a.name.localeCompare(b.name, 'es'));
  else if(orden === 'descuento') list.sort((a,b) => b.discount - a.discount);
  return list;
}
// FIN FN: getFiltered

// INICIO FN: renderProducts
function renderProducts() {
  const g = document.getElementById('productsGrid');
  if (!g) return;
  if (!catalogoCargado && cargandoCatalogo) {
    g.innerHTML = '<div class="col-12 text-center py-5 text-muted"><span class="spinner-border spinner-border-sm me-2"></span>Cargando catálogo desde la base de datos…</div>';
    return;
  }

  const list = getFiltered();
  const contador = document.getElementById('catalogoContadorCliente');
  if (contador) contador.textContent = `${list.length} producto${list.length === 1 ? '' : 's'}`;
  if(!list.length) { g.innerHTML = '<div class="col-12 text-center py-5 text-muted"><i class="bi bi-search fs-1 d-block mb-2"></i>No se encontraron productos</div>'; return; }
  g.innerHTML = list.map(p => {
    const inCart = cart.some(c => c.id === p.id);
    const inFav = favorites.includes(p.id);
    const agotado = p.stock <= 0;
    const idJs = idParaJs(p.id);
    return `<div class="col-6 col-md-4 col-lg-4 col-xl-3">
      <div class="product-card" onclick="openProduct(${idJs})" style="cursor:pointer;">
        <div class="img-wrap">
          <img src="${escaparHtml(p.img)}" alt="${escaparHtml(p.name)}" loading="lazy"/>
          ${p.discount ? `<span class="badge-discount">-${p.discount}%</span>` : ''}
          ${agotado ? '<span class="stock-badge-card agotado">Agotado</span>' : `<span class="stock-badge-card">${escaparHtml(textoStock(p.stock))}</span>`}
          <button class="fav-btn ${inFav?'active':''}" onclick="event.stopPropagation();toggleFav(${idJs})" id="fav-${escaparHtml(p.id)}"><i class="bi bi-heart${inFav?'-fill':''}"></i></button>
        </div>
        <div class="card-body">
          <div class="cat">${escaparHtml(p.cat)}</div>
          <div class="name">${escaparHtml(p.name)}</div>
          <div class="price-wrap">
            <span class="price">${escaparHtml(precioVisible(p.price))}</span>
            ${p.oldPrice && p.price > 0 ? `<span class="old-price">$${p.oldPrice.toLocaleString('es-CO')}</span>` : ''}
          </div>
          ${etiquetaOferta(p)}
          <button class="btn-add ${inCart?'added':''}" onclick="event.stopPropagation();addToCart(${idJs})" id="btn-${escaparHtml(p.id)}" ${agotado ? 'disabled' : ''}>
            ${agotado ? 'Sin existencias' : inCart ? '<i class="bi bi-check me-1"></i>En carrito' : '<i class="bi bi-cart-plus me-1"></i>Agregar'}
          </button>
        </div>
      </div>
    </div>`;
  }).join('');
}
// FIN FN: renderProducts

// INICIO FN: filterCat
function filterCat(cat) {
  const select = document.getElementById('filtroCategoriaCliente');
  if (select) select.value = cat || '';
  renderCategoriasCliente();
  renderProducts();
}
// FIN FN: filterCat

// Las categorías se generan con los productos reales del catálogo (MySQL o respaldo).
// INICIO FN: renderCategoriasCliente
function renderCategoriasCliente() {
  const grid = document.getElementById('categoriasClienteGrid');
  if (!grid) return;

  const activa = document.getElementById('filtroCategoriaCliente')?.value || '';
  const categorias = [...new Set(PRODUCTS.map(p => p.cat).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es'));

  const imagenCategoria = (categoria) => {
    const producto = PRODUCTS.find(p => p.cat === categoria && p.img);
    return producto ? producto.img : '/img/logo.png';
  };

  const botonTodos = `
    <div class="col">
      <button type="button" class="cat-item-cliente${activa ? '' : ' activo'}" onclick="filterCat('')" aria-pressed="${activa ? 'false' : 'true'}">
        <span class="cat-circle-cliente"><i class="bi bi-grid-3x3-gap-fill" aria-hidden="true"></i></span>
        <span class="cat-nombre-cliente">Todos</span>
      </button>
    </div>`;

  const botones = categorias.map((categoria) => `
    <div class="col">
      <button type="button" class="cat-item-cliente${activa === categoria ? ' activo' : ''}" onclick="filterCat(${idParaJs(categoria)})" aria-pressed="${activa === categoria ? 'true' : 'false'}">
        <span class="cat-circle-cliente"><img src="${escaparHtml(imagenCategoria(categoria))}" alt="${escaparHtml(categoria)}" loading="lazy"/></span>
        <span class="cat-nombre-cliente">${escaparHtml(categoria)}</span>
      </button>
    </div>`);

  grid.innerHTML = botonTodos + botones.join('');
}
// FIN FN: renderCategoriasCliente

// INICIO FN: renderFiltros
function renderFiltros() {
  const select = document.getElementById('filtroCategoriaCliente');
  if (!select) return;
  const seleccionada = select.value;

  const categorias = [...new Set(PRODUCTS.map(p => p.cat).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es'));

  select.innerHTML = `<option value="">Todas las categorías</option>` +
    categorias.map(cat => `<option value="${escaparHtml(cat)}">${escaparHtml(cat)}</option>`).join('');
  select.value = categorias.includes(seleccionada) ? seleccionada : '';
  renderCategoriasCliente();
}
// FIN FN: renderFiltros

// INICIO FN: filterProducts
function filterProducts() { renderProducts(); }
// FIN FN: filterProducts

// INICIO FN: toggleOfertas
function toggleOfertas() { renderProducts(); }
// FIN FN: toggleOfertas

// INICIO FN: limpiarFiltrosCliente
function limpiarFiltrosCliente() {
  const busqueda = document.getElementById('searchInput');
  if (busqueda) busqueda.value = '';
  const categoria = document.getElementById('filtroCategoriaCliente');
  if (categoria) categoria.value = '';
  const ofertas = document.getElementById('soloOfertasCliente');
  if (ofertas) ofertas.checked = false;
  const orden = document.getElementById('ordenCatalogoCliente');
  if (orden) orden.value = 'default';
  renderCategoriasCliente();
  renderProducts();
}
// FIN FN: limpiarFiltrosCliente

// INICIO FN: sortProducts
function sortProducts(val) {
  const orden = document.getElementById('ordenCatalogoCliente');
  if (orden && val) orden.value = val;
  renderProducts();
}
// FIN FN: sortProducts

// FIN BLOQUE: PRODUCTS
// INICIO BLOQUE: INVENTARIO
// INICIO FN: renderInventario
function renderInventario() {
  const el = document.getElementById('inventarioList');
  if (!el) return;
  const contador = document.getElementById('inventarioContador');
  if (!catalogoCargado && cargandoCatalogo) {
    el.innerHTML = '<div class="col-12 text-center py-5 text-muted"><span class="spinner-border spinner-border-sm me-2"></span>Cargando inventario…</div>';
    return;
  }

  const list = [...PRODUCTS].sort((a,b) => a.name.localeCompare(b.name, 'es'));
  if (contador) contador.textContent = `${list.filter(p => p.stock > 0).length} con existencias`;
  if (!list.length) {
    el.innerHTML = '<div class="col-12 text-center py-5 text-muted"><i class="bi bi-box-seam fs-1 d-block mb-2"></i>No hay productos disponibles</div>';
    return;
  }

  el.innerHTML = list.map(p => {
    const enCarrito = cart.some(c => c.id === p.id);
    const agotado = p.stock <= 0;
    const idJs = idParaJs(p.id);
    return `<div class="col-6 col-md-4 col-lg-4 col-xl-3">
      <div class="product-card inventario-card">
        <div class="img-wrap">
          <img src="${escaparHtml(p.img)}" alt="${escaparHtml(p.name)}" loading="lazy"/>
          ${p.discount ? `<span class="badge-discount">-${p.discount}%</span>` : ''}
        </div>
        <div class="card-body">
          <div class="cat">${escaparHtml(p.cat)}</div>
          <div class="name">${escaparHtml(p.name)}</div>
          <div class="price-wrap">
            <span class="price">${escaparHtml(precioVisible(p.price))}</span>
            ${p.oldPrice && p.price > 0 ? `<span class="old-price">$${p.oldPrice.toLocaleString('es-CO')}</span>` : ''}
          </div>
          ${etiquetaOferta(p)}
          <div class="inventario-stock ${agotado ? 'agotado' : ''}">
            <i class="bi ${agotado ? 'bi-x-circle' : 'bi-box-seam'}"></i>
            ${agotado ? 'Sin existencias' : p.stock >= 999 ? 'Disponible' : `${p.stock} disponible${p.stock === 1 ? '' : 's'}`}
          </div>
          <button class="btn-add ${enCarrito?'added':''}" onclick="addToCart(${idJs})" ${agotado ? 'disabled' : ''}>
            ${agotado ? 'Agotado' : enCarrito ? '<i class="bi bi-check me-1"></i>En carrito' : '<i class="bi bi-cart-plus me-1"></i>Agregar'}
          </button>
        </div>
      </div>
    </div>`;
  }).join('');
}
// FIN FN: renderInventario
// FIN BLOQUE: INVENTARIO
// INICIO BLOQUE: CART
// INICIO FN: addToCart
function addToCart(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  const exists = cart.find(x => x.id === id);
  if (p.stock <= 0 || (exists && exists.qty >= p.stock)) {
    showToast('No hay más unidades disponibles', 'warning');
    return;
  }
  if(exists) { exists.qty++; }
  else { cart.push({...p, qty:1}); }
  updateCartUI();
  showToast(`${escaparHtml(p.name)} agregado al carrito 🛒`);
  renderProducts();
  renderInventario();
}
// FIN FN: addToCart

// INICIO FN: updateCartUI
function updateCartUI() {
  const total = cart.reduce((s, i) => s + i.qty, 0);
  const badge = document.getElementById('cartBadge');
  if (badge) badge.textContent = total;

  // No reemplazar el texto del botón: eso borraría el <span id="cartCount"> y
  // rompería las siguientes actualizaciones del carrito.
  const count = document.getElementById('cartCount');
  if (count) {
    count.textContent = total;
  } else {
    const tabBtn = document.getElementById('tab-carrito-btn');
    if (tabBtn) tabBtn.innerHTML = `Mi Carrito (<span id="cartCount">${total}</span>)`;
  }
}
// FIN FN: updateCartUI

// INICIO FN: removeFromCart
function removeFromCart(id) {
  cart = cart.filter(x => x.id !== id);
  updateCartUI();
  renderCart();
  renderCheckout();
  renderProducts();
  renderInventario();
  showToast('Producto eliminado del carrito', 'warning');
}
// FIN FN: removeFromCart

// INICIO FN: changeQty
function changeQty(id, delta) {
  const item = cart.find(x => x.id === id);
  if(!item) return;
  const producto = PRODUCTS.find(x => x.id === id);
  if (delta > 0 && producto && item.qty >= producto.stock) {
    showToast('No hay más unidades disponibles', 'warning');
    return;
  }
  item.qty += delta;
  if(item.qty <= 0) { removeFromCart(id); return; }
  updateCartUI();
  renderCart();
  renderCheckout();
}
// FIN FN: changeQty

// INICIO FN: renderCart
function renderCart() {
  const el = document.getElementById('cartItems');
  const lbl = document.getElementById('cartBadgeLabel');
  const total = cart.reduce((s,i) => s + i.qty, 0);
  lbl.textContent = total + ' items';
  if(!cart.length) {
    el.innerHTML = '<div class="empty-cart"><i class="bi bi-cart-x"></i>Tu carrito está vacío<br><small>Agrega productos desde el catálogo</small><br><button class="btn mt-3" style="background:var(--color-exito);color:var(--color-blanco);border-radius:8px;font-weight:700;" onclick="showTab(\'catalogo\')">Ver Catálogo</button></div>';
    document.getElementById('summarySubtotal').textContent = '$0';
    document.getElementById('summaryTotal').textContent = '$3.000';
    return;
  }
  const subtotal = cart.reduce((s,i) => s + i.price * i.qty, 0);
  el.innerHTML = cart.map(item => {
    const idJs = idParaJs(item.id);
    const linea = Number(item.price || 0) > 0
      ? '$' + (item.price * item.qty).toLocaleString('es-CO')
      : 'Precio en tienda';
    return `
    <div class="cart-item">
      <img src="${escaparHtml(item.img)}" alt="${escaparHtml(item.name)}"/>
      <div class="info">
        <div class="n">${escaparHtml(item.name)}</div>
        <div class="p">${escaparHtml(linea)}</div>
      </div>
      <div class="qty-ctrl">
        <button onclick="changeQty(${idJs},-1)">-</button>
        <span>${item.qty}</span>
        <button onclick="changeQty(${idJs},1)">+</button>
      </div>
      <button class="btn btn-sm border-0" style="color:var(--color-negro);" onclick="removeFromCart(${idJs})"><i class="bi bi-trash"></i></button>
    </div>`;
  }).join('');
  document.getElementById('summarySubtotal').textContent = '$' + subtotal.toLocaleString('es-CO');
  document.getElementById('summaryTotal').textContent = '$' + (subtotal + 3000).toLocaleString('es-CO');
}
// FIN FN: renderCart

// INICIO FN: goCheckout
function goCheckout() {
  if(!cart.length) { showToast('El carrito está vacío','warning'); return; }
  showTab('checkout');
}
// FIN FN: goCheckout

// INICIO FN: renderCheckout
function renderCheckout() {
  const subtotal = cart.reduce((s,i) => s + i.price * i.qty, 0);
  const el = document.getElementById('checkoutItems');
  el.innerHTML = cart.map(i => `<div class="summary-row"><span>${escaparHtml(i.name)} x${i.qty}</span><span>$${(i.price*i.qty).toLocaleString('es-CO')}</span></div>`).join('');
  document.getElementById('coSubtotal').textContent = '$' + subtotal.toLocaleString('es-CO');
  document.getElementById('coTotal').textContent = '$' + (subtotal + 3000).toLocaleString('es-CO');
}
// FIN FN: renderCheckout

// INICIO FN: selectPayment
function selectPayment(method) {
  ['efectivo','transferencia','tarjeta'].forEach(m => {
    document.getElementById('m-'+m).classList.remove('selected');
    document.getElementById('m-'+m).querySelector('input').checked = false;
  });
  document.getElementById('m-'+method).classList.add('selected');
  document.getElementById('m-'+method).querySelector('input').checked = true;
}
// FIN FN: selectPayment

// INICIO FN: submitOrder
async function submitOrder() {
  const nombre = valorBusqueda('co-nombre').trim();
  const tel = valorBusqueda('co-tel').trim();
  const ciudad = valorBusqueda('co-ciudad').trim();
  const dir = valorBusqueda('co-dir').trim();
  const barrio = valorBusqueda('co-barrio').trim();
  const cp = valorBusqueda('co-cp').trim();
  if(!nombre || !tel || !ciudad || !dir) { showToast('Completa nombre, teléfono, ciudad y dirección','danger'); return; }
  if(!cart.length) { showToast('El carrito está vacío','warning'); return; }

  const boton = document.querySelector('#tab-checkout .btn-checkout');
  if(boton) boton.disabled = true;

  try {
    const metodo = document.querySelector('input[name="pago"]:checked')
      ?.closest('.method-card')?.id.replace('m-','') || 'efectivo';
    const respuesta = await fetch('/api/cliente/pedidos', {
      method: 'POST',
      headers: headersConToken(),
      body: JSON.stringify({
        nombre,
        telefono: tel,
        ciudad,
        direccion: dir,
        barrio,
        codigo_postal: cp,
        metodo_pago: metodo,
        items: cart.map(i => ({id_producto:i.id, cantidad:i.qty}))
      })
    });
    const data = await respuesta.json().catch(() => ({}));
    if(!respuesta.ok || !data.success) {
      showToast(data.error || 'No se pudo registrar el pedido','danger');
      return;
    }

    cart = [];
    updateCartUI();
    renderProducts();
    renderCart();
    renderCheckout();
    renderInventario();
    await cargarPedidos();
    const numero = data.pedido?.numero_pedido || data.numero_pedido;
    showToast(`¡Pedido${numero ? ' #' + numero : ''} confirmado! 🎉`);
    setTimeout(() => showTab('pedidos'), 500);
  } catch(error) {
    console.error('Error confirmando pedido:', error);
    showToast('Error de conexión con el servidor','danger');
  } finally {
    if(boton) boton.disabled = false;
  }
}
// FIN FN: submitOrder

// FIN BLOQUE: CART
// INICIO BLOQUE: ORDERS
// INICIO FN: renderOrders
function renderOrders() {
  const el = document.getElementById('ordersList');
  if(!orders.length) { el.innerHTML = '<div class="text-center py-5 text-muted"><i class="bi bi-receipt fs-1 d-block mb-2"></i>No tienes pedidos aún</div>'; return; }
  const steps = ['Recibido','En Preparación','En Camino','Entregado'];
  const icons = ['bi-check','bi-box','bi-truck','bi-house-check'];
  el.innerHTML = orders.map(o => `
    <div class="order-card mb-3">
      <div class="d-flex justify-content-between align-items-start">
        <div>
          <div class="fw-bold">Pedido ${o.id}</div>
          <div class="text-muted" style="font-size:.8rem;">Fecha: ${o.date} · Total: <strong class="text-success">$${o.total.toLocaleString('es-CO')}</strong></div>
          <div style="font-size:.75rem;color:var(--color-texto-suave);margin-top:3px;">${o.items.join(', ')}</div>
        </div>
        <div class="d-flex flex-column align-items-end gap-1">
          <span class="badge" style="background:var(--color-exito);color:var(--color-blanco);font-size:.72rem;padding:4px 10px;border-radius:20px;">${o.status}</span>
          <button class="btn btn-sm" style="font-size:.72rem;color:var(--color-exito);font-weight:700;" onclick="viewOrder(${orders.indexOf(o)})">Ver detalle</button>
        </div>
      </div>
      <div class="order-steps mt-3">
        ${steps.map((s,i) => `
          <div class="step-item ${i > o.step ? 'inactive' : ''}">
            <div class="step-circle ${i > o.step ? 'inactive' : ''}"><i class="bi ${icons[i]}"></i></div>
            <div class="step-label">${s}</div>
          </div>`).join('')}
      </div>
    </div>`).join('');
}
// FIN FN: renderOrders

// INICIO FN: viewOrder
function viewOrder(idx) {
  const o = orders[idx];
  document.getElementById('orderModalBody').innerHTML = `
    <div class="mb-3"><strong>Pedido:</strong> ${o.id}</div>
    <div class="mb-2"><strong>Fecha:</strong> ${o.date}</div>
    <div class="mb-2"><strong>Estado:</strong> <span style="color:var(--color-exito);font-weight:700;">${o.status}</span></div>
    <div class="mb-2"><strong>Productos:</strong><ul class="mt-1">${o.items.map(i => `<li>${i}</li>`).join('')}</ul></div>
    <div class="mb-2"><strong>Total:</strong> <span style="color:var(--color-exito);font-weight:800;font-size:1.1rem;">$${o.total.toLocaleString('es-CO')}</span></div>`;
  new bootstrap.Modal(document.getElementById('orderModal')).show();
}
// FIN FN: viewOrder

// FIN BLOQUE: ORDERS
// INICIO BLOQUE: FAVORITES
// INICIO FN: toggleFav
function toggleFav(id) {
  if(favorites.includes(id)) {
    favorites = favorites.filter(f => f !== id);
    showToast('Eliminado de favoritos','warning');
  } else {
    favorites.push(id);
    showToast('Agregado a favoritos ❤️');
  }
  renderProducts();
  if(document.getElementById('tab-favoritos').style.display !== 'none') renderFavorites();
}
// FIN FN: toggleFav

// INICIO FN: renderFavorites
function renderFavorites() {
  const el = document.getElementById('favGrid');
  const favProds = PRODUCTS.filter(p => favorites.includes(p.id));
  if(!favProds.length) { el.innerHTML = '<div class="col-12 text-center py-5 text-muted"><i class="bi bi-heart fs-1 d-block mb-2"></i>No tienes favoritos aún<br><small>Haz clic en el corazón de un producto</small></div>'; return; }
  el.innerHTML = favProds.map(p => {
    const idJs = idParaJs(p.id);
    return `<div class="col-6 col-md-4 col-lg-3">
    <div class="product-card" onclick="openProduct(${idJs})" style="cursor:pointer;">
      <div class="img-wrap">
        <img src="${escaparHtml(p.img)}" alt="${escaparHtml(p.name)}" loading="lazy"/>
        ${p.discount ? `<span class="badge-discount">-${p.discount}%</span>` : ''}
        <button class="fav-btn active" onclick="event.stopPropagation();toggleFav(${idJs})"><i class="bi bi-heart-fill"></i></button>
      </div>
      <div class="card-body">
        <div class="cat">${escaparHtml(p.cat)}</div>
        <div class="name">${escaparHtml(p.name)}</div>
        <div class="price-wrap"><span class="price">${escaparHtml(precioVisible(p.price))}</span></div>
        ${etiquetaOferta(p)}
        <button class="btn-add" onclick="event.stopPropagation();addToCart(${idJs})"><i class="bi bi-cart-plus me-1"></i>Agregar</button>
      </div>
    </div>
  </div>`;
  }).join('');
}
// FIN FN: renderFavorites

// FIN BLOQUE: FAVORITES
// INICIO BLOQUE: PRODUCT MODAL
// INICIO FN: openProduct
function openProduct(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  currentProduct = p;
  document.getElementById('modal-img').src = p.img; // URL saneada al normalizar
  document.getElementById('modal-cat').textContent = p.cat;
  document.getElementById('modal-name').textContent = p.name;
  document.getElementById('modal-price').textContent = precioVisible(p.price);
  document.getElementById('modal-old').textContent = p.oldPrice && p.price > 0 ? '$' + p.oldPrice.toLocaleString('es-CO') : '';
  document.getElementById('modal-desc').textContent = p.desc;
  const stock = document.getElementById('modal-stock');
  if (stock) {
    stock.textContent = textoStock(p.stock);
    stock.classList.toggle('agotado', p.stock <= 0);
  }
  const addBtn = document.getElementById('modal-add-btn');
  if (addBtn) addBtn.disabled = p.stock <= 0;
  const inFav = favorites.includes(id);
  document.getElementById('modal-fav-btn').innerHTML = `<i class="bi bi-heart${inFav?'-fill':''}" style="color:${inFav?'var(--color-acento)':'inherit'}"></i>`;
  new bootstrap.Modal(document.getElementById('productModal')).show();
}
// FIN FN: openProduct

// INICIO FN: addFromModal
function addFromModal() {
  if(currentProduct) { addToCart(currentProduct.id); bootstrap.Modal.getInstance(document.getElementById('productModal')).hide(); }
}
// FIN FN: addFromModal

// INICIO FN: toggleFavFromModal
function toggleFavFromModal() {
  if(currentProduct) { toggleFav(currentProduct.id); openProduct(currentProduct.id); }
}
// FIN FN: toggleFavFromModal

// FIN BLOQUE: PRODUCT MODAL
// INICIO BLOQUE: LOGOUT
// INICIO FN: handleLogout
function handleLogout() { new bootstrap.Modal(document.getElementById('logoutModal')).show(); }
// FIN FN: handleLogout
// INICIO FN: confirmLogout
function confirmLogout() {
  localStorage.removeItem('usuario');
  localStorage.removeItem('token');
  window.location.href = '/';
}
// FIN FN: confirmLogout

// FIN BLOQUE: LOGOUT
// INICIO BLOQUE: SESIÓN: MOSTRAR DATOS DEL USUARIO
// INICIO FN: aplicarSesionUsuario
function aplicarSesionUsuario() {
  const usuario = window.usuarioActual;
  if (!usuario) return;
  const inicial = (usuario.nombre_completo || '?').trim().charAt(0).toUpperCase();
  const primerNombre = (usuario.nombre_completo || '').trim().split(' ')[0];

  const topbarAvatar = document.getElementById('topbarAvatar');
  if (topbarAvatar) topbarAvatar.textContent = inicial;
  const topbarUserName = document.getElementById('topbarUserName');
  if (topbarUserName) topbarUserName.textContent = primerNombre;

  const coNombre = document.getElementById('co-nombre');
  if (coNombre) coNombre.value = usuario.nombre_completo || '';
  const coTel = document.getElementById('co-tel');
  if (coTel && usuario.telefono) coTel.value = usuario.telefono;
}
// FIN FN: aplicarSesionUsuario

// FIN BLOQUE: SESIÓN: MOSTRAR DATOS DEL USUARIO
// INICIO BLOQUE: INIT
aplicarSesionUsuario();
renderProducts();
cargarPedidos();

let ofertaInicialProcesada = false;
cargarProductos().then(() => {
  const params = new URLSearchParams(window.location.search);
  const filtroInicial = params.get('filtro');
  const productoOferta = params.get('producto');
  const categoriaOferta = params.get('categoria');

  // Una oferta del inicio abre el producto real dentro del mismo panel.
  if (!ofertaInicialProcesada && productoOferta) {
    ofertaInicialProcesada = true;
    const buscado = normalizarNombre(productoOferta);
    const encontrado = PRODUCTS.find(p => normalizarNombre(p.name) === buscado)
      || PRODUCTS.find(p => normalizarNombre(p.name).includes(buscado));

    if (encontrado) {
      showTab('catalogo');
      filterCat(encontrado.cat);
      openProduct(encontrado.id);
    } else {
      showToast('El producto de esta oferta ya no está disponible', 'warning');
    }
  } else if (!ofertaInicialProcesada && categoriaOferta) {
    // Banners genéricos (por ejemplo «Pollo») abren su categoría real.
    ofertaInicialProcesada = true;
    showTab('catalogo');
    filterCat(categoriaOferta);
  } else if (filtroInicial === 'Ofertas') {
    const ofertas = document.getElementById('soloOfertasCliente');
    if (ofertas) ofertas.checked = true;
  } else if (filtroInicial) {
    filterCat(filtroInicial);
  }
  renderProducts();
});

// Si el admin activa/desactiva un producto, esta pantalla vuelve a leer MySQL.
// INICIO FN: recargarCatalogo
const recargarCatalogo = () => cargarProductos();
// FIN FN: recargarCatalogo
window.addEventListener('storage', recargarCatalogo);
window.addEventListener('focus', recargarCatalogo);
window.addEventListener('productos:actualizados', recargarCatalogo);
document.addEventListener('visibilitychange', recargarCatalogo);

// FIN BLOQUE: INIT