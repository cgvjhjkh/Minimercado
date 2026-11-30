const jwt = require('jsonwebtoken');
const { permisosPorRol } = require('../config/permissions');

// INICIO BLOQUE: Firma y verificación de JWT
// El secreto SIEMPRE debe venir de .env en producción. Si no existe se usa un
// valor de desarrollo y se avisa por consola para no romper el arranque local.
// ============================================================================
const JWT_SECRET = process.env.JWT_SECRET || 'minimercado-dev-secret-cambiar-en-produccion';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

if (!process.env.JWT_SECRET) {
    if (process.env.NODE_ENV === 'production') {
        throw new Error('JWT_SECRET es obligatorio en producción. Configúralo en backend/.env');
    }
    console.warn('⚠️ JWT_SECRET no está definido. Usando secreto de desarrollo.');
}

// INICIO FN: firmarToken
function firmarToken(usuario) {
    return jwt.sign(
        {
            sub: String(usuario.id_usuario),
            rol: usuario.rol,
            permisos: usuario.permisos || permisosPorRol(usuario.rol),
            nombre: usuario.nombre_completo,
            correo: usuario.correo
        },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN }
    );
}
// FIN FN: firmarToken

// INICIO FN: verificarToken
function verificarToken(token) {
    return jwt.verify(token, JWT_SECRET);
}
// FIN FN: verificarToken

module.exports = {
    JWT_EXPIRES_IN,
    firmarToken,
    verificarToken
};

// FIN BLOQUE: Firma y verificación de JWT