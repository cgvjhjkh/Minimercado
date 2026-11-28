const mysql = require('mysql2/promise');
(async () => {
  const c = await mysql.createConnection({
    host: 'localhost', user: 'root', password: 'root', database: 'minimercado'
  });
  const [tables] = await c.query('SHOW TABLES');
  console.log('Tablas:', tables.map(t => Object.values(t)[0]));
  const [cols_notif] = await c.query("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='notificaciones'");
  console.log('Columnas notificaciones:', cols_notif.map(c => c.Column_Name));
  const [cols_chat] = await c.query("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='mensajes_chat'");
  console.log('Columnas mensajes_chat:', cols_chat.map(c => c.Column_Name));
  const [cols_user] = await c.query("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME='usuario'");
  console.log('Columnas usuario:', cols_user.map(c => c.Column_Name));
  await c.end();
})().catch(e => console.error(e));