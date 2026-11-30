const { normalizarRol } = require('../config/permissions');

// INICIO BLOQUE: Adaptador de roles para la base de datos
// Algunos esquemas usan "administrador" y otros "admin". Esta función lee la
// definición real de la columna usuario.rol y devuelve el valor que la BD
// acepta, evitando errores de ENUM en MySQL en modo estricto.
// ============================================================================
const cacheRoles = new Map();

// INICIO FN: obtenerValoresEnum
async function obtenerValoresEnum(connection) {
    if (cacheRoles.has('rol')) return cacheRoles.get('rol');

    try {
        const [cols] = await connection.execute("SHOW COLUMNS FROM usuario LIKE 'rol'");
        if (!cols.length) return null;

        const tipo = String(cols[0].Type || '');
        if (!tipo.toLowerCase().startsWith('enum(')) return null;

        const valores = tipo
            .slice(tipo.indexOf('(') + 1, tipo.lastIndexOf(')'))
            .split(',')
            .map((v) => v.trim().replace(/^'|'$/g, ''));

        cacheRoles.set('rol', valores);
        return valores;
    } catch (_) {
        return null;
    }
}
// FIN FN: obtenerValoresEnum

// INICIO FN: resolverRolDB
async function resolverRolDB(connection, rol) {
    const normalizado = normalizarRol(rol);
    const valores = await obtenerValoresEnum(connection);

    if (!valores) return normalizado;

    if (normalizado === 'admin') {
        if (valores.includes('admin')) return 'admin';
        if (valores.includes('administrador')) return 'administrador';
    }

    return normalizado;
}
// FIN FN: resolverRolDB

module.exports = { resolverRolDB };

// FIN BLOQUE: Adaptador de roles para la base de datos