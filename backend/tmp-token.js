const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');

(async () => {
  const c = await mysql.createConnection({
    host: 'localhost', user: 'root', password: 'root', database: 'minimercado'
  });
  const [rows] = await c.query(
    "SELECT id_usuario, nombre_completo, correo, telefono, doc_identidad, fecha_nacimiento, rol FROM usuario WHERE rol IN ('admin','administrador') AND estado = 'activo' LIMIT 1"
  );
  if (!rows.length) throw new Error('No hay admin activo');
  const u = rows[0];
  const token = jwt.sign(
    { sub: String(u.id_usuario), rol: 'admin', nombre: u.nombre_completo, correo: u.correo },
    'minimercado-dev-secret-cambiar-en-produccion',
    { expiresIn: '2h' }
  );
  console.log(JSON.stringify({ token, usuario: { ...u, rol: 'admin' } }));
  await c.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
