const mysql = require('mysql2/promise');

async function updateDemoUsers() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'minimercado'
  });

  // Hashes generados para las credenciales de prueba
  const adminHash = '$2b$10$ve4isY1psZ0fRPGpFAyzW.COjg2F8yawXK5to6odDnkjadijOyc7O';
  const empleadoHash = '$2b$10$k8vyyox8vCfX6UhC1X3VcuJKWBpdkrpW.J7f28nLtcVzPnBavwiU6';
  const repartidorHash = '$2b$10$8YmNOnmMcnaEgV0lSad2k.4QnqxtmOYC0jmKu1yGa2SDBWRqaNem2';

  // Actualizar usuarios demo id 12 (admin), 13 (empleado), 14 (repartidor)
  await connection.execute(
    "UPDATE usuario SET contrasena_hash = '$2b$10$ve4isY1psZ0fRPGpFAyzW.COjg2F8yawXK5to6odDnkjadijOyc7O', correo = 'admin@minimercado.com', rol = 'admin' WHERE id_usuario = 12"
  );
  await connection.execute(
    "UPDATE usuario SET contrasena_hash = '$2b$10$k8vyyox8vCfX6UhC1X3VcuJKWBpdkrpW.J7f28nLtcVzPnBavwiU6', correo = 'maria@minimercado.com', rol = 'empleado' WHERE id_usuario = 13"
  );
  await connection.execute(
    "UPDATE usuario SET contrasena_hash = '$2b$10$8YmNOnmMcnaEgV0lSad2k.4QnqxtmOYC0jmKu1yGa2SDBWRqaNem2', correo = 'luis@repartidor.com', rol = 'repartidor' WHERE id_usuario = 14"
  );

  // Verificar
  const [rows] = await connection.execute("SELECT id_usuario, correo, rol FROM usuario WHERE id_usuario IN (12, 13, 14)");
  console.log('Usuarios demo actualizados:');
  console.log(rows);
  
  await connection.end();
  console.log('\n✅ Usuarios demo actualizados exitosamente');
}

updateDemoUsers().catch(e => console.error('Error:', e.message));