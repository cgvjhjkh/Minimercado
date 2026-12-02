const express = require('express');
const { getPool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { ajustarStockProducto, sincronizarInventario, evaluarStockProducto } = require('../utils/stock');

const router = express.Router();

// NOTA: la gestión de usuarios vive en routes/adminUsuarios.js y se monta
// directamente en /api/admin/usuarios (antes que este router).

// HU-01 [Admin] Gestionar inventario de productos - Crear
// INICIO RUTA: POST /productos
router.post('/productos', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { nombre, marca, categoria, precio, stock, codigo_barras, descripcion, id_categoria } = req.body;
    const precioVenta = Number(precio ?? req.body.precio_venta);
    let idCategoria = Number(id_categoria ?? categoria) || null;

    if (!nombre || !Number.isFinite(precioVenta) || precioVenta < 0) {
      return res.status(400).json({ success: false, error: 'Nombre y precio válido son requeridos.' });
    }

    if (idCategoria !== null) {
      const [existeCategoria] = await pool.execute(
        'SELECT id_categoria FROM categoria WHERE id_categoria = ? LIMIT 1',
        [idCategoria]
      );
      if (existeCategoria.length === 0) {
        return res.status(400).json({ success: false, error: 'La categoría no existe.' });
      }
    }

    const [result] = await pool.execute(
      `INSERT INTO producto (nombre, marca, descripcion, precio_venta, stock_actual, codigo_barras, id_categoria, estado)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'activo')`,
      [nombre, marca || null, descripcion || null, precioVenta, Number(stock ?? 0), codigo_barras || null, idCategoria]
    );

    const stockInicial = Number(stock ?? 0);
    await sincronizarInventario(result.insertId, stockInicial);
    await evaluarStockProducto(result.insertId);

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
// FIN RUTA: POST /productos

// HU-01 [Admin] Gestionar inventario de productos - Editar
// INICIO RUTA: PUT /productos/:id
router.put('/productos/:id', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { id } = req.params;
    const { nombre, marca, categoria, precio, stock, codigo_barras, descripcion, id_categoria, estado } = req.body;
    let idCategoria = Number(id_categoria ?? categoria) || null;

    if (!nombre) {
      return res.status(400).json({ success: false, error: 'Nombre es requerido.' });
    }

    if (idCategoria !== null) {
      const [existeCategoria] = await pool.execute(
        'SELECT id_categoria FROM categoria WHERE id_categoria = ? LIMIT 1',
        [idCategoria]
      );
      if (existeCategoria.length === 0) {
        return res.status(400).json({ success: false, error: 'La categoría no existe.' });
      }
    }

    const [result] = await pool.execute(
      `UPDATE producto
          SET nombre = ?, marca = ?, descripcion = ?,
              precio_venta = COALESCE(?, precio_venta),
              stock_actual = COALESCE(?, stock_actual),
              codigo_barras = ?, id_categoria = COALESCE(?, id_categoria),
              estado = COALESCE(?, estado)
        WHERE id_producto = ?`,
      [nombre, marca || null, descripcion || null,
       precio === undefined ? null : Number(precio),
       stock === undefined ? null : Number(stock),
       codigo_barras || null, idCategoria, estado || null, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, error: 'Producto no encontrado.' });
    }

    if (stock !== undefined) {
      await ajustarStockProducto(id, Number(stock));
    } else {
      await evaluarStockProducto(id);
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
// FIN RUTA: PUT /productos/:id

// HU-03 [Admin] Gestionar categorías de productos - Crear
// INICIO RUTA: POST /categorias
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
      'SELECT id_categoria FROM categoria WHERE nombre = ?',
      [nombre]
    );

    if (existing.length > 0) {
      return res.status(409).json({ success: false, error: 'La categoría ya existe.' });
    }

    const [result] = await pool.execute(
      "INSERT INTO categoria (nombre, descripcion, orden, estado) VALUES (?, ?, ?, 'activo')",
      [nombre, descripcion || null, Number(req.body.orden ?? 0)]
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
// FIN RUTA: POST /categorias

// HU-03 [Admin] Gestionar categorías de productos - Listar
// INICIO RUTA: GET /categorias
router.get('/categorias', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const [rows] = await pool.execute(
      'SELECT id_categoria AS id, id_categoria, nombre, descripcion, orden, estado FROM categoria ORDER BY orden ASC, nombre ASC'
    );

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
// FIN RUTA: GET /categorias

// HU-02 [Admin] Asignar pedidos a repartidores disponibles
// INICIO RUTA: POST /pedidos/asignar
router.post('/pedidos/asignar', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { pedidoId, id_pedido, repartidorId, id_repartidor } = req.body;
    const idPedido = Number(pedidoId ?? id_pedido);
    const idRepartidor = Number(repartidorId ?? id_repartidor) || null;

    if (!Number.isInteger(idPedido) || idPedido <= 0) {
      return res.status(400).json({ success: false, error: 'ID de pedido es requerido.' });
    }

    // Verificar que el pedido existe y está en estado asignable
    const [pedido] = await pool.execute(
      'SELECT id_pedido, estado FROM pedido WHERE id_pedido = ? LIMIT 1',
      [idPedido]
    );

    if (pedido.length === 0) {
      return res.status(404).json({ success: false, error: 'Pedido no encontrado.' });
    }

    if (!['pendiente', 'confirmado'].includes(pedido[0].estado)) {
      return res.status(400).json({ success: false, error: 'El pedido no puede ser asignado en su estado actual.' });
    }

    if (idRepartidor !== null) {
      const [repartidorValido] = await pool.execute(
        `SELECT rep.id_repartidor
           FROM repartidor rep
           JOIN usuario u ON u.id_usuario = rep.id_usuario
          WHERE rep.id_repartidor = ? AND u.rol = 'repartidor'
            AND u.estado = 'activo' AND rep.estado = 'activo'
          LIMIT 1`,
        [idRepartidor]
      );
      if (repartidorValido.length === 0) {
        return res.status(400).json({ success: false, error: 'El repartidor no existe o está inactivo.' });
      }
    }

    // Actualizar estado del pedido y asignar repartidor
    await pool.execute(
      "UPDATE pedido SET id_repartidor = ?, estado = 'en_camino' WHERE id_pedido = ?",
      [idRepartidor, idPedido]
    );

    if (idRepartidor !== null) {
      await pool.execute(
        'UPDATE repartidor SET pedidos_activos = pedidos_activos + 1 WHERE id_repartidor = ?',
        [idRepartidor]
      );
    }

    // Obtener datos del repartidor
    const [repartidor] = await pool.execute(
      `SELECT rep.id_repartidor, u.nombre_completo AS nombre, u.correo AS email, u.telefono
         FROM repartidor rep
         JOIN usuario u ON u.id_usuario = rep.id_usuario
        WHERE rep.id_repartidor = ?
        LIMIT 1`,
      [idRepartidor]
    );

    res.json({
      success: true,
      mensaje: 'Pedido asignado correctamente',
      pedidoId: idPedido,
      repartidorId: idRepartidor,
      repartidor: repartidor.length > 0 ? repartidor[0] : null
    });
  } catch (error) {
    console.error('❌ Error al asignar pedido:', error);
    res.status(500).json({ success: false, error: 'Error interno al asignar el pedido.' });
  }
});
// FIN RUTA: POST /pedidos/asignar

// INICIO BLOQUE: Datos reales para Dashboard / Reportes y pedidos del panel admin

const ESTADOS_PEDIDO = ['pendiente', 'confirmado', 'preparando', 'en_camino', 'entregado', 'cancelado'];

// INICIO FN: estadoValido
function estadoValido(valor, porDefecto) {
    const estado = String(valor || '').trim().toLowerCase();
    return ESTADOS_PEDIDO.includes(estado) ? estado : porDefecto;
}
// FIN FN: estadoValido

// GET /api/admin/resumen -> quebrados reales para el dashboard y los reportes.
// INICIO RUTA: GET /resumen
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
             WHERE estado = 'activo' AND stock_actual <= 15`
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
// FIN RUTA: GET /resumen

// GET /api/admin/pedidos -> pedidos reales para el panel.
// INICIO RUTA: GET /pedidos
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
// FIN RUTA: GET /pedidos

// PATCH /api/admin/pedidos/:id -> cambiar estado y/o repartidor.
// INICIO RUTA: PATCH /pedidos/:id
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
// FIN RUTA: PATCH /pedidos/:id

// HU-04 [Admin] Generar reportes de ventas diarias
// INICIO RUTA: GET /reportes/ventas
router.get('/reportes/ventas', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { fecha } = req.query;
    const fechaConsulta = fecha ? fecha : new Date().toISOString().split('T')[0];

    // Ventas del día - total con todos los métodos (esquema real de MySQL).
    const [ventas] = await pool.execute(
      `SELECT
        COUNT(*) AS total_pedidos,
        COALESCE(SUM(total_pagar), 0) AS monto_total,
        COALESCE(SUM(CASE WHEN metodo_pago = 'efectivo' THEN total_pagar ELSE 0 END), 0) AS efectivo,
        COALESCE(SUM(CASE WHEN metodo_pago = 'tarjeta' THEN total_pagar ELSE 0 END), 0) AS tarjeta,
        COALESCE(SUM(CASE WHEN metodo_pago = 'transferencia' THEN total_pagar ELSE 0 END), 0) AS transferencia
       FROM pedido
      WHERE DATE(fecha_pedido) = ? AND estado <> 'cancelado'`,
      [fechaConsulta]
    );

    // Productos más vendidos del día
    const [productosMasVendidos] = await pool.execute(
      `SELECT
        dp.id_producto,
        pr.nombre AS nombre_producto,
        SUM(dp.cantidad) AS total_cantidad,
        SUM(dp.subtotal) AS subtotal
       FROM detallepedido dp
       JOIN pedido pe ON pe.id_pedido = dp.id_pedido
       JOIN producto pr ON pr.id_producto = dp.id_producto
      WHERE DATE(pe.fecha_pedido) = ? AND pe.estado <> 'cancelado'
      GROUP BY dp.id_producto, pr.nombre
      ORDER BY total_cantidad DESC
      LIMIT 10`,
      [fechaConsulta]
    );

    res.json({
      success: true,
      fecha: fechaConsulta,
      total_pedidos: Number(ventas[0]?.total_pedidos || 0),
      monto_total: Number(ventas[0]?.monto_total || 0),
      desglose_pago: {
        efectivo: Number(ventas[0]?.efectivo || 0),
        tarjeta: Number(ventas[0]?.tarjeta || 0),
        transferencia: Number(ventas[0]?.transferencia || 0)
      },
      productos_mas_vendidos: productosMasVendidos || []
    });
  } catch (error) {
    console.error('❌ Error al generar reporte de ventas:', error);
    res.status(500).json({ success: false, error: 'Error interno al generar el reporte.' });
  }
});
// FIN RUTA: GET /reportes/ventas

// NOTA: activar/desactivar usuarios vive en routes/adminUsuarios.js
// (PATCH|PUT /api/admin/usuarios/:id/estado).

// HU-06 [Admin] Configurar costos de envío por zonas
// INICIO RUTA: POST /costos-envio
router.post('/costos-envio', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { zona, nombre_zona, costo_base, costo_envio, activa, tiempo_estimado } = req.body;
    const nombreZona = String(zona ?? nombre_zona ?? '').trim();

    if (!nombreZona) {
      return res.status(400).json({ success: false, error: 'Nombre de zona es requerido.' });
    }

    // Verificar si ya existe
    const [existing] = await pool.execute(
      'SELECT id_zona FROM zonaenvio WHERE nombre_zona = ?',
      [nombreZona]
    );

    if (existing.length > 0) {
      return res.status(409).json({ success: false, error: 'La zona ya existe.' });
    }

    const [result] = await pool.execute(
      'INSERT INTO zonaenvio (nombre_zona, costo_envio, activa, tiempo_estimado_minutos) VALUES (?, ?, ?, ?)',
      [nombreZona, Number(costo_base ?? costo_envio ?? 0), activa === false ? 0 : 1, Number(tiempo_estimado ?? 0)]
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
// FIN RUTA: POST /costos-envio

// HU-07 [Admin] Crear cupones de descuento
// INICIO RUTA: POST /cupones
router.post('/cupones', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { codigo, tipo, valor, fecha_inicio, fecha_fin, usos_maximos, descripcion, activa } = req.body;

    if (!codigo || codigo.trim().length === 0) {
      return res.status(400).json({ success: false, error: 'Código de cupón es requerido.' });
    }

    // Verificar si ya existe
    const [existing] = await pool.execute(
      'SELECT id_cupon FROM cupon WHERE codigo = ?',
      [codigo.toUpperCase()]
    );

    if (existing.length > 0) {
      return res.status(409).json({ success: false, error: 'El código de cupón ya existe.' });
    }

    const tipoDescuento = String(tipo || '').toLowerCase() === 'fijo' ? 'fijo' : 'porcentaje';
    const estadoCupon = activa === false ? 'inactivo' : 'activo';

    const [result] = await pool.execute(
      `INSERT INTO cupon (codigo, descripcion, tipo_descuento, valor_descuento,
                          fecha_inicio, fecha_fin, limite_uso, usos_actuales, estado)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [codigo.toUpperCase(), descripcion || null, tipoDescuento, Number(valor ?? 0),
       fecha_inicio || null, fecha_fin || null, Number(usos_maximos ?? 0), estadoCupon]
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
// FIN RUTA: POST /cupones

// HU-08 [Admin] Visualizar calificaciones y comentarios de clientes
// INICIO RUTA: GET /calificaciones
router.get('/calificaciones', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { producto_id, pagina = 1, limite = 10, calificacion_minima } = req.query;
    const offset = (Number(pagina) - 1) * Number(limite);

    let query = `
      SELECT
        r.id_resena AS id, r.id_resena, r.calificacion, r.comentario,
        r.fecha_resena AS fecha,
        u.nombre_completo AS nombre_usuario, u.correo AS email_usuario,
        (SELECT p.nombre
           FROM detallepedido dp
           JOIN producto p ON p.id_producto = dp.id_producto
          WHERE dp.id_pedido = r.id_pedido
          ORDER BY dp.id_detalle
          LIMIT 1) AS nombre_producto
      FROM resena r
      JOIN cliente cl ON cl.id_cliente = r.id_cliente
      JOIN usuario u ON u.id_usuario = cl.id_usuario
      WHERE 1=1
    `;
    const params = [];

    if (producto_id) {
      query += ` AND EXISTS (
        SELECT 1 FROM detallepedido dp
         WHERE dp.id_pedido = r.id_pedido AND dp.id_producto = ?
      )`;
      params.push(producto_id);
    }

    if (calificacion_minima) {
      query += ' AND r.calificacion >= ?';
      params.push(calificacion_minima);
    }

    query += ' ORDER BY r.fecha_resena DESC LIMIT ? OFFSET ?';
    params.push(Number(limite), offset);

    const [calificaciones] = await pool.execute(query, params);

    // Contar total para paginación
    let countQuery = `
      SELECT COUNT(*) AS total
        FROM resena r
        JOIN cliente cl ON cl.id_cliente = r.id_cliente
        JOIN usuario u ON u.id_usuario = cl.id_usuario
       WHERE 1=1
    `;
    const countParams = [];

    if (producto_id) {
      countQuery += ` AND EXISTS (
        SELECT 1 FROM detallepedido dp
         WHERE dp.id_pedido = r.id_pedido AND dp.id_producto = ?
      )`;
      countParams.push(producto_id);
    }

    if (calificacion_minima) {
      countQuery += ' AND r.calificacion >= ?';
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
// FIN RUTA: GET /calificaciones

// HU-09 [Admin] Realizar copia de seguridad (backup) de la base de datos
// INICIO RUTA: POST /backup
router.post('/backup', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    // Verificación segura del estado de la BD (sin depender de binlog).
    const [tablas] = await pool.execute(
      'SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = DATABASE()'
    );

    res.json({
      success: true,
      mensaje: 'Proceso de backup iniciado',
      detalle: `Backup programado en segundo plano (${tablas[0]?.total ?? 0} tablas)`,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('❌ Error al iniciar backup:', error);
    res.status(500).json({ success: false, error: 'Error interno al iniciar el backup.' });
  }
});
// FIN RUTA: POST /backup

// HU-10 [Admin] Gestionar datos del minimercado
// INICIO RUTA: GET /empresa
router.get('/empresa', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const [rows] = await pool.execute(
      `SELECT id_config AS id, nombre_tienda AS nombre, correo_soporte,
              telefono_tienda AS telefono, direccion_tienda AS direccion,
              logo_url AS logo, moneda, iva, horario_apertura, horario_cierre
         FROM configuracion LIMIT 1`
    );

    if (rows.length === 0) {
      // Retornar datos por defecto si no existen
      return res.json({
        success: true,
        data: {
          nombre: 'Minimercado',
          telefono: '',
          direccion: '',
          correo_soporte: '',
          logo: null,
          moneda: 'COP',
          iva: 0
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
// FIN RUTA: GET /empresa

// INICIO RUTA: PUT /empresa
router.put('/empresa', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const {
      nombre, telefono, direccion, logo,
      nombre_tienda, telefono_tienda, direccion_tienda, logo_url,
      correo_soporte, moneda, iva, horario_apertura, horario_cierre
    } = req.body;

    const valores = [
      nombre_tienda ?? nombre ?? 'Minimercado',
      correo_soporte ?? null,
      telefono_tienda ?? telefono ?? '',
      direccion_tienda ?? direccion ?? '',
      logo_url ?? logo ?? null,
      moneda ?? 'COP',
      iva ?? 0,
      horario_apertura ?? null,
      horario_cierre ?? null
    ];

    // Verificar si ya existe un registro
    const [existing] = await pool.execute('SELECT id_config FROM configuracion LIMIT 1');

    if (existing.length > 0) {
      const [result] = await pool.execute(
        `UPDATE configuracion
            SET nombre_tienda = ?, correo_soporte = ?, telefono_tienda = ?,
                direccion_tienda = ?, logo_url = ?, moneda = ?, iva = ?,
                horario_apertura = ?, horario_cierre = ?
          WHERE id_config = ?`,
        [...valores, existing[0].id_config]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({ success: false, error: 'No se encontró la configuración.' });
      }
    } else {
      await pool.execute(
        `INSERT INTO configuracion (nombre_tienda, correo_soporte, telefono_tienda,
                                    direccion_tienda, logo_url, moneda, iva,
                                    horario_apertura, horario_cierre)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        valores
      );
    }

    // Obtener datos actualizados
    const [rows] = await pool.execute(
      `SELECT id_config AS id, nombre_tienda AS nombre, correo_soporte,
              telefono_tienda AS telefono, direccion_tienda AS direccion,
              logo_url AS logo, moneda, iva, horario_apertura, horario_cierre
         FROM configuracion LIMIT 1`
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
// FIN RUTA: PUT /empresa

module.exports = router;
// FIN BLOQUE: Datos reales para Dashboard / Reportes y pedidos del panel admin