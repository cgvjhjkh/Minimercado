import { useEffect, useRef } from 'react';
import * as bootstrap from 'bootstrap';
import { API_BASE, leerSesion } from '../../lib/api';
import { initAuthUI } from '../../lib/auth';
import { getToken, setUser } from '../../lib/auth-token';
import { PRODUCTOS_FOTOS } from '../../lib/catalogoFotos';
import { OFERTAS_FOTOS, esProductoOferta } from '../../lib/ofertasFotos';
import html from './Inicio.html?raw';
import './Inicio.css';

// Cada categoría usa una foto real de sus propios productos. El catálogo local
// de /fotos se usa como respaldo cuando MySQL todavía no tiene productos activos.
const IMAGEN_POR_DEFECTO = '/fotos/Frutas_y_Verduras/Manzana_Golden_Delicious/manzana_golden_delicious.jpg';

const CATEGORIA_EQUIVALENTE = {
  Frutas: 'Frutas y Verduras',
  'Frutas y Verduras': 'Frutas y Verduras',
  Lácteos: 'Lácteos y Refrescos',
  'Lácteos y Refrescos': 'Lácteos y Refrescos',
  Limpieza: 'Aseo',
  Aseo: 'Aseo',
  Panadería: 'Mercado',
  Carnes: 'Carnes',
  Carne: 'Carnes',
  Bebidas: 'Bebidas',
  Alimentos: 'Mercado',
  Snacks: 'Dulces',
  Dulces: 'Dulces',
  Mercado: 'Mercado',
};

const IMAGENES_CATEGORIAS = Object.fromEntries(
  Object.entries(CATEGORIA_EQUIVALENTE).map(([nombre, categoria]) => {
    const producto = PRODUCTOS_FOTOS.find((item) => item.cat === categoria);
    return [nombre, producto ? producto.img : IMAGEN_POR_DEFECTO];
  })
);

// El catálogo público se guarda aquí para poder volver a dibujarlo cada vez que
// el administrador activa, desactiva o edita un producto en MySQL.
let catalogoBD = [];
let cargandoCatalogo = false;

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

// INICIO FN: formatearDescuento
function formatearDescuento(valor) {
  const numero = Number(valor || 0);
  if (!Number.isFinite(numero)) return '0';
  return numero.toLocaleString('es-CO', { maximumFractionDigits: 0 });
}
// FIN FN: formatearDescuento

// INICIO FN: numeroSeguro
function numeroSeguro(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
}
// FIN FN: numeroSeguro

// Valores permitidos para completar productos que llegan sin precio desde MySQL.
const PRECIOS_COMPLETAR = [2400, 4200, 8900, 16500, 7800];

// INICIO FN: normalizarTexto
function normalizarTexto(valor) {
  return String(valor == null ? '' : valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
}
// FIN FN: normalizarTexto

// INICIO FN: precioConRespaldo
function precioConRespaldo(valor, nombre) {
  const numero = numeroSeguro(valor);
  if (numero > 0) return numero;
  // Se asigna un valor numérico estable de la lista permitida.
  const clave = normalizarTexto(nombre);
  const indice = [...clave].reduce((suma, caracter) => suma + caracter.charCodeAt(0), 0)
    % PRECIOS_COMPLETAR.length;
  return PRECIOS_COMPLETAR[indice];
}
// FIN FN: precioConRespaldo

// INICIO FN: urlImagen
function urlImagen(valor) {
  if (!valor) return IMAGEN_POR_DEFECTO;
  const texto = String(valor).trim();
  if (!texto) return IMAGEN_POR_DEFECTO;
  if (/^https?:\/\//i.test(texto) || texto.startsWith('/')) return texto;
  return `/img/${texto}`;
}
// FIN FN: urlImagen

// INICIO FN: normalizarProducto
function normalizarProducto(producto) {
  const nombre = String(producto.nombre ?? producto.name ?? '');
  // Nunca se deja el precio vacío: si MySQL no lo trae se usa un valor permitido.
  const precioBase = precioConRespaldo(producto.precio_venta ?? producto.precio, nombre);
  const descuento = Math.min(100, Math.max(0, numeroSeguro(producto.descuento ?? producto.discount)));
  // `precio_venta` es el precio de lista y el descuento de MySQL se aplica al
  // cobrar, así que la tarjeta muestra el mismo precio final que el pedido.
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
    activo,
  };
}
// FIN FN: normalizarProducto

// Catálogo de respaldo con las fotos reales de frontend/public/fotos.
// INICIO FN: catalogoDesdeFotos
function catalogoDesdeFotos() {
  // El catálogo local usa "price"; normalizarProducto lee "precio".
  return PRODUCTOS_FOTOS.map((producto) => normalizarProducto({
    ...producto,
    precio: producto.price,
    activo: true,
  }));
}
// FIN FN: catalogoDesdeFotos

// El apartado «Ofertas» debe mostrar siempre los tres productos de las fotos,
// aunque MySQL no los tenga cargados todavía. No se duplican: se comparan por nombre.
// INICIO FN: conOfertasLocales
function conOfertasLocales(lista) {
  const faltantes = catalogoDesdeFotos().filter((oferta) => {
    if (!esProductoOferta(oferta.name)) return false;
    const buscado = normalizarTexto(oferta.name);
    return !lista.some((producto) => normalizarTexto(producto.name) === buscado);
  });
  return faltantes.length ? [...lista, ...faltantes] : lista;
}
// FIN FN: conOfertasLocales

// INICIO FN: productosVisibles
function productosVisibles() {
  return catalogoBD.filter((producto) => producto.activo);
}
// FIN FN: productosVisibles

// INICIO FN: tarjetaProducto
function tarjetaProducto(producto) {
  const nombre = escaparHtml(producto.name);
  const categoria = escaparHtml(producto.cat);
  const esOferta = Number(producto.discount) > 0 || esProductoOferta(producto.name);
  const precioNumero = Number(producto.price || 0);
  const precio = precioNumero.toLocaleString('es-CO');
  const precioHtml = precioNumero > 0
    ? `<span class="font-serif fw-bold text-dark fs-5">$${precio}</span>`
    : '<span class="producto-precio-consultar fw-semibold">Precio en tienda</span>';
  const precioAnterior = producto.oldPrice && precioNumero > 0
    ? `<span class="text-muted text-decoration-line-through small">$${Number(producto.oldPrice).toLocaleString('es-CO')}</span>`
    : '';

  return `
    <div class="col-6 col-md-4 col-xl-3">
      <div class="product-card card h-100 bg-white rounded-3 overflow-hidden">
        <div class="producto-img-wrap position-relative d-flex align-items-center justify-content-center w-100">
          <img src="${escaparHtml(producto.img)}" alt="${nombre}" loading="lazy" />
          ${producto.discount > 0 ? `<span class="discount-badge badge rounded-pill fw-bold py-1 px-2" style="font-size:0.72rem;">-${formatearDescuento(producto.discount)}%</span>` : ''}
        </div>
        <div class="card-body p-3 d-flex flex-column justify-content-between">
          <div>
            <h5 class="card-title fs-6 fw-bold text-dark mb-1">${nombre}</h5>
            <p class="card-text text-muted small mb-2">${categoria}</p>
            <div class="d-flex align-items-center flex-wrap gap-2 mb-2">
              ${precioHtml}
              ${precioAnterior}
            </div>
            ${esOferta ? '<span class="badge-oferta-catalogo">OFERTA</span>' : ''}
          </div>
          <button type="button" class="btn btn-outline-ink w-100 py-2 rounded-2 text-sm" onclick="pedirLogin()">Agregar</button>
        </div>
      </div>
    </div>`;
}
// FIN FN: tarjetaProducto

// INICIO FN: renderizarCategorias
function renderizarCategorias(visibles) {
  const grid = document.getElementById('categoriasGrid');
  if (!grid) return;

  const nombres = [...new Set(visibles.map((producto) => producto.cat).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es'));

  if (!nombres.length) {
    grid.innerHTML = '<div class="col-12 text-muted">No hay categorías activas por ahora.</div>';
    return;
  }

  const categoriaActiva = document.getElementById('filtroCategoria')?.value || '';
  const imagenCategoria = (nombre) => {
    const conFoto = visibles.find((producto) => producto.cat === nombre && producto.img && producto.img !== IMAGEN_POR_DEFECTO);
    return conFoto ? conFoto.img : (IMAGENES_CATEGORIAS[nombre] || IMAGEN_POR_DEFECTO);
  };

  const botonTodos = `
        <div class="col">
          <button type="button" onclick="verCategoria('')" class="cat-item d-flex flex-column align-items-center gap-2${categoriaActiva ? '' : ' cat-item-activo'}" aria-pressed="${categoriaActiva ? 'false' : 'true'}">
            <div class="cat-circle cat-circle-todos bg-white rounded-circle d-flex align-items-center justify-content-center overflow-hidden">
              <i class="bi bi-grid-3x3-gap-fill" aria-hidden="true"></i>
            </div>
            <span class="small fw-medium text-dark w-100 text-center cat-nombre">Todos</span>
          </button>
        </div>`;

  const botones = nombres.map((nombre) => {
    const activa = categoriaActiva === nombre;
    return `
        <div class="col">
          <button type="button" onclick="verCategoria(${JSON.stringify(nombre).replace(/"/g, '&quot;')})" class="cat-item d-flex flex-column align-items-center gap-2${activa ? ' cat-item-activo' : ''}" aria-pressed="${activa ? 'true' : 'false'}">
            <div class="cat-circle bg-white rounded-circle d-flex align-items-center justify-content-center overflow-hidden">
              <img src="${escaparHtml(imagenCategoria(nombre))}" alt="${escaparHtml(nombre)}" loading="lazy" class="w-100 h-100 rounded-circle object-fit-cover">
            </div>
            <span class="small fw-medium text-dark w-100 text-center cat-nombre">${escaparHtml(nombre)}</span>
          </button>
        </div>`;
  });

  grid.innerHTML = botonTodos + botones.join('');
}
// FIN FN: renderizarCategorias

// Las opciones del selector de categorías salen de los productos activos de MySQL.
// INICIO FN: renderizarFiltroCategorias
function renderizarFiltroCategorias(visibles) {
  const selector = document.getElementById('filtroCategoria');
  if (!selector) return;

  const seleccionActual = selector.value;
  const nombres = [...new Set(visibles.map((producto) => producto.cat).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'es'));

  selector.innerHTML = [
    '<option value="">Todas las categorías</option>',
    ...nombres.map((nombre) => `<option value="${escaparHtml(nombre)}">${escaparHtml(nombre)}</option>`),
  ].join('');

  selector.value = nombres.includes(seleccionActual) ? seleccionActual : '';
}
// FIN FN: renderizarFiltroCategorias

// INICIO FN: renderizarCatalogo
function renderizarCatalogo() {
  const visibles = productosVisibles();
  renderizarFiltroCategorias(visibles);
  renderizarCategorias(visibles);

  const busqueda = (document.getElementById('buscarCatalogo')?.value || '').trim().toLocaleLowerCase('es');
  const categoria = document.getElementById('filtroCategoria')?.value || '';
  const soloOfertas = Boolean(document.getElementById('filtroOfertas')?.checked);
  const orden = document.getElementById('ordenCatalogo')?.value || 'relevancia';

  // Todos los filtros se combinan entre sí sobre la misma lista de MySQL.
  const catalogoFiltrado = visibles.filter((producto) => {
    if (busqueda && !`${producto.name} ${producto.cat}`.toLocaleLowerCase('es').includes(busqueda)) return false;
    if (categoria && producto.cat !== categoria) return false;
    // El apartado de ofertas muestra únicamente los tres productos definidos.
    if (soloOfertas && !esProductoOferta(producto.name) && !(Number(producto.discount) > 0)) return false;
    return true;
  });

  if (orden === 'nombre') {
    catalogoFiltrado.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  } else if (orden === 'precio-asc') {
    catalogoFiltrado.sort((a, b) => a.price - b.price);
  } else if (orden === 'precio-desc') {
    catalogoFiltrado.sort((a, b) => b.price - a.price);
  } else if (orden === 'descuento') {
    catalogoFiltrado.sort((a, b) => b.discount - a.discount || a.price - b.price);
  }

  const hayFiltros = Boolean(busqueda || categoria || soloOfertas || orden !== 'relevancia');
  const gridCatalogo = document.getElementById('catalogoCompletoGrid');
  if (gridCatalogo) {
    gridCatalogo.innerHTML = catalogoFiltrado.length
      ? catalogoFiltrado.map(tarjetaProducto).join('')
      : hayFiltros
        ? '<div class="col-12 text-muted">No hay productos que coincidan con los filtros. Prueba con otros filtros o limpia la búsqueda.</div>'
        : '<div class="col-12 text-muted">No hay productos activos por ahora.</div>';
  }

  const contador = document.getElementById('catalogoContador');
  if (contador) {
    contador.textContent = hayFiltros
      ? `${catalogoFiltrado.length} ${catalogoFiltrado.length === 1 ? 'resultado' : 'resultados'} de ${visibles.length}`
      : `${visibles.length} ${visibles.length === 1 ? 'producto disponible' : 'productos disponibles'}`;
  }
}
// FIN FN: renderizarCatalogo

// INICIO FN: cargarProductos
async function cargarProductos() {
  if (cargandoCatalogo) return;
  cargandoCatalogo = true;

  try {
    const respuesta = await fetch(`${API_BASE}/api/productos`, { cache: 'no-store' });
    if (!respuesta.ok) throw new Error(`Error ${respuesta.status}`);

    const datos = await respuesta.json();
    const desdeBD = (datos.productos || datos.data || [])
      .map(normalizarProducto)
      .filter((producto) => producto.activo);

    // Si MySQL no tiene productos activos, se muestran las fotos reales del
    // proyecto para que el catálogo no quede vacío. Las ofertas siempre están.
    catalogoBD = conOfertasLocales(desdeBD.length ? desdeBD : catalogoDesdeFotos());
    renderizarCatalogo();
  } catch (error) {
    console.warn('No se pudo cargar el catálogo desde la base de datos:', error);
    catalogoBD = catalogoDesdeFotos();
    renderizarCatalogo();
  } finally {
    cargandoCatalogo = false;
  }
}
// FIN FN: cargarProductos

// INICIO FN: fechaLegible
function fechaLegible(valor) {
  if (!valor) return '';
  const texto = String(valor).slice(0, 10);
  const fecha = new Date(`${texto}T12:00:00`);
  if (Number.isNaN(fecha.getTime())) return texto;
  return fecha.toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });
}
// FIN FN: fechaLegible

// INICIO FN: vigenciaOferta
function vigenciaOferta(promo) {
  const fin = promo.valido_hasta || promo.fecha_fin;
  const partes = [fin ? `Válida hasta el ${fechaLegible(fin)}` : 'Vigencia permanente'];

  if (promo.limite_uso !== null && promo.limite_uso !== undefined && promo.limite_uso !== '') {
    const restantes = Math.max(0, Number(promo.limite_uso) - Number(promo.usos_actuales || 0));
    partes.push(`${restantes} usos disponibles`);
  }

  return partes.join(' · ');
}
// FIN FN: vigenciaOferta

// INICIO FN: ofertasActivas
function ofertasActivas(lista) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  return lista.filter((promo) => {
    const activa = promo.estado
      ? promo.estado === 'activo'
      : promo.activo === 1 || promo.activo === true;
    if (!activa) return false;

    const fin = promo.valido_hasta || promo.fecha_fin;
    if (fin) {
      const fechaFin = new Date(`${String(fin).slice(0, 10)}T23:59:59`);
      if (!Number.isNaN(fechaFin.getTime()) && fechaFin < hoy) return false;
    }

    if (
      promo.limite_uso !== null &&
      promo.limite_uso !== undefined &&
      promo.limite_uso !== '' &&
      Number(promo.usos_actuales || 0) >= Number(promo.limite_uso)
    ) {
      return false;
    }

    return true;
  });
}
// FIN FN: ofertasActivas

// INICIO BLOQUE: CUENTA Y CONTACTO

// Acepta tanto rutas subidas (/uploads/...) como URLs externas (foto de Google).
// INICIO FN: urlAvatar
function urlAvatar(valor) {
  if (!valor) return '';
  const texto = String(valor).trim();
  if (!texto) return '';
  if (/^https?:\/\//i.test(texto) || texto.startsWith('/')) return texto;
  return `${API_BASE}/${texto.replace(/^\/+/, '')}`;
}
// FIN FN: urlAvatar

// INICIO FN: sincronizarCuenta
function sincronizarCuenta(usuario) {
  const foto = urlAvatar(usuario?.foto_perfil);
  const avatar = document.getElementById('cuentaAvatar');
  const icono = document.getElementById('cuentaIcono');
  const texto = document.getElementById('cuentaTexto');

  if (avatar) {
    if (foto) {
      avatar.style.backgroundImage = `url("${foto}")`;
      avatar.classList.remove('d-none');
    } else {
      avatar.style.backgroundImage = '';
      avatar.classList.add('d-none');
    }
  }
  icono?.classList.toggle('d-none', Boolean(foto));
  if (texto) {
    texto.textContent = usuario?.nombre_completo
      ? String(usuario.nombre_completo).trim().split(' ')[0]
      : 'Cuenta';
  }
}
// FIN FN: sincronizarCuenta

// INICIO FN: precargarContacto
function precargarContacto(usuario) {
  if (!usuario) return;
  const nombre = document.getElementById('contactoNombre');
  const correo = document.getElementById('contactoCorreo');
  if (nombre && !nombre.value) nombre.value = usuario.nombre_completo || '';
  if (correo && !correo.value) correo.value = usuario.correo || '';
}
// FIN FN: precargarContacto

// INICIO FN: mostrarEstadoContacto
function mostrarEstadoContacto(tipo, mensaje) {
  const estado = document.getElementById('contactoEstado');
  if (!estado) return;
  estado.className = `alert alert-${tipo} mt-3 mb-0`;
  estado.textContent = mensaje;
}
// FIN FN: mostrarEstadoContacto

// INICIO FN: enviarContacto
async function enviarContacto(evento) {
  evento.preventDefault();
  const formulario = evento.currentTarget;
  if (!formulario.reportValidity()) return;

  const boton = document.getElementById('contactoSubmit');
  const textoOriginal = boton?.innerHTML;
  const datos = new FormData(formulario);
  const mensaje = String(datos.get('mensaje') || '').trim();
  if (mensaje.length < 10) {
    mostrarEstadoContacto('warning', 'Escribe un mensaje de al menos 10 caracteres.');
    return;
  }

  if (boton) {
    boton.disabled = true;
    boton.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Enviando…';
  }
  mostrarEstadoContacto('info', 'Enviando tu mensaje…');

  try {
    const respuesta = await fetch(`${API_BASE}/api/contacto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre: String(datos.get('nombre') || '').trim(),
        correo: String(datos.get('correo') || '').trim(),
        telefono: String(datos.get('telefono') || '').trim(),
        asunto: String(datos.get('asunto') || '').trim(),
        mensaje,
      }),
    });
    const data = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok || !data.success) {
      throw new Error(data.error || `No se pudo enviar el mensaje (${respuesta.status}).`);
    }

    formulario.reset();
    precargarContacto(leerSesion());
    mostrarEstadoContacto(
      'success',
      data.correo_enviado
        ? `${data.mensaje} También enviamos una copia al correo de la tienda.`
        : `${data.mensaje} Quedó registrado en nuestro sistema.`
    );
  } catch (error) {
    mostrarEstadoContacto('danger', error.message || 'No se pudo enviar el mensaje. Intenta de nuevo.');
  } finally {
    if (boton) {
      boton.disabled = false;
      boton.innerHTML = textoOriginal;
    }
  }
}
// FIN FN: enviarContacto

// INICIO FN: Inicio
export default function Inicio() {
  const iniciado = useRef(false);

  useEffect(() => {
    document.title = "Minimercado";
    if (iniciado.current) return;
    iniciado.current = true;
    initAuthUI();
  }, []);

  // La cuenta muestra la foto asociada al correo con el que se inició sesión
  // y el formulario de contacto se precarga con esos datos.
  useEffect(() => {
    const usuarioGuardado = leerSesion();
    sincronizarCuenta(usuarioGuardado);
    precargarContacto(usuarioGuardado);

    const formulario = document.getElementById('contactoForm');
    formulario?.addEventListener('submit', enviarContacto);

    const alActualizar = (evento) => {
      const usuario = evento.detail || leerSesion();
      sincronizarCuenta(usuario);
      precargarContacto(usuario);
    };
    const alCambiarSesion = () => {
      const usuario = leerSesion();
      sincronizarCuenta(usuario);
      precargarContacto(usuario);
    };

    window.addEventListener('perfil:actualizado', alActualizar);
    window.addEventListener('storage', alCambiarSesion);
    window.addEventListener('focus', alCambiarSesion);

    // Si hay sesión, se toma la foto directamente de MySQL (incluye la de Google).
    const token = getToken();
    if (token) {
      fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      })
        .then((respuesta) => (respuesta.ok ? respuesta.json() : null))
        .then((data) => {
          if (!data?.usuario) return;
          setUser(data.usuario);
          sincronizarCuenta(data.usuario);
          precargarContacto(data.usuario);
        })
        .catch(() => { /* se conserva el usuario guardado */ });
    }

    return () => {
      formulario?.removeEventListener('submit', enviarContacto);
      window.removeEventListener('perfil:actualizado', alActualizar);
      window.removeEventListener('storage', alCambiarSesion);
      window.removeEventListener('focus', alCambiarSesion);
    };
  }, []);

  // El catálogo y sus filtros se leen de MySQL y se redibujan cuando el admin
  // publica cambios (storage / focus / visibilidad).
  useEffect(() => {
    window.pedirLogin = () => {
      if (leerSesion()) {
        window.location.href = '/cliente';
        return;
      }
      const modal = document.getElementById('loginmodal');
      if (modal) new bootstrap.Modal(modal).show();
    };

    window.abrirOfertaInicio = (evento, indice) => {
      if (evento) evento.preventDefault();
      if (!leerSesion()) {
        window.pedirLogin();
        return false;
      }
      const oferta = OFERTAS_FOTOS[indice];
      if (!oferta) return false;
      const params = new URLSearchParams();
      if (oferta.producto) params.set('producto', oferta.producto);
      if (oferta.categoria && !oferta.producto) params.set('categoria', oferta.categoria);
      const consulta = params.toString();
      window.location.href = `/cliente${consulta ? `?${consulta}` : ''}`;
      return false;
    };

    // Las categorías filtran el catálogo aquí mismo, sin recargar la página.
    window.verCategoria = (categoria) => {
      const select = document.getElementById('filtroCategoria');
      const ofertas = document.getElementById('filtroOfertas');
      if (!select) return;

      select.value = categoria || '';
      if (ofertas) ofertas.checked = false;
      renderizarCatalogo();

      document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    // «Ver productos en oferta» del carrusel lleva al catálogo ya filtrado.
    window.verOfertasDesdeModal = () => {
      const modal = document.getElementById('ofertasModal');
      const instancia = modal ? bootstrap.Modal.getInstance(modal) : null;
      if (instancia) instancia.hide();
      setTimeout(() => window.activarFiltroOfertas(), 250);
    };

    window.limpiarFiltrosCatalogo = () => {
      const buscar = document.getElementById('buscarCatalogo');
      const categoria = document.getElementById('filtroCategoria');
      const ofertas = document.getElementById('filtroOfertas');
      const orden = document.getElementById('ordenCatalogo');
      if (buscar) buscar.value = '';
      if (categoria) categoria.value = '';
      if (ofertas) ofertas.checked = false;
      if (orden) orden.value = 'relevancia';
      renderizarCatalogo();
    };

    // El enlace «Ofertas» del menú activa el filtro dentro del catálogo.
    window.activarFiltroOfertas = () => {
      const buscar = document.getElementById('buscarCatalogo');
      const categoria = document.getElementById('filtroCategoria');
      const ofertas = document.getElementById('filtroOfertas');
      if (buscar) buscar.value = '';
      if (categoria) categoria.value = '';
      if (ofertas) ofertas.checked = true;
      renderizarCatalogo();

      document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      const menu = document.getElementById('menuPrincipal');
      if (menu?.classList.contains('show')) bootstrap.Collapse.getInstance(menu)?.hide();
    };

    cargarProductos();

    // Filtros combinables del catálogo de MySQL.
    const alFiltrar = () => renderizarCatalogo();
    const buscar = document.getElementById('buscarCatalogo');
    const categoria = document.getElementById('filtroCategoria');
    const ofertas = document.getElementById('filtroOfertas');
    const orden = document.getElementById('ordenCatalogo');

    buscar?.addEventListener('input', alFiltrar);
    categoria?.addEventListener('change', alFiltrar);
    ofertas?.addEventListener('change', alFiltrar);
    orden?.addEventListener('change', alFiltrar);

    const recargar = () => cargarProductos();
    window.addEventListener('storage', recargar);
    window.addEventListener('focus', recargar);
    window.addEventListener('productos:actualizados', recargar);
    document.addEventListener('visibilitychange', recargar);

    return () => {
      buscar?.removeEventListener('input', alFiltrar);
      categoria?.removeEventListener('change', alFiltrar);
      ofertas?.removeEventListener('change', alFiltrar);
      orden?.removeEventListener('change', alFiltrar);
      window.removeEventListener('storage', recargar);
      window.removeEventListener('focus', recargar);
      window.removeEventListener('productos:actualizados', recargar);
      document.removeEventListener('visibilitychange', recargar);
      delete window.pedirLogin;
      delete window.verCategoria;
      delete window.verOfertasDesdeModal;
      delete window.activarFiltroOfertas;
      delete window.limpiarFiltrosCatalogo;
    };
  }, []);

  // Carrusel de ofertas con imágenes reales de fotos/Ofertas.
  useEffect(() => {
    const slides = document.getElementById('ofertasSlides');
    const indicadores = document.getElementById('ofertasIndicators');
    const cuerpoModal = document.getElementById('ofertasModalBody');
    if (!slides || !indicadores) return undefined;

    const construirUrlOferta = (oferta) => {
      if (!leerSesion()) return '#';
      const params = new URLSearchParams();
      if (oferta.producto) params.set('producto', oferta.producto);
      if (oferta.categoria && !oferta.producto) params.set('categoria', oferta.categoria);
      const consulta = params.toString();
      return `/cliente${consulta ? `?${consulta}` : ''}`;
    };

    const enlacesOferta = OFERTAS_FOTOS.map(construirUrlOferta);

    const controles = document.querySelectorAll(
      '#ofertasCarousel .carousel-control-prev, #ofertasCarousel .carousel-control-next'
    );
    controles.forEach((boton) => { boton.style.display = ''; });

    slides.innerHTML = OFERTAS_FOTOS.map((oferta, indice) => `
      <div class="carousel-item${indice === 0 ? ' active' : ''}">
        <a href="${escaparHtml(enlacesOferta[indice])}" class="oferta-enlace" aria-label="Ver ${escaparHtml(oferta.titulo)} en el catálogo" onclick="return window.abrirOfertaInicio(event, ${indice});">
          <img src="${escaparHtml(oferta.img)}" class="d-block w-100 imagen-oferta" alt="${escaparHtml(oferta.titulo)}" />
        </a>
      </div>`).join('');

    indicadores.innerHTML = OFERTAS_FOTOS.map((_, indice) => `
      <button type="button" data-bs-target="#ofertasCarousel" data-bs-slide-to="${indice}" class="${indice === 0 ? 'active' : ''}" ${indice === 0 ? 'aria-current="true"' : ''} aria-label="Oferta ${indice + 1}"></button>
    `).join('');

    if (cuerpoModal) {
      cuerpoModal.innerHTML = `
        <div class="row g-3">
          ${OFERTAS_FOTOS.map((oferta, indice) => `
            <div class="col-12 col-md-6">
              <div class="oferta-item">
                <img src="${escaparHtml(oferta.img)}" alt="" />
                <div class="oferta-item-texto">
                  <span class="badge-oferta">Oferta</span>
                  <h6>${escaparHtml(oferta.titulo)}</h6>
                  <p>${escaparHtml(oferta.texto || 'Oferta de la semana')}</p>
                  <a class="btn btn-sm btn-outline-ink" href="${escaparHtml(enlacesOferta[indice])}" onclick="return window.abrirOfertaInicio(event, ${indice});">Ver producto</a>
                </div>
              </div>
            </div>`).join('')}
        </div>`;
    }

    const elemento = document.getElementById('ofertasCarousel');
    const carrusel = elemento
      ? new bootstrap.Carousel(elemento, { interval: 6000, ride: 'carousel', wrap: true })
      : null;

    const recargarEnlaces = () => {
      OFERTAS_FOTOS.forEach((oferta, indice) => {
        enlacesOferta[indice] = construirUrlOferta(oferta);
      });
    };
    window.addEventListener('storage', recargarEnlaces);
    window.addEventListener('focus', recargarEnlaces);

    return () => {
      window.removeEventListener('storage', recargarEnlaces);
      window.removeEventListener('focus', recargarEnlaces);
      if (carrusel) carrusel.dispose();
    };
  }, []);

  return <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;
}
// FIN FN: Inicio

// FIN BLOQUE: CUENTA Y CONTACTO