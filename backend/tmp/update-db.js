const mysql = require('mysql2/promise');

async function updateUsers() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'minimercado'
  });

  try {
    // Actualizar los 4 usuarios con credenciales consistentes
    await connection.execute(
      "UPDATE usuario SET correo = CASE id_usuario WHEN 1 THEN 'admin@minimercado.com' WHEN 2 THEN 'maria@minimercado.com' WHEN 3 THEN 'carlos@test.com' WHEN 4 THEN 'luis@repartidor.com' END, rol = CASE id_usuario WHEN 1 THEN 'admin' WHEN 2 THEN 'empleado' WHEN 3 THEN 'cliente' WHEN 4 THEN 'repartidor' END"
    );
    
    // Verificar resultados
    const [rows] = await connection.execute("SELECT id_usuario, correo, rol FROM usuario");
    console.log('Usuarios actualizados:');
    console.log(rows);
    
    console.log('\n✅ Actualización completada exitosamente');
  } catch (error) {
    console.error('❌ Error al actualizar:', error.message);
  } finally {
    await connection.end();
  }
}

updateUsers();