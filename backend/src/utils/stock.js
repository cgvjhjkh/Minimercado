// INICIO BLOQUE: Reglas de inventario compartidas por todas las rutas.
// Fuente de verdad: producto.stock_actual. La tabla inventario se mantiene
// sincronizada para que el panel del empleado vea siempre la misma existencia.
const { getPool } = require('../config/db');
const { notificarAdmins } = require('./notificaciones');
const { getIO } = require('./io');

// A partir de este valor (inclusive) se avisa a todos los administradores.
const UMBRAL_STOCK_BAJO = 15;

// INICIO FN: sincronizarInventario
async function sincronizarInventario(idProducto, existencia, ejecutor = null) {
    const pool = ejecutor || getPool();
    if (!pool || !idProducto) return;

    const stock = Math.max(0, Math.round(Number(existencia) || 0));
    const [filas] = await pool.execute(
        `SELECT id_inventario
           FROM inventario
          WHERE id_producto = ?
          ORDER BY id_inventario ASC
          LIMIT 1`,
        [idProducto]
    );

    if (filas.length) {
        await pool.execute(
            `UPDATE inventario
                SET existencia = ?, fecha_actualizacion = NOW()
              WHERE id_inventario = ?`,
            [stock, filas[0].id_inventario]
        );
    } else {
        await pool.execute(
            `INSERT INTO inventario (id_producto, existencia, stock_minimo)
             VALUES (?, ?, ?)`,
            [idProducto, stock, UMBRAL_STOCK_BAJO]
        );
    }
}
// FIN FN: sincronizarInventario

// INICIO FN: evaluarStockProducto
// Desactiva el producto cuando llega a 0 y notifica a los administradores
// cuando queda en el umbral o por debajo. La bandera alerta_stock_bajo evita
// repetir el aviso en cada actualización mientras siga por debajo del umbral.
async function evaluarStockProducto(idProducto) {
    const pool = getPool();
    if (!pool || !idProducto) return null;

    const [filas] = await pool.execute(
        `SELECT id_producto, nombre, stock_actual, estado,
                alerta_stock_bajo, desactivado_por_stock
           FROM producto
          WHERE id_producto = ?
          LIMIT 1`,
        [idProducto]
    );
    if (!filas.length) return null;

    const producto = filas[0];
    const stock = Math.max(0, Math.round(Number(producto.stock_actual) || 0));
    const alertaEnviada = Number(producto.alerta_stock_bajo || 0) === 1;

    if (stock <= 0) {
        if (producto.estado !== 'inactivo') {
            await pool.execute(
                `UPDATE producto
                    SET estado = 'inactivo', desactivado_por_stock = 1
                  WHERE id_producto = ?`,
                [idProducto]
            );
        }
        // Agotado también entra en el umbral (<= 15): se avisa una sola vez y
        // se mantiene la bandera hasta que se reponga por encima del umbral.
        if (!alertaEnviada) {
            await pool.execute(
                'UPDATE producto SET alerta_stock_bajo = 1 WHERE id_producto = ?',
                [idProducto]
            );
            await notificarAdmins(getIO(), {
                titulo: `Stock agotado: ${producto.nombre}`,
                mensaje: `El producto "${producto.nombre}" se quedó sin unidades y fue desactivado automáticamente.`,
                tipo: 'inventario',
                datos: {
                    accion: 'stock_agotado',
                    id_producto: idProducto,
                    producto: producto.nombre,
                    stock: 0,
                    umbral: UMBRAL_STOCK_BAJO
                }
            });
            return { id_producto: idProducto, stock, estado: 'inactivo', notificado: true };
        }
        return { id_producto: idProducto, stock, estado: 'inactivo', notificado: false };
    }

    // Solo se reactiva si la desactivación fue automática por quedarse en 0.
    // Un producto desactivado a mano por el administrador se respeta.
    let estadoFinal = producto.estado;
    if (
        producto.estado === 'inactivo' &&
        Number(producto.desactivado_por_stock || 0) === 1
    ) {
        await pool.execute(
            `UPDATE producto
                SET estado = 'activo', desactivado_por_stock = 0
              WHERE id_producto = ?`,
            [idProducto]
        );
        estadoFinal = 'activo';
    }

    if (stock <= UMBRAL_STOCK_BAJO) {
        if (!alertaEnviada) {
            await pool.execute(
                'UPDATE producto SET alerta_stock_bajo = 1 WHERE id_producto = ?',
                [idProducto]
            );
            await notificarAdmins(getIO(), {
                titulo: `Stock bajo: ${producto.nombre}`,
                mensaje: `El producto "${producto.nombre}" tiene ${stock} unidades. El umbral de aviso es ${UMBRAL_STOCK_BAJO}.`,
                tipo: 'inventario',
                datos: {
                    accion: 'stock_bajo',
                    id_producto: idProducto,
                    producto: producto.nombre,
                    stock,
                    umbral: UMBRAL_STOCK_BAJO
                }
            });
        }
        return { id_producto: idProducto, stock, estado: estadoFinal, notificado: true };
    }

    if (alertaEnviada) {
        await pool.execute(
            'UPDATE producto SET alerta_stock_bajo = 0 WHERE id_producto = ?',
            [idProducto]
        );
    }
    return { id_producto: idProducto, stock, estado: estadoFinal, notificado: false };
}
// FIN FN: evaluarStockProducto

// INICIO FN: ajustarStockProducto
// Escribe la existencia exacta en producto e inventario y aplica las reglas.
async function ajustarStockProducto(idProducto, nuevoStock, ejecutor = null) {
    const pool = ejecutor || getPool();
    if (!pool || !idProducto) return null;

    const stock = Math.max(0, Math.round(Number(nuevoStock) || 0));

    await pool.execute(
        'UPDATE producto SET stock_actual = ? WHERE id_producto = ?',
        [stock, idProducto]
    );

    await sincronizarInventario(idProducto, stock, pool);
    return evaluarStockProducto(idProducto);
}
// FIN FN: ajustarStockProducto

module.exports = {
    UMBRAL_STOCK_BAJO,
    sincronizarInventario,
    evaluarStockProducto,
    ajustarStockProducto
};
// FIN BLOQUE: Reglas de inventario compartidas.
