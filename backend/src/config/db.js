require('dotenv').config({ quiet: true });
const mysql = require('mysql2/promise');

// INICIO BLOQUE: Conexión centralizada a MySQL
// Un único pool reutilizable por toda la aplicación. La configuración sale de
// variables de entorno (.env) para no exponer credenciales en el código.
// ============================================================================
const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? 'root',
    database: process.env.DB_NAME || 'minimercado',
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0
};

let pool = null;
let lastError = null;

// Devuelve el pool actual (null si la BD no está disponible -> modo demo)
// INICIO FN: getPool
function getPool() {
    return pool;
}
// FIN FN: getPool

// INICIO FN: isDBReady
function isDBReady() {
    return Boolean(pool);
}
// FIN FN: isDBReady

// INICIO FN: getLastDBError
function getLastDBError() {
    return lastError;
}
// FIN FN: getLastDBError

// INICIO FN: sleep
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// FIN FN: sleep

// INICIO BLOQUE: Conexión con reintentos y espera exponencial.
// INICIO FN: connectWithRetry
async function connectWithRetry({
    retries = Number(process.env.DB_CONNECT_RETRIES ?? 5),
    delayMs = Number(process.env.DB_CONNECT_RETRY_DELAY_MS ?? 2000)
} = {}) {
    const totalIntentos = Math.max(1, retries + 1);

    for (let intento = 1; intento <= totalIntentos; intento++) {
        let candidato = null;
        try {
            candidato = mysql.createPool(dbConfig);
            const conn = await candidato.getConnection();
            await conn.ping();
            conn.release();

            pool = candidato;
            lastError = null;
            console.log(
                `✅ Conectado a MySQL (${dbConfig.user}@${dbConfig.host}:${dbConfig.port}/${dbConfig.database})`
            );
            return true;
        } catch (error) {
            lastError = error;
            if (candidato) {
                try { await candidato.end(); } catch (_) { /* ignorar */ }
            }

            console.error(`❌ MySQL intento ${intento}/${totalIntentos}: ${error.message}`);

            if (intento < totalIntentos) {
                const espera = delayMs * intento; // espera creciente: 2s, 4s, 6s...
                console.log(`⏳ Reintentando conexión en ${espera} ms...`);
                await sleep(espera);
            }
        }
    }

    console.log('⚠️ El servidor seguirá funcionando en modo demo sin base de datos');
    return false;
}
// FIN FN: connectWithRetry

// INICIO FN: initDB
async function initDB(options) {
    if (pool) return true;

    const conectado = await connectWithRetry(options);
    if (!conectado) return false;

    try {
        // Tablas propias del módulo de rastreo (no forman parte del esquema base)
        await pool.execute(`
            CREATE TABLE IF NOT EXISTS ubicacion_repartidor (
                id_ubicacion INT AUTO_INCREMENT PRIMARY KEY,
                id_repartidor INT NOT NULL,
                latitud DECIMAL(10,7) NOT NULL,
                longitud DECIMAL(10,7) NOT NULL,
                precision_gps INT DEFAULT 0,
                velocidad DECIMAL(5,2) DEFAULT NULL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_repartidor (id_repartidor)
            )
        `);

        await pool.execute(`
            CREATE TABLE IF NOT EXISTS ruta_historica (
                id_ruta INT AUTO_INCREMENT PRIMARY KEY,
                id_pedido INT NOT NULL,
                id_repartidor INT NOT NULL,
                punto_orden INT NOT NULL,
                latitud DECIMAL(10,7) NOT NULL,
                longitud DECIMAL(10,7) NOT NULL,
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // El módulo de rastreo guarda el pedido asociado a cada ubicación.
        const [columnaPedido] = await pool.execute(
            `SELECT COUNT(*) AS existe
              FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'ubicacion_repartidor'
               AND COLUMN_NAME = 'id_pedido'`
        );
        if (Number(columnaPedido[0]?.existe || 0) === 0) {
            await pool.execute(
                'ALTER TABLE ubicacion_repartidor ADD COLUMN id_pedido INT DEFAULT NULL AFTER id_repartidor'
            );
        }

        // Reportes de daños del módulo de empleado.
        await pool.execute(`
            CREATE TABLE IF NOT EXISTS reporte_dano (
                id_reporte INT AUTO_INCREMENT PRIMARY KEY,
                id_producto INT NOT NULL,
                id_empleado INT DEFAULT NULL,
                id_usuario INT DEFAULT NULL,
                cantidad INT NOT NULL,
                motivo VARCHAR(150) NOT NULL,
                observaciones TEXT DEFAULT NULL,
                fecha_reporte DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_reporte_dano_producto (id_producto),
                INDEX idx_reporte_dano_fecha (fecha_reporte)
            )
        `);

        // Columna que marca contraseñas asignadas por el admin y pendientes de cambio.
        const [columna] = await pool.execute(
            `SELECT COUNT(*) AS existe
             FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'usuario'
               AND COLUMN_NAME = 'debe_cambiar_contrasena'`
        );
        if (Number(columna[0]?.existe || 0) === 0) {
            await pool.execute(
                'ALTER TABLE usuario ADD COLUMN debe_cambiar_contrasena TINYINT(1) NOT NULL DEFAULT 0 AFTER estado'
            );
        }

        // Mensajes enviados desde el formulario de contacto del inicio.
        await pool.execute(`
            CREATE TABLE IF NOT EXISTS contacto (
                id_contacto INT AUTO_INCREMENT PRIMARY KEY,
                nombre VARCHAR(150) NOT NULL,
                correo VARCHAR(190) NOT NULL,
                telefono VARCHAR(30) DEFAULT NULL,
                asunto VARCHAR(150) DEFAULT NULL,
                mensaje TEXT NOT NULL,
                leido TINYINT(1) NOT NULL DEFAULT 0,
                fecha_envio DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_contacto_leido (leido),
                INDEX idx_contacto_fecha (fecha_envio)
            )
        `);

        // Chat entre cliente, repartidor, empleado y administrador.
        await pool.execute(`
            CREATE TABLE IF NOT EXISTS mensajes_chat (
                id_mensaje INT AUTO_INCREMENT PRIMARY KEY,
                id_emisor INT NOT NULL,
                id_receptor INT NOT NULL,
                contenido TEXT NOT NULL,
                leido TINYINT(1) NOT NULL DEFAULT 0,
                creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_chat_participantes (id_emisor, id_receptor),
                INDEX idx_chat_leido (id_receptor, leido)
            )
        `);

        const [columnaPedidoChat] = await pool.execute(
            `SELECT COUNT(*) AS existe
              FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'mensajes_chat'
               AND COLUMN_NAME = 'id_pedido'`
        );
        if (Number(columnaPedidoChat[0]?.existe || 0) === 0) {
            await pool.execute(
                'ALTER TABLE mensajes_chat ADD COLUMN id_pedido INT DEFAULT NULL AFTER id_receptor'
            );
        }

        const [indicePedidoChat] = await pool.execute(
            `SELECT COUNT(*) AS existe
              FROM information_schema.STATISTICS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'mensajes_chat'
               AND INDEX_NAME = 'idx_chat_pedido'`
        );
        if (Number(indicePedidoChat[0]?.existe || 0) === 0) {
            await pool.execute(
                'CREATE INDEX idx_chat_pedido ON mensajes_chat (id_pedido, creado_en)'
            ).catch(() => {});
        }

        // Catálogo: descuento y bandera de alerta de stock bajo. Se garantizan en
        // el arranque para que el seed y las rutas no dependan de una migración manual.
        const columnasCatalogo = [
            ['producto', 'descuento', 'DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER precio_venta'],
            ['producto', 'alerta_stock_bajo', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER estado'],
            ['producto', 'desactivado_por_stock', 'TINYINT(1) NOT NULL DEFAULT 0 AFTER alerta_stock_bajo'],
            ['cupon', 'imagen', 'VARCHAR(255) DEFAULT NULL AFTER descripcion']
        ];
        for (const [tabla, columna, definicion] of columnasCatalogo) {
            const [existe] = await pool.execute(
                `SELECT COUNT(*) AS total
                   FROM information_schema.COLUMNS
                  WHERE TABLE_SCHEMA = DATABASE()
                    AND TABLE_NAME = ?
                    AND COLUMN_NAME = ?`,
                [tabla, columna]
            );
            if (Number(existe[0]?.total || 0) === 0) {
                await pool.execute(
                    `ALTER TABLE \`${tabla}\` ADD COLUMN \`${columna}\` ${definicion}`
                );
                console.log(`➕ Columna creada: ${tabla}.${columna}`);
            }
        }

        console.log('✅ Tablas de rastreo, contacto, chat y columnas de contraseña listas');
        return true;
    } catch (error) {
        console.error('❌ Error preparando tablas de rastreo:', error.message);
        // La conexión sigue siendo válida aunque falle una tabla auxiliar.
        return true;
    }
}
// FIN FN: initDB

module.exports = {
    initDB,
    getPool,
    isDBReady,
    getLastDBError,
    dbConfig
};

// FIN BLOQUE: Conexión centralizada a MySQL
// FIN BLOQUE: Conexión con reintentos y espera exponencial.