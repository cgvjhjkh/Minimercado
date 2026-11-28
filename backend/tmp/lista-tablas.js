const mysql = require('mysql2/promise');

(async () => {
  const c = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: 'root',
    database: 'minimercado'
  });
  const [rows] = await c.query('SHOW TABLES');
  const tables = rows.map(r => Object.values(r)[0]);
  console.log('Total de tablas:', tables.length);
  console.log(tables.join('\n'));
  await c.end();
})().catch(e => console.error(e));