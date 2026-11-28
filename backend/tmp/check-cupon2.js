const { createPool } = require('mysql2/promise');

async function main() {
  const pool = createPool({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'minimercado'
  });
  
  const [rows] = await pool.execute('SELECT * FROM cupon');
  console.log('Cupones:', rows.length, 'filas');
  rows.forEach(x => console.log(' -', x.codigo, '|', x.descuento, '%|', x.activo));
  
  await pool.end();
}

main();