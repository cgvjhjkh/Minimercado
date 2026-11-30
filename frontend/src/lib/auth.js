// Lógica de sesión y tokens de autenticación
import * as bootstrap from 'bootstrap';
import { getToken, setToken, removeToken, getUser, setUser, removeUser, hasSession, initSession } from './auth-token';

// Constantes de rutas por rol
export const PAGINA_POR_ROL = {
    cliente: '/cliente',
    empleado: '/empleado',
    admin: '/administrador',
    administrador: '/administrador',
    repartidor: '/repartidor'
};

// Reexportar funciones para que otros módulos puedan importarlas
export { getToken, setToken, removeToken, getUser, setUser, removeUser, hasSession, initSession };

// Base URL de la API
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// Crear headers con token de autenticación
// INICIO FN: getAuthHeaders
const getAuthHeaders = () => {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
};
// FIN FN: getAuthHeaders

// Helper para hacer fetch con manejo de errores
// INICIO FN: fetchApi
const fetchApi = async (endpoint, options = {}) => {
  const url = `${API_BASE}/api${endpoint}`;
  const headers = getAuthHeaders();
  
  const config = {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    ...options,
  };

  try {
    const response = await fetch(url, config);
    
    // Intentar parsear JSON
    const data = await response.json().catch(() => ({}));
    
    if (!response.ok) {
      throw new Error(data.error || `Error ${response.status}`);
    }
    
    return { success: true, data };
  } catch (error) {
    console.error(`API Error [${endpoint}]:`, error);
    return { success: false, error: error.message || 'Error de conexión' };
  }
};
// FIN FN: fetchApi

// INICIO BLOQUE: AUTH ENDPOINTS

export const auth = {
  // Registro de nuevo usuario
  register: async (userData) => {
    const result = await fetchApi('/auth/register', {
      method: 'POST',
      body: userData,
    });
    if (result.success && result.data.token) {
      setToken(result.data.token);
      setUser(result.data.usuario);
    }
    return result;
  },

  // Login de usuario
  login: async (credentials) => {
    const result = await fetchApi('/auth/login', {
      method: 'POST',
      body: credentials,
    });
    if (result.success && result.data.token) {
      setToken(result.data.token);
      setUser(result.data.usuario);
    }
    return result;
  },

  // Obtener usuario actual
  me: async () => {
    const result = await fetchApi('/auth/me');
    if (result.success && result.data.usuario) {
      setUser(result.data.usuario);
    }
    return result;
  },

  // Logout
  logout: async () => {
    removeToken();
    removeUser();
    const result = await fetchApi('/auth/logout', { method: 'POST' });
    return result;
  },
};

// FIN BLOQUE: AUTH ENDPOINTS
// INICIO BLOQUE: PRODUCT ENDPOINTS

export const products = {
  // Buscar productos por nombre o marca
  search: async (query, filters = {}) => {
    const params = new URLSearchParams();
    if (query) params.append('busqueda', query);
    if (filters.categoria) params.append('categoria', filters.categoria);
    if (filters.marca) params.append('marca', filters.marca);
    if (filters.precio_min) params.append('precio_min', filters.precio_min);
    if (filters.precio_max) params.append('precio_max', filters.precio_max);
    
    const result = await fetchApi(`/productos?${params.toString()}`, { method: 'GET' });
    return result;
  },

  // Filtrar productos por categoría
  filterByCategory: async (categoryId, page = 1, limit = 10, sort = '') => {
    const params = new URLSearchParams();
    params.append('categoria', categoryId);
    params.append('pagina', page.toString());
    params.append('limite', limit.toString());
    if (sort) params.append('orden', sort);
    
    const result = await fetchApi(`/productos?${params.toString()}`, { method: 'GET' });
    return result;
  },

  // Obtener producto por ID
  getById: async (productId) => {
    const result = await fetchApi(`/productos/${productId}`, { method: 'GET' });
    return result;
  },
};

// FIN BLOQUE: PRODUCT ENDPOINTS
// INICIO BLOQUE: CARRITO ENDPOINTS

export const cart = {
  // Agregar producto al carrito
  add: async (productId, quantity = 1) => {
    const result = await fetchApi('/carrito', {
      method: 'POST',
      body: { productId, quantity },
    });
    return result;
  },

  // Obtener carrito actual
  get: async () => {
    const result = await fetchApi('/carrito', { method: 'GET' });
    return result;
  },

  // Actualizar cantidad
  update: async (itemId, quantity) => {
    const result = await fetchApi(`/carrito/${itemId}`, {
      method: 'PUT',
      body: { quantity },
    });
    return result;
  },

  // Eliminar del carrito
  remove: async (itemId) => {
    const result = await fetchApi(`/carrito/${itemId}`, {
      method: 'DELETE',
    });
    return result;
  },

  // Vaciar carrito
  clear: async () => {
    const result = await fetchApi('/carrito', { method: 'DELETE' });
    return result;
  },
};

// FIN BLOQUE: CARRITO ENDPOINTS
// INICIO BLOQUE: PEDIDOS ENDPOINTS

export const orders = {
  // Historial de pedidos del cliente
  getHistory: async (page = 1, limit = 10, fechaFilter = '') => {
    const params = new URLSearchParams();
    params.append('pagina', page.toString());
    params.append('limite', limit.toString());
    if (fechaFilter) params.append('fecha', fechaFilter);
    
    const result = await fetchApi(`/clientes/pedidos?${params.toString()}`, { method: 'GET' });
    return result;
  },

  // Realizar pago de pedido
  pay: async (pedidoId, metodoPago, datosPago) => {
    const result = await fetchApi('/pedidos/pagar', {
      method: 'POST',
      body: { pedidoId, metodoPago, datosPago },
    });
    return result;
  },

  // Obtener detalle de pedido
  getDetail: async (pedidoId) => {
    const result = await fetchApi(`/pedidos/${pedidoId}`, { method: 'GET' });
    return result;
  },

  // Seguimiento en tiempo real
  getTracking: async (pedidoId) => {
    const result = await fetchApi(`/pedidos/${pedidoId}/seguimiento`, { method: 'GET' });
    return result;
  },
};

// FIN BLOQUE: PEDIDOS ENDPOINTS
// INICIO BLOQUE: CLIENTE ENDPOINTS

export const cliente = {
  // Direcciones de entrega
  getDirecciones: async () => {
    const result = await fetchApi('/clientes/direcciones', { method: 'GET' });
    return result;
  },

  // Agregar nueva dirección
  addDireccion: async (direccionData) => {
    const result = await fetchApi('/clientes/direcciones', {
      method: 'POST',
      body: direccionData,
    });
    return result;
  },

  // Actualizar dirección
  updateDireccion: async (direccionId, datos) => {
    const result = await fetchApi(`/clientes/direcciones/${direccionId}`, {
      method: 'PUT',
    });
    return result;
  },

  // Eliminar dirección
  deleteDireccion: async (direccionId) => {
    const result = await fetchApi(`/clientes/direcciones/${direccionId}`, {
      method: 'DELETE',
    });
    return result;
  },

  // Enviar código de 6 dígitos por correo
  forgotPassword: async (correo) => {
    const result = await fetchApi('/auth/forgot-password', {
      method: 'POST',
      body: { correo },
    });
    return result;
  },

  // Verificar código de 6 dígitos y obtener el token de restablecimiento
  verificarCodigo: async (correo, codigo) => {
    const result = await fetchApi('/auth/verificar-codigo', {
      method: 'POST',
      body: { correo, codigo },
    });
    return result;
  },

  // Reset password con token de un solo uso
  resetPassword: async (token, nuevaContrasena) => {
    const result = await fetchApi('/auth/reset-password', {
      method: 'POST',
      body: { token, nueva_contrasena: nuevaContrasena },
    });
    return result;
  },
};

// FIN BLOQUE: CLIENTE ENDPOINTS
// INICIO BLOQUE: UI DE AUTENTICACIÓN (página de inicio)
// INICIO FN: redirigirPorRol
export function redirigirPorRol(rol) {
  return PAGINA_POR_ROL[rol] || '/';
}
// FIN FN: redirigirPorRol

// INICIO FN: mostrarAlerta
function mostrarAlerta(mensaje, tipo) {
  let contenedor = document.getElementById('alertContainer');
  if (!contenedor) {
    contenedor = document.createElement('div');
    contenedor.id = 'alertContainer';
    contenedor.style.cssText = 'position:fixed;top:16px;right:16px;z-index:2000;max-width:360px;';
    document.body.appendChild(contenedor);
  }

  const alerta = document.createElement('div');
  alerta.className = `alert alert-${tipo} alert-dismissible fade show shadow-sm`;
  alerta.innerHTML = '<button type="button" class="btn-close" data-bs-dismiss="alert"></button>';
  alerta.insertAdjacentText('afterbegin', `${mensaje} `);
  contenedor.appendChild(alerta);

  setTimeout(() => { if (alerta.parentNode) alerta.remove(); }, 5000);
}
// FIN FN: mostrarAlerta

// INICIO FN: fechaISOValida
function fechaISOValida(valor) {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!coincidencia) return false;
  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  const fecha = new Date(anio, mes - 1, dia);
  return fecha.getFullYear() === anio && fecha.getMonth() === mes - 1 && fecha.getDate() === dia;
}
// FIN FN: fechaISOValida

// INICIO FN: calcularEdad
function calcularEdad(fechaISO, hoy = new Date()) {
  const [anio, mes, dia] = fechaISO.split('-').map(Number);
  let edad = hoy.getFullYear() - anio;
  if (hoy.getMonth() + 1 < mes || (hoy.getMonth() + 1 === mes && hoy.getDate() < dia)) {
    edad -= 1;
  }
  return edad;
}
// FIN FN: calcularEdad

// INICIO FN: fechaMaximaMayorEdad
function fechaMaximaMayorEdad(hoy = new Date()) {
  const anio = hoy.getFullYear() - 18;
  const mes = hoy.getMonth();
  const ultimoDiaDelMes = new Date(anio, mes + 1, 0).getDate();
  const dia = Math.min(hoy.getDate(), ultimoDiaDelMes);
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
// FIN FN: fechaMaximaMayorEdad

// INICIO FN: initAuthUI
export function initAuthUI() {
  // ============ LOGIN ============
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (evento) => {
      evento.preventDefault();

      const correo = document.getElementById('login_correo').value.trim();
      const contrasena = document.getElementById('login_contrasena').value;

      if (!correo || !contrasena) {
        mostrarAlerta('Por favor, ingresa tu correo y contraseña.', 'warning');
        return;
      }

      try {
        const respuesta = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ correo, contrasena })
        });
        let data = null;
      try { data = await respuesta.json(); } catch (_) { data = {}; }

        if (!respuesta.ok || !data.success) {
          mostrarAlerta(data.error || 'Correo o contraseña incorrectos.', 'danger');
          return;
        }

        // Guardamos el JWT y el usuario: el panel de administración los usa.
        if (data.token) setToken(data.token);
        if (data.usuario) setUser(data.usuario);

        const modal = bootstrap.Modal.getInstance(document.getElementById('loginmodal'));
        if (modal) modal.hide();
        loginForm.reset();

        // El admin asignó una contraseña temporal: exigir cambio antes de entrar.
        if (data.usuario?.debe_cambiar_contrasena) {
          abrirForcedPassword(contrasena, data.usuario);
          return;
        }

        mostrarAlerta(`¡Bienvenido ${data.usuario.nombre_completo}!`, 'success');
        setTimeout(() => {
          window.location.href = redirigirPorRol(data.usuario.rol);
        }, 500);
      } catch (error) {
        console.error('Error iniciando sesión:', error);
        mostrarAlerta('Error de conexión con el servidor.', 'danger');
      }
    });
  }

  // ============ REGISTRO ============
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    const fechaNacimientoInput = document.getElementById('reg_fecha_nacimiento');
    if (fechaNacimientoInput) {
      fechaNacimientoInput.max = fechaMaximaMayorEdad();
    }

    registerForm.addEventListener('submit', async (evento) => {
      evento.preventDefault();

      const nombre_completo = document.getElementById('reg_nombre_completo').value.trim();
      const correo = document.getElementById('reg_correo').value.trim();
      const contrasena = document.getElementById('reg_contrasena_hash').value;
      const telefono = document.getElementById('reg_telefono')?.value.trim() || '';
      const doc_identidad = document.getElementById('reg_doc_identidad')?.value.trim() || '';
      const fecha_nacimiento = document.getElementById('reg_fecha_nacimiento')?.value || '';

      if (!nombre_completo || !correo || !telefono || !doc_identidad || !fecha_nacimiento || !contrasena) {
        mostrarAlerta('Por favor, completa todos los campos del registro.', 'warning');
        return;
      }
      if (!fechaISOValida(fecha_nacimiento) || calcularEdad(fecha_nacimiento) < 0) {
        mostrarAlerta('La fecha de nacimiento no es válida.', 'warning');
        return;
      }
      if (calcularEdad(fecha_nacimiento) < 18) {
        mostrarAlerta('Debes tener al menos 18 años para crear una cuenta.', 'warning');
        return;
      }
      if (!/^[0-9+\s()-]{7,20}$/.test(telefono)) {
        mostrarAlerta('Escribe un teléfono válido.', 'warning');
        return;
      }
      if (!/^[A-Za-z0-9-]{5,30}$/.test(doc_identidad)) {
        mostrarAlerta('Escribe un documento de identidad válido.', 'warning');
        return;
      }
      if (contrasena.length < 8 || !/[A-Za-z]/.test(contrasena) || !/\d/.test(contrasena)) {
        mostrarAlerta('La contraseña debe tener al menos 8 caracteres, con letras y números.', 'warning');
        return;
      }

      try {
        const respuesta = await fetch('/api/auth/registrar-cliente', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nombre_completo,
            correo,
            contrasena_hash: contrasena,
            telefono,
            doc_identidad,
            fecha_nacimiento
          })
        });
        let data = null;
      try { data = await respuesta.json(); } catch (_) { data = {}; }

        if (!respuesta.ok || !data.success) {
          mostrarAlerta(data.error || 'No se pudo crear la cuenta.', 'danger');
          return;
        }

        mostrarAlerta('¡Cuenta creada! Inicia sesión con tus datos registrados.', 'success');
        const modal = bootstrap.Modal.getInstance(document.getElementById('registermodal'));
        if (modal) modal.hide();
        registerForm.reset();

        // Evita que una sesión previa (por ejemplo, un admin abierto en otra
        // pestaña) siga activa y redirija al panel en vez de al cliente.
        removeToken();

        setTimeout(() => {
          // Llevamos al formulario de inicio con los datos recién registrados.
          const loginCorreo = document.getElementById('login_correo');
          const loginContrasena = document.getElementById('login_contrasena');
          if (loginCorreo) loginCorreo.value = correo;
          if (loginContrasena) loginContrasena.value = contrasena;

          const loginModal = document.getElementById('loginmodal');
          if (loginModal) bootstrap.Modal.getOrCreateInstance(loginModal).show();
        }, 500);
      } catch (error) {
        console.error('Error registrando usuario:', error);
        mostrarAlerta('Error de conexión con el servidor.', 'danger');
      }
    });
  }

  // ============ VALIDACIÓN VISUAL DE CONTRASEÑA ============
  const passInput = document.getElementById('reg_contrasena_hash');
  const reqLength = document.getElementById('reqLength');
  const reqComplex = document.getElementById('reqComplex');
  if (passInput) {
    passInput.addEventListener('input', function () {
      if (reqLength) {
        const ok = this.value.length >= 8;
        reqLength.className = ok ? 'valid' : 'invalid';
        reqLength.textContent = `${ok ? '✓' : '✗'} Mínimo 8 caracteres`;
      }
      if (reqComplex) {
        const ok = /[A-Za-z]/.test(this.value) && /\d/.test(this.value);
        reqComplex.className = ok ? 'valid' : 'invalid';
        reqComplex.textContent = `${ok ? '✓' : '✗'} Al menos una letra y un número`;
      }
    });
  }

  // ============ MOSTRAR / OCULTAR CONTRASEÑAS ============
  document.querySelectorAll('[data-password-target]').forEach((boton) => {
    boton.addEventListener('click', () => {
      const input = document.getElementById(boton.dataset.passwordTarget);
      if (!input) return;
      const mostrar = input.type === 'password';
      input.type = mostrar ? 'text' : 'password';
      const icono = boton.querySelector('i');
      if (icono) icono.className = mostrar ? 'bi bi-eye-slash' : 'bi bi-eye';
      boton.setAttribute('aria-label', mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña');
    });
  });

  // ============ RECUPERACIÓN DE CONTRASEÑA POR CORREO ============
  function mensajeInline(id, texto, tipo = 'info') {
    const elemento = document.getElementById(id);
    if (!elemento) return;
    elemento.textContent = texto;
    elemento.className = `alert alert-${tipo} mt-3`;
  }

  function ocultarMensajeInline(id) {
    const elemento = document.getElementById(id);
    if (!elemento) return;
    elemento.textContent = '';
    elemento.classList.add('d-none');
  }

  function ocultarModal(id) {
    const instancia = bootstrap.Modal.getInstance(document.getElementById(id));
    if (instancia) instancia.hide();
  }

  function abrirModal(id, espera = 250) {
    setTimeout(() => {
      const elemento = document.getElementById(id);
      if (elemento) new bootstrap.Modal(elemento).show();
    }, espera);
  }

  function abrirCodigo(correo) {
    ocultarMensajeInline('codigoResultado');
    const campoCorreo = document.getElementById('codigo_correo');
    const campoCodigo = document.getElementById('codigo_codigo');
    if (campoCorreo) campoCorreo.value = correo || '';
    if (campoCodigo) campoCodigo.value = '';
    ocultarModal('forgotmodal');
    abrirModal('codigomodal');
  }

  function abrirReset(token) {
    const campoToken = document.getElementById('reset_token');
    if (campoToken) campoToken.value = token || '';
    ocultarModal('forgotmodal');
    ocultarModal('codigomodal');
    abrirModal('resetmodal');
  }

  function abrirForcedPassword(contrasenaTemporal, usuario) {
    const form = document.getElementById('forcedPasswordForm');
    if (!form) return;
    const codigo = document.getElementById('forced_codigo');
    const actual = document.getElementById('forced_actual');
    const nueva = document.getElementById('forced_nueva');
    const confirmar = document.getElementById('forced_confirmar');
    const resultado = document.getElementById('forcedResultado');
    if (codigo) codigo.value = '';
    if (actual) actual.value = contrasenaTemporal || '';
    if (nueva) nueva.value = '';
    if (confirmar) confirmar.value = '';
    if (resultado) {
      resultado.textContent = '';
      resultado.className = 'alert d-none';
    }
    if (usuario) {
      form.dataset.rol = usuario.rol || '';
      form.dataset.nombre = usuario.nombre_completo || '';
      form.dataset.correo = usuario.correo || '';
      const correoEtiqueta = document.getElementById('forcedCorreo');
      if (correoEtiqueta) correoEtiqueta.textContent = usuario.correo || 'tu correo registrado';
    }
    abrirModal('forcedPasswordModal', 350);
  }

  const codigoInput = document.getElementById('codigo_codigo');
  if (codigoInput) {
    codigoInput.addEventListener('input', function () {
      this.value = this.value.replace(/\D/g, '').slice(0, 6);
    });
  }

  const forcedCodigoInput = document.getElementById('forced_codigo');
  if (forcedCodigoInput) {
    forcedCodigoInput.addEventListener('input', function () {
      this.value = this.value.replace(/\D/g, '').slice(0, 6);
    });
  }

  const forgotForm = document.getElementById('forgotForm');
  if (forgotForm) {
    forgotForm.addEventListener('submit', async (evento) => {
      evento.preventDefault();

      const correo = document.getElementById('forgot_correo').value.trim();
      const boton = forgotForm.querySelector('button[type="submit"]');

      if (!correo) {
        mostrarAlerta('Escribe tu correo electrónico.', 'warning');
        return;
      }

      boton.disabled = true;
      boton.textContent = 'Enviando código…';

      try {
        const respuesta = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ correo })
        });
        let data = null;
        try { data = await respuesta.json(); } catch (_) { data = {}; }

        if (!respuesta.ok || !data.success) {
          const error = data.error || 'No se pudo enviar el código.';
          mensajeInline('forgotResultado', error, 'danger');
          mostrarAlerta(error, 'danger');
          return;
        }

        mensajeInline('forgotResultado', data.mensaje || 'Código enviado.', 'success');
        abrirCodigo(correo);
      } catch (error) {
        console.error('Error enviando código de recuperación:', error);
        mensajeInline('forgotResultado', 'Error de conexión con el servidor.', 'danger');
        mostrarAlerta('Error de conexión con el servidor.', 'danger');
      } finally {
        boton.disabled = false;
        boton.textContent = 'Enviar código';
      }
    });
  }

  document.getElementById('reenviarCodigoBtn')?.addEventListener('click', () => {
    const correo = document.getElementById('codigo_correo')?.value.trim() || '';
    ocultarMensajeInline('codigoResultado');
    ocultarMensajeInline('forgotResultado');
    ocultarModal('codigomodal');
    abrirModal('forgotmodal');
    setTimeout(() => {
      const campo = document.getElementById('forgot_correo');
      if (campo) {
        campo.value = correo;
        campo.focus();
      }
    }, 300);
  });

  const codigoForm = document.getElementById('codigoForm');
  if (codigoForm) {
    codigoForm.addEventListener('submit', async (evento) => {
      evento.preventDefault();

      const correo = document.getElementById('codigo_correo').value.trim();
      const codigo = document.getElementById('codigo_codigo').value.trim();
      const boton = codigoForm.querySelector('button[type="submit"]');

      if (!correo || !/^\d{6}$/.test(codigo)) {
        mensajeInline('codigoResultado', 'Ingresa el correo y el código de 6 dígitos.', 'warning');
        return;
      }

      boton.disabled = true;
      boton.textContent = 'Verificando…';

      try {
        const respuesta = await fetch('/api/auth/verificar-codigo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ correo, codigo })
        });
        let data = null;
        try { data = await respuesta.json(); } catch (_) { data = {}; }

        if (!respuesta.ok || !data.success || !data.token) {
          const error = data.error || 'No se pudo verificar el código.';
          mensajeInline('codigoResultado', error, 'danger');
          mostrarAlerta(error, 'danger');
          return;
        }

        mensajeInline('codigoResultado', data.mensaje || 'Código verificado.', 'success');
        abrirReset(data.token);
      } catch (error) {
        console.error('Error verificando código:', error);
        mensajeInline('codigoResultado', 'Error de conexión con el servidor.', 'danger');
        mostrarAlerta('Error de conexión con el servidor.', 'danger');
      } finally {
        boton.disabled = false;
        boton.textContent = 'Verificar código';
      }
    });
  }

  const resetForm = document.getElementById('resetForm');
  if (resetForm) {
    resetForm.addEventListener('submit', async (evento) => {
      evento.preventDefault();

      const token = document.getElementById('reset_token').value.trim();
      const nuevaContrasena = document.getElementById('reset_nueva').value;
      const confirmar = document.getElementById('reset_confirmar').value;

      if (!token) {
        mostrarAlerta('Verifica el código antes de cambiar la contraseña.', 'warning');
        return;
      }
      if (nuevaContrasena !== confirmar) {
        mostrarAlerta('Las contraseñas no coinciden.', 'warning');
        return;
      }
      if (nuevaContrasena.length < 8 || !/[A-Za-z]/.test(nuevaContrasena) || !/\d/.test(nuevaContrasena)) {
        mostrarAlerta('La contraseña debe tener al menos 8 caracteres, con letras y números.', 'warning');
        return;
      }

      const boton = resetForm.querySelector('button[type="submit"]');
      boton.disabled = true;
      boton.textContent = 'Guardando…';

      try {
        const respuesta = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token, nueva_contrasena: nuevaContrasena })
        });
        let data = null;
        try { data = await respuesta.json(); } catch (_) { data = {}; }

        if (!respuesta.ok || !data.success) {
          mostrarAlerta(data.error || 'No se pudo cambiar la contraseña.', 'danger');
          return;
        }

        ocultarModal('resetmodal');
        resetForm.reset();
        const campoToken = document.getElementById('reset_token');
        if (campoToken) campoToken.value = '';
        mostrarAlerta('Contraseña actualizada. Ingresa con tu nueva contraseña.', 'success');

        abrirModal('loginmodal', 400);
      } catch (error) {
        console.error('Error restableciendo contraseña:', error);
        mostrarAlerta('Error de conexión con el servidor.', 'danger');
      } finally {
        boton.disabled = false;
        boton.textContent = 'Cambiar contraseña';
      }
    });
  }

  const resetPassInput = document.getElementById('reset_nueva');
  const reqResetLength = document.getElementById('reqResetLength');
  const reqResetComplex = document.getElementById('reqResetComplex');
  if (resetPassInput) {
    resetPassInput.addEventListener('input', function () {
      if (reqResetLength) {
        const ok = this.value.length >= 8;
        reqResetLength.className = ok ? 'valid' : 'invalid';
        reqResetLength.textContent = `${ok ? '✓' : '✗'} Mínimo 8 caracteres`;
      }
      if (reqResetComplex) {
        const ok = /[A-Za-z]/.test(this.value) && /\d/.test(this.value);
        reqResetComplex.className = ok ? 'valid' : 'invalid';
        reqResetComplex.textContent = `${ok ? '✓' : '✗'} Al menos una letra y un número`;
      }
    });
  }

  // ============ CAMBIO OBLIGATORIO DE CONTRASEÑA TEMPORAL ============
  const forcedForm = document.getElementById('forcedPasswordForm');
  if (forcedForm) {
    forcedForm.addEventListener('submit', async (evento) => {
      evento.preventDefault();

      const codigoVerificacion = document.getElementById('forced_codigo').value.trim();
      const contrasenaActual = document.getElementById('forced_actual').value;
      const nuevaContrasena = document.getElementById('forced_nueva').value;
      const confirmar = document.getElementById('forced_confirmar').value;
      const resultado = document.getElementById('forcedResultado');

      const fallar = (mensaje) => {
        if (resultado) {
          resultado.textContent = mensaje;
          resultado.className = 'alert alert-danger';
        }
      };

      if (!/^\d{6}$/.test(codigoVerificacion)) {
        fallar('Ingresa el código de 6 dígitos que enviamos a tu correo.');
        return;
      }
      if (!contrasenaActual) {
        fallar('Escribe la contraseña temporal que te asignaron.');
        return;
      }
      if (nuevaContrasena !== confirmar) {
        fallar('Las contraseñas nuevas no coinciden.');
        return;
      }
      if (nuevaContrasena.length < 8 || !/[A-Za-z]/.test(nuevaContrasena) || !/\d/.test(nuevaContrasena)) {
        fallar('La contraseña debe tener al menos 8 caracteres, con letras y números.');
        return;
      }

      const boton = forcedForm.querySelector('button[type="submit"]');
      boton.disabled = true;
      boton.textContent = 'Guardando…';

      try {
        const token = getToken();
        const respuesta = await fetch('/api/auth/cambiar-contrasena', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
          },
          body: JSON.stringify({
            codigo: codigoVerificacion,
            contrasena_actual: contrasenaActual,
            nueva_contrasena: nuevaContrasena
          })
        });
        let data = null;
        try { data = await respuesta.json(); } catch (_) { data = {}; }

        if (!respuesta.ok || !data.success) {
          fallar(data.error || 'No se pudo actualizar la contraseña.');
          return;
        }

        const usuario = data.usuario || getUser() || {};
        setUser(usuario);
        if (resultado) {
          resultado.textContent = 'Contraseña actualizada. Redirigiendo…';
          resultado.className = 'alert alert-success';
        }
        ocultarModal('forcedPasswordModal');
        mostrarAlerta('Contraseña actualizada correctamente.', 'success');
        setTimeout(() => {
          window.location.href = redirigirPorRol(usuario.rol || forcedForm.dataset.rol);
        }, 500);
      } catch (error) {
        console.error('Error cambiando contraseña obligatoria:', error);
        fallar('Error de conexión con el servidor.');
      } finally {
        boton.disabled = false;
        boton.textContent = 'Actualizar contraseña';
      }
    });
  }

  document.getElementById('forcedCancelarBtn')?.addEventListener('click', () => {
    removeToken();
    window.location.href = '/';
  });

  document.getElementById('forcedReenviarBtn')?.addEventListener('click', async (evento) => {
    const boton = evento.currentTarget;
    const correo = forcedForm?.dataset.correo || getUser()?.correo || '';
    if (!correo) {
      mostrarAlerta('No pudimos identificar tu correo. Cierra sesión e inicia nuevamente.', 'warning');
      return;
    }

    boton.disabled = true;
    boton.textContent = 'Enviando…';
    try {
      const respuesta = await fetch('/api/auth/reenviar-codigo-inicial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo })
      });
      const data = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok || !data.success) {
        mostrarAlerta(data.error || 'No se pudo reenviar el código.', 'danger');
        return;
      }
      mostrarAlerta(data.mensaje || `Código reenviado a ${correo}.`, 'success');
    } catch (error) {
      console.error('Error reenviando código inicial:', error);
      mostrarAlerta('Error de conexión con el servidor.', 'danger');
    } finally {
      boton.disabled = false;
      boton.textContent = '¿No te llegó? Reenviar código';
    }
  });

  const forcedPassInput = document.getElementById('forced_nueva');
  const reqForcedLength = document.getElementById('reqForcedLength');
  const reqForcedComplex = document.getElementById('reqForcedComplex');
  if (forcedPassInput) {
    forcedPassInput.addEventListener('input', function () {
      if (reqForcedLength) {
        const ok = this.value.length >= 8;
        reqForcedLength.className = ok ? 'valid' : 'invalid';
        reqForcedLength.textContent = `${ok ? '✓' : '✗'} Mínimo 8 caracteres`;
      }
      if (reqForcedComplex) {
        const ok = /[A-Za-z]/.test(this.value) && /\d/.test(this.value);
        reqForcedComplex.className = ok ? 'valid' : 'invalid';
        reqForcedComplex.textContent = `${ok ? '✓' : '✗'} Al menos una letra y un número`;
      }
    });
  }

  // Si ya hay una sesión pendiente de cambio (p. ej. retorno OAuth), reabrir el modal.
  const sesionActual = getUser();
  if (sesionActual?.debe_cambiar_contrasena) {
    abrirForcedPassword('', sesionActual);
  }

  // ============ GOOGLE OAUTH ============
  const idsBotonGoogle = ['googleLoginBtn', 'googleRegisterBtn'];
  idsBotonGoogle.forEach((id) => {
    document.getElementById(id)?.addEventListener('click', () => {
      window.location.href = '/api/auth/google';
    });
  });

  (async () => {
    try {
      const respuesta = await fetch('/api/auth/google/estado', { cache: 'no-store' });
      const data = await respuesta.json().catch(() => ({}));
      const disponible = respuesta.ok && data.disponible === true;
      idsBotonGoogle.forEach((id) => {
        const boton = document.getElementById(id);
        if (!boton) return;
        boton.disabled = !disponible;
        boton.title = disponible
          ? 'Continuar con tu cuenta de Google'
          : 'Configura GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el backend para activar esta opción.';
      });
    } catch (_) {
      // Sin conexión con el backend los botones quedan desactivados.
    }
  })();

  // ============ PARÁMETROS DE URL (enlaces de correo / retorno OAuth) ============
  const parametros = new URLSearchParams(window.location.search);
  const tokenUrl = parametros.get('recuperar');
  const errorGoogle = parametros.get('google_error');

  if (tokenUrl || errorGoogle) {
    window.history.replaceState({}, document.title, window.location.pathname);
    if (tokenUrl) {
      abrirReset(tokenUrl);
    }
    if (errorGoogle) {
      mostrarAlerta(errorGoogle, 'danger');
    }
  }
}
// FIN FN: initAuthUI

// FIN BLOQUE: UI DE AUTENTICACIÓN (página de inicio)