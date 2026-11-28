const mysql = require('mysql2/promise');

async function updatePasswords() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'minimercado'
  });

  // Los hashes generados para las contraseñas de prueba
  const hashes = {
    'admin123': '$2b$10$3JIKNH6lpF/0uVww3SitXeT.oHMqFkMFKghdTJwETop3MN2MIS2fa',
    'empleado123': '$2b$10$rqXXy2Vo287tM5JL/SRNVetjwIPta6cNPYOxTXRk47JCDGaXVtXWC',
    'cliente123': '$2b$10$QkSuQOdoahYc/YrcZWoJ.e9hjm4Ula50jxei6iB.rkMbmpZVs2v.m',
    'repartidor123': '$2b$10$l8xD9I6zWSaIdiSqtxDFJ.NnzeO5g.gGoX4x7gINFdOBzFifTRqkK'
  };

  // Actualizar usuarios id 1-4 con sus respectivos hashes y credenciales
  const queries = [
    "UPDATE usuario SET contrasena_hash = '$2b$10$3JIKNH6lpF/0uVww3SitXeT.oHMqFkMFKghdTJwETop3MN2MIS2fa', correo = 'admin@minimercado.com', rol = 'admin' WHERE id_usuario = 1",
    "UPDATE usuario SET contrasena_hash = '$2b$10$rqXXy2Vo287tM5JL/SRNVetjwIPta6cNPYOxTXRk47JCDGaXVtXWC', correo = 'maria@minimercado.com', rol = 'empleado' WHERE id_usuario = 2",
    "UPDATE usuario SET contrasena_hash = '$2b$10$QkSuQOdoahYc/YrcZWoJ.e9hjm4Ula50jxei6iB.rkMbmpZVs2v.m', correo = 'carlos@test.com', rol = 'cliente' WHERE id_usuario = 3",
    "UPDATE usuario SET contrasena_hash = '$2b$10$l8xD9I6zWSaIdiSqtxDFJ.NnzeO5g.gGoX4x7gINFdOBzFifTRqkK', correo = 'luis@repartidor.com', rol = 'repartidor' WHERE id_usuario = 4"
  ];

  for (const query of queries) {
    await connection.execute(query);
  }

  // Verificar
  const [rows] = await connection.execute("SELECT id_usuario, correo, rol, contrasena_hash FROM usuario WHERE id_usuario <= 4");
  console.log('Usuarios actualizados:');
  console.log(rows);
  
  await connection.end();
  console.log('\n✅ Contraseñas actualizadas exitosamente');
}

updatePasswords().catch(e => console.error('Error:', e.message));