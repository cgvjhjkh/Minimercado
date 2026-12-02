const express = require('express');
const { getPool } = require('../config/db');
const { ROLES } = require('../config/permissions');
const { authenticate, authorize } = require('../middleware/auth');
const { evaluarStockProducto, sincronizarInventario } = require('../utils/stock');

const router = express.Router();

// INICIO BLOQUE: Módulo cliente: rutas privadas del cliente.
router.use(authenticate, authorize(ROLES.CLIENTE, ROLES.ADMIN));

// INICIO RUTA: GET /ping
router.get('/ping', (req, res) => {
    res.json({
        success: true,
        mensaje: 'Módulo de cliente protegido correctamente.',
        usuario: req.user
    });
});
// FIN RUTA: GET /ping

// INICIO RUTA: GET /perfil
router.get('/perfil', (req, res) => {
    res.json({ success: true, usuario: req.user });
});
// FIN RUTA: GET /perfil

// FIN BLOQUE: Módulo cliente: rutas privadas del cliente.
// INICIO BLOQUE: Helpers
// INICIO FN: idClienteDelUsuario
async function idClienteDelUsuario(idUsuario, conexion) {
    const fuente = conexion || getPool();
    if (!fuente || !Number.isFinite(Number(idUsuario))) return null;

    const [filas] = await fuente.execute(
        'SELECT id_cliente FROM cliente WHERE id_usuario = ? LIMIT 1',
        [Number(idUsuario)]
    );
    return filas.length ? filas[0].id_cliente : null;
}
// FIN FN: idClienteDelUsuario

const ESTADOS_CLIENTE = {
    pendiente: { status: 'Recibido', step: 0 },
    confirmado: { status: 'Recibido', step: 0 },
    preparando: { status: 'En Preparación', step: 1 },
    en_camino: { status: 'En Camino', step: 2 },
    entregado: { status: 'Entregado', step: 3 },
    cancelado: { status: 'Cancelado', step: 0 }
};

// INICIO FN: estadoVisible
function estadoVisible(estado) {
    return ESTADOS_CLIENTE[estado] || ESTADOS_CLIENTE.pendiente;
}
// FIN FN: estadoVisible

// INICIO BLOQUE: GET /api/cliente/pedidos -> SOLO los pedidos del cliente autenticado.
// INICIO RUTA: GET /pedidos
router.get('/pedidos', async (req, res) => {
    try {
        const pool = getPool();
        if (!pool) {
            return res.status(503).json({ success: false, error: 'Base de datos no disponible.' });
        }

        const idCliente = await idClienteDelUsuario(req.user.id_usuario);
        if (!idCliente) {
            return res.status(404).json({
                success: false,
                error: 'Esta cuenta no tiene perfil de cliente.'
            });
        }

        const [pedidos] = await pool.execute(
            `SELECT id_pedido, fecha_pedido, estado, total_productos, costo_envio,
                    descuento, total_pagar, metodo_pago, estado_pago
             FROM pedido
             WHERE id_cliente = ?
             ORDER BY fecha_pedido ASC, id_pedido ASC`,
            [idCliente]
        );

        const itemsPorPedido = new Map();
        if (pedidos.length) {
            const ids = pedidos.map((pedido) => pedido.id_pedido);
            const marcadores = ids.map(() => '?').join(', ');
            const [detalles] = await pool.execute(
                `SELECT dp.id_pedido, dp.cantidad, pr.nombre
                 FROM detallepedido dp
                 JOIN producto pr ON pr.id_producto = dp.id_producto
                 WHERE dp.id_pedido IN (${marcadores})
                 ORDER BY dp.id_detalle ASC`,
                ids
            );

            detalles.forEach((detalle) => {
                if (!itemsPorPedido.has(detalle.id_pedido)) {
                    itemsPorPedido.set(detalle.id_pedido, []);
                }
                itemsPorPedido.get(detalle.id_pedido).push(
                    `${detalle.nombre} x${detalle.cantidad}`
                );
            });
        }

        const resultado = pedidos.map((pedido, indice) => {
            const visible = estadoVisible(pedido.estado);
            return {
                id_pedido: pedido.id_pedido,
                numero_pedido: indice + 1,
                fecha_pedido: pedido.fecha_pedido,
                estado: pedido.estado,
                estado_visible: visible.status,
                paso: visible.step,
                total_pagar: Number(pedido.total_pagar),
                metodo_pago: pedido.metodo_pago,
                items: itemsPorPedido.get(pedido.id_pedido) || []
            };
        });

        return res.json({ success: true, pedidos: resultado });
    } catch (error) {
        console.error('❌ Error al listar pedidos del cliente:', error);
        return res.status(500).json({ success: false, error: 'Error interno al listar pedidos.' });
    }
});
// FIN RUTA: GET /pedidos

// INICIO BLOQUE: POST /api/cliente/pedidos -> confirma un pedido desde el carrito.
// INICIO RUTA: POST /pedidos
router.post('/pedidos', async (req, res) => {
    const pool = getPool();
    if (!pool) {
        return res.status(503).json({ success: false, error: 'Base de datos no disponible.' });
    }

    const items = Array.isArray(req.body.items) ? req.body.items : [];
    const direccion = String(req.body.direccion || '').trim();
    const metodoPago = String(req.body.metodo_pago || 'efectivo').trim().toLowerCase();

    if (!items.length) {
        return res.status(400).json({ success: false, error: 'El carrito está vacío.' });
    }
    if (!direccion) {
        return res.status(400).json({ success: false, error: 'La dirección de entrega es obligatoria.' });
    }
    if (!['efectivo', 'tarjeta', 'transferencia'].includes(metodoPago)) {
        return res.status(400).json({ success: false, error: 'Método de pago no válido.' });
    }

    const conexion = await pool.getConnection();

    try {
        await conexion.beginTransaction();

        const idCliente = await idClienteDelUsuario(req.user.id_usuario, conexion);
        if (!idCliente) {
            await conexion.rollback();
            return res.status(404).json({
                success: false,
                error: 'Esta cuenta no tiene perfil de cliente.'
            });
        }

        const productos = [];
        for (const item of items) {
            const idProducto = Number(item.id_producto ?? item.id);
            const cantidad = Number(item.cantidad ?? item.qty);

            if (!Number.isInteger(idProducto) || idProducto <= 0 ||
                !Number.isInteger(cantidad) || cantidad <= 0) {
                await conexion.rollback();
                return res.status(400).json({
                    success: false,
                    error: 'Hay un producto o cantidad no válida en el carrito.'
                });
            }

            const [filas] = await conexion.execute(
                `SELECT id_producto, nombre, precio_venta, descuento, stock_actual, estado
                 FROM producto WHERE id_producto = ? FOR UPDATE`,
                [idProducto]
            );

            if (!filas.length || filas[0].estado !== 'activo') {
                await conexion.rollback();
                return res.status(404).json({
                    success: false,
                    error: 'Uno de los productos ya no está disponible.'
                });
            }
            if (Number(filas[0].stock_actual) < cantidad) {
                await conexion.rollback();
                return res.status(400).json({
                    success: false,
                    error: `No hay stock suficiente de ${filas[0].nombre}.`
                });
            }

            const precio = Number(filas[0].precio_venta);
            const descuento = Number(filas[0].descuento || 0);
            const precioUnitario = Math.round(precio * (1 - descuento / 100) * 100) / 100;
            productos.push({
                id_producto: idProducto,
                cantidad,
                stock_actual: Number(filas[0].stock_actual),
                precio_unitario: precioUnitario,
                subtotal: Math.round(precioUnitario * cantidad * 100) / 100
            });

            // Descuenta dentro de la transacción para que dos pedidos simultáneos
            // no puedan vender más unidades de las disponibles.
            await conexion.execute(
                'UPDATE producto SET stock_actual = stock_actual - ? WHERE id_producto = ?',
                [cantidad, idProducto]
            );
        }

        const totalProductos = Math.round(
            productos.reduce((suma, producto) => suma + producto.subtotal, 0) * 100
        ) / 100;
        const costoEnvio = 3000;
        const totalPagar = Math.round((totalProductos + costoEnvio) * 100) / 100;

        const [numeracion] = await conexion.execute(
            'SELECT COUNT(*) AS total FROM pedido WHERE id_cliente = ?',
            [idCliente]
        );
        const numeroPedido = Number(numeracion[0].total) + 1;

        const [direccionGuardada] = await conexion.execute(
            `INSERT INTO direccion (id_cliente, nombre_direccion, calle, es_principal)
             VALUES (?, 'Dirección de entrega', ?, 0)`,
            [idCliente, direccion.slice(0, 150)]
        );

        const [pedidoGuardado] = await conexion.execute(
            `INSERT INTO pedido
                (id_cliente, id_direccion, fecha_pedido, estado, total_productos,
                 costo_envio, descuento, total_pagar, metodo_pago, estado_pago)
             VALUES (?, ?, NOW(), 'confirmado', ?, ?, 0, ?, ?, 'pendiente')`,
            [
                idCliente,
                direccionGuardada.insertId,
                totalProductos,
                costoEnvio,
                totalPagar,
                metodoPago
            ]
        );
        const idPedido = pedidoGuardado.insertId;

        for (const producto of productos) {
            await conexion.execute(
                `INSERT INTO detallepedido
                    (id_pedido, id_producto, cantidad, precio_unitario, subtotal)
                 VALUES (?, ?, ?, ?, ?)`,
                [
                    idPedido,
                    producto.id_producto,
                    producto.cantidad,
                    producto.precio_unitario,
                    producto.subtotal
                ]
            );
        }

        await conexion.execute(
            `INSERT INTO pago (id_pedido, monto, metodo, fecha_pago, estado)
             VALUES (?, ?, ?, NOW(), 'pendiente')`,
            [idPedido, totalPagar, metodoPago]
        );

        await conexion.commit();

        // El descuento ya se hizo dentro de la transacción. Aquí se lee el
        // valor real (por si otro pedido descontó a la vez) para sincronizar
        // inventario y aplicar las reglas de agotado / stock bajo.
        for (const producto of productos) {
            const [actual] = await pool.execute(
                'SELECT stock_actual FROM producto WHERE id_producto = ?',
                [producto.id_producto]
            );
            const stockFinal = Number(actual[0]?.stock_actual || 0);
            await sincronizarInventario(producto.id_producto, stockFinal);
            await evaluarStockProducto(producto.id_producto);
        }

        return res.status(201).json({
            success: true,
            mensaje: `Pedido #${numeroPedido} confirmado.`,
            pedido: {
                id_pedido: idPedido,
                numero_pedido: numeroPedido,
                total_pagar: totalPagar,
                estado: 'confirmado'
            }
        });
    } catch (error) {
        await conexion.rollback().catch(() => {});
        console.error('❌ Error al confirmar pedido:', error);
        return res.status(500).json({
            success: false,
            error: 'No se pudo registrar el pedido. Intenta nuevamente.'
        });
    } finally {
        conexion.release();
    }
});
// FIN RUTA: POST /pedidos

module.exports = router;

// FIN BLOQUE: Helpers
// FIN BLOQUE: GET /api/cliente/pedidos -> SOLO los pedidos del cliente autenticado.
// FIN BLOQUE: POST /api/cliente/pedidos -> confirma un pedido desde el carrito.