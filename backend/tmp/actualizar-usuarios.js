const mysql = require('mysql2/promise');

(async () => {
  const c = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'minimercado'
  });
  
  // Actualizar los 4 usuarios con credenciales consistentes
  await c.execute('UPDATE usuario SET correo = CASE WHEN id_usuario = 1 THEN "admin@minimercado.com" WHEN id_usuario = 2 THEN "maria@minimercado.com" WHEN id_usuario = 3 THEN "carlos@test.com" WHEN id_usuario = 4 THEN "luis@repartidor.com" END, rol = CASE WHEN id_usuario = 1 THEN "admin" WHEN id_usuario = 2 THEN "empleado" WHEN id_usuario = 3 THEN "cliente" WHEN id_usuario = 4 THEN "repartidor" END');
  
  // Verificar que los updates fueron aplicados
  const [users] = await c.query('SELECT id_usuario, correo, rol FROM usuario');
  console.log('Usuarios actualizados:');
  console.log(users);
  
  await c.end();
})().catch(e => console.error('Error:', e.message));