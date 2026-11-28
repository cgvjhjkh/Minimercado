const express = require('express');
const { getPool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// HU-01 [Empleado] Escanear el código de barras de los productos al alistar
router.post('/barcode-scan', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { codigo_barras, accion } = req.body; // accion: 'recepcionar' o 'descartar'

    if (!codigo_barras) {
      return res.status(400).json({ success: false, error: 'Código de barras es requerido.' });
    }

    // Buscar producto por código de barras
    const [producto] = await pool.execute(
      'SELECT id, nombre, stock, stock_minimo, fecha_vencimiento FROM producto WHERE codigo_barras = ? LIMIT 1',
      [codigo_barras]
    );

    if (producto.length === 0) {
      return res.status(404).json({ success: false, error: 'Producto con ese código de barras no encontrado.' });
    }

    // Validaciones según la acción
    if (accion === 'recepcionar') {
      // Actualizar stock y registrar recepción
      await pool.execute(
        'UPDATE producto SET stock = stock + 1, actualizado_en = NOW() WHERE id = ?',
        [producto[0].id]
      );

      // Registrar en historial de movimientos
      await pool.execute(
        'INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, usuario_id, descripcion) VALUES (?, \"recepcion\", 1, ?, ?)',
        [producto[0].id, req.user.id, `Recepción de producto con código de barras: ${codigo_barras}`]
      );

      res.json({
        success: true,
        mensaje: 'Producto recibido correctamente',
        producto: { id: producto[0].id, nombre: producto[0].nombre, nuevo_stock: producto[0].stock + 1 }
      });
    } else if (accion === 'descartar') {
      // Marcar como descartado (disminuir stock o cambiar estado)
      await pool.execute(
        'UPDATE producto SET stock = CASE WHEN stock > 0 THEN stock - 1 ELSE 0 END, actualizado_en = NOW() WHERE id = ?',
        [producto[0].id]
      );

      res.json({
        success: true,
        mensaje: 'Producto marcado como descartado',
        producto: { id: producto[0].id, nombre: producto[0].nombre, nuevo_stock: Math.max(0, producto[0].stock - 1) }
      });
    } else {
      res.status(400).json({ success: false, error: 'Acción inválida. Use: recepcionar o descartar.' });
    }
  } catch (error) {
    console.error('❌ Error en barcode-scan:', error);
    res.status(500).json({ success: false, error: 'Error interno al procesar el código de barras.' });
  }
});

// HU-02 [Empleado] Reportar productos próximos a vencer o dañados
router.post('/productos-alert', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { producto_id, tipo, cantidad, fecha_detalle } = req.body; // tipo: 'vencer', 'dañado'

    if (!producto_id || !tipo) {
      return res.status(400).json({ success: false, error: 'Producto ID y tipo de alerta son requeridos.' });
    }

    // Validar que el producto existe
    const [producto] = await pool.execute(
      'SELECT id, nombre, stock, stock_minimo, fecha_vencimiento FROM producto WHERE id = ? LIMIT 1',
      [producto_id]
    );

    if (producto.length === 0) {
      return res.status(404).json({ success: false, error: 'Producto no encontrado.' });
    }

    let tipo_alerta = tipo;
    if (tipo === 'vencer') {
      // Productos próximos a vencer (próximos a la fecha actual + unos días)
      if (!fecha_detalle) {
        return res.status(400).json({ success: false, error: 'Fecha de detalle es requerida para alertas de vencer.' });
      }
    } else if (tipo === 'dañado') {
      tipo_alerta = 'dañado';
    }

    // Registrar alerta de producto
    await pool.execute(
      'INSERT INTO alertas_inventario (producto_id, tipo_alerta, cantidad, fecha_detalle, usuario_id) VALUES (?, ?, ?, ?, ?)',
      [producto[0].id, tipo_alerta, cantidad || 1, fecha_detalle || new Date(), req.user.id]
    );

    // Verificar si ya existe alerta activa para este producto
    const [alertasExistentes] = await pool.execute(
      'SELECT * FROM alertas_inventario WHERE producto_id = ? AND usado = FALSE AND (estado = "pendiente" OR estado IS NULL) ORDER BY creado_en DESC LIMIT 1',
      [producto[0].id]
    );

    res.json({
      success: true,
      mensaje: `Alerta de ${tipo_alerta} registrada correctamente para el producto: ${producto[0].nombre}`,
      producto_id,
      tipo_alerta,
      cantidad: cantidad || 1
    });
  } catch (error) {
    console.error('❌ Error en productos-alert:', error);
    res.status(500).json({ success: false, error: 'Error interno al registrar la alerta de producto.' });
  }
});

// HU-03 [Empleado] Imprimir la etiqueta de despacho del pedido
router.get('/pedidos/:id/etiqueta', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { id } = req.params;

    // Obtener detalles del pedido
    const [pedido] = await pool.execute(
      'SELECT p.id, p.fecha, p.total, u.nombre as cliente_nombre, u.direccion, u.telefono FROM pedido p JOIN usuario u ON p.cliente_id = u.id WHERE p.id = ? LIMIT 1',
      [id]
    );

    if (pedido.length === 0) {
      return res.status(404).json({ success: false, error: 'Pedido no encontrado.' });
    }

    // Obtener items del pedido
    const [items] = await pool.execute(
      'SELECT pi.cantidad, p.nombre as nombre_producto, p.codigo_barras, p.precio as precio_unitario FROM pedido_item pi JOIN producto p ON pi.producto_id = p.id WHERE pi.pedido_id = ?',
      [id]
    );

    // Obtener datos del repartidor si está asignado
    const [repartidor] = await pool.execute(
      'SELECT u.nombre, u.telefono FROM usuario u WHERE u.id = ? AND u.rol = "repartidor"',
      [pedido[0].repartidor_id]
    );

    res.json({
      success: true,
      pedido: {
        id: pedido[0].id,
        fecha: pedido[0].fecha,
        cliente: pedido[0].cliente_nombre,
        direccion: pedido[0].direccion,
        telefono: pedido[0].telefono,
        total: pedido[0].total,
        repartidor: repartidor.length > 0 ? repartidor[0] : null
      },
      items: items || [],
      generar_etiqueta: true // Frontend convertirá esto a PDF/ESC-POS
    });
  } catch (error) {
    console.error('❌ Error al generar etiqueta de despacho:', error);
    res.status(500).json({ success: false, error: 'Error interno al generar la etiqueta del pedido.' });
  }
});

// HU-04 [Empleado] Registrar la entrada de mercancía de proveedores
router.post('/mercancia-recibida', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { proveedor, factura, items } = req.body; // items: [{ producto_id, cantidad, precio, lote }]

    if (!proveedor || !factura || !items || !Array.isArray(items)) {
      return res.status(400).json({ success: false, error: 'Datos incompletos. Se requiere proveedor, factura y items.' });
    }

    // Iniciar transacción para consistencia
    const connection = await getPool().getConnection();

    try {
      await connection.beginTransaction();

      // Registrar cada item de mercancía
      for (const item of items) {
        const { producto_id, cantidad, precio, lote } = item;

        if (!producto_id || !cantidad) {
          throw new Error('Datos de item incompletos.');
        }

        // Verificar que el producto existe
        const [producto] = await pool.execute(
          'SELECT id, nombre, stock FROM producto WHERE id = ? LIMIT 1',
          [producto_id]
        );

        if (producto.length === 0) {
          throw new Error(`Producto ID ${producto_id} no encontrado.`);
        }

        // Actualizar stock
        await pool.execute(
          'UPDATE producto SET stock = stock + ?, actualizado_en = NOW() WHERE id = ?',
          [cantidad, producto_id]
        );

        // Registrar movimiento de inventario
        await pool.execute(
          'INSERT INTO movimientos_inventario (producto_id, tipo, cantidad, usuario_id, descripcion, lote) VALUES (?, "mercancia_proveedora", ?, ?, ?, ?)',
          [producto_id, cantidad, req.user.id, `Mercancía recibida de: ${proveedor}`, lote || null]
        );

        // Registrar en historial de compras/proveedores
        await pool.execute(
          'INSERT INTO recibos_proveedora (proveedor, factura, producto_id, cantidad, precio, usuario_id, fecha_recibido) VALUES (?, ?, ?, ?, ?, ?, NOW())',
          [proveedor, factura, producto_id, cantidad, precio || 0, req.user.id]
        );
      }

      await connection.commit();

      res.json({
        success: true,
        mensaje: 'Mercancía de proveedor registrada correctamente',
        total_items: items.length
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('❌ Error al registrar mercancia recibida:', error);
    res.status(500).json({ success: false, error: 'Error interno al registrar la entrada de mercancía.' });
  }
});

// HU-05 [Empleado] Actualizar la ubicación física de los productos
router.put('/productos/:id/ubicacion', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { id } = req.params;
    const body = req.body;
    const estante = body.estante;
    const fila = body.fila;
    const nivel = body.nivel;
    const posicion_x = body.posicion_x;
    const posicion_y = body.posicion_y;

    if (!estante) {
      return res.status(400).json({ success: false, error: 'Estante es requerido.' });
    }

    // Actualizar ubicación física
    await pool.execute(
      'UPDATE producto SET estante = ?, fila = ?, nivel = ?, posicion_x = ?, posicion_y = ?, actualizado_en = NOW() WHERE id = ?',
      [estante || null, fila || null, nivel || null, posicion_x || null, posicion_y || null, id]
    );

    // Registrar cambio de ubicación en historial
    await pool.execute(
      'INSERT INTO historial_ubicacion (producto_id, estante_anterior, nueva_estante, usuario_id, fecha_cambio) VALUES ((SELECT id FROM producto WHERE id = ?), NULL, ?, ?, NOW())',
      [id, estante, req.user.id]
    );

    res.json({
      success: true,
      mensaje: 'Ubicación física del producto actualizada correctamente',
      producto_id: id,
      nueva_ubicacion: { estante, fila, nivel }
    });
  } catch (error) {
    console.error('❌ Error al actualizar ubicación:', error);
    res.status(500).json({ success: false, error: 'Error interno al actualizar la ubicación del producto.' });
  }
});

// HU-06 [Empleado] Verificar las devoluciones de productos por parte de clientes
router.get('/devoluciones', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { pendientes } = req.query; // Solo pendientes?

    let query = `
      SELECT d.id, d.fecha, d.razon, d.condicion, p.nombre as nombre_producto, 
             u.nombre as nombre_cliente, u.email as email_cliente, d.id_pedido
      FROM devoluciones d
      JOIN pedido p ON d.id_pedido = p.id
      JOIN usuario u ON p.cliente_id = u.id
      JOIN pedido_item pi ON pi.pedido_id = p.id
      JOIN producto pr ON pi.producto_id = pr.id
      WHERE 1=1
    `;
    const params = [];

    if (pendientes === 's') {
      query += ' AND d.estado = "pendiente"';
    }

    query += ' ORDER BY d.fecha DESC';

    const [devoluciones] = await pool.execute(query, params);

    res.json({
      success: true,
      total: devoluciones.length,
      devoluciones
    });
  } catch (error) {
    console.error('❌ Error al listar devoluciones:', error);
    res.status(500).json({ success: false, error: 'Error interno al listar las devoluciones.' });
  }
});

// HU-07 [Empleado] Recibir alertas de "Stock Mínimo"
router.get('/alertas/stock-minimo', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const [alertas] = await pool.execute(
      'SELECT pr.id, pr.nombre, pr.stock, pr.stock_minimo, pr.codigo_barras, (pr.stock_minimo - pr.stock) as diferencia FROM producto pr WHERE pr.stock <= pr.stock_minimo ORDER BY diferencia ASC'
    );

    res.json({
      success: true,
      total: alertas.length,
      alertas
    });
  } catch (error) {
    console.error('❌ Error al obtener alertas de stock mínimo:', error);
    res.status(500).json({ success: false, error: 'Error interno al obtener alertas de stock mínimo.' });
  }
});

// HU-08 [Empleado] Validar el estado de los pedidos asignados a repartidores
router.get('/pedidos-validar', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { filtro } = req.query; // 'pago_pendiente', 'sincronizacion', 'direccion_invalida'

    let query = `
      SELECT p.id, p.fecha, p.total, u.nombre as cliente_nombre, 
             CASE WHEN pm.tipo IS NOT NULL THEN 'pago_pendiente'
                  WHEN r.estado = 'en_ruta' THEN 'repartidor_sincronizado'
                  ELSE 'pendiente_revision' END as estado_validacion,
             r.estado as estado_repartidor,
             r.repartidor_id
      FROM pedido p
      JOIN usuario u ON p.cliente_id = u.id
      LEFT JOIN pago pm ON pm.pedido_id = p.id AND pm.estado = 'pendiente'
      LEFT JOIN reparto r ON r.pedido_id = p.id
      WHERE 1=1
    `;
    const params = [];

    if (filtro === 'pago_pendiente') {
      query += ' AND pm.id IS NOT NULL';
    } else if (filtro === 'repartidor_sincronizado') {
      query += ' AND r.id IS NOT NULL AND r.estado = "en_ruta"';
    } else if (filtro === 'direccion_invalida') {
      query += ' AND u.direccion IS NULL OR u.direccion = ""';
    }

    query += ' ORDER BY p.fecha DESC LIMIT 20';

    const [pedidos] = await pool.execute(query, params);

    res.json({
      success: true,
      total: pedidos.length,
      pedidos
    });
  } catch (error) {
    console.error('❌ Error al validar pedidos:', error);
    res.status(500).json({ success: false, error: 'Error interno al validar el estado de los pedidos.' });
  }
});

// HU-09 [Empleado] Actualizar los precios en los estantes físicos
router.put('/precios', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { producto_id, precio_nuevo, motivacion } = req.body;

    if (!producto_id || precio_nuevo === undefined || precio_nuevo === null) {
      return res.status(400).json({ success: false, error: 'Producto ID y precio nuevo son obligatorios.' });
    }

    if (precio_nuevo < 0) {
      return res.status(400).json({ success: false, error: 'El precio no puede ser negativo.' });
    }

    // Actualizar precio
    const [result] = await pool.execute(
      'UPDATE producto SET precio = ?, actualizado_en = NOW() WHERE id = ?',
      [precio_nuevo, producto_id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, error: 'Producto no encontrado.' });
    }

    // Registrar cambio de precio en historial
    await pool.execute(
      'INSERT INTO historial_precios (producto_id, precio_anterior, precio_nuevo, usuario_id, motivacion, fecha_cambio) VALUES ((SELECT id FROM producto WHERE id = ?), (SELECT precio FROM producto WHERE id = ?), ?, ?, NOW())',
      [producto_id, producto_id, precio_nuevo, motivacion || 'Actualización general', req.user.id]
    );

    // Obtener el producto actualizado
    const [productoActualizado] = await pool.execute(
      'SELECT id, nombre, precio, stock FROM producto WHERE id = ? LIMIT 1',
      [producto_id]
    );

    res.json({
      success: true,
      mensaje: 'Precio en estante actualizado correctamente',
      producto_id,
      nuevo_precio: precio_nuevo,
      producto: productoActualizado[0]
    });
  } catch (error) {
    console.error('❌ Error al actualizar precio:', error);
    res.status(500).json({ success: false, error: 'Error interno al actualizar el precio en el estante.' });
  }
});

// HU-10 [Empleado] Visualizar la lista de productos de un pedido aprobado
router.get('/pedidos/:id/productos', authenticate, authorize(['empleado']), async (req, res) => {
  try {
    const pool = getPool();
    if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

    const { id } = req.params;

    // Verificar que el pedido existe y está aprobado
    const [pedido] = await pool.execute(
      'SELECT id, fecha, total, estado, cliente_id FROM pedido WHERE id = ? LIMIT 1',
      [id]
    );

    if (pedido.length === 0) {
      return res.status(404).json({ success: false, error: 'Pedido no encontrado.' });
    }

    if (pedido[0].estado !== 'aprobado' && pedido[0].estado !== 'confirmado') {
      return res.status(400).json({ success: false, error: 'El pedido no está en estado aprobado.' });
    }

    // Obtener items del pedido con información de producto
    const [items] = await pool.execute(
      'SELECT pi.cantidad, pi.precio_unitario, p.id as producto_id, p.nombre, p.codigo_barras, p.stock, (pi.cantidad * pi.precio_unitario) as subtotal FROM pedido_item pi JOIN producto p ON pi.producto_id = p.id WHERE pi.pedido_id = ?',
      [id]
    );

    res.json({
      success: true,
      pedido_id: id,
      pedido_estado: pedido[0].estado,
      total_pedido: pedido[0].total,
      productos: items || []
    });
  } catch (error) {
    console.error('❌ Error al listar productos del pedido:', error);
    res.status(500).json({ success: false, error: 'Error interno al listar los productos del pedido.' });
  }
});

module.exports = router;