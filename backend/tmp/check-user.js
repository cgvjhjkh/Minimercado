const { createPool } = require('mysql2/promise');

async function main() {
  const pool = createPool({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'minimercado'
  });
  
  const [rows] = await pool.execute('SELECT id_usuario, correo, estado, contrasena_hash FROM usuario WHERE correo = ?', ['admin@minimercado.com']);
  console.log('Usuario admin:', rows);
  
  await pool.end();
}

main();