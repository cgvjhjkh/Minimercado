<<<<<<< HEAD
// Base URL de la API
export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// Helper para hacer fetch con manejo de errores
const fetchApi = async (endpoint, options = {}) => {
  const url = `${API_BASE}${endpoint}`;
  const token = localStorage.getItem('token');
  const headers = {
    'Content-Type': options.headers?.['Content-Type'] || 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const config = {
    method: options.method || 'GET',
    headers,
    body: options.body ? (options.body instanceof FormData ? options.body : JSON.stringify(options.body)) : undefined,
=======
import { getToken, setToken, removeToken, getUser, setUser, removeUser } from './auth-token';

// Base URL de la API
export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// Crear headers con token de autenticaciòn
const getAuthHeaders = () => {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
};

// Helper para hacer fetch con manejo de errores
const fetchApi = async (endpoint, options = {}) => {
  const url = `${API_BASE}/api${endpoint}`;
  const headers = getAuthHeaders();
  
  const config = {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
>>>>>>> jeison
    ...options,
  };

  try {
    const response = await fetch(url, config);
<<<<<<< HEAD
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || `Error ${response.status}`);
    }

    return { success: true, data };
  } catch (error) {
    console.error(`API Error [${endpoint}]:`, error);
    return { success: false, error: error.message || 'Error de conexión' };
=======
    
    // Intentar parsear JSON
    const data = await response.json().catch(() => ({}));
    
    if (!response.ok) {
      throw new Error(data.error || `Error ${response.status}`);
    }
    
    return { success: true, data };
  } catch (error) {
    console.error(`API Error [${endpoint}]:`, error);
    return { success: false, error: error.message || 'Error de conexiòn' };
>>>>>>> jeison
  }
};

// ===== AUTH ENDPOINTS =====

export const auth = {
<<<<<<< HEAD
  // Login de usuario (usado desde la página de inicio)
  login: async (credentials) => {
    const result = await fetchApi('/api/auth/login', {
      method: 'POST',
      body: credentials,
    });
    if (result.success && result.data.usuario) {
      localStorage.setItem('token', result.data.token || '');
      localStorage.setItem('usuario', JSON.stringify(result.data.usuario));
=======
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
>>>>>>> jeison
    }
    return result;
  },

  // Obtener usuario actual
  me: async () => {
<<<<<<< HEAD
    const result = await fetchApi('/api/auth/me');
    if (result.success && result.data.usuario) {
      // No setUser aquí porque usa window.usuarioActual en la copia prueba
=======
    const result = await fetchApi('/auth/me');
    if (result.success && result.data.usuario) {
      setUser(result.data.usuario);
>>>>>>> jeison
    }
    return result;
  },

  // Logout
  logout: async () => {
<<<<<<< HEAD
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    window.location.href = '/';
  },
};

// ===== PERFIL ENDPOINT =====

export const actualizarPerfil = async (formData) => {
  const response = await fetch(`${API_BASE}/api/auth/perfil`, {
    method: 'PUT',
    headers: {
      Authorization: localStorage.getItem('token') ? `Bearer ${localStorage.getItem('token')}` : {},
      // No fijar Content-Type: el navegador agrega el boundary de multipart
    },
=======
    removeToken();
    removeUser();
    const result = await fetchApi('/auth/logout', { method: 'POST' });
    return result;
  },

  // Leer sesiòn actual desde localStorage
  leerSesion: () => {
    return getUser();
  },

  // Guardar sesiòn de usuario
  guardarSesion: (usuario, token) => {
    setToken(token);
    setUser(usuario);
  },

  // Cerrar sesiòn
  cerrarSesion: () => {
    removeToken();
    removeUser();
  },
};

// ===== PERFIL =====

// Actualiza el perfil del usuario autenticado. Acepta FormData para incluir la foto.
// No se debe fijar Content-Type: el navegador agrega el boundary de multipart.
export const actualizarPerfil = async (formData) => {
  const token = getToken();

  const response = await fetch(`${API_BASE}/api/auth/perfil`, {
    method: 'PUT',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
>>>>>>> jeison
    body: formData,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error ${response.status}`);
  }

<<<<<<< HEAD
  if (data.usuario) {
    // Actualizar localStorage y el global window.usuarioActual
    localStorage.setItem('usuario', JSON.stringify(data.usuario));
    window.usuarioActual = data.usuario;
    // Dispatch event para que PerfilMenu y otros componentes se enteren
=======
  // El correo viaja en el JWT: guardamos el token renovado por el backend.
  if (data.token) setToken(data.token);
  if (data.usuario) {
    setUser(data.usuario);
>>>>>>> jeison
    window.dispatchEvent(
      new CustomEvent('perfil:actualizado', { detail: data.usuario })
    );
  }

  return data;
<<<<<<< HEAD
};
=======
};

// Cambia la contraseña del usuario autenticado (con contraseña actual).
export const cambiarContrasena = async ({ contrasena_actual, nueva_contrasena }) => {
  const token = getToken();

  const response = await fetch(`${API_BASE}/api/auth/cambiar-contrasena`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ contrasena_actual, nueva_contrasena }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Error ${response.status}`);
  }

  if (data.usuario) {
    setUser(data.usuario);
    window.dispatchEvent(
      new CustomEvent('perfil:actualizado', { detail: data.usuario })
    );
  }

  return data;
};

// ===== PRODUCT ENDPOINTS =====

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

  // Filtrar productos por categorìa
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

// ===== CARRITO ENDPOINTS =====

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

// ===== PEDIDOS ENDPOINTS =====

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

// ===== CLIENTE ENDPOINTS =====

export const cliente = {
  // Direcciones de entrega
  getDirecciones: async () => {
    const result = await fetchApi('/clientes/direcciones', { method: 'GET' });
    return result;
  },

  // Agregar nueva direcciòn
  addDireccion: async (direccionData) => {
    const result = await fetchApi('/clientes/direcciones', {
      method: 'POST',
      body: direccionData,
    });
    return result;
  },

  // Actualizar direcciòn
  updateDireccion: async (direccionId, datos) => {
    const result = await fetchApi(`/clientes/direcciones/${direccionId}`, {
      method: 'PUT',
    });
    return result;
  },

  // Eliminar direcciòn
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

// Exportaciones directas para compatibilidad con App.jsx
export const leerSesion = () => getUser();
export const guardarSesion = (usuario, token) => { setToken(token); setUser(usuario); };
export const cerrarSesion = () => { removeToken(); removeUser(); };
>>>>>>> jeison
