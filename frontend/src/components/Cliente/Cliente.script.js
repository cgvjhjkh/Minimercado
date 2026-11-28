// ============ DATA ============
// El catálogo se consulta en MySQL (/api/productos). No hay productos estáticos.
let PRODUCTS = [];
let catalogoCargado = false;
let cargandoCatalogo = false;

function escaparHtml(valor) {
  return String(valor == null ? '' : valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function numeroSeguro(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}

function urlImagen(valor) {
  if (!valor) return '/img/frutas.jpg';
  const texto = String(valor).trim();
  if (!texto) return '/img/frutas.jpg';
  if (/^https?:\/\//i.test(texto) || texto.startsWith('/')) return texto;
  return `/img/${texto}`;
}

function normalizarProducto(producto) {
  const precio = numeroSeguro(producto.precio_venta ?? producto.precio);
  const descuento = Math.min(100, Math.max(0, numeroSeguro(producto.descuento ?? producto.discount)));
  const activo = producto.estado
    ? producto.estado === 'activo'
    : producto.activo === 1 || producto.activo === true;

  return {
    id: producto.id_producto ?? producto.id,
    name: String(producto.nombre ?? producto.name ?? ''),
    cat: String(producto.nombre_categoria ?? producto.categoria ?? producto.cat ?? 'Sin categoría'),
    price: precio,
    oldPrice: descuento > 0 ? Math.round(precio / (1 - descuento / 100)) : null,
    discount: descuento,
    img: urlImagen(producto.foto_portada ?? producto.imagen ?? producto.img),
    desc: String(producto.descripcion ?? producto.desc ?? ''),
    activo,
  };
}

async function cargarProductos() {
  if (cargandoCatalogo) return;
  cargandoCatalogo = true;

  try {
    const respuesta = await fetch('/api/productos', { cache: 'no-store' });
    if (!respuesta.ok) throw new Error(`Error ${respuesta.status}`);

    const datos = await respuesta.json();
    PRODUCTS = (datos.productos || datos.data || [])
      .map(normalizarProducto)
      .filter((producto) => producto.activo);
    catalogoCargado = true;

    // Un producto desactivado deja de estar disponible también en el carrito.
    cart = cart.filter((item) => PRODUCTS.some((producto) => producto.id === item.id));
    renderFiltros();
    renderProducts();
    updateCartUI();
    renderCart();
    renderFavorites();
  } catch (error) {
    console.warn('No se pudo cargar el catálogo desde la base de datos:', error);
    PRODUCTS = [];
    renderProducts();
  } finally {
    cargandoCatalogo = false;
  }
}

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

function headersConToken() {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? {Authorization:`Bearer ${token}`} : {})
  };
}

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
let currentFilter = "Todas";
let currentSort = "default";
let currentProduct = null;

// ============ TABS ============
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
}

// ============ TOAST ============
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

// ============ PRODUCTS ============
function getFiltered() {
  let list = [...PRODUCTS];
  const q = document.getElementById('searchInput').value.toLowerCase();
  if(q) list = list.filter(p => p.name.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q));
  if(currentFilter === 'Ofertas') list = list.filter(p => p.discount > 0);
  else if(currentFilter !== 'Todas') list = list.filter(p => p.cat === currentFilter);
  if(currentSort === 'price-asc') list.sort((a,b) => a.price - b.price);
  else if(currentSort === 'price-desc') list.sort((a,b) => b.price - a.price);
  else if(currentSort === 'name') list.sort((a,b) => a.name.localeCompare(b.name));
  return list;
}

function renderProducts() {
  const g = document.getElementById('productsGrid');
  if (!g) return;
  if (!catalogoCargado && cargandoCatalogo) {
    g.innerHTML = '<div class="col-12 text-center py-5 text-muted"><span class="spinner-border spinner-border-sm me-2"></span>Cargando catálogo desde la base de datos…</div>';
    return;
  }

  const list = getFiltered();
  if(!list.length) { g.innerHTML = '<div class="col-12 text-center py-5 text-muted"><i class="bi bi-search fs-1 d-block mb-2"></i>No se encontraron productos</div>'; return; }
  g.innerHTML = list.map(p => {
    const inCart = cart.some(c => c.id === p.id);
    const inFav = favorites.includes(p.id);
    return `<div class="col-6 col-md-4 col-lg-3 col-xl-2">
      <div class="product-card" onclick="openProduct(${p.id})" style="cursor:pointer;">
        <div class="img-wrap">
          <img src="${escaparHtml(p.img)}" alt="${escaparHtml(p.name)}" loading="lazy"/>
          ${p.discount ? `<span class="badge-discount">-${p.discount}%</span>` : ''}
          <button class="fav-btn ${inFav?'active':''}" onclick="event.stopPropagation();toggleFav(${p.id})" id="fav-${p.id}"><i class="bi bi-heart${inFav?'-fill':''}"></i></button>
        </div>
        <div class="card-body">
          <div class="cat">${escaparHtml(p.cat)}</div>
          <div class="name">${escaparHtml(p.name)}</div>
          <div class="price-wrap">
            <span class="price">$${p.price.toLocaleString('es-CO')}</span>
            ${p.oldPrice ? `<span class="old-price">$${p.oldPrice.toLocaleString('es-CO')}</span>` : ''}
          </div>
          <button class="btn-add ${inCart?'added':''}" onclick="event.stopPropagation();addToCart(${p.id})" id="btn-${p.id}">
            ${inCart ? '<i class="bi bi-check me-1"></i>En carrito' : '<i class="bi bi-cart-plus me-1"></i>Agregar'}
          </button>
        </div>
      </div>
    </div>`;
  }).join('');
}

function filterCat(cat, el) {
  currentFilter = cat;
  document.querySelectorAll('#filterPills .btn').forEach(b => b.classList.remove('active'));
  if (el) el.classList.add('active');
  renderProducts();
}

// Los filtros de categoría se generan con las categorías que hay en MySQL.
function renderFiltros() {
  const pills = document.getElementById('filterPills');
  if (!pills) return;

  const categorias = [...new Set(PRODUCTS.map(p => p.cat).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es'));

  pills.innerHTML = `
    <button class="btn ${currentFilter === 'Todas' ? 'active' : ''}" data-cat="Todas">Todas</button>
    <button class="btn ${currentFilter === 'Ofertas' ? 'active' : ''}" data-cat="Ofertas">Ofertas</button>
    ${categorias.map(cat => `<button class="btn ${currentFilter === cat ? 'active' : ''}" data-cat="${escaparHtml(cat)}">${escaparHtml(cat)}</button>`).join('')}`;

  pills.querySelectorAll('button').forEach(boton => {
    boton.addEventListener('click', () => filterCat(boton.dataset.cat, boton));
  });
}

function filterProducts() { renderProducts(); }
function sortProducts(val) { currentSort = val; renderProducts(); }

// ============ CART ============
function addToCart(id) {
  const p = PRODUCTS.find(x => x.id === id);
  const exists = cart.find(x => x.id === id);
  if(exists) { exists.qty++; }
  else { cart.push({...p, qty:1}); }
  updateCartUI();
  showToast(`${escaparHtml(p.name)} agregado al carrito 🛒`);
  renderProducts();
}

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

function removeFromCart(id) {
  cart = cart.filter(x => x.id !== id);
  updateCartUI();
  renderCart();
  renderCheckout();
  renderProducts();
  showToast('Producto eliminado del carrito', 'warning');
}

function changeQty(id, delta) {
  const item = cart.find(x => x.id === id);
  if(!item) return;
  item.qty += delta;
  if(item.qty <= 0) { removeFromCart(id); return; }
  updateCartUI();
  renderCart();
  renderCheckout();
}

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
  el.innerHTML = cart.map(item => `
    <div class="cart-item">
      <img src="${escaparHtml(item.img)}" alt="${escaparHtml(item.name)}"/>
      <div class="info">
        <div class="n">${escaparHtml(item.name)}</div>
        <div class="p">$${(item.price * item.qty).toLocaleString('es-CO')}</div>
      </div>
      <div class="qty-ctrl">
        <button onclick="changeQty(${item.id},-1)">-</button>
        <span>${item.qty}</span>
        <button onclick="changeQty(${item.id},1)">+</button>
      </div>
      <button class="btn btn-sm border-0" style="color:var(--color-negro);" onclick="removeFromCart(${item.id})"><i class="bi bi-trash"></i></button>
    </div>`).join('');
  document.getElementById('summarySubtotal').textContent = '$' + subtotal.toLocaleString('es-CO');
  document.getElementById('summaryTotal').textContent = '$' + (subtotal + 3000).toLocaleString('es-CO');
}

function goCheckout() {
  if(!cart.length) { showToast('El carrito está vacío','warning'); return; }
  showTab('checkout');
}

function renderCheckout() {
  const subtotal = cart.reduce((s,i) => s + i.price * i.qty, 0);
  const el = document.getElementById('checkoutItems');
  el.innerHTML = cart.map(i => `<div class="summary-row"><span>${escaparHtml(i.name)} x${i.qty}</span><span>$${(i.price*i.qty).toLocaleString('es-CO')}</span></div>`).join('');
  document.getElementById('coSubtotal').textContent = '$' + subtotal.toLocaleString('es-CO');
  document.getElementById('coTotal').textContent = '$' + (subtotal + 3000).toLocaleString('es-CO');
}

function selectPayment(method) {
  ['efectivo','transferencia','tarjeta'].forEach(m => {
    document.getElementById('m-'+m).classList.remove('selected');
    document.getElementById('m-'+m).querySelector('input').checked = false;
  });
  document.getElementById('m-'+method).classList.add('selected');
  document.getElementById('m-'+method).querySelector('input').checked = true;
}

async function submitOrder() {
  const nombre = document.getElementById('co-nombre').value.trim();
  const tel = document.getElementById('co-tel').value.trim();
  const dir = document.getElementById('co-dir').value.trim();
  if(!nombre || !tel || !dir) { showToast('Completa todos los campos obligatorios','danger'); return; }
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
        direccion: dir,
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
    await cargarPedidos();
    showToast(`¡Pedido #${data.pedido?.numero_pedido} confirmado! 🎉`);
    setTimeout(() => showTab('pedidos'), 500);
  } catch(error) {
    console.error('Error confirmando pedido:', error);
    showToast('Error de conexión con el servidor','danger');
  } finally {
    if(boton) boton.disabled = false;
  }
}

// ============ ORDERS ============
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

// ============ FAVORITES ============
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

function renderFavorites() {
  const el = document.getElementById('favGrid');
  const favProds = PRODUCTS.filter(p => favorites.includes(p.id));
  if(!favProds.length) { el.innerHTML = '<div class="col-12 text-center py-5 text-muted"><i class="bi bi-heart fs-1 d-block mb-2"></i>No tienes favoritos aún<br><small>Haz clic en el corazón de un producto</small></div>'; return; }
  el.innerHTML = favProds.map(p => `<div class="col-6 col-md-4 col-lg-3">
    <div class="product-card" onclick="openProduct(${p.id})" style="cursor:pointer;">
      <div class="img-wrap">
        <img src="${escaparHtml(p.img)}" alt="${escaparHtml(p.name)}" loading="lazy"/>
        ${p.discount ? `<span class="badge-discount">-${p.discount}%</span>` : ''}
        <button class="fav-btn active" onclick="event.stopPropagation();toggleFav(${p.id})"><i class="bi bi-heart-fill"></i></button>
      </div>
      <div class="card-body">
        <div class="cat">${escaparHtml(p.cat)}</div>
        <div class="name">${escaparHtml(p.name)}</div>
        <div class="price-wrap"><span class="price">$${p.price.toLocaleString('es-CO')}</span></div>
        <button class="btn-add" onclick="event.stopPropagation();addToCart(${p.id})"><i class="bi bi-cart-plus me-1"></i>Agregar</button>
      </div>
    </div>
  </div>`).join('');
}

// ============ PRODUCT MODAL ============
function openProduct(id) {
  const p = PRODUCTS.find(x => x.id === id);
  currentProduct = p;
  document.getElementById('modal-img').src = p.img; // URL saneada al normalizar
  document.getElementById('modal-cat').textContent = p.cat;
  document.getElementById('modal-name').textContent = p.name;
  document.getElementById('modal-price').textContent = '$' + p.price.toLocaleString('es-CO');
  document.getElementById('modal-old').textContent = p.oldPrice ? '$' + p.oldPrice.toLocaleString('es-CO') : '';
  document.getElementById('modal-desc').textContent = p.desc;
  const inFav = favorites.includes(id);
  document.getElementById('modal-fav-btn').innerHTML = `<i class="bi bi-heart${inFav?'-fill':''}" style="color:${inFav?'var(--color-acento)':'inherit'}"></i>`;
  new bootstrap.Modal(document.getElementById('productModal')).show();
}

function addFromModal() {
  if(currentProduct) { addToCart(currentProduct.id); bootstrap.Modal.getInstance(document.getElementById('productModal')).hide(); }
}

function toggleFavFromModal() {
  if(currentProduct) { toggleFav(currentProduct.id); openProduct(currentProduct.id); }
}

// ============ PROFILE ============
function saveProfile() {
  const nombre = document.getElementById('prf-nombre').value.trim();
  if(!nombre) { showToast('El nombre es obligatorio','danger'); return; }
  showToast('Perfil actualizado correctamente ✅');
}

async function changePassword() {
  const actual = document.getElementById('prf-pass-old').value;
  const nueva = document.getElementById('prf-pass-new').value;
  const conf = document.getElementById('prf-pass-confirm').value;
  if(!actual || !nueva || !conf) { showToast('Completa todos los campos','danger'); return; }
  if(nueva !== conf) { showToast('Las contraseñas no coinciden','danger'); return; }
  if(nueva.length < 8) { showToast('La contraseña debe tener al menos 8 caracteres','danger'); return; }
  if(!/[A-Za-z]/.test(nueva) || !/[0-9]/.test(nueva)) { showToast('La contraseña debe incluir al menos una letra y un número','danger'); return; }

  try {
    const token = localStorage.getItem('token');
    const respuesta = await fetch('/api/auth/cambiar-contrasena', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ contrasena_actual: actual, nueva_contrasena: nueva })
    });
    const data = await respuesta.json().catch(() => ({}));
    if(!respuesta.ok || !data.success) {
      showToast(data.error || 'No se pudo cambiar la contraseña','danger');
      return;
    }
    if(data.usuario) {
      localStorage.setItem('usuario', JSON.stringify(data.usuario));
      window.usuarioActual = data.usuario;
      window.dispatchEvent(new CustomEvent('perfil:actualizado', { detail: data.usuario }));
    }
    ['prf-pass-old','prf-pass-new','prf-pass-confirm'].forEach(id => document.getElementById(id).value = '');
    showToast(data.mensaje || 'Contraseña actualizada correctamente 🔒');
  } catch (error) {
    showToast('Error de conexión con el servidor', 'danger');
  }
}

// ============ LOGOUT ============
function handleLogout() { new bootstrap.Modal(document.getElementById('logoutModal')).show(); }
function confirmLogout() {
  localStorage.removeItem('usuario');
  localStorage.removeItem('token');
  window.location.href = '/';
}

// ============ SESIÓN: MOSTRAR DATOS DEL USUARIO ============
function aplicarSesionUsuario() {
  const usuario = window.usuarioActual;
  if (!usuario) return;
  const inicial = (usuario.nombre_completo || '?').trim().charAt(0).toUpperCase();
  const primerNombre = (usuario.nombre_completo || '').trim().split(' ')[0];

  const topbarAvatar = document.getElementById('topbarAvatar');
  if (topbarAvatar) topbarAvatar.textContent = inicial;
  const topbarUserName = document.getElementById('topbarUserName');
  if (topbarUserName) topbarUserName.textContent = primerNombre;

  const profileAvatar = document.getElementById('profileAvatar');
  if (profileAvatar) profileAvatar.textContent = inicial;
  const profileName = document.getElementById('profileName');
  if (profileName) profileName.textContent = usuario.nombre_completo;

  const prfNombre = document.getElementById('prf-nombre');
  if (prfNombre) prfNombre.value = usuario.nombre_completo || '';
  const prfEmail = document.getElementById('prf-email');
  if (prfEmail) prfEmail.value = usuario.correo || '';
  const prfTel = document.getElementById('prf-tel');
  if (prfTel) prfTel.value = usuario.telefono || '';
  const prfDir = document.getElementById('prf-dir');
  if (prfDir) prfDir.value = usuario.direccion || '';

  const coNombre = document.getElementById('co-nombre');
  if (coNombre) coNombre.value = usuario.nombre_completo || '';
  const coTel = document.getElementById('co-tel');
  if (coTel && usuario.telefono) coTel.value = usuario.telefono;
}

// ============ INIT ============
aplicarSesionUsuario();
renderProducts();
cargarPedidos();

cargarProductos().then(() => {
  // Enlaces como /cliente?filtro=Ofertas abren el catálogo ya filtrado.
  const filtroInicial = new URLSearchParams(window.location.search).get('filtro');
  if (filtroInicial) {
    const botonFiltro = Array.from(document.querySelectorAll('#filterPills .btn'))
      .find((boton) => boton.textContent.trim() === filtroInicial);
    if (botonFiltro) filterCat(filtroInicial, botonFiltro);
  }
});

// Si el admin activa/desactiva un producto, esta pantalla vuelve a leer MySQL.
const recargarCatalogo = () => cargarProductos();
window.addEventListener('storage', recargarCatalogo);
window.addEventListener('focus', recargarCatalogo);
window.addEventListener('productos:actualizados', recargarCatalogo);
document.addEventListener('visibilitychange', recargarCatalogo);
