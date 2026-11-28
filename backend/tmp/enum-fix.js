const mysql = require('mysql2/promise');
(async () => {
  const c = await mysql.createConnection({
    host: 'localhost', user: 'root', password: 'root', database: 'minimercado'
  });
  await c.query("ALTER TABLE notificacion MODIFY tipo ENUM('sistema','pedido','pago','promocion','mensaje_chat')");
  const [r] = await c.query("DESCRIBE notificacion");
  console.log('Enum actualizado:', r.map(x => x.Type).join(', '));
  // Crear tabla mensajes_chat si no existe
  await c.query(`CREATE TABLE IF NOT EXISTS mensajes_chat (
    id_mensaje INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    id_emisor INT NOT NULL,
    id_receptor INT NOT NULL,
    contenido TEXT NOT NULL,
    leido TINYINT DEFAULT 0,
    creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);
  console.log('Tabla mensajes_chat verificada/creada');
  await c.end();
})().catch(e => console.error(e));