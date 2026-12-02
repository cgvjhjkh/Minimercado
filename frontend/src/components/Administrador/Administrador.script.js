// INICIO BLOQUE: DATA
let products = [];
let promos = [];
let productosCargados = false;
let productosCargando = false;
let promosCargados = false;
let promosCargando = false;

// Pedidos y métricas reales de MySQL. Sin datos de ejemplo: todo empieza en cero.
let pedidos = [];
let resumen = null;
let resumenCargando = false;
let pedidosCargados = false;
let pedidosCargando = false;

// Usuarios reales cargados desde MySQL (/api/admin/usuarios)
let usuarios = [];
let usuariosCargados = false;
let cargandoUsuarios = false;
const API_USUARIOS = '/api/admin/usuarios';

// Mensajes del formulario público de contacto (/api/contacto).
let mensajes = [];
let mensajesCargados = false;
let mensajesCargando = false;
let mensajeSeleccionado = null;

let editingUser = null, editingProd = null, editingPromo = null, deleteCallback = null;

// Avisa al inicio y a la pantalla del cliente de que el catálogo de MySQL cambió.
// localStorage sincroniza otras pestañas; el evento cubre la misma ventana.
// INICIO FN: notificarProductosActualizados
function notificarProductosActualizados() {
  try {
    localStorage.setItem('productos:actualizados', String(Date.now()));
  } catch (_) { /* almacenamiento no disponible */ }
  window.dispatchEvent(new Event('productos:actualizados'));
  // El contador de stock bajo del dashboard depende de los productos.
  cargarResumen(true);
}
// FIN FN: notificarProductosActualizados

// Avisa al inicio de que cambiaron las ofertas del carrusel.
// INICIO FN: notificarPromocionesActualizadas
function notificarPromocionesActualizadas() {
  try {
    localStorage.setItem('promociones:actualizadas', String(Date.now()));
  } catch (_) { /* almacenamiento no disponible */ }
  window.dispatchEvent(new Event('promociones:actualizadas'));
}
// FIN FN: notificarPromocionesActualizadas

// fetch con el JWT del administrador para los endpoints reales del panel.
// INICIO FN: apiAdmin
async function apiAdmin(url, opciones = {}) {
  const token = localStorage.getItem('token');
  const headers = { ...(opciones.headers || {}) };
  if (!(opciones.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const respuesta = await fetch(url, { ...opciones, headers });
  let data = null;
  try { data = await respuesta.json(); } catch (_) { /* respuesta sin JSON */ }

  if (respuesta.status === 401) {
    throw new Error((data && data.error) || 'La sesión expiró. Inicia sesión nuevamente.');
  }
  if (!respuesta.ok || !data || data.success === false) {
    throw new Error((data && data.error) || ('Error HTTP ' + respuesta.status));
  }
  return data;
}
// FIN FN: apiAdmin

// INICIO FN: dinero
function dinero(valor) {
  return '$' + Number(valor || 0).toLocaleString('es-CO');
}
// FIN FN: dinero

// El estado de MySQL se convierte a las etiquetas que usa el panel.
const ESTADOS_UI = {
  pendiente: 'Recibido', confirmado: 'Recibido', preparando: 'En Preparación',
  en_camino: 'En Camino', entregado: 'Entregado', cancelado: 'Cancelado',
};
const UI_A_ESTADO = {
  'Recibido': 'pendiente', 'En Preparación': 'preparando',
  'En Camino': 'en_camino', 'Entregado': 'entregado', 'Cancelado': 'cancelado',
};

// FIN BLOQUE: DATA
// INICIO BLOQUE: RUTA Y FILTROS
// La URL es la fuente de verdad: /administrador?tab=productos&filtro=stock-bajo
let filtroProductos = '';   // '', 'stock-bajo', 'agotados'
let filtroPedidos = '';     // '', 'pendientes'
let aplicandoRuta = false;

// FIN BLOQUE: RUTA Y FILTROS
// INICIO BLOQUE: NAV
// INICIO FN: irA
function irA(tab, filtro = '') {
  if (typeof window.adminNavegar === 'function') {
    window.adminNavegar(tab, filtro); // React Router actualiza la URL
    return;
  }

  // Fallback si el HTML se abre fuera de React.
  const params = new URLSearchParams({ tab });
  if (filtro) params.set('filtro', filtro);
  window.location.href = `/administrador?${params.toString()}`;
}
// FIN FN: irA

// La llama el componente React cada vez que cambia la URL.
// INICIO FN: aplicarRutaAdmin
function aplicarRutaAdmin(tab = 'dashboard', filtro = '') {
  filtroProductos = tab === 'productos' ? filtro : '';
  filtroPedidos = tab === 'pedidos' ? filtro : '';

  // El desplegable debe reflejar el filtro que viene de la URL; si no hay
  // filtro, se limpia para no dejar una selección anterior visible.
  const selectorPedidos = document.getElementById('pedidoFilter');
  if (selectorPedidos && filtroPedidos !== 'entregados') selectorPedidos.value = '';

  aplicandoRuta = true;
  goSection(tab);
  aplicandoRuta = false;
}
// FIN FN: aplicarRutaAdmin

// INICIO FN: limpiarFiltroProductos
function limpiarFiltroProductos() {
  irA('productos');
}
// FIN FN: limpiarFiltroProductos

// Si el usuario cambia el desplegable a mano, se respeta su elección y se
// quita el filtro que venía de la URL (por ejemplo "entregados").
// INICIO FN: cambiarFiltroPedidos
function cambiarFiltroPedidos() {
  if (filtroPedidos) {
    filtroPedidos = '';
    const params = new URLSearchParams(window.location.search);
    if (params.has('filtro') && typeof window.adminNavegar === 'function') {
      window.adminNavegar('pedidos');
    }
  }
  renderPedidos();
}
// FIN FN: cambiarFiltroPedidos

// INICIO FN: ponerTexto
function ponerTexto(id, valor) {
  const elemento = document.getElementById(id);
  if (elemento) elemento.textContent = valor;
}
// FIN FN: ponerTexto

// INICIO FN: actualizarContadoresDashboard
function actualizarContadoresDashboard() {
  const datos = resumen || {};
  ponerTexto('ventasHoyValue', dinero(datos.ventasHoy?.monto ?? 0));
  ponerTexto('ventasHoyDelta', `${Number(datos.ventasHoy?.pedidos ?? 0)} pedidos hoy`);
  ponerTexto('pedidosCompletadosValue', Number(datos.pedidosCompletados ?? 0));
  ponerTexto('pedidosCompletadosDelta', 'Pedidos entregados');
  ponerTexto('pendientesCount', Number(datos.pedidosPendientes ?? 0));
  ponerTexto('stockBajoCount', Number(datos.stockBajo ?? 0));
  ponerTexto('clientesNuevosValue', Number(datos.clientesNuevos ?? 0));
  ponerTexto('clientesNuevosDelta', 'Últimos 30 días');
}
// FIN FN: actualizarContadoresDashboard

// INICIO FN: cargarResumen
async function cargarResumen(forzar = false) {
  if (resumenCargando) return;
  if (resumen && !forzar) {
    actualizarContadoresDashboard();
    renderGraficoVentas();
    renderResumenMes();
    return;
  }
  resumenCargando = true;
  try {
    resumen = await apiAdmin('/api/admin/resumen');
    actualizarContadoresDashboard();
    renderGraficoVentas();
    renderResumenMes();
  } catch (error) {
    showToast('No se pudo cargar el resumen: ' + error.message, 'danger');
  } finally {
    resumenCargando = false;
  }
}
// FIN FN: cargarResumen

// INICIO FN: cargarPedidos
async function cargarPedidos(forzar = false) {
  if (pedidosCargando) return;
  if (pedidosCargados && !forzar) return;
  pedidosCargando = true;
  try {
    const data = await apiAdmin('/api/admin/pedidos');
    pedidos = (data.pedidos || []).map((p) => ({
      id: `#${p.id_pedido}`,
      idNumero: Number(p.id_pedido),
      client: p.cliente || 'Cliente no disponible',
      dir: p.direccion || 'Sin dirección registrada',
      items: p.items || 'Sin productos registrados',
      valor: Number(p.total_pagar || 0),
      status: ESTADOS_UI[p.estado] || p.estado || 'Recibido',
      estado: p.estado,
      repartidor: p.repartidor || '',
      idRepartidor: p.id_repartidor || null,
    }));
    pedidosCargados = true;
    renderPedidos();
    renderAsignacion();
  } catch (error) {
    showToast('No se pudieron cargar los pedidos: ' + error.message, 'danger');
  } finally {
    pedidosCargando = false;
  }
}
// FIN FN: cargarPedidos

// Recarga todo el panel cuando entran datos nuevos (pedidos, productos, etc.).
// INICIO FN: recargarDatosAdmin
function recargarDatosAdmin() {
  cargarResumen(true);
  cargarPedidos(true);
}
// FIN FN: recargarDatosAdmin

// INICIO FN: goSection
function goSection(name, el) {
  // Navegación manual (sidebar, botones): limpia filtros y refleja la URL.
  if (!aplicandoRuta) {
    filtroProductos = '';
    filtroPedidos = '';
    irA(name);
  }

  const navEl = el || document.querySelector(`.sidebar .nav-link[data-section="${name}"]`);

  document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.sidebar .nav-link').forEach(b => b.classList.remove('active'));
  document.getElementById('section-'+name).classList.add('active');
  if(navEl) navEl.classList.add('active');
  document.getElementById('pageTitle').textContent = {
    dashboard:'Dashboard',usuarios:'Gestión de Usuarios',productos:'Productos',
    pedidos:'Pedidos',asignacion:'Asignación de Pedidos',
    promociones:'Promociones',mensajes:'Mensajes de Contacto',reportes:'Reportes'
  }[name] || name;
  if(name==='usuarios') cargarUsuarios();
  if(name==='productos') renderProducts();
  if(name==='pedidos') { renderPedidos(); cargarPedidos(); }
  if(name==='asignacion') {
    // La asignación necesita pedidos reales y la lista de repartidores activos.
    cargarPedidos();
    if (usuariosCargados) {
      renderAsignacion();
    } else {
      cargarUsuarios(true).then(renderAsignacion);
    }
  }
  if(name==='promociones') {
    promosCargados = false;
    cargarPromos();
    // Las ofertas de producto viven en la tabla producto (descuento > 0).
    cargarProductos().then(renderPromosProductos);
  }
  if(name==='mensajes') { renderMensajes(); cargarMensajes(); }
  if(name==='productos') { cargarProductos(); }
  if(name==='reportes') { renderReportes(); cargarResumen(); }
  if(name==='dashboard') { renderDashProducts(); cargarResumen(); }
}
// FIN FN: goSection

// FIN BLOQUE: NAV
// INICIO BLOQUE: TOAST
// INICIO FN: showToast
function showToast(msg, type='success') {
  const id = 'toast-' + Date.now();
  const color = type==='success'?'var(--color-exito)':type==='danger'?'var(--color-primario)':'var(--color-primario)';
  const icon = type==='success'?'bi-check-circle-fill':type==='danger'?'bi-x-circle-fill':'bi-info-circle-fill';
  document.getElementById('toastContainer').insertAdjacentHTML('beforeend',
    `<div id="${id}" class="toast show align-items-center text-white border-0 mb-2" style="background:${color};border-radius:12px;min-width:280px;"><div class="d-flex align-items-center gap-2 p-3"><i class="bi ${icon} fs-5"></i><span style="font-size:.9rem;font-weight:700;">${msg}</span><button class="btn-close btn-close-white ms-auto" onclick="document.getElementById('${id}').remove()"></button></div></div>`);
  setTimeout(()=>{ const t=document.getElementById(id);if(t)t.remove(); },3500);
}
// FIN FN: showToast

// FIN BLOQUE: TOAST
// INICIO BLOQUE: PRODUCTS
// INICIO FN: renderDashProducts
function renderDashProducts() {
  const tb = document.getElementById('dashProductsTable');
  tb.innerHTML = `<thead><tr><th>ID</th><th>Nombre</th><th>Categoría</th><th>Stock</th><th>Precio</th></tr></thead>
  <tbody>${products.slice(0,5).map(p=>`<tr><td class="text-muted">${p.id}</td><td><strong>${p.name}</strong></td><td><span class="badge bg-light text-secondary border">${p.cat}</span></td><td><span class="${p.stock<=15?'text-danger':'text-success'} fw-bold">${p.stock}</span></td><td><strong>$${p.price.toLocaleString('es-CO')}</strong></td></tr>`).join('')}</tbody>`;
  actualizarContadoresDashboard();
}
// FIN FN: renderDashProducts

// INICIO FN: renderProducts
function renderProducts() {
  const q = (document.getElementById('prodSearch')?.value || '').toLowerCase();
  const catF = document.getElementById('prodCatFilter')?.value || '';

  const list = products.filter((p) => {
    if (q && !(p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q))) return false;
    if (catF && p.cat !== catF) return false;

    if (filtroProductos === 'stock-bajo' && p.stock > 15) return false;
    if (filtroProductos === 'agotados' && p.stock > 0) return false;

    return true;
  });

  const chip = document.getElementById('prodFiltroActivo');
  if (chip) {
    chip.classList.toggle('d-none', !filtroProductos);
    chip.classList.toggle('d-flex', !!filtroProductos);
    const texto = document.getElementById('prodFiltroTexto');
    if (texto) {
      texto.textContent = filtroProductos === 'stock-bajo'
        ? 'Stock bajo (15 unidades o menos)'
        : filtroProductos === 'agotados'
          ? 'Productos agotados'
          : '';
    }
  }

  document.getElementById('productsTable').innerHTML = list.length ? list.map(p => `
    <tr>
      <td class="text-muted">${escaparHtml(p.id)}</td>
      <td>${p.img ? `<img src="${escaparHtml(p.img)}" style="width:36px;height:36px;object-fit:cover;border-radius:7px;">` : `<div style="width:36px;height:36px;border-radius:7px;background:var(--color-gris-suave);display:flex;align-items:center;justify-content:center;"><i class="bi bi-box text-secondary"></i></div>`}</td>
      <td><strong>${escaparHtml(p.name)}</strong></td>
      <td><span class="badge bg-light text-secondary border">${escaparHtml(p.cat)}</span></td>
      <td><span class="${p.stock <= 15 ? 'text-danger' : 'text-success'} fw-bold">${p.stock}</span></td>
      <td><strong>$${p.price.toLocaleString('es-CO')}</strong></td>
      <td>${p.descuento > 0 ? `<span class="badge" style="background:var(--color-acento);color:var(--color-negro);">-${p.descuento}%</span>` : '<span class="text-muted small">—</span>'}</td>
      <td><span class="badge ${p.activo ? 'estado-activo' : 'estado-inactivo'}">${p.activo ? 'Activo' : 'Inactivo'}</span></td>
      <td>
        <button class="btn-icon me-1" onclick="editProduct('${p.id}')"><i class="bi bi-pencil text-primary"></i></button>
        <button class="btn-icon me-1" onclick="toggleProductoEstado('${p.id}', ${p.activo})"><i class="bi bi-${p.activo ? 'pause' : 'play'}-fill ${p.activo ? 'text-primary' : 'text-secondary'}"></i></button>
        <button class="btn-icon" onclick="confirmDelete('producto','${p.id}')"><i class="bi bi-trash" style="color:var(--color-negro);"></i></button>
      </td>
    </tr>`).join('') : '<tr><td colspan="9" class="text-center text-muted py-4">No hay productos que coincidan con el filtro</td></tr>';

  renderPromosProductos();
}
// FIN FN: renderProducts

// INICIO FN: openProductModal
function openProductModal(id=null) {
  editingProd = id;
  document.getElementById('prodModalTitle').textContent = id ? 'Editar Producto' : 'Nuevo Producto';
  if(id) {
    const p = products.find(x=>x.id===id);
    document.getElementById('p-nombre').value = p.name;
    document.getElementById('p-cat').value = p.cat;
    document.getElementById('p-precio').value = p.price;
    document.getElementById('p-descuento').value = p.descuento || 0;
    document.getElementById('p-stock').value = p.stock;
    document.getElementById('p-desc').value = p.desc || '';
    // Inicializar campos nuevos
    document.getElementById('p-activo').value = p.activo ? '1' : '0';
    // Nota: la imagen existente no se puede cargar en el input file,
    // solo se puede cambiar al subir una nueva
  } else {
    ['p-nombre','p-precio','p-stock','p-desc'].forEach(id=>document.getElementById(id).value=id==='p-stock'?'0':'');
    document.getElementById('p-descuento').value = '0';
    document.getElementById('p-activo').value = '1'; // Por defecto nuevo producto es activo
  }
  new bootstrap.Modal(document.getElementById('productModal')).show();
}
// FIN FN: openProductModal
// INICIO FN: editProduct
function editProduct(id) { openProductModal(id); }
// FIN FN: editProduct

// INICIO FN: saveProduct
async function saveProduct() {
  const nombre = document.getElementById('p-nombre').value.trim();
  const precio = parseInt(document.getElementById('p-precio').value, 10);
  const stock = parseInt(document.getElementById('p-stock').value, 10);
  const descuento = parseInt(document.getElementById('p-descuento').value, 10);
  const foto = document.getElementById('p-foto').files[0];
  const activo = document.getElementById('p-activo').value;
  if(!nombre) { showToast('El nombre es obligatorio','danger'); return; }
  if(!precio || precio <= 0) { showToast('El precio debe ser mayor a 0','danger'); return; }
  if(isNaN(stock)) { showToast('El stock no es válido','danger'); return; }
  if(isNaN(descuento) || descuento < 0 || descuento > 100) { showToast('El descuento debe estar entre 0 y 100','danger'); return; }

  try {
    const formData = new FormData();
    formData.append('nombre', nombre);
    formData.append('categoria', document.getElementById('p-cat').value);
    formData.append('precio', precio);
    formData.append('stock', stock);
    formData.append('descuento', descuento);
    formData.append('descripcion', document.getElementById('p-desc').value.trim());
    formData.append('activo', activo);

    // Agregar la imagen si se subió una
    if (foto) {
      formData.append('foto', foto);
    }

    const method = editingProd ? 'PUT' : 'POST';
    const url = editingProd ? `/api/productos/${editingProd}` : '/api/productos';

    // Usar fetch directamente para enviar FormData
    const token = localStorage.getItem('token');
    const headers = { ...(token ? { Authorization: `Bearer ${token}` } : {}) };

    const respuesta = await fetch(url, {
      method,
      headers,
      body: formData
    });

    const data = await respuesta.json();

    if (!respuesta.ok || data.success === false) {
      throw new Error((data && data.error) || 'Error HTTP ' + respuesta.status);
    }

    showToast(data.mensaje || (editingProd ? 'Producto actualizado correctamente' : 'Producto creado correctamente'));

    // Recargar desde MySQL: así el id, el descuento y el estado son los reales
    // y el inicio/cliente reciben la notificación del cambio.
    productosCargados = false;
    await cargarProductos(true);
    notificarProductosActualizados();
  } catch (error) {
    showToast('No se pudo guardar el producto: ' + error.message, 'danger');
  }

  const modal = bootstrap.Modal.getInstance(document.getElementById('productModal'));
  if (modal) modal.hide();
  renderProducts();
}
// FIN FN: saveProduct

// INICIO FN: toggleProductoEstado
async function toggleProductoEstado(id, actualActivo) {
  try {
    const respuesta = await fetch(`/api/productos/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {})
      },
      body: JSON.stringify({ activo: !actualActivo })
    });

    const data = await respuesta.json();

    if (!respuesta.ok || data.success === false) {
      throw new Error((data && data.error) || 'Error HTTP ' + respuesta.status);
    }

    // Actualizar el estado en el array local y volver a leer la BD para que
    // el badge Activo/Inactivo y las vistas del cliente coincidan.
    const p = products.find(x => String(x.id) === String(id));
    if (p) p.activo = !actualActivo;
    showToast(`Producto ${actualActivo ? 'desactivado' : 'activado'} correctamente ✅`);
    productosCargados = false;
    await cargarProductos(true);
    notificarProductosActualizados();
  } catch (error) {
    showToast('No se pudo actualizar el estado: ' + error.message, 'danger');
  }
}
// FIN FN: toggleProductoEstado

// FIN BLOQUE: PRODUCTS
// INICIO BLOQUE: USERS (datos reales de MySQL)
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

// INICIO FN: etiquetaRol
function etiquetaRol(rol) {
  return ({ cliente:'Cliente', empleado:'Empleado', repartidor:'Repartidor', admin:'Administrador' })[rol] || rol || '—';
}
// FIN FN: etiquetaRol

// INICIO FN: colorRol
function colorRol(rol) {
  if (rol === 'admin') return 'background:var(--color-acento);color:var(--color-negro);';
  if (rol === 'empleado') return 'background:var(--color-acento);color:var(--color-negro);';
  if (rol === 'repartidor') return 'background:var(--color-primario);color:var(--color-blanco);';
  return 'background:var(--color-gris-suave);color:var(--color-negro);';
}
// FIN FN: colorRol

// fetch con el JWT que guarda el login en localStorage.
// INICIO FN: apiUsuarios
async function apiUsuarios(url, opciones = {}) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json', ...(opciones.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const respuesta = await fetch(url, { ...opciones, headers });
  let data = null;
  try { data = await respuesta.json(); } catch (_) { /* respuesta sin JSON */ }

  if (respuesta.status === 401) {
    throw new Error((data && data.error) || 'La sesión expiró. Inicia sesión nuevamente.');
  }
  if (!respuesta.ok || !data || data.success === false) {
    throw new Error((data && data.error) || ('Error HTTP ' + respuesta.status));
  }
  return data;
}
// FIN FN: apiUsuarios

// INICIO FN: apiPromociones
async function apiPromociones(url, opciones = {}) {
  const token = localStorage.getItem('token');
  const headers = { ...(opciones.headers || {}) };
  // FormData pone su propio Content-Type con el boundary; forzarlo rompe la subida.
  if (!(opciones.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers.Authorization = `Bearer ${token}`;

  const respuesta = await fetch(url, { ...opciones, headers });
  let data = null;
  try { data = await respuesta.json(); } catch (_) { /* respuesta sin JSON */ }

  if (respuesta.status === 401) {
    throw new Error((data && data.error) || 'La sesión expiró. Inicia sesión nuevamente.');
  }
  if (!respuesta.ok || !data || data.success === false) {
    throw new Error((data && data.error) || ('Error HTTP ' + respuesta.status));
  }
  return data;
}
// FIN FN: apiPromociones

/**
 * Fetch productos from the API
 */
// INICIO FN: apiProductos
async function apiProductos(url, opciones = {}) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json', ...(opciones.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const respuesta = await fetch(url, { ...opciones, headers });
  let data = null;
  try { data = await respuesta.json(); } catch (_) { /* respuesta sin JSON */ }

  if (respuesta.status === 401) {
    throw new Error((data && data.error) || 'La sesión expiró. Inicia sesión nuevamente.');
  }
  if (!respuesta.ok || !data || data.success === false) {
    throw new Error((data && data.error) || ('Error HTTP ' + respuesta.status));
  }
  return data;
}
// FIN FN: apiProductos

/**
 * Fetch productos from the API and load them
 */
// INICIO FN: cargarProductos
async function cargarProductos(forzar = false) {
  if (productosCargados && !forzar) return;
  productosCargando = true;
  document.getElementById('productsTable').innerHTML = '<tr><td colspan="9" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando productos desde la base de datos…</td></tr>';

  try {
    const data = await apiProductos('/api/productos');
    products = (data.productos || data.data || []).map(p => ({
      id: String(p.id_producto ?? p.id),
      name: p.nombre,
      cat: p.nombre_categoria || p.categoria || 'Sin categoría',
      price: Number(p.precio_venta ?? p.precio ?? 0),
      stock: Number(p.stock_actual ?? p.stock ?? 0),
      desc: p.descripcion || '',
      descuento: Number(p.descuento ?? 0),
      activo: p.estado ? p.estado === 'activo' : (p.activo === 1 || p.activo === true),
      // El backend sirve /uploads/... y /img/... tal cual; otros nombres van en /img.
      img: p.foto_portada
        ? (/^https?:\/\//i.test(p.foto_portada) || p.foto_portada.startsWith('/') ? p.foto_portada : `/img/${p.foto_portada}`)
        : ''
    }));
    productosCargados = true;
    renderProducts();
  } catch (error) {
    console.error('Error cargando productos:', error);
    showToast('Error cargando productos: ' + error.message, 'danger');
    document.getElementById('productsTable').innerHTML = '<tr><td colspan="9" class="text-center py-4"><div class="text-danger fw-bold mb-1"><i class="bi bi-exclamation-triangle me-1"></i>No se pudieron cargar los productos</div><button class="btn btn-sm btn-outline-primary" onclick="cargarProductos(true)"><i class="bi bi-arrow-clockwise me-1"></i>Reintentar</button></td></tr>';
  } finally {
    productosCargando = false;
  }
}
// FIN FN: cargarProductos

// La función renderProducts ya existe y usa el array 'products'

// INICIO FN: cargarUsuarios
async function cargarUsuarios(forzar = false) {
  const tbody = document.getElementById('usersTable');
  if (!tbody) return;

  if (cargandoUsuarios) return;
  if (usuariosCargados && !forzar) {
    renderUsers();
    return;
  }

  cargandoUsuarios = true;
  tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando usuarios desde MySQL…</td></tr>';

  try {
    const data = await apiUsuarios(API_USUARIOS);
    usuarios = (data.usuarios || []).map(u => ({
      id: u.id_usuario,
      nombre_completo: u.nombre_completo || '',
      correo: u.correo || '',
      rol: u.rol || 'cliente',
      estado: u.estado || 'activo',
      telefono: u.telefono || '',
      debe_cambiar_contrasena: Boolean(u.debe_cambiar_contrasena),
      fecha_registro: u.fecha_registro || null
    }));
    usuariosCargados = true;
    renderUsers();
  } catch (error) {
    console.error('Error cargando usuarios:', error);
    tbody.innerHTML = `
      <tr><td colspan="6" class="text-center py-4">
        <div class="text-danger fw-bold mb-1"><i class="bi bi-exclamation-triangle me-1"></i>No se pudieron cargar los usuarios</div>
        <div class="text-muted small mb-3">${escaparHtml(error.message)}</div>
        <button class="btn btn-sm btn-outline-primary" onclick="cargarUsuarios(true)">
          <i class="bi bi-arrow-clockwise me-1"></i>Reintentar
        </button>
      </td></tr>`;
    showToast('Error cargando usuarios: ' + error.message, 'danger');
  } finally {
    cargandoUsuarios = false;
  }
}
// FIN FN: cargarUsuarios

// INICIO FN: renderUsers
function renderUsers() {
  const tbody = document.getElementById('usersTable');
  if (!tbody || !usuariosCargados) return;

  const q = (document.getElementById('userSearch').value || '').toLowerCase().trim();
  const rolF = document.getElementById('userRolFilter').value || '';

  const list = usuarios.filter(u => {
    const coincideTexto = !q || u.nombre_completo.toLowerCase().includes(q) || u.correo.toLowerCase().includes(q);
    const coincideRol = !rolF || u.rol === rolF;
    return coincideTexto && coincideRol;
  });

  tbody.innerHTML = list.length ? list.map(u => {
    const activo = u.estado === 'activo';
    return `
    <tr>
      <td class="text-muted">${u.id}</td>
      <td>
        <strong>${escaparHtml(u.nombre_completo)}</strong>
        ${u.telefono ? `<div class="text-muted" style="font-size:.72rem;">${escaparHtml(u.telefono)}</div>` : ''}
      </td>
      <td class="text-muted" style="font-size:.82rem;">${escaparHtml(u.correo)}</td>
      <td><span class="badge border" style="${colorRol(u.rol)}">${etiquetaRol(u.rol)}</span></td>
      <td>
        <div class="d-flex align-items-center gap-2">
          <div class="form-check form-switch mb-0">
            <input class="form-check-input" type="checkbox" role="switch" ${activo ? 'checked' : ''}
                   onchange="toggleUserBD(${u.id}, this.checked)" aria-label="Activar o desactivar usuario">
          </div>
          <span class="badge" style="background:${activo ? 'var(--color-exito);color:var(--color-blanco)' : 'var(--color-gris-suave);color:var(--color-negro)'};font-size:.68rem;">${activo ? 'Activo' : 'Inactivo'}</span>
        </div>
      </td>
      <td>
        ${u.debe_cambiar_contrasena ? `<button class="btn-icon me-1" onclick="reenviarCodigoInicial(${u.id})" title="Reenviar código de verificación"><i class="bi bi-envelope text-warning"></i></button>` : ''}
        <button class="btn-icon me-1" onclick="editUser(${u.id})" title="Editar"><i class="bi bi-pencil text-primary"></i></button>
        <button class="btn-icon" onclick="confirmDelete('usuario',${u.id})" title="Eliminar"><i class="bi bi-trash" style="color:var(--color-negro);"></i></button>
      </td>
    </tr>`;
  }).join('') : '<tr><td colspan="6" class="text-center text-muted py-4">No se encontraron usuarios</td></tr>';
}
// FIN FN: renderUsers

// INICIO FN: toggleUserBD
async function toggleUserBD(id, activo) {
  const usuario = usuarios.find(x => x.id === id);
  if (!usuario) return;

  const estadoAnterior = usuario.estado;
  const nuevoEstado = activo ? 'activo' : 'inactivo';

  // Actualización optimista: se ve de inmediato y se revierte si falla la API.
  usuario.estado = nuevoEstado;
  renderUsers();

  try {
    const data = await apiUsuarios(`${API_USUARIOS}/${id}/estado`, {
      method: 'PATCH',
      body: JSON.stringify({ estado: nuevoEstado })
    });
    if (data.usuario) usuario.estado = data.usuario.estado;
    showToast(data.mensaje || `Usuario ${activo ? 'activado' : 'desactivado'} correctamente`);
  } catch (error) {
    usuario.estado = estadoAnterior;
    showToast('No se pudo cambiar el estado: ' + error.message, 'danger');
  } finally {
    renderUsers();
  }
}
// FIN FN: toggleUserBD

// INICIO FN: prepararRolesUsuario
function prepararRolesUsuario(rolActual) {
  const select = document.getElementById('u-rol');
  select.innerHTML = `
    <option value="empleado">Empleado</option>
    <option value="repartidor">Repartidor</option>
    <option value="admin">Administrador</option>`;

  // Los clientes no se pueden asignar desde aquí; se muestra su rol actual solo para lectura.
  if (rolActual && !['empleado', 'repartidor', 'admin'].includes(rolActual)) {
    const opcion = document.createElement('option');
    opcion.value = rolActual;
    opcion.textContent = etiquetaRol(rolActual) + ' (actual)';
    opcion.selected = true;
    select.appendChild(opcion);
  }
}
// FIN FN: prepararRolesUsuario

// INICIO FN: openUserModal
function openUserModal() {
  editingUser = null;
  document.getElementById('userModalTitle').textContent = 'Nuevo Usuario';
  ['u-nombre', 'u-email', 'u-tel', 'u-password'].forEach(id => { document.getElementById(id).value = ''; });
  document.getElementById('u-password').type = 'password';
  document.getElementById('u-password-icon').className = 'bi bi-eye';
  prepararRolesUsuario(null);
  document.getElementById('u-rol').value = 'empleado';
  document.getElementById('u-password').required = false;
  document.getElementById('u-pass-required').style.display = 'none';
  document.getElementById('u-pass-help').textContent = 'Déjala vacía para generar una contraseña temporal. Enviamos la contraseña y un código de verificación al correo del usuario; lo exigiremos en su primer cambio.';
  new bootstrap.Modal(document.getElementById('userModal')).show();
}
// FIN FN: openUserModal

// INICIO FN: editUser
async function editUser(id) {
  if (!usuariosCargados) await cargarUsuarios(true);
  const u = usuarios.find(x => x.id === id);
  if (!u) { showToast('Usuario no encontrado', 'danger'); return; }

  editingUser = id;
  document.getElementById('userModalTitle').textContent = 'Editar Usuario';
  document.getElementById('u-nombre').value = u.nombre_completo;
  document.getElementById('u-email').value = u.correo;
  document.getElementById('u-tel').value = u.telefono || '';
  document.getElementById('u-password').value = '';
  document.getElementById('u-password').type = 'password';
  document.getElementById('u-password-icon').className = 'bi bi-eye';
  prepararRolesUsuario(u.rol);
  document.getElementById('u-rol').value = u.rol;
  document.getElementById('u-password').required = false;
  document.getElementById('u-pass-required').style.display = 'none';
  document.getElementById('u-pass-help').textContent = 'Déjala vacía para conservar la contraseña actual.';
  new bootstrap.Modal(document.getElementById('userModal')).show();
}
// FIN FN: editUser

// INICIO FN: toggleUserPassword
function toggleUserPassword() {
  const input = document.getElementById('u-password');
  const icon = document.getElementById('u-password-icon');
  const mostrar = input.type === 'password';
  input.type = mostrar ? 'text' : 'password';
  icon.className = mostrar ? 'bi bi-eye-slash' : 'bi bi-eye';
}
// FIN FN: toggleUserPassword

// INICIO FN: copiarContrasenaTemp
async function copiarContrasenaTemp() {
  const input = document.getElementById('tempPasswordValue');
  if (!input || !input.value) return;
  try {
    await navigator.clipboard.writeText(input.value);
    showToast('Contraseña copiada al portapapeles');
  } catch (_) {
    input.select();
    document.execCommand('copy');
    showToast('Contraseña copiada al portapapeles');
  }
}
// FIN FN: copiarContrasenaTemp

// INICIO FN: saveUser
async function saveUser() {
  const nombre_completo = document.getElementById('u-nombre').value.trim();
  const correo = document.getElementById('u-email').value.trim();
  const rol = document.getElementById('u-rol').value;
  const telefono = document.getElementById('u-tel').value.trim();
  const contrasena = document.getElementById('u-password').value;
  const boton = document.getElementById('u-save-btn');

  if (!nombre_completo || !correo) { showToast('Nombre y email son obligatorios', 'danger'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) { showToast('Email no válido', 'danger'); return; }
  if (contrasena && (contrasena.length < 8 || !/[A-Za-z]/.test(contrasena) || !/\d/.test(contrasena))) {
    showToast('La contraseña debe tener al menos 8 caracteres, con letras y números', 'danger'); return;
  }

  const cuerpo = { nombre_completo, correo, rol, telefono };
  if (contrasena) cuerpo.contrasena = contrasena;

  boton.disabled = true;
  const textoOriginal = boton.innerHTML;
  boton.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Guardando…';

  try {
    const data = editingUser
      ? await apiUsuarios(`${API_USUARIOS}/${editingUser}`, { method: 'PUT', body: JSON.stringify(cuerpo) })
      : await apiUsuarios(API_USUARIOS, { method: 'POST', body: JSON.stringify(cuerpo) });

    bootstrap.Modal.getInstance(document.getElementById('userModal')).hide();
    showToast(data.mensaje || (editingUser ? 'Usuario actualizado correctamente' : 'Usuario creado correctamente'));

    // La contraseña temporal se muestra una sola vez.
    if (data.contrasena_temporal) {
      document.getElementById('tempPasswordValue').value = data.contrasena_temporal;
      new bootstrap.Modal(document.getElementById('tempPasswordModal')).show();
    }
    if (data.codigo_enviado === false) {
      showToast(data.aviso || 'No se pudo enviar el código de verificación. Usa «Reenviar código».', 'warning');
    } else if (data.codigo_enviado === true) {
      showToast('Contraseña y código de verificación enviados al correo del usuario.', 'success');
    }

    // Recargamos desde la base de datos para que el nuevo usuario aparezca de inmediato.
    usuariosCargados = false;
    await cargarUsuarios(true);
  } catch (error) {
    showToast(error.message, 'danger');
  } finally {
    boton.disabled = false;
    boton.innerHTML = textoOriginal;
  }
}
// FIN FN: saveUser

// INICIO FN: reenviarCodigoInicial
async function reenviarCodigoInicial(id) {
  try {
    const data = await apiUsuarios(`${API_USUARIOS}/${id}/reenviar-codigo`, { method: 'POST' });
    showToast(data.mensaje || 'Código reenviado al correo del usuario.', 'success');
  } catch (error) {
    showToast(error.message, 'danger');
  }
}
// FIN FN: reenviarCodigoInicial

// FIN BLOQUE: USERS (datos reales de MySQL)
// INICIO BLOQUE: PEDIDOS
// INICIO FN: renderPedidos
function renderPedidos() {
  const selector = document.getElementById('pedidoFilter');
  const tbody = document.getElementById('pedidosTable');
  if (!selector || !tbody) return;

  // La card "Pedidos Completados" abre esta sección con el filtro puesto.
  if (filtroPedidos === 'entregados') selector.value = 'Entregado';

  const f = selector.value;
  const list = pedidos.filter((p) => {
    if (filtroPedidos === 'pendientes' && !['Recibido', 'En Preparación'].includes(p.status)) return false;
    return !f || p.status === f;
  });
  const statusColor = {
    Recibido: 'var(--color-acento);color:var(--color-negro)',
    'En Preparación': 'var(--color-primario);color:var(--color-blanco)',
    'En Camino': 'var(--color-primario);color:var(--color-blanco)',
    Entregado: 'var(--color-exito);color:var(--color-blanco)',
    Cancelado: 'var(--color-gris-suave);color:var(--color-negro)',
  };
  const opcionesEstado = [...new Set(Object.values(ESTADOS_UI))];

  tbody.innerHTML = list.length ? list.map((p) => `
    <tr>
      <td><strong>${escaparHtml(p.id)}</strong></td>
      <td>${escaparHtml(p.client)}</td>
      <td class="text-muted" style="font-size:.8rem;">${escaparHtml(p.dir)}</td>
      <td style="font-size:.78rem;">${escaparHtml(p.items)}</td>
      <td class="text-success fw-bold">${dinero(p.valor)}</td>
      <td><span class="badge" style="background:${statusColor[p.status] || statusColor.Cancelado};border-radius:20px;font-size:.72rem;padding:4px 10px;">${escaparHtml(p.status)}</span></td>
      <td>
        <select class="form-select form-select-sm" style="width:150px;font-size:.78rem;" onchange="updatePedidoStatus(${p.idNumero},this.value)">
          ${opcionesEstado.map((estado) => `<option ${p.status === estado ? 'selected' : ''}>${estado}</option>`).join('')}
        </select>
      </td>
    </tr>`).join('') : `<tr><td colspan="7" class="text-center text-muted py-4">${pedidos.length ? 'No hay pedidos con este filtro' : 'Aún no hay pedidos registrados'}</td></tr>`;
}
// FIN FN: renderPedidos

// INICIO FN: updatePedidoStatus
async function updatePedidoStatus(id, nuevoEstadoUI) {
  const estado = UI_A_ESTADO[nuevoEstadoUI];
  if (!estado) return;
  const pedido = pedidos.find((p) => p.idNumero === Number(id));
  if (!pedido) return;

  const estadoAnterior = pedido.estado;
  const etiquetaAnterior = pedido.status;
  pedido.estado = estado;
  pedido.status = nuevoEstadoUI;
  renderPedidos();

  try {
    await apiAdmin(`/api/admin/pedidos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ estado }),
    });
    showToast(`Pedido #${id} → ${nuevoEstadoUI}`);
    await Promise.all([cargarResumen(true), cargarPedidos(true)]);
  } catch (error) {
    pedido.estado = estadoAnterior;
    pedido.status = etiquetaAnterior;
    renderPedidos();
    showToast('No se pudo actualizar el pedido: ' + error.message, 'danger');
  }
}
// FIN FN: updatePedidoStatus

// FIN BLOQUE: PEDIDOS
// INICIO BLOQUE: ASIGNACION
// INICIO FN: renderAsignacion
function renderAsignacion() {
  const tbody = document.getElementById('asignTable');
  if (!tbody) return;

  const repartidores = usuarios.filter((u) =>
    u.rol === 'repartidor' && u.estado === 'activo' && u.id_repartidor
  );
  const pendientes = pedidos.filter((p) => ['Recibido', 'En Preparación'].includes(p.status));

  if (!pendientes.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">${pedidos.length ? 'No hay pedidos pendientes de asignación' : 'Aún no hay pedidos registrados'}</td></tr>`;
    return;
  }
  if (!repartidores.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4">No hay repartidores activos para asignar</td></tr>`;
    return;
  }

  tbody.innerHTML = pendientes.map((p) => `
    <tr>
      <td><strong>${escaparHtml(p.id)}</strong></td>
      <td>${escaparHtml(p.client)}</td>
      <td class="text-muted" style="font-size:.8rem;">${escaparHtml(p.dir)}</td>
      <td class="text-success fw-bold">${dinero(p.valor)}</td>
      <td><select class="form-select form-select-sm" id="rep-${p.idNumero}">
        <option value="">Seleccionar…</option>
        ${repartidores.map((r) => `<option value="${r.id_repartidor}" ${Number(p.idRepartidor) === Number(r.id_repartidor) ? 'selected' : ''}>${escaparHtml(r.nombre_completo)}</option>`).join('')}
      </select></td>
      <td><button class="btn btn-sm text-white fw-bold" style="background:var(--color-primario);border-radius:8px;" onclick="asignarPedido(${p.idNumero})">Asignar</button></td>
    </tr>`).join('');
}
// FIN FN: renderAsignacion

// INICIO FN: asignarPedido
async function asignarPedido(id) {
  const selector = document.getElementById('rep-' + id);
  if (!selector || !selector.value) {
    showToast('Selecciona un repartidor', 'warning');
    return;
  }
  const idRepartidor = Number(selector.value);
  const nombre = selector.options[selector.selectedIndex].textContent;

  try {
    await apiAdmin(`/api/admin/pedidos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ id_repartidor: idRepartidor, estado: 'en_camino' }),
    });
    showToast(`Pedido #${id} asignado a ${nombre} ✅`);
    await Promise.all([cargarResumen(true), cargarPedidos(true)]);
  } catch (error) {
    showToast('No se pudo asignar el pedido: ' + error.message, 'danger');
  }
}
// FIN FN: asignarPedido

// FIN BLOQUE: ASIGNACION
// INICIO BLOQUE: PROMOCIONES
// INICIO FN: cargarPromos
async function cargarPromos() {
  if (promosCargados) return;
  promosCargando = true;
  document.getElementById('promosTable').innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando promociones desde API…</td></tr>';

  try {
    const data = await apiPromociones('/api/promociones');
    // Transformar el formato de la BD al formato esperado por el frontend
    promos = (data.promociones || []).map(p => ({
      id: p.id_cupon,
      code: p.codigo,
      desc: p.descripcion,
      pct: p.descuento || 0,
      date: p.valido_hasta || p.fecha_fin || '',
      uses: p.limite_uso || 0,  // máximo de usos desde la BD
      used: p.usos_actuales || 0,  // usos actuales desde la BD
      active: p.estado ? p.estado === 'activo' : (p.activo === 1 || p.activo === true),
      img: p.imagen || p.imagen_url || null
    }));
    promosCargados = true;
    renderPromos();
  } catch (error) {
    console.error('Error cargando promociones:', error);
    showToast('Error cargando promociones: ' + error.message, 'danger');
    document.getElementById('promosTable').innerHTML = '<tr><td colspan="8" class="text-center py-4"><div class="text-danger fw-bold mb-1"><i class="bi bi-exclamation-triangle me-1"></i>No se pudieron cargar las promociones</div><button class="btn btn-sm btn-outline-primary" onclick="cargarPromos(true)"><i class="bi bi-arrow-clockwise me-1"></i>Reintentar</button></td></tr>';
  } finally {
    promosCargando = false;
  }
}
// FIN FN: cargarPromos

// FIN BLOQUE: PROMOCIONES
// INICIO BLOQUE: MENSAJES DE CONTACTO
// INICIO FN: cargarMensajes
async function cargarMensajes(forzar = false) {
  if ((mensajesCargados && !forzar) || mensajesCargando) return;
  mensajesCargando = true;
  const tabla = document.getElementById('mensajesTable');
  if (tabla) tabla.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm me-2"></span>Cargando mensajes desde API…</td></tr>';

  try {
    const data = await apiAdmin('/api/contacto', { cache: 'no-store' });
    mensajes = data.mensajes || [];
    mensajesCargados = true;
    renderMensajes();
  } catch (error) {
    console.error('Error cargando mensajes:', error);
    if (tabla) tabla.innerHTML = '<tr><td colspan="6" class="text-center py-4"><div class="text-danger fw-bold mb-1"><i class="bi bi-exclamation-triangle me-1"></i>No se pudieron cargar los mensajes</div><button class="btn btn-sm btn-outline-primary" onclick="cargarMensajes(true)"><i class="bi bi-arrow-clockwise me-1"></i>Reintentar</button></td></tr>';
  } finally {
    mensajesCargando = false;
  }
}
// FIN FN: cargarMensajes

// INICIO FN: fechaMensaje
function fechaMensaje(valor) {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor || '').slice(0, 16).replace('T', ' ');
  return fecha.toLocaleString('es-CO', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}
// FIN FN: fechaMensaje

// INICIO FN: actualizarBadgeMensajes
function actualizarBadgeMensajes() {
  const sinLeer = mensajes.filter((m) => !m.leido).length;
  ['mensajesBadge', 'chatBadge'].forEach((id) => {
    const badge = document.getElementById(id);
    if (!badge) return;
    badge.textContent = sinLeer;
    badge.classList.toggle('d-none', sinLeer === 0);
  });
}
// FIN FN: actualizarBadgeMensajes

// INICIO FN: renderMensajes
function renderMensajes() {
  const tabla = document.getElementById('mensajesTable');
  if (!tabla) return;

  actualizarBadgeMensajes();
  const filtro = document.getElementById('mensajesFiltro')?.value || 'todos';
  const lista = mensajes.filter((m) =>
    filtro === 'todos' || (filtro === 'leidos' ? m.leido : !m.leido)
  );

  tabla.innerHTML = lista.length ? lista.map((m) => `
    <tr>
      <td class="text-muted" style="font-size:.8rem;white-space:nowrap;">${escaparHtml(fechaMensaje(m.fecha_envio))}</td>
      <td><strong>${escaparHtml(m.nombre)}</strong></td>
      <td style="font-size:.82rem;">${escaparHtml(m.correo)}</td>
      <td style="font-size:.85rem;">${escaparHtml(m.asunto || 'Sin asunto')}</td>
      <td><span class="badge" style="background:${m.leido ? 'var(--color-gris-suave)' : 'var(--color-acento)'};color:var(--color-negro);border-radius:20px;">${m.leido ? 'Leído' : 'Sin leer'}</span></td>
      <td>
        <button class="btn-icon me-1" onclick="verMensaje(${m.id_contacto})" title="Ver mensaje"><i class="bi bi-eye text-primary"></i></button>
        ${m.leido ? '' : `<button class="btn-icon" onclick="marcarLeidoDirecto(${m.id_contacto})" title="Marcar como leído"><i class="bi bi-check2-circle text-success"></i></button>`}
      </td>
    </tr>`).join('') : '<tr><td colspan="6" class="text-center py-4 text-muted">No hay mensajes con este filtro.</td></tr>';
}
// FIN FN: renderMensajes

// INICIO FN: actualizarBotonMensaje
function actualizarBotonMensaje() {
  const boton = document.getElementById('mensajeMarcarBtn');
  if (!boton || !mensajeSeleccionado) return;
  boton.textContent = mensajeSeleccionado.leido ? 'Marcar como pendiente' : 'Marcar como leído';
}
// FIN FN: actualizarBotonMensaje

// INICIO FN: verMensaje
function verMensaje(id) {
  const mensaje = mensajes.find((m) => Number(m.id_contacto) === Number(id));
  if (!mensaje) return;
  mensajeSeleccionado = mensaje;

  document.getElementById('mensajeModalTitle').textContent = mensaje.asunto || 'Mensaje de contacto';
  document.getElementById('mensajeModalBody').innerHTML = `
    <div class="row g-2 mb-3">
      <div class="col-sm-6"><small class="text-muted d-block">Nombre</small><strong>${escaparHtml(mensaje.nombre)}</strong></div>
      <div class="col-sm-6"><small class="text-muted d-block">Correo</small><strong>${escaparHtml(mensaje.correo)}</strong></div>
      <div class="col-sm-6"><small class="text-muted d-block">Teléfono</small><span>${escaparHtml(mensaje.telefono || 'No indicado')}</span></div>
      <div class="col-sm-6"><small class="text-muted d-block">Fecha</small><span>${escaparHtml(fechaMensaje(mensaje.fecha_envio))}</span></div>
    </div>
    <div class="p-3" style="background:var(--color-fondo);border-radius:10px;white-space:pre-wrap;line-height:1.6;">${escaparHtml(mensaje.mensaje)}</div>`;

  actualizarBotonMensaje();
  new bootstrap.Modal(document.getElementById('mensajeModal')).show();
  if (!mensaje.leido) marcarMensaje(mensaje.id_contacto, true);
}
// FIN FN: verMensaje

// INICIO FN: marcarMensaje
async function marcarMensaje(id, leido = true) {
  try {
    await apiAdmin(`/api/contacto/${id}/leido`, {
      method: 'PATCH',
      body: JSON.stringify({ leido }),
    });
    const mensaje = mensajes.find((m) => Number(m.id_contacto) === Number(id));
    if (mensaje) mensaje.leido = leido;
    if (mensajeSeleccionado && Number(mensajeSeleccionado.id_contacto) === Number(id)) {
      mensajeSeleccionado.leido = leido;
      actualizarBotonMensaje();
    }
    renderMensajes();
    showToast(leido ? 'Mensaje marcado como leído.' : 'Mensaje marcado como pendiente.');
    return true;
  } catch (error) {
    showToast('No se pudo actualizar el mensaje: ' + error.message, 'danger');
    return false;
  }
}
// FIN FN: marcarMensaje

// INICIO FN: marcarLeidoDirecto
async function marcarLeidoDirecto(id) {
  await marcarMensaje(id, true);
}
// FIN FN: marcarLeidoDirecto

// INICIO FN: marcarMensajeLeido
async function marcarMensajeLeido() {
  if (!mensajeSeleccionado) return;
  await marcarMensaje(mensajeSeleccionado.id_contacto, !mensajeSeleccionado.leido);
}
// FIN FN: marcarMensajeLeido

// INICIO FN: renderPromosProductos
// Muestra en Promociones los productos que tienen descuento en MySQL, para que
// el administrador vea las ofertas junto a los cupones del carrusel.
function renderPromosProductos() {
  const tabla = document.getElementById('promosProductosTable');
  if (!tabla) return;

  const ofertas = products.filter((p) => Number(p.descuento) > 0);
  tabla.innerHTML = ofertas.length ? ofertas.map((p) => `
    <tr>
      <td>${p.img
        ? `<img src="${escaparHtml(p.img)}" alt="${escaparHtml(p.name)}" style="width:56px;height:44px;object-fit:cover;border-radius:6px;border:1px solid var(--color-borde);" />`
        : '<span class="text-muted" style="font-size:.75rem;">Sin imagen</span>'}</td>
      <td><strong>${escaparHtml(p.name)}</strong></td>
      <td><span class="badge bg-light text-secondary border">${escaparHtml(p.cat)}</span></td>
      <td><strong>$${Number(p.price || 0).toLocaleString('es-CO')}</strong></td>
      <td><span class="badge" style="background:var(--color-acento);color:var(--color-negro);">-${p.descuento}%</span></td>
      <td><span class="${p.stock <= 15 ? 'text-danger' : 'text-success'} fw-bold">${p.stock}</span></td>
      <td><span class="badge ${p.activo ? 'estado-activo' : 'estado-inactivo'}">${p.activo ? 'Activo' : 'Inactivo'}</span></td>
      <td>
        <button class="btn-icon me-1" onclick="editProduct('${p.id}')" title="Editar oferta"><i class="bi bi-pencil text-primary"></i></button>
        <button class="btn-icon" onclick="toggleProductoEstado('${p.id}', ${p.activo})" title="Activar o desactivar"><i class="bi bi-${p.activo ? 'pause' : 'play'}-fill ${p.activo ? 'text-primary' : 'text-secondary'}"></i></button>
      </td>
    </tr>`).join('') : '<tr><td colspan="8" class="text-center text-muted py-4">Todavía no hay productos con oferta. Edita un producto y asígnale un descuento.</td></tr>';
}
// FIN FN: renderPromosProductos

// INICIO FN: renderPromos
function renderPromos() {
  const q = (document.getElementById('promoSearch')?.value || '').toLowerCase();
  const list = promos.filter((p) => {
    if (q && !(p.code.toLowerCase().includes(q) || (p.desc || '').toLowerCase().includes(q))) return false;
    return true;
  });

  document.getElementById('promosTable').innerHTML = list.length ? list.map(p => `
    <tr>
      <td>${p.img
        ? `<img src="${p.img}" alt="Imagen de ${p.code}" style="width:72px;height:44px;object-fit:cover;border-radius:6px;border:1px solid var(--color-borde);" />`
        : '<span class="text-muted" style="font-size:.75rem;">Sin imagen</span>'}</td>
      <td><strong style="font-family:monospace;color:var(--color-primario);">${p.code}</strong></td>
      <td style="font-size:.85rem;">${p.desc}</td>
      <td><span class="badge bg-light text-dark border">${p.pct}%</span></td>
      <td style="font-size:.83rem;">${p.date}</td>
      <td style="font-size:.83rem;">${p.used}/${p.uses}</td>
      <td><span class="badge" style="background:${p.active?'var(--color-exito);color:var(--color-blanco)':'var(--color-gris-suave);color:var(--color-negro)'};border-radius:20px;">${p.active?'Activa':'Inactiva'}</span></td>
      <td>
        <button class="btn-icon me-1" onclick="editPromo(${p.id})" title="Editar oferta e imagen del carrusel"><i class="bi bi-pencil text-primary"></i></button>
        <button class="btn-icon me-1" onclick="togglePromo(${p.id})" title="Activar o desactivar"><i class="bi bi-${p.active?'pause':'play'}-fill text-primary"></i></button>
        <button class="btn-icon" onclick="confirmDelete('promo',${p.id})" title="Eliminar"><i class="bi bi-trash" style="color:var(--color-negro);"></i></button>
      </td>
    </tr>`).join('') : '<tr><td colspan="8" class="text-center text-muted py-4">No hay promociones que coincidan con el filtro</td></tr>';

  renderPromosProductos();
}
// FIN FN: renderPromos

// INICIO FN: openPromoModal
function openPromoModal(promo = null) {
  editingPromo = promo;
  document.getElementById('promoModalTitle').textContent = promo ? 'Editar Promoción' : 'Nueva Promoción';
  document.getElementById('promo-code').value = promo ? promo.code : '';
  document.getElementById('promo-desc').value = promo ? (promo.desc || '') : '';
  document.getElementById('promo-pct').value = promo ? promo.pct : 10;
  document.getElementById('promo-uses').value = promo ? promo.uses : 100;
  const campoFecha = document.getElementById('promo-date');
  campoFecha.min = promo ? '' : new Date().toISOString().slice(0, 10);
  campoFecha.value = promo ? (promo.date || '') : '';
  document.getElementById('promo-imagen').value = '';

  const vistaPrevia = document.getElementById('promo-imagen-actual');
  const imagenPrevia = document.getElementById('promo-imagen-preview');
  if (promo?.img) {
    imagenPrevia.src = promo.img;
    vistaPrevia.classList.remove('d-none');
  } else {
    imagenPrevia.removeAttribute('src');
    vistaPrevia.classList.add('d-none');
  }

  new bootstrap.Modal(document.getElementById('promoModal')).show();
}
// FIN FN: openPromoModal

// INICIO FN: editPromo
function editPromo(id) {
  const promo = promos.find(x => x.id === id);
  if (!promo) { showToast('Promoción no encontrada', 'danger'); return; }
  openPromoModal(promo);
}
// FIN FN: editPromo

// INICIO FN: savePromo
async function savePromo() {
  const code=document.getElementById('promo-code').value.trim().toUpperCase();
  const desc=document.getElementById('promo-desc').value.trim();
  const pct=parseInt(document.getElementById('promo-pct').value, 10);
  const date=document.getElementById('promo-date').value;
  const uses=parseInt(document.getElementById('promo-uses').value, 10);
  const imagen=document.getElementById('promo-imagen').files[0];

  if(!code||!desc||!date){showToast('Completa todos los campos','danger');return;}
  if(!Number.isFinite(pct)||pct<1||pct>100){showToast('El descuento debe ser entre 1% y 100%','danger');return;}
  if(!Number.isFinite(uses)||uses<1){showToast('El límite de usos debe ser mayor a 0','danger');return;}

  try {
    const formulario = new FormData();
    formulario.append('nombre', code);
    formulario.append('descripcion', desc);
    formulario.append('descuento', pct);
    formulario.append('fecha_fin', date);
    formulario.append('limite_uso', uses);
    // Al editar se envía el estado explícitamente: sin él, la API lo invierte.
    if (editingPromo) formulario.append('estado', editingPromo.active ? 'activo' : 'inactivo');
    if (imagen) formulario.append('imagen', imagen);

    const data = editingPromo
      ? await apiPromociones(`/api/promociones/${editingPromo.id}`, { method: 'PUT', body: formulario })
      : await apiPromociones('/api/promociones', { method: 'POST', body: formulario });

    showToast(data.mensaje || (editingPromo ? 'Promoción actualizada ✅' : 'Promoción creada correctamente ✅'));
    bootstrap.Modal.getInstance(document.getElementById('promoModal')).hide();
    editingPromo = null;

    // La imagen elegida queda guardada en MySQL y el inicio se refresca al instante.
    promosCargados = false;
    await cargarPromos();
    notificarPromocionesActualizadas();
  } catch (error) {
    showToast(`No se pudo ${editingPromo ? 'actualizar' : 'crear'} la promoción: ` + error.message, 'danger');
  }
}
// FIN FN: savePromo

// INICIO FN: togglePromo
async function togglePromo(id) {
  const p = promos.find(x => x.id === id);
  if (!p) return;
  p.active = !p.active;
  showToast(`Promoción ${p.active?'activada':'desactivada'}`);
  try {
    await apiPromociones(`/api/promociones/${p.id}`, {
      method: 'PUT',
      body: JSON.stringify({ activo: p.active })
    });
  } catch (error) {
    // Revertir optimísticamente si falla la API
    p.active = !p.active;
    showToast('No se pudo actualizar el estado: ' + error.message, 'danger');
  }
  renderPromos();
  notificarPromocionesActualizadas();
}
// FIN FN: togglePromo

// FIN BLOQUE: MENSAJES DE CONTACTO
// INICIO BLOQUE: DELETE
// INICIO FN: confirmDelete
function confirmDelete(type, id) {
  document.getElementById('deleteMsg').textContent = `¿Seguro que deseas eliminar este ${type}? Esta acción no se puede deshacer.`;

  deleteCallback = async () => {
    const boton = document.getElementById('confirmDeleteBtn');
    boton.disabled = true;

    try {
      if (type === 'usuario') {
        // Eliminación real en MySQL. El backend rechaza el borrado si hay pedidos asociados.
        const data = await apiUsuarios(`${API_USUARIOS}/${id}`, { method: 'DELETE' });
        bootstrap.Modal.getInstance(document.getElementById('deleteModal')).hide();
        showToast(data.mensaje || 'Usuario eliminado correctamente');
        usuariosCargados = false;
        await cargarUsuarios(true);
        return;
      }

      if (type === 'producto') {
        try {
          const data = await fetch(`/api/productos/${id}`, {
            method: 'DELETE',
            headers: {
              'Content-Type': 'application/json',
              ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {})
            }
          });
          const result = await data.json();
          if (!data.ok || result.success === false) {
            throw new Error(result.error || 'Error al eliminar');
          }
          showToast('Producto eliminado correctamente');
          bootstrap.Modal.getInstance(document.getElementById('deleteModal')).hide();
        } catch (error) {
          showToast('No se pudo eliminar el producto: ' + error.message, 'danger');
        }
        // Recargar productos desde la BD y avisar al inicio/cliente.
        productosCargados = false;
        await cargarProductos(true);
        notificarProductosActualizados();
        return;
      }
      if (type === 'promo') {
        try {
          const data = await apiPromociones(`/api/promociones/${id}`, { method: 'DELETE' });
          showToast(data.mensaje || 'Promoción eliminada permanentemente de la BD');
        } catch (error) {
          showToast('No se pudo eliminar la promoción: ' + error.message, 'danger');
        }
        bootstrap.Modal.getInstance(document.getElementById('deleteModal'))?.hide();
        // Recargar desde la BD para reflejar el delete físico
        promosCargados = false;
        await cargarPromos();
        notificarPromocionesActualizadas();
        return;
      }

      showToast(`${type.charAt(0).toUpperCase()+type.slice(1)} eliminado correctamente`,'warning');
      bootstrap.Modal.getInstance(document.getElementById('deleteModal')).hide();
    } catch (error) {
      showToast('No se pudo eliminar: ' + error.message, 'danger');
    } finally {
      boton.disabled = false;
    }
  };

  document.getElementById('confirmDeleteBtn').onclick = deleteCallback;
  new bootstrap.Modal(document.getElementById('deleteModal')).show();
}
// FIN FN: confirmDelete

// FIN BLOQUE: DELETE
// INICIO BLOQUE: REPORTES
// INICIO FN: renderReportes
function renderReportes() {
  const top = resumen?.topProductos || [];
  const contenedorTop = document.getElementById('topProductsChart');
  if (contenedorTop) {
    const maximo = Math.max(...top.map((p) => Number(p.cantidad || 0)), 0) || 1;
    contenedorTop.innerHTML = top.length ? top.map((p) => {
      const cantidad = Number(p.cantidad || 0);
      const pct = Math.max(4, Math.round(cantidad / maximo * 100));
      return `
        <div class="mb-3">
          <div class="d-flex justify-content-between mb-1"><small class="fw-bold">${escaparHtml(p.nombre)}</small><small class="text-muted">${cantidad} uds · ${dinero(p.subtotal)}</small></div>
          <div style="background:var(--color-gris-suave);border-radius:8px;height:8px;"><div style="width:${pct}%;background:var(--color-primario);border-radius:8px;height:100%;transition:width .6s;"></div></div>
        </div>`;
    }).join('') : '<p class="text-muted mb-0" style="font-size:.85rem;">Aún no hay productos vendidos. El ranking aparecerá aquí cuando se registren pedidos.</p>';
  }

  const cats = resumen?.ventasPorCategoria || [];
  const contenedorCats = document.getElementById('catChart');
  if (contenedorCats) {
    const total = cats.reduce((suma, c) => suma + Number(c.total || 0), 0);
    const colors = ['var(--color-primario)', 'var(--color-exito)', 'var(--color-acento)', 'var(--color-negro)', 'var(--color-gris)'];
    const conPorcentaje = cats.map((c, i) => ({
      nombre: c.categoria,
      total: Number(c.total || 0),
      pct: total ? Math.round(Number(c.total || 0) / total * 100) : 0,
      color: colors[i % colors.length],
    }));

    contenedorCats.innerHTML = conPorcentaje.length ? `
      <div class="d-flex flex-wrap gap-2 mb-3">${conPorcentaje.map((c) => `<span class="badge" style="background:${c.color};font-size:.78rem;padding:5px 12px;">${escaparHtml(c.nombre)} ${c.pct}%</span>`).join('')}</div>`
      + conPorcentaje.map((c) => `
        <div class="mb-2">
          <div class="d-flex justify-content-between mb-1"><small class="fw-bold" style="color:${c.color}">${escaparHtml(c.nombre)}</small><small class="text-muted">${dinero(c.total)} · ${c.pct}%</small></div>
          <div style="background:var(--color-gris-suave);border-radius:8px;height:8px;"><div style="width:${c.pct}%;background:${c.color};border-radius:8px;height:100%;"></div></div>
        </div>`).join('') : '<p class="text-muted mb-0" style="font-size:.85rem;">Aún no hay ventas por categoría. Aparecerán aquí cuando se registren pedidos.</p>';
  }

  renderResumenMes();
}
// FIN FN: renderReportes

// INICIO FN: renderResumenMes
function renderResumenMes() {
  const datos = resumen?.resumenMes || {};
  ponerTexto('ventasMesValue', dinero(datos.ventas ?? 0));
  ponerTexto('pedidosMesValue', Number(datos.pedidos ?? 0));
  ponerTexto('ticketPromedioValue', dinero(datos.ticketPromedio ?? 0));
  ponerTexto('clientesMesValue', Number(datos.clientesNuevos ?? 0));
}
// FIN FN: renderResumenMes

// INICIO FN: renderGraficoVentas
function renderGraficoVentas() {
  const chart = document.getElementById('chart');
  const labels = document.getElementById('chartLabels');
  if (!chart || !labels) return;

  const nombresDia = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const porFecha = new Map(
    (resumen?.ultimos7Dias || []).map((fila) => [String(fila.dia || '').slice(0, 10), Number(fila.total || 0)])
  );
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const serie = [];
  for (let i = 6; i >= 0; i -= 1) {
    const fecha = new Date(hoy);
    fecha.setDate(hoy.getDate() - i);
    const clave = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
    serie.push({
      clave,
      etiqueta: nombresDia[fecha.getDay()],
      total: porFecha.get(clave) || 0,
      esHoy: i === 0,
    });
  }

  const maximo = Math.max(...serie.map((dia) => dia.total), 0);
  chart.innerHTML = serie.map((dia) => `
    <div class="bar ${dia.esHoy ? 'today' : ''}" style="height:${maximo ? Math.round(dia.total / maximo * 100) : 0}%;" title="${dia.clave}: ${dinero(dia.total)}"></div>`).join('');
  labels.innerHTML = serie.map((dia) => `<span>${dia.etiqueta}</span>`).join('');

  const mejor = maximo ? serie.find((dia) => dia.total === maximo) : null;
  ponerTexto('mejorDiaValue', mejor ? `${mejor.etiqueta} (${dinero(mejor.total)})` : '—');
  ponerTexto('promedioDiarioValue', dinero(serie.reduce((suma, dia) => suma + dia.total, 0) / 7));
}
// FIN FN: renderGraficoVentas

// FIN BLOQUE: REPORTES
// INICIO BLOQUE: CHART TOOLTIPS
// Delegación: las barras se dibujan con datos reales, después de este script.
document.addEventListener('mouseover', (evento) => {
  const barra = evento.target.closest && evento.target.closest('.mini-chart .bar');
  if (!barra || document.getElementById('chartTip')) return;
  const tip = document.createElement('div');
  tip.id = 'chartTip';
  tip.style.cssText = 'position:absolute;background:var(--color-negro);color:var(--color-blanco);padding:4px 8px;border-radius:6px;font-size:.72rem;font-weight:700;pointer-events:none;z-index:999;white-space:nowrap;bottom:100%;left:0;';
  tip.textContent = barra.title;
  barra.style.position = 'relative';
  barra.appendChild(tip);
});
document.addEventListener('mouseout', (evento) => {
  const barra = evento.target.closest && evento.target.closest('.mini-chart .bar');
  if (barra) {
    const tip = document.getElementById('chartTip');
    if (tip) tip.remove();
  }
});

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

// FIN BLOQUE: CHART TOOLTIPS
// INICIO BLOQUE: SESIÓN: MOSTRAR DATOS DEL USUARIO
// INICIO FN: aplicarSesionUsuario
function aplicarSesionUsuario(usuario = window.usuarioActual) {
  if (!usuario) return;
  const inicial = (usuario.nombre_completo || '?').trim().charAt(0).toUpperCase();
  const primerNombre = (usuario.nombre_completo || '').trim().split(' ')[0];
  const topbarAvatar = document.getElementById('topbarAvatar');
  if (topbarAvatar) {
    if (usuario.foto_perfil) {
      topbarAvatar.style.backgroundImage = `url("${usuario.foto_perfil}")`;
      topbarAvatar.style.backgroundSize = 'cover';
      topbarAvatar.style.backgroundPosition = 'center';
      topbarAvatar.textContent = '';
    } else {
      topbarAvatar.style.backgroundImage = '';
      topbarAvatar.textContent = inicial;
    }
  }
  const topbarUserName = document.getElementById('topbarUserName');
  if (topbarUserName) topbarUserName.textContent = primerNombre || 'Admin';
}
// FIN FN: aplicarSesionUsuario

// El menú de perfil avisa cuando se guardan cambios.
window.addEventListener('perfil:actualizado', (evento) => {
  aplicarSesionUsuario(evento.detail);
});

// Los cambios de estado se ven al instante también en el dashboard y reportes.
window.addEventListener('admin:recargar-datos', recargarDatosAdmin);
window.addEventListener('storage', recargarDatosAdmin);
window.addEventListener('focus', recargarDatosAdmin);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) recargarDatosAdmin();
});

// INIT: valores en cero hasta que llegan los datos reales de MySQL.
aplicarSesionUsuario();
renderDashProducts();
actualizarContadoresDashboard();
renderGraficoVentas();
renderReportes();
cargarResumen();
cargarPedidos();
// Carga la bandeja para mostrar el contador de mensajes sin leer en el menú.
cargarMensajes();

const parametrosIniciales = new URLSearchParams(window.location.search);
aplicarRutaAdmin(
  parametrosIniciales.get('tab') || 'dashboard',
  parametrosIniciales.get('filtro') || ''
);

// FIN BLOQUE: SESIÓN: MOSTRAR DATOS DEL USUARIO