const mysql = require('mysql2/promise');
(async () => {
  const c = await mysql.createConnection({
    host: 'localhost', user: 'root', password: 'root', database: 'minimercado'
  });
  
  // Ver tabla notificacion
  const [r1] = await c.query('DESCRIBE notificacion');
  console.log('=== notificacion structure ===');
  console.log(r1);
  
  // Ver tabla usuario columnas clave
  const [r2] = await c.query('SELECT id_usuario, nombre_completo, correo, foto_perfil, rol, estado FROM usuario LIMIT 1');
  console.log('=== usuario sample ===');
  console.log(r2);
  
  await c.end();
})().catch(e => console.error(e));