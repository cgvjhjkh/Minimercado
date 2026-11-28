require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');

(async () => {
    const c = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || 'root',
        database: process.env.DB_NAME || 'minimercado'
    });
    
    const [rows] = await c.query('SELECT COUNT(*) as total FROM usuario');
    console.log('Total usuarios en BD:', rows[0].total);
    
    const [roles] = await c.query('SELECT rol, COUNT(*) as cnt FROM usuario GROUP BY rol');
    console.log('Por rol:');
    for (const r of roles) {
        console.log('  -', r.rol, ':', r.cnt);
    }
    
    // Mostrar algunos usuarios como muestra
    const [sample] = await c.query('SELECT id_usuario, correo, rol, estado FROM usuario LIMIT 10');
    console.log('Ejemplo de usuarios:');
    for (const u of sample) {
        console.log('  -', u.id_usuario, '|', u.correo, '|', u.rol, '|', u.estado);
    }
    
    await c.end();
})().catch((e) => {
    console.error('Error:', e.message);
    process.exit(1);
});