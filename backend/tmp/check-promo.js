const mysql = require('mysql2/promise');

async function main() {
  const c = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'minimercado'
  });
  
  console.log('=== ESTRUCTURA TABLA promocion ===');
  const [cols] = await c.query('DESCRIBE promocion');
  cols.forEach(x => console.log(x.Field + ': ' + x.Type));
  
  console.log('\n=== DATOS ACTUALES ===');
  const [rows] = await c.query('SELECT * FROM promocion');
  console.log('Total rows:', rows.length);
  rows.forEach(x => console.log('ID:', x.id_promocion, '| Nombre:', x.nombre, '| Activo:', x.activo));
  
  await c.end();
}

main().catch(e => console.error('Error:', e.message));