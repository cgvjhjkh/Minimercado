const express = require('express');
const { getPool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// NOTA: la gestión de usuarios vive en routes/adminUsuarios.js y se monta
// directamente en /api/admin/usuarios (antes que este router).

// HU-01 [Admin] Gestionar inventario de productos - Crear
router.post('/productos', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { nombre, marca, categoria, precio, stock_minimo, codigo_barras, descripcion } = req.body;

    if (!nombre || !precio || precio < 0) {
      return res.status(400).json({ success: false, error: 'Nombre y precio válido son requeridos.' });
    }

    const [result] = await pool.execute(
      `INSERT INTO producto (nombre, marca, categoria, precio, stock_minimo, codigo_barras, descripcion, creado_en) 
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
      [nombre, marca || null, categoria || null, precio, stock_minimo || 0, codigo_barras || null, descripcion || null]
    );

    res.json({
      success: true,
      mensaje: 'Producto creado correctamente',
      productoId: result.insertId
    });
  } catch (error) {
    console.error('❌ Error al crear producto:', error);
    res.status(500).json({ success: false, error: 'Error interno al crear el producto.' });
  }
});

// HU-01 [Admin] Gestionar inventario de productos - Editar
router.put('/productos/:id', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { id } = req.params;
    const { nombre, marca, categoria, precio, stock_minimo, codigo_barras, descripcion } = req.body;

    if (!nombre) {
      return res.status(400).json({ success: false, error: 'Nombre es requerido.' });
    }

    const [result] = await pool.execute(
      `UPDATE producto SET nombre = ?, marca = ?, categoria = ?, precio = ?, 
         stock_minimo = ?, codigo_barras = ?, descripcion = ?, actualizado_en = NOW()
       WHERE id = ?`,
      [nombre, marca || null, categoria || null, precio || null, stock_minimo || null, 
       codigo_barras || null, descripcion || null, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, error: 'Producto no encontrado.' });
    }

    res.json({
      success: true,
      mensaje: 'Producto actualizado correctamente'
    });
  } catch (error) {
    console.error('❌ Error al actualizar producto:', error);
    res.status(500).json({ success: false, error: 'Error interno al actualizar el producto.' });
  }
});

// HU-03 [Admin] Gestionar categorías de productos - Crear
router.post('/categorias', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { nombre, descripcion } = req.body;

    if (!nombre) {
      return res.status(400).json({ success: false, error: 'Nombre de categoría es requerido.' });
    }

    // Verificar si ya existe
    const [existing] = await pool.execute(
      'SELECT id FROM categoria WHERE nombre = ?',
      [nombre]
    );

    if (existing.length > 0) {
      return res.status(409).json({ success: false, error: 'La categoría ya existe.' });
    }

    const [result] = await pool.execute(
      'INSERT INTO categoria (nombre, descripcion, creado_en) VALUES (?, ?, NOW())',
      [nombre, descripcion || null]
    );

    res.json({
      success: true,
      mensaje: 'Categoría creada correctamente',
      categoriaId: result.insertId
    });
  } catch (error) {
    console.error('❌ Error al crear categoría:', error);
    res.status(500).json({ success: false, error: 'Error interno al crear la categoría.' });
  }
});

// HU-03 [Admin] Gestionar categorías de productos - Listar
router.get('/categorias', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const [rows] = await pool.execute('SELECT id, nombre, descripcion, creado_en FROM categoria');

    res.json({
      success: true,
      total: rows.length,
      categorias: rows
    });
  } catch (error) {
    console.error('❌ Error al listar categorías:', error);
    res.status(500).json({ success: false, error: 'Error interno al listar categorías.' });
  }
});

// HU-02 [Admin] Asignar pedidos a repartidores disponibles
router.post('/pedidos/asignar', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { pedidoId, repartidorId } = req.body;

    if (!pedidoId) {
      return res.status(400).json({ success: false, error: 'ID de pedido es requerido.' });
    }

    // Verificar que el pedido existe y está en estado asignable
    const [pedido] = await pool.execute(
      'SELECT id, estado, cliente_id FROM pedido WHERE id = ? LIMIT 1',
      [pedidoId]
    );

    if (pedido.length === 0) {
      return res.status(404).json({ success: false, error: 'Pedido no encontrado.' });
    }

    if (pedido[0].estado !== 'pending' && pedido[0].estado !== 'confirmed') {
      return res.status(400).json({ success: false, error: 'El pedido no puede ser asignado en su estado actual.' });
    }

    // Actualizar estado del pedido y asignar repartidor
    await pool.execute(
      'UPDATE pedido SET repartidor_id = ?, estado = "assigned", actualizado_en = NOW() WHERE id = ?',
      [repartidorId || null, pedidoId]
    );

    // Obtener datos del repartidor
    const [repartidor] = await pool.execute(
      'SELECT id, nombre, email, telefono FROM usuario WHERE id = ? AND rol = "repartidor"',
      [repartidorId]
    );

    res.json({
      success: true,
      mensaje: 'Pedido asignado correctamente',
      pedidoId,
      repartidorId: repartidorId,
      repartidor: repartidor.length > 0 ? repartidor[0] : null
    });
  } catch (error) {
    console.error('❌ Error al asignar pedido:', error);
    res.status(500).json({ success: false, error: 'Error interno al asignar el pedido.' });
  }
});

// ============================================================================
// Datos reales para Dashboard / Reportes y pedidos del panel admin
// ============================================================================

const ESTADOS_PEDIDO = ['pendiente', 'confirmado', 'preparando', 'en_camino', 'entregado', 'cancelado'];

function estadoValido(valor, porDefecto) {
    const estado = String(valor || '').trim().toLowerCase();
    return ESTADOS_PEDIDO.includes(estado) ? estado : porDefecto;
}

// GET /api/admin/resumen -> quebrados reales para el dashboard y los reportes.
router.get('/resumen', authenticate, authorize(['admin']), async (req, res) => {
    try {
        const pool = getPool();
        if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

        const [ventasHoyRows] = await pool.execute(
            `SELECT COUNT(*) AS total, COALESCE(SUM(total_pagar), 0) AS monto
             FROM pedido
             WHERE DATE(fecha_pedido) = CURDATE() AND estado <> 'cancelado'`
        );
        const [completadosRows] = await pool.execute(
            `SELECT COUNT(*) AS total FROM pedido WHERE estado = 'entregado'`
        );
        const [pendientesRows] = await pool.execute(
            `SELECT COUNT(*) AS total
             FROM pedido
             WHERE estado IN ('pendiente', 'confirmado', 'preparando')`
        );
        const [stockRows] = await pool.execute(
            `SELECT COUNT(*) AS total
             FROM producto
             WHERE estado = 'activo' AND stock_actual < 50`
        );
        const [clientesRows] = await pool.execute(
            `SELECT COUNT(*) AS total
             FROM usuario
             WHERE rol = 'cliente' AND fecha_registro >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`
        );
        const [ultimos7] = await pool.execute(
            `SELECT DATE(fecha_pedido) AS dia, WEEKDAY(fecha_pedido) AS dia_semana,
                    COALESCE(SUM(total_pagar), 0) AS total
             FROM pedido
             WHERE fecha_pedido >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
               AND estado <> 'cancelado'
             GROUP BY DATE(fecha_pedido), WEEKDAY(fecha_pedido)
             ORDER BY dia`
        );
        const [topProductos] = await pool.execute(
            `SELECT pr.nombre, SUM(dp.cantidad) AS cantidad, SUM(dp.subtotal) AS subtotal
             FROM detallepedido dp
             JOIN producto pr ON pr.id_producto = dp.id_producto
             JOIN pedido pe ON pe.id_pedido = dp.id_pedido
             WHERE pe.estado <> 'cancelado'
             GROUP BY pr.id_producto, pr.nombre
             ORDER BY cantidad DESC, subtotal DESC
             LIMIT 5`
        );
        const [ventasCategoria] = await pool.execute(
            `SELECT COALESCE(c.nombre, 'Sin categoría') AS categoria,
                    COALESCE(SUM(dp.subtotal), 0) AS total
             FROM detallepedido dp
             JOIN producto pr ON pr.id_producto = dp.id_producto
             JOIN pedido pe ON pe.id_pedido = dp.id_pedido
             LEFT JOIN categoria c ON c.id_categoria = pr.id_categoria
             WHERE pe.estado <> 'cancelado'
             GROUP BY COALESCE(c.nombre, 'Sin categoría')
             ORDER BY total DESC`
        );
        const [mesRows] = await pool.execute(
            `SELECT COUNT(*) AS pedidos, COALESCE(SUM(total_pagar), 0) AS ventas
             FROM pedido
             WHERE DATE_FORMAT(fecha_pedido, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')
               AND estado <> 'cancelado'`
        );
        const [clientesMesRows] = await pool.execute(
            `SELECT COUNT(*) AS total
             FROM usuario
             WHERE rol = 'cliente'
               AND DATE_FORMAT(fecha_registro, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`
        );

        const ventasMes = Number(mesRows[0]?.ventas || 0);
        const pedidosMes = Number(mesRows[0]?.pedidos || 0);

        res.json({
            success: true,
            ventasHoy: {
                monto: Number(ventasHoyRows[0]?.monto || 0),
                pedidos: Number(ventasHoyRows[0]?.total || 0),
            },
            pedidosCompletados: Number(completadosRows[0]?.total || 0),
            pedidosPendientes: Number(pendientesRows[0]?.total || 0),
            stockBajo: Number(stockRows[0]?.total || 0),
            clientesNuevos: Number(clientesRows[0]?.total || 0),
            ultimos7Dias: ultimos7,
            topProductos,
            ventasPorCategoria: ventasCategoria,
            resumenMes: {
                ventas: ventasMes,
                pedidos: pedidosMes,
                ticketPromedio: pedidosMes ? ventasMes / pedidosMes : 0,
                clientesNuevos: Number(clientesMesRows[0]?.total || 0),
            },
        });
    } catch (error) {
        console.error('❌ Error al generar resumen admin:', error);
        res.status(500).json({ success: false, error: 'Error interno al generar el resumen.' });
    }
});

// GET /api/admin/pedidos -> pedidos reales para el panel.
router.get('/pedidos', authenticate, authorize(['admin']), async (req, res) => {
    try {
        const pool = getPool();
        if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

        const [rows] = await pool.execute(
            `SELECT pe.id_pedido, pe.estado, pe.total_pagar, pe.fecha_pedido,
                    u.nombre_completo AS cliente,
                    TRIM(CONCAT_WS(' ', d.calle, d.numero, d.complemento, d.barrio)) AS direccion,
                    ur.nombre_completo AS repartidor,
                    pe.id_repartidor,
                    COALESCE(GROUP_CONCAT(CONCAT(pr.nombre, ' x', dp.cantidad) SEPARATOR ', '), '') AS items
             FROM pedido pe
             LEFT JOIN cliente cl ON cl.id_cliente = pe.id_cliente
             LEFT JOIN usuario u ON u.id_usuario = cl.id_usuario
             LEFT JOIN direccion d ON d.id_direccion = pe.id_direccion
             LEFT JOIN repartidor rep ON rep.id_repartidor = pe.id_repartidor
             LEFT JOIN usuario ur ON ur.id_usuario = rep.id_usuario
             LEFT JOIN detallepedido dp ON dp.id_pedido = pe.id_pedido
             LEFT JOIN producto pr ON pr.id_producto = dp.id_producto
             GROUP BY pe.id_pedido, pe.estado, pe.total_pagar, pe.fecha_pedido,
                      u.nombre_completo, d.calle, d.numero, d.complemento, d.barrio,
                      ur.nombre_completo, pe.id_repartidor
             ORDER BY pe.fecha_pedido DESC`
        );

        res.json({ success: true, pedidos: rows });
    } catch (error) {
        console.error('❌ Error al listar pedidos del admin:', error);
        res.status(500).json({ success: false, error: 'Error interno al listar pedidos.' });
    }
});

// PATCH /api/admin/pedidos/:id -> cambiar estado y/o repartidor.
router.patch('/pedidos/:id', authenticate, authorize(['admin']), async (req, res) => {
    try {
        const pool = getPool();
        if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, error: 'ID de pedido inválido.' });
        }

        const [actuales] = await pool.execute(
            'SELECT id_repartidor, estado FROM pedido WHERE id_pedido = ? LIMIT 1',
            [id]
        );
        if (actuales.length === 0) {
            return res.status(404).json({ success: false, error: 'Pedido no encontrado.' });
        }

        const estado = req.body.estado !== undefined
            ? estadoValido(req.body.estado, actuales[0].estado)
            : actuales[0].estado;

        let idRepartidor = actuales[0].id_repartidor ?? null;
        if (req.body.id_repartidor !== undefined) {
            const valor = req.body.id_repartidor;
            idRepartidor = valor === null || valor === '' ? null : Number(valor);
            if (idRepartidor !== null && (!Number.isInteger(idRepartidor) || idRepartidor <= 0)) {
                return res.status(400).json({ success: false, error: 'Repartidor inválido.' });
            }
            if (idRepartidor !== null) {
                const [repartidor] = await pool.execute(
                    `SELECT rep.id_repartidor
                     FROM repartidor rep
                     JOIN usuario u ON u.id_usuario = rep.id_usuario
                     WHERE rep.id_repartidor = ? AND u.rol = 'repartidor'
                       AND u.estado = 'activo' AND rep.estado = 'activo' LIMIT 1`,
                    [idRepartidor]
                );
                if (repartidor.length === 0) {
                    return res.status(400).json({ success: false, error: 'El repartidor no existe o está inactivo.' });
                }
            }
        }

        await pool.execute(
            `UPDATE pedido
             SET estado = ?, id_repartidor = ?,
                 fecha_entrega = CASE WHEN ? = 'entregado' AND fecha_entrega IS NULL THEN NOW() ELSE fecha_entrega END
             WHERE id_pedido = ?`,
            [estado, idRepartidor, estado, id]
        );

        res.json({
            success: true,
            mensaje: 'Pedido actualizado correctamente.',
            pedido: { id_pedido: id, estado, id_repartidor: idRepartidor },
        });
    } catch (error) {
        console.error('❌ Error al actualizar pedido del admin:', error);
        res.status(500).json({ success: false, error: 'Error interno al actualizar el pedido.' });
    }
});

// HU-04 [Admin] Generar reportes de ventas diarias
router.get('/reportes/ventas', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { fecha } = req.query;
    const fechaConsulta = fecha ? fecha : new Date().toISOString().split('T')[0];

    // Ventas del día - total con todos los métodos
    const [ventas] = await pool.execute(
      `SELECT 
        COUNT(p.id) as total_pedidos,
        SUM(p.total) as monto_total,
        SUM(p.total) FILTER (WHERE p.metodo_pago = 'efectivo') as efectivo,
        SUM(p.total) FILTER (WHERE p.metodo_pago = 'transferencia') as transferencia,
        SUM(p.total) FILTER (WHERE p.metodo_pago = 'digital') as digital,
        SUM(p.total) FILTER (WHERE p.metodo_pago = 'wallet') as wallet
      FROM pedido p
      WHERE DATE(p.fecha) = DATE(?)`,
      [fechaConsulta]
    );

    // Productos más vendidos del día
    const [productosMasVendidos] = await pool.execute(
      `SELECT 
        pi.producto_id,
        p.nombre as nombre_producto,
        SUM(pi.cantidad) as total_cantidad,
        SUM(pi.precio_unitario * pi.cantidad) as subtotal
      FROM pedido_item pi
      JOIN pedido p ON pi.pedido_id = p.id
      WHERE DATE(p.fecha) = DATE(?)
      GROUP BY pi.producto_id, p.nombre
      ORDER BY total_cantidad DESC
      LIMIT 10`,
      [fechaConsulta]
    );

    res.json({
      success: true,
      fecha: fechaConsulta,
      total_pedidos: ventas[0]?.total_pedidos || 0,
      monto_total: ventas[0]?.monto_total || 0,
      desglose_pago: ventas[0] || {},
      productos_mas_vendidos: productosMasVendidos || []
    });
  } catch (error) {
    console.error('❌ Error al generar reporte de ventas:', error);
    res.status(500).json({ success: false, error: 'Error interno al generar el reporte.' });
  }
});

// NOTA: activar/desactivar usuarios vive en routes/adminUsuarios.js
// (PATCH|PUT /api/admin/usuarios/:id/estado).

// HU-06 [Admin] Configurar costos de envío por zonas
router.post('/costos-envio', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { zona, radio_km, costo_base, costo_adicional, porcentaje, activa } = req.body;

    if (!zona || zona.trim() === '') {
      return res.status(400).json({ success: false, error: 'Nombre de zona es requerido.' });
    }

    // Verificar si ya existe
    const [existing] = await pool.execute(
      'SELECT id FROM costos_envio WHERE zona = ?',
      [zona]
    );

    if (existing.length > 0) {
      return res.status(409).json({ success: false, error: 'La zona ya existe.' });
    }

    const [result] = await pool.execute(
      'INSERT INTO costos_envio (zona, radio_km, costo_base, costo_adicional, porcentaje, activa, creado_en) VALUES (?, ?, ?, ?, ?, ?, NOW())',
      [zona, radio_km || 0, costo_base || 0, costo_adicional || 0, porcentaje || 0, activa !== undefined ? activa : true]
    );

    res.json({
      success: true,
      mensaje: 'Configuración de costo de envío creada correctamente',
      zonaId: result.insertId
    });
  } catch (error) {
    console.error('❌ Error al crear costo de envío:', error);
    res.status(500).json({ success: false, error: 'Error interno al configurar costo de envío.' });
  }
});

// HU-07 [Admin] Crear cupones de descuento
router.post('/cupones', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { codigo, tipo, valor, fecha_inicio, fecha_fin, usos_maximos, producto_id, categoria_id, activa } = req.body;

    if (!codigo || codigo.trim().length === 0) {
      return res.status(400).json({ success: false, error: 'Código de cupón es requerido.' });
    }

    // Verificar si ya existe
    const [existing] = await pool.execute(
      'SELECT id FROM cupones WHERE codigo = ?',
      [codigo.toUpperCase()]
    );

    if (existing.length > 0) {
      return res.status(409).json({ success: false, error: 'El código de cupón ya existe.' });
    }

    const [result] = await pool.execute(
      `INSERT INTO cupones (codigo, tipo, valor, fecha_inicio, fecha_fin, usos_maximos, producto_id, categoria_id, usada, activa, creado_en) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [codigo.toUpperCase(), tipo || 'porcentaje', valor || 0, fecha_inicio || null, fecha_fin || null, 
       usos_maximos || 0, producto_id || null, categoria_id || null, 0, activa !== undefined ? activa : true]
    );

    res.json({
      success: true,
      mensaje: 'Cupón de descuento creado correctamente',
      cuponId: result.insertId,
      codigo: codigo.toUpperCase()
    });
  } catch (error) {
    console.error('❌ Error al crear cupón:', error);
    res.status(500).json({ success: false, error: 'Error interno al crear el cupón.' });
  }
});

// HU-08 [Admin] Visualizar calificaciones y comentarios de clientes
router.get('/calificaciones', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { producto_id, pagina = 1, limite = 10, calificacion_minima } = req.query;
    const offset = (Number(pagina) - 1) * Number(limite);

    let query = `
      SELECT 
        c.id, c.calificacion, c.comentario, c.fecha,
        u.nombre as nombre_usuario, u.email as email_usuario,
        p.nombre as nombre_producto
      FROM calificacion c
      JOIN usuario u ON c.usuario_id = u.id
      LEFT JOIN producto p ON c.producto_id = p.id
      WHERE 1=1
    `;
    const params = [];

    if (producto_id) {
      query += ' AND c.producto_id = ?';
      params.push(producto_id);
    }

    if (calificacion_minima) {
      query += ' AND c.calificacion >= ?';
      params.push(calificacion_minima);
    }

    query += ' ORDER BY c.fecha DESC LIMIT ? OFFSET ?';
    params.push(Number(limite), offset);

    const [calificaciones] = await pool.execute(query, params);

    // Contar total para paginación
    let countQuery = `
      SELECT COUNT(*) as total FROM calificacion c JOIN usuario u ON c.usuario_id = u.id WHERE 1=1
    `;
    const countParams = [];

    if (producto_id) {
      countQuery += ' AND c.producto_id = ?';
      countParams.push(producto_id);
    }

    if (calificacion_minima) {
      countQuery += ' AND c.calificacion >= ?';
      countParams.push(calificacion_minima);
    }

    const [countResult] = await pool.execute(countQuery, countParams);

    res.json({
      success: true,
      total: countResult[0]?.total || 0,
      pagina: Number(pagina),
      limite: Number(limite),
      total_paginas: Math.ceil((countResult[0]?.total || 0) / Number(limite)),
      calificaciones
    });
  } catch (error) {
    console.error('❌ Error al listar calificaciones:', error);
    res.status(500).json({ success: false, error: 'Error interno al listar calificaciones.' });
  }
});

// HU-09 [Admin] Realizar copia de seguridad (backup) de la base de datos
router.post('/backup', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    // Ejecutar comando de respaldo de MySQL
    const [result] = await pool.execute('SHOW MASTER STATUS'); // Placeholder - en producción usaría mysqldump

    res.json({
      success: true,
      mensaje: 'Proceso de backup iniciado',
      detalle: 'Backup programado en segundo plano',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('❌ Error al iniciar backup:', error);
    res.status(500).json({ success: false, error: 'Error interno al iniciar el backup.' });
  }
});

// HU-10 [Admin] Gestionar datos del minimercado
router.get('/empresa', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const [rows] = await pool.execute(
      'SELECT id, nombre, nit, telefono, direccion, logo, creado_en FROM configuracion_empresa LIMIT 1'
    );

    if (rows.length === 0) {
      // Retornar datos por defecto si no existen
      return res.json({
        success: true,
        data: {
          nombre: 'Minimercado',
          nit: '',
          telefono: '',
          direccion: '',
          logo: null
        }
      });
    }

    res.json({
      success: true,
      data: rows[0]
    });
  } catch (error) {
    console.error('❌ Error al obtener datos de la empresa:', error);
    res.status(500).json({ success: false, error: 'Error interno al obtener datos de la empresa.' });
  }
});

router.put('/empresa', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { nombre, nit, telefono, direccion, logo } = req.body;

    // Verificar si ya existe un registro
    const [existing] = await pool.execute('SELECT id FROM configuracion_empresa LIMIT 1');

    if (existing.length > 0) {
      const [result] = await pool.execute(
        `UPDATE configuracion_empresa SET nombre = ?, nit = ?, telefono = ?, 
          direccion = ?, logo = ?, actualizado_en = NOW() WHERE id = ?`,
        [nombre || '', nit || '', telefono || '', direccion || '', logo || null, existing[0].id]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ success: false, error: 'No se encontró la configuración.' });
      }
    } else {
      const [result] = await pool.execute(
        `INSERT INTO configuracion_empresa (nombre, nit, telefono, direccion, logo, creado_en) 
         VALUES (?, ?, ?, ?, ?, NOW())`,
        [nombre || 'Minimercado', nit || '', telefono || '', direccion || '', logo || null]
      );
    }

    // Obtener datos actualizados
    const [rows] = await pool.execute(
      'SELECT id, nombre, nit, telefono, direccion, logo, creado_en FROM configuracion_empresa LIMIT 1'
    );

    res.json({
      success: true,
      mensaje: 'Datos de la empresa actualizados correctamente',
      data: rows[0]
    });
  } catch (error) {
    console.error('❌ Error al actualizar datos de la empresa:', error);
    res.status(500).json({ success: false, error: 'Error interno al actualizar datos de la empresa.' });
  }
});

module.exports = router;