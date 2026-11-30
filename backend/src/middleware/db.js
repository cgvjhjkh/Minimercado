const { getPool, isDBReady } = require('../config/db');

/**
 * Ejecuta una consulta SQL contra el pool de conexión.
 * Retorna [rows] o [result] dependiendo de la query.
 * 
 * Uso: const [rows] = await executeQuery('SELECT * FROM tabla', [valores])
 *      const [result] = await executeQuery('INSERT INTO tabla ...', [valores])
 */
// INICIO FN: executeQuery
async function executeQuery(query, values = []) {
    const pool = getPool();

    if (!pool) {
        throw new Error('Base de datos no conectada');
    }

    try {
        const [rows] = await pool.execute(query, values);
        return rows;
    } catch (error) {
        console.error('Error ejecutando query:', error.message);
        throw error;
    }
}
// FIN FN: executeQuery


// INICIO FN: requireDB
function requireDB(req, res, next) {
    if (typeof isDBReady === 'function' && !isDBReady()) {
        return res.status(503).json({
            success: false,
            error: 'Base de datos no disponible en este momento.'
        });
    }
    next();
}
// FIN FN: requireDB

module.exports = {
    executeQuery,
    requireDB
};