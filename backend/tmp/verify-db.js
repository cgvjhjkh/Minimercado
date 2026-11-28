const mysql = require('mysql2/promise');

async function main() {
  const c = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'minimercado'
  });
  
  const [rows] = await c.query('SELECT id_usuario, correo, rol FROM usuario');
  console.log('=== USUARIOS ACTUALES ===');
  console.log(rows);
  
  await c.end();
}

main().catch(e => console.error(e.message));