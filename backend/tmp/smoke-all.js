// Smoke test temporal de todos los módulos. No modifica el código de la app.
require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { io } = require('../../frontend/node_modules/socket.io-client');

const API = 'http://localhost:3000/api';
const SOCKET_URL = 'http://localhost:3000';
const s = Date.now().toString().slice(-8);
const PASS = 'Smoke1234';
const correos = {
  admin: `smoke_admin_${s}@test.local`,
  empleado: `smoke_empleado_${s}@test.local`,
  repartidor: `smoke_repartidor_${s}@test.local`,
  cliente: `smoke_cliente_${s}@test.local`,
  staff: `smoke_staff_${s}@test.local`
};
const resultados = [];
const tokens = {};
const ids = {};
let pedidoId = null;
let contactoId = null;
let createdStaffId = null;
let createdCategoriaId = null;
let createdProductoId = null;
let createdZonaId = null;
let createdCuponId = null;
let socketConnected = false;

async function dbConn() {
  return mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? 'root',
    database: process.env.DB_NAME || 'minimercado'
  });
}

async function api(path, { method = 'GET', token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(API + path, {
    method,
    headers,
    body: form || (body ? JSON.stringify(body) : undefined)
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function check(nombre, fn, esperado = null) {
  try {
    const r = await fn();
    const ok = esperado ? esperado(r) : r.ok !== false && r.data?.success !== false && r.status < 400;
    const detalle = `HTTP ${r.status}${r.data?.error ? ` (${r.data.error})` : ''}`;
    resultados.push({ nombre, ok, detalle });
    console.log(`${ok ? 'PASS' : 'FAIL'} | ${nombre} | ${detalle}`);
    return r;
  } catch (error) {
    resultados.push({ nombre, ok: false, detalle: error.message });
    console.log(`FAIL | ${nombre} | ${error.message}`);
    return null;
  }
}

function hashInicial(correo, codigo) {
  return crypto.createHash('sha256').update(`inicial:${correo}:${codigo}`).digest('hex');
}

async function recuperarCodigoInicial(idUsuario, correo) {
  const c = await dbConn();
  try {
    const [filas] = await c.execute(
      `SELECT codigo_hash FROM token_recuperacion
       WHERE usuario_id = ? AND usado = 0 AND codigo_hash IS NOT NULL
       ORDER BY id DESC LIMIT 1`, [idUsuario]
    );
    const objetivo = filas[0]?.codigo_hash;
    if (!objetivo) return null;
    for (let n = 0; n < 1000000; n += 1) {
      const codigo = String(n).padStart(6, '0');
      if (hashInicial(correo, codigo) === objetivo) return codigo;
    }
    return null;
  } finally {
    await c.end();
  }
}

async function prepararUsuarios() {
  const c = await dbConn();
  const hash = await bcrypt.hash(PASS, 8);
  try {
    for (const [rol, correo] of Object.entries(correos)) {
      if (rol === 'cliente' || rol === 'staff') continue;
      const [r] = await c.execute(
        `INSERT INTO usuario (nombre_completo, correo, contrasena_hash, rol, estado, debe_cambiar_contrasena)
         VALUES (?, ?, ?, ?, 'activo', 0)`,
        [`Prueba ${rol}`, correo, hash, rol]
      );
      ids[rol] = Number(r.insertId);
      if (rol === 'empleado') await c.execute("INSERT INTO empleado (id_usuario, estado) VALUES (?, 'activo')", [ids[rol]]);
      if (rol === 'repartidor') {
        const [rp] = await c.execute("INSERT INTO repartidor (id_usuario, disponible, estado) VALUES (?, 1, 'activo')", [ids[rol]]);
        ids.repartidor = Number(rp.insertId);
      }
    }
  } finally {
    await c.end();
  }
}

async function limpiar() {
  const c = await dbConn();
  try {
    if (createdCuponId) await c.execute('DELETE FROM cupon WHERE id_cupon = ?', [createdCuponId]);
    if (createdZonaId) await c.execute('DELETE FROM zonaenvio WHERE id_zona = ?', [createdZonaId]);
    if (createdProductoId) {
      await c.execute('DELETE FROM detallepedido WHERE id_producto = ?', [createdProductoId]);
      await c.execute('DELETE FROM producto WHERE id_producto = ?', [createdProductoId]);
    }
    if (createdCategoriaId) await c.execute('DELETE FROM categoria WHERE id_categoria = ?', [createdCategoriaId]);
    if (createdStaffId) {
      await c.execute('DELETE FROM token_recuperacion WHERE usuario_id = ?', [createdStaffId]);
      await api(`/admin/usuarios/${createdStaffId}`, { method: 'DELETE', token: tokens.admin }).catch(() => {});
    }
    const correosTodos = Object.values(correos);
    for (const correo of correosTodos) {
      const [u] = await c.execute('SELECT id_usuario FROM usuario WHERE correo = ?', [correo]);
      if (!u.length) continue;
      const idUsuario = u[0].id_usuario;
      await c.execute('DELETE FROM token_recuperacion WHERE usuario_id = ?', [idUsuario]);
      await c.execute('DELETE FROM mensajes_chat WHERE id_emisor = ? OR id_receptor = ?', [idUsuario, idUsuario]);
      await c.execute('DELETE FROM notificacion WHERE id_usuario = ?', [idUsuario]);
      const [cl] = await c.execute('SELECT id_cliente FROM cliente WHERE id_usuario = ?', [idUsuario]);
      for (const row of cl) {
        const idCliente = row.id_cliente;
        await c.execute(`DELETE FROM pago WHERE id_pedido IN (SELECT id_pedido FROM pedido WHERE id_cliente = ?)`, [idCliente]);
        await c.execute(`DELETE FROM detallepedido WHERE id_pedido IN (SELECT id_pedido FROM pedido WHERE id_cliente = ?)`, [idCliente]);
        await c.execute(`DELETE FROM ruta_historica WHERE id_pedido IN (SELECT id_pedido FROM pedido WHERE id_cliente = ?)`, [idCliente]);
        await c.execute('DELETE FROM pedido WHERE id_cliente = ?', [idCliente]);
        await c.execute('DELETE FROM direccion WHERE id_cliente = ?', [idCliente]);
        await c.execute('DELETE FROM cliente WHERE id_usuario = ?', [idUsuario]);
      }
      const [rp] = await c.execute('SELECT id_repartidor FROM repartidor WHERE id_usuario = ?', [idUsuario]);
      for (const row of rp) {
        await c.execute('UPDATE pedido SET id_repartidor = NULL WHERE id_repartidor = ?', [row.id_repartidor]);
        await c.execute('DELETE FROM ubicacion_repartidor WHERE id_repartidor = ?', [row.id_repartidor]);
        await c.execute('DELETE FROM ruta_historica WHERE id_repartidor = ?', [row.id_repartidor]);
      }
      await c.execute('DELETE FROM empleado WHERE id_usuario = ?', [idUsuario]);
      await c.execute('DELETE FROM repartidor WHERE id_usuario = ?', [idUsuario]);
      await c.execute('DELETE FROM usuario WHERE id_usuario = ?', [idUsuario]);
    }
    if (pedidoId) await c.execute('DELETE FROM pedido WHERE id_pedido = ?', [pedidoId]);
    if (contactoId) await c.execute('DELETE FROM contacto WHERE id_contacto = ?', [contactoId]);
  } finally {
    await c.end();
  }
}

async function idUsuarioDeCorreo(correo) {
  const c = await dbConn();
  try {
    const [filas] = await c.execute('SELECT id_usuario FROM usuario WHERE correo = ? LIMIT 1', [correo]);
    return filas.length ? Number(filas[0].id_usuario) : null;
  } finally {
    await c.end();
  }
}

async function login(correo) {
  const r = await api('/auth/login', { method: 'POST', body: { correo, contrasena: PASS } });
  if (r.data?.token) tokens[r.data.usuario?.rol || correo] = r.data.token;
  return r;
}

(async () => {
  await prepararUsuarios();
  try {
    await check('Health / base de datos', async () => {
      const r = await api('/health');
      return { ...r, ok: r.data?.baseDeDatos === 'conectada' };
    }, r => r.ok);

    await check('Registro público de cliente', async () => {
      const r = await api('/auth/register', {
        method: 'POST',
        body: {
          nombre_completo: 'Cliente Prueba',
          correo: correos.cliente,
          contrasena: PASS,
          telefono: '3001234567',
          doc_identidad: `SM${s}`,
          fecha_nacimiento: '1995-05-15'
        }
      });
      if (r.data?.token) tokens.cliente = r.data.token;
      return r;
    }, r => r.status === 200 || r.status === 201);

    await check('Login cliente', async () => {
      const r = await login(correos.cliente);
      return { ...r, ok: Boolean(r.data?.token) };
    }, r => r.ok);

    await check('Login admin de prueba', async () => {
      const r = await login(correos.admin);
      return { ...r, ok: Boolean(r.data?.token) };
    }, r => r.ok);

    await check('Login empleado de prueba', async () => {
      const r = await login(correos.empleado);
      return { ...r, ok: Boolean(r.data?.token) };
    }, r => r.ok);

    await check('Login repartidor de prueba', async () => {
      const r = await login(correos.repartidor);
      return { ...r, ok: Boolean(r.data?.token) };
    }, r => r.ok);

    await check('Auth /me', async () => api('/auth/me', { token: tokens.cliente }), r => r.data?.success && r.data?.usuario?.rol === 'cliente');
    await check('Auth /logout', async () => api('/auth/logout', { method: 'POST', token: tokens.cliente }));
    await check('Re-login cliente tras logout', async () => {
      const r = await login(correos.cliente);
      return { ...r, ok: Boolean(r.data?.token) };
    }, r => r.ok);

    await check('Perfil / actualización con FormData', async () => {
      const f = new FormData();
      f.append('nombre_completo', 'Cliente Prueba Actualizado');
      f.append('correo', correos.cliente);
      f.append('telefono', '3001234567');
      f.append('doc_identidad', `SM${s}`);
      f.append('fecha_nacimiento', '2000-01-01');
      const r = await api('/auth/perfil', { method: 'PUT', token: tokens.cliente, form: f });
      if (r.data?.token) tokens.cliente = r.data.token;
      return r;
    });

    await check('Catálogo / productos', async () => api('/productos'), r => Array.isArray(r.data?.productos || r.data));
    await check('Promociones', async () => api('/promociones'), r => r.data?.success !== false);
    await check('Google OAuth / estado', async () => api('/auth/google/estado'));

    await check('Cliente / ping protegido', async () => api('/cliente/ping', { token: tokens.cliente }));
    await check('Cliente / perfil', async () => api('/cliente/perfil', { token: tokens.cliente }));
    const pedidosAntes = await check('Cliente / pedidos (antes)', async () => api('/cliente/pedidos', { token: tokens.cliente }));
    const pedido = await check('Cliente / crear pedido real', async () => {
      const r = await api('/cliente/pedidos', {
        method: 'POST',
        token: tokens.cliente,
        body: { items: [{ id_producto: 2, cantidad: 1 }], direccion: 'Calle Prueba 123', metodo_pago: 'efectivo' }
      });
      if (r.data?.pedido?.id_pedido) pedidoId = r.data.pedido.id_pedido;
      return r;
    }, r => r.status === 201);
    if (pedido) {
      await check('Cliente / pedido aparece en el listado', async () => {
        const r = await api('/cliente/pedidos', { token: tokens.cliente });
        const existe = (r.data?.pedidos || []).some(p => p.id_pedido === pedidoId);
        return { ...r, ok: existe };
      }, r => r.ok);
    }
    console.log(`   pedidos antes=${pedidosAntes?.data?.pedidos?.length ?? '?'} nuevo=${pedidoId ?? '-'}`);

    await check('Admin / listar usuarios', async () => api('/admin/usuarios', { token: tokens.admin }), r => Array.isArray(r.data?.usuarios));
    await check('Admin / resumen', async () => api('/admin/resumen', { token: tokens.admin }));
    await check('Admin / pedidos', async () => api('/admin/pedidos', { token: tokens.admin }));
    await check('Admin / categorías', async () => api('/admin/categorias', { token: tokens.admin }));
    await check('Admin / crear categoría', async () => {
      const r = await api('/admin/categorias', {
        method: 'POST', token: tokens.admin,
        body: { nombre: `Smoke ${s}`, descripcion: 'Categoría temporal de prueba' }
      });
      createdCategoriaId = r.data?.categoriaId || null;
      return { ...r, ok: r.status === 200 && Boolean(createdCategoriaId) };
    }, r => r.ok);
    await check('Admin / reportes de ventas', async () => api(`/admin/reportes/ventas?fecha=${new Date().toISOString().slice(0, 10)}`, { token: tokens.admin }));
    await check('Admin / backup', async () => api('/admin/backup', { method: 'POST', token: tokens.admin }));
    await check('Admin / calificaciones', async () => api('/admin/calificaciones', { token: tokens.admin }));
    await check('Admin / empresa', async () => api('/admin/empresa', { token: tokens.admin }));
    await check('Admin / configuración de envío', async () => {
      const r = await api('/admin/costos-envio', {
        method: 'POST', token: tokens.admin,
        body: { zona: `Smoke ${s}`, costo_base: 5000, tiempo_estimado: 30 }
      });
      createdZonaId = r.data?.zonaId || null;
      return { ...r, ok: r.status === 200 && Boolean(createdZonaId) };
    }, r => r.ok);
    await check('Admin / crear cupón', async () => {
      const r = await api('/admin/cupones', {
        method: 'POST', token: tokens.admin,
        body: { codigo: `SMOKE${s}`, tipo: 'porcentaje', valor: 10, usos_maximos: 5 }
      });
      createdCuponId = r.data?.cuponId || null;
      return { ...r, ok: r.status === 200 && Boolean(createdCuponId) };
    }, r => r.ok);

    if (createdCategoriaId) {
      await check('Admin / crear producto', async () => {
        const r = await api('/admin/productos', {
          method: 'POST', token: tokens.admin,
          body: { nombre: `Producto Smoke ${s}`, precio: 1234, stock: 3, id_categoria: createdCategoriaId }
        });
        createdProductoId = r.data?.productoId || null;
        return { ...r, ok: r.status === 200 && Boolean(createdProductoId) };
      }, r => r.ok);
      if (createdProductoId) {
        await check('Admin / editar producto', async () => api(`/admin/productos/${createdProductoId}`, {
          method: 'PUT', token: tokens.admin,
          body: { nombre: `Producto Smoke ${s} editado`, precio: 1500, stock: 4, id_categoria: createdCategoriaId }
        }));
      }
    }

    if (pedidoId && ids.repartidor) {
      await check('Admin / asignar pedido a repartidor', async () => api('/admin/pedidos/asignar', {
        method: 'POST', token: tokens.admin,
        body: { pedidoId, repartidorId: ids.repartidor }
      }));
    }

    const idRepartidorUsuario = await idUsuarioDeCorreo(correos.repartidor);
    const idClienteUsuario = await idUsuarioDeCorreo(correos.cliente);

    if (pedidoId && idRepartidorUsuario) {
      await check('Chat / contactos del cliente incluyen su repartidor', async () => {
        const r = await api('/chat/contactos', { token: tokens.cliente });
        const incluido = (r.data?.contactos || []).some(c => c.id_usuario === idRepartidorUsuario);
        return { ...r, ok: incluido };
      }, r => r.ok);

      await check('Chat / cliente envía mensaje al repartidor asignado', async () => {
        const r = await api('/chat', {
          method: 'POST', token: tokens.cliente,
          body: { id_receptor: idRepartidorUsuario, id_pedido: pedidoId, contenido: `Hola, va en camino? ${s}` }
        });
        return { ...r, ok: r.status === 201 && Boolean(r.data?.mensaje?.id_mensaje) };
      }, r => r.ok);

      await check('Chat / contactos del repartidor incluyen al cliente', async () => {
        const r = await api('/chat/contactos', { token: tokens.repartidor });
        const incluido = (r.data?.contactos || []).some(c => c.id_usuario === idClienteUsuario);
        return { ...r, ok: incluido };
      }, r => r.ok);

      await check('Chat / repartidor lee el historial del pedido', async () => {
        const r = await api(`/chat/historial/${idClienteUsuario}?id_pedido=${pedidoId}`, { token: tokens.repartidor });
        const encontrado = (r.data?.mensajes || []).some(m => m.contenido.includes(s));
        return { ...r, ok: encontrado };
      }, r => r.ok);

      await check('Chat / repartidor responde al cliente', async () => {
        const r = await api('/chat', {
          method: 'POST', token: tokens.repartidor,
          body: { id_receptor: idClienteUsuario, id_pedido: pedidoId, contenido: `Ya salgo con tu pedido ${s}` }
        });
        return { ...r, ok: r.status === 201 && Boolean(r.data?.mensaje?.id_mensaje) };
      }, r => r.ok);

      await check('Chat / cliente lee la respuesta', async () => {
        const r = await api(`/chat/historial/${idRepartidorUsuario}?id_pedido=${pedidoId}`, { token: tokens.cliente });
        const encontrado = (r.data?.mensajes || []).some(m => m.contenido.includes(`Ya salgo`));
        return { ...r, ok: encontrado };
      }, r => r.ok);

      await check('Chat / contador de no leídos responde', async () => {
        const r = await api('/chat/no-leidos', { token: tokens.cliente });
        return { ...r, ok: Number.isFinite(Number(r.data?.total)) };
      }, r => r.ok);

      await check('Chat / rechaza mensaje sin token', async () => {
        const r = await api('/chat', {
          method: 'POST',
          body: { id_receptor: idRepartidorUsuario, contenido: 'sin token' }
        });
        return { ...r, ok: r.status === 401 };
      }, r => r.ok);

      const [otroCliente] = await (async () => {
        const c = await dbConn();
        try {
          return await c.execute(
            'SELECT id_usuario FROM usuario WHERE rol = ? AND id_usuario <> ? LIMIT 1',
            ['cliente', idClienteUsuario]
          );
        } finally { await c.end(); }
      })();

      if (otroCliente.length) {
        await check('Chat / rechaza cliente -> cliente', async () => {
          const r = await api('/chat', {
            method: 'POST', token: tokens.cliente,
            body: { id_receptor: otroCliente[0].id_usuario, contenido: 'no permitido' }
          });
          return { ...r, ok: r.status === 403 };
        }, r => r.ok);
      }
    }

    await check('Admin / crear staff + código inicial', async () => {
      const r = await api('/admin/usuarios', {
        method: 'POST',
        token: tokens.admin,
        body: {
          nombre_completo: 'Staff Prueba',
          correo: correos.staff,
          contrasena: PASS,
          rol: 'empleado',
          telefono: '3007654321'
        }
      });
      createdStaffId = r.data?.usuario?.id_usuario || null;
      return { ...r, ok: r.status === 201 && createdStaffId && r.data?.debe_cambiar_contrasena !== false };
    }, r => r.ok && r.status === 201);

    if (createdStaffId) {
      await check('Admin / reenviar código al staff', async () => api(`/admin/usuarios/${createdStaffId}/reenviar-codigo`, { method: 'POST', token: tokens.admin }));

      await check('Cambio obligatorio / sin código es rechazado', async () => {
        const r = await api('/auth/login', { method: 'POST', body: { correo: correos.staff, contrasena: PASS } });
        const token = r.data?.token;
        const cambio = await api('/auth/cambiar-contrasena', {
          method: 'POST', token,
          body: { contrasena_actual: PASS, nueva_contrasena: 'Nueva1234', codigo: '000000' }
        });
        return { ...cambio, ok: cambio.status === 400 };
      }, r => r.ok);

      await check('Cambio obligatorio / código correcto', async () => {
        const login = await api('/auth/login', { method: 'POST', body: { correo: correos.staff, contrasena: PASS } });
        const token = login.data?.token;
        const codigo = await recuperarCodigoInicial(createdStaffId, correos.staff);
        if (!codigo) return { status: 0, data: { error: 'No se pudo recuperar el código de prueba' }, ok: false };
        const r = await api('/auth/cambiar-contrasena', {
          method: 'POST', token,
          body: { contrasena_actual: PASS, nueva_contrasena: 'Nueva1234', codigo }
        });
        return { ...r, ok: r.status === 200 && r.data?.usuario?.debe_cambiar_contrasena === false };
      }, r => r.ok);

      await check('Admin / editar usuario de prueba', async () => api(`/admin/usuarios/${createdStaffId}`, {
        method: 'PUT', token: tokens.admin,
        body: { nombre_completo: 'Staff Prueba Editado', correo: correos.staff, telefono: '3001112233' }
      }));
      await check('Admin / cambiar estado del usuario', async () => api(`/admin/usuarios/${createdStaffId}/estado`, {
        method: 'PATCH', token: tokens.admin, body: { estado: 'inactivo' }
      }));
    }

    await check('Empleado / inventario', async () => api('/empleado/inventario', { token: tokens.empleado }));
    await check('Empleado / pedidos', async () => api('/empleado/pedidos', { token: tokens.empleado }));
    await check('Empleado / daños', async () => api('/empleado/danos', { token: tokens.empleado }));

    await check('Repartidor / mis pedidos', async () => api(`/repartidor/${ids.repartidor}/pedidos`, { token: tokens.repartidor }));
    await check('Repartidor / pedidos disponibles', async () => api(`/repartidor/${ids.repartidor}/pedidos-disponibles`, { token: tokens.repartidor }));
    await check('Repartidor / estadísticas', async () => api(`/repartidor/${ids.repartidor}/estadisticas`, { token: tokens.repartidor }));
    await check('Repartidor / perfil', async () => api(`/repartidor/${ids.repartidor}`, { token: tokens.repartidor }));
    await check('Repartidor / disponibilidad', async () => api(`/repartidor/${ids.repartidor}/disponibilidad`, {
      method: 'PUT', token: tokens.repartidor, body: { disponible: 0 }
    }));
    await check('Repartidor / actualizar ubicación', async () => api('/ubicacion/actualizar', {
      method: 'POST', token: tokens.repartidor,
      body: { id_repartidor: ids.repartidor, latitud: 20.6597, longitud: -103.3496, precision_gps: 10 }
    }));
    await check('Repartidor / consultar ubicación', async () => api(`/ubicacion/${ids.repartidor}`, { token: tokens.repartidor }));
    await check('Repartidor / historial de ubicación', async () => api(`/ubicacion/${ids.repartidor}/historial`, { token: tokens.repartidor }));

    await check('Notificaciones', async () => api(`/notificaciones/${ids.cliente || ids.admin}`, { token: tokens.cliente || tokens.admin }));

    await check('Contacto / enviar mensaje', async () => {
      const r = await api('/contacto', {
        method: 'POST',
        body: { nombre: 'Prueba', correo: correos.cliente, asunto: 'Smoke', mensaje: 'Mensaje de prueba automatizada' }
      });
      contactoId = r.data?.id_contacto || null;
      return r;
    }, r => r.status === 200 || r.status === 201);
    await check('Contacto / bandeja admin', async () => api('/contacto', { token: tokens.admin }), r => Array.isArray(r.data?.mensajes));
    if (contactoId) {
      await check('Contacto / marcar como leído', async () => api(`/contacto/${contactoId}/leido`, { method: 'PATCH', token: tokens.admin }));
    }

    await check('Recuperación / forgot-password (correo inexistente)', async () => api('/auth/forgot-password', {
      method: 'POST', body: { correo: `noexiste_${s}@test.local` }
    }));
    await check('Recuperación / verificar-codigo rechaza código inválido', async () => {
      const r = await api('/auth/verificar-codigo', {
        method: 'POST', body: { correo: correos.cliente, codigo: 'ABC' }
      });
      return { ...r, ok: r.status === 400 };
    }, r => r.ok);
    await check('Recuperación / verificar-token rechaza token inválido', async () => {
      const r = await api('/auth/verificar-token?token=invalido');
      return { ...r, ok: r.status === 200 && r.data?.valido === false };
    }, r => r.ok);

    await check('WebSocket / conexión socket.io', async () => new Promise((resolve) => {
      const socket = io(SOCKET_URL, { transports: ['websocket'], timeout: 4000 });
      const done = (ok, detalle) => {
        socket.disconnect();
        resolve({ status: ok ? 200 : 500, data: { detalle }, ok });
      };
      socket.on('connect', () => { socketConnected = true; done(true, 'conectado'); });
      socket.on('connect_error', (e) => done(false, e.message));
      setTimeout(() => done(false, 'timeout'), 5000);
    }), r => r.ok);

    if (createdStaffId) {
      await check('Admin / eliminar usuario de prueba', async () => api(`/admin/usuarios/${createdStaffId}`, {
        method: 'DELETE', token: tokens.admin
      }));
    }
  } finally {
    await limpiar();
  }

  const fallos = resultados.filter(r => !r.ok);
  console.log(`\nRESUMEN: ${resultados.length - fallos.length}/${resultados.length} pruebas OK`);
  if (fallos.length) {
    console.log('FALLOS:');
    fallos.forEach(f => console.log(` - ${f.nombre}: ${f.detalle}`));
    process.exitCode = 1;
  }
})().catch(error => {
  console.error('ERROR GENERAL:', error);
  process.exitCode = 1;
});
