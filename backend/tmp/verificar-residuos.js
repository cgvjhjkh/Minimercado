require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');

(async () => {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? 'root',
    database: process.env.DB_NAME || 'minimercado'
  });
  try {
    const consultas = {
      usuarios: "SELECT COUNT(*) n FROM usuario WHERE correo LIKE 'smoke_%@test.local' OR correo LIKE 'debug_rep_%@test.local'",
      pedidos: 'SELECT COUNT(*) n FROM pedido',
      contactos: "SELECT COUNT(*) n FROM contacto WHERE correo LIKE 'smoke_%@test.local'",
      categorias: "SELECT COUNT(*) n FROM categoria WHERE nombre LIKE 'Smoke %'",
      productos: "SELECT COUNT(*) n FROM producto WHERE nombre LIKE 'Producto Smoke %'",
      zonas: "SELECT COUNT(*) n FROM zonaenvio WHERE nombre_zona LIKE 'Smoke %'",
      cupones: "SELECT COUNT(*) n FROM cupon WHERE codigo LIKE 'SMOKE%'",
      tokens: 'SELECT COUNT(*) n FROM token_recuperacion',
      reportesDano: 'SELECT COUNT(*) n FROM reporte_dano'
    };
    const salida = {};
    for (const [k, sql] of Object.entries(consultas)) {
      const [r] = await c.execute(sql);
      salida[k] = r[0].n;
    }
    console.log(JSON.stringify(salida, null, 2));
  } finally {
    await c.end();
  }
})().catch(e => { console.error(e.message); process.exit(1); });
