require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? 'root',
    database: process.env.DB_NAME || 'minimercado',
    multipleStatements: false
  });
  try {
    await c.beginTransaction();
    const [usuarios] = await c.execute("SELECT id_usuario FROM usuario WHERE correo LIKE 'smoke_%@test.local'");
    const ids = usuarios.map(u => u.id_usuario);
    console.log('Usuarios a limpiar:', ids.join(', ') || '(ninguno)');

    for (const idUsuario of ids) {
      await c.execute('DELETE FROM token_recuperacion WHERE usuario_id = ?', [idUsuario]);
      await c.execute('DELETE FROM notificacion WHERE id_usuario = ?', [idUsuario]);
      await c.execute('DELETE FROM notificaciones WHERE id_usuario = ?', [idUsuario]);

      const [clientes] = await c.execute('SELECT id_cliente FROM cliente WHERE id_usuario = ?', [idUsuario]);
      for (const { id_cliente } of clientes) {
        const [pedidos] = await c.execute('SELECT id_pedido FROM pedido WHERE id_cliente = ?', [id_cliente]);
        for (const { id_pedido } of pedidos) {
          await c.execute('DELETE FROM detallepedido WHERE id_pedido = ?', [id_pedido]);
          await c.execute('DELETE FROM pago WHERE id_pedido = ?', [id_pedido]);
          await c.execute('DELETE FROM ruta_historica WHERE id_pedido = ?', [id_pedido]);
          await c.execute('DELETE FROM resena WHERE id_pedido = ?', [id_pedido]);
        }
        await c.execute('DELETE FROM pedido WHERE id_cliente = ?', [id_cliente]);
        await c.execute('DELETE FROM carrito WHERE id_cliente = ?', [id_cliente]);
        await c.execute('DELETE FROM direccion WHERE id_cliente = ?', [id_cliente]);
        await c.execute('DELETE FROM resena WHERE id_cliente = ?', [id_cliente]);
        await c.execute('DELETE FROM cliente WHERE id_usuario = ?', [idUsuario]);
      }

      const [empleados] = await c.execute('SELECT id_empleado FROM empleado WHERE id_usuario = ?', [idUsuario]);
      for (const { id_empleado } of empleados) {
        await c.execute('DELETE FROM backup WHERE id_empleado = ?', [id_empleado]);
        await c.execute('DELETE FROM entradamercancia WHERE id_empleado = ?', [id_empleado]);
        await c.execute('DELETE FROM reporte WHERE id_empleado = ?', [id_empleado]);
        await c.execute('DELETE FROM respuestaresena WHERE id_empleado = ?', [id_empleado]);
      }
      await c.execute('DELETE FROM empleado WHERE id_usuario = ?', [idUsuario]);

      const [repartidores] = await c.execute('SELECT id_repartidor FROM repartidor WHERE id_usuario = ?', [idUsuario]);
      for (const { id_repartidor } of repartidores) {
        await c.execute('UPDATE pedido SET id_repartidor = NULL WHERE id_repartidor = ?', [id_repartidor]);
        await c.execute('DELETE FROM ruta_historica WHERE id_repartidor = ?', [id_repartidor]);
        await c.execute('DELETE FROM ubicacion_repartidor WHERE id_repartidor = ?', [id_repartidor]);
      }
      await c.execute('DELETE FROM repartidor WHERE id_usuario = ?', [idUsuario]);
      await c.execute('DELETE FROM usuario WHERE id_usuario = ?', [idUsuario]);
    }

    await c.execute('DELETE FROM token_recuperacion WHERE usuario_id NOT IN (SELECT id_usuario FROM usuario)');
    await c.execute("DELETE FROM contacto WHERE correo LIKE 'smoke_%@test.local'");
    await c.execute("DELETE FROM cupon WHERE codigo LIKE 'SMOKE%'");
    await c.execute("DELETE FROM zonaenvio WHERE nombre_zona LIKE 'Smoke %'");
    await c.execute("DELETE FROM detallepedido WHERE id_producto IN (SELECT id_producto FROM producto WHERE nombre LIKE 'Producto Smoke %')");
    await c.execute("DELETE FROM producto WHERE nombre LIKE 'Producto Smoke %'");
    await c.execute("DELETE FROM categoria WHERE nombre LIKE 'Smoke %'");
    await c.execute('DELETE FROM pedido WHERE id_pedido = 8');
    await c.commit();
    console.log('Limpieza completada.');
  } catch (error) {
    await c.rollback();
    throw error;
  } finally {
    await c.end();
  }
})().catch(e => { console.error(e.message); process.exit(1); });
