const { getPool } = require('../config/db');
const { normalizarRol, permisosPorRol, tienePermiso } = require('../config/permissions');
const { verificarToken } = require('../utils/jwt');

// INICIO BLOQUE: Middlewares de autenticación y autorización
// authenticate -> valida el JWT y deja el usuario en req.user / res.locals.
// authorize    -> exige uno o varios roles.
// requirePermission -> exige un permiso concreto del mapa de permisos.
// ============================================================================

// INICIO FN: extraerToken
function extraerToken(req) {
    const header = req.headers.authorization || '';
    if (header.toLowerCase().startsWith('bearer ')) {
        return header.slice(7).trim();
    }

    // Compatibilidad con clientes que envíen la cookie "token".
    const cookies = req.headers.cookie || '';
    const match = cookies.match(/(?:^|;\s*)token=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}
// FIN FN: extraerToken

// INICIO FN: respuestaNoAutorizado
function respuestaNoAutorizado(res, mensaje) {
    return res.status(401).json({ success: false, error: mensaje });
}
// FIN FN: respuestaNoAutorizado

// INICIO FN: authenticate
async function authenticate(req, res, next) {
    const token = extraerToken(req);
    if (!token) {
        return respuestaNoAutorizado(res, 'Token de sesión requerido. Inicia sesión nuevamente.');
    }

    let payload;
    try {
        payload = verificarToken(token);
    } catch (error) {
        const mensaje = error.name === 'TokenExpiredError'
            ? 'La sesión expiró. Inicia sesión nuevamente.'
            : 'Token de sesión inválido.';
        return respuestaNoAutorizado(res, mensaje);
    }

    const idUsuario = Number(payload.sub);
    let usuario = {
        id_usuario: idUsuario,
        nombre_completo: payload.nombre,
        correo: payload.correo,
        rol: normalizarRol(payload.rol),
        permisos: Array.isArray(payload.permisos) ? payload.permisos : permisosPorRol(payload.rol)
    };

    // Si la BD está disponible se refrescan los datos para reflejar cambios de
    // rol, estado o nombre sin esperar a que expire el token.
    const pool = getPool();
    if (pool && Number.isFinite(idUsuario)) {
        try {
            const [rows] = await pool.execute(
                `SELECT id_usuario, nombre_completo, correo, telefono, doc_identidad,
                        fecha_nacimiento, foto_perfil, rol, estado
                 FROM usuario
                 WHERE id_usuario = ?
                 LIMIT 1`,
                [idUsuario]
            );

            if (rows.length === 0) {
                return respuestaNoAutorizado(res, 'El usuario ya no existe.');
            }

            if (String(rows[0].estado).toLowerCase() !== 'activo') {
                return respuestaNoAutorizado(res, 'La cuenta está inactiva. Contacta al administrador.');
            }

            usuario = {
                ...usuario,
                ...rows[0],
                rol: normalizarRol(rows[0].rol),
                permisos: permisosPorRol(rows[0].rol)
            };
        } catch (error) {
            // Un fallo transitorio de BD no debe tumbar la petición: se usan los
            // datos firmados dentro del token.
            console.error('⚠️ No se pudo refrescar el usuario desde la BD:', error.message);
        }
    }

    req.user = usuario;
    req.auth = { token, payload };
    res.locals.usuario = usuario;
    next();
}
// FIN FN: authenticate

// INICIO FN: authorize
function authorize(...roles) {
    const permitidos = roles.flat().map(normalizarRol);

    return (req, res, next) => {
        if (!req.user) {
            return respuestaNoAutorizado(res, 'Debes iniciar sesión para acceder a este recurso.');
        }

        const rolActual = normalizarRol(req.user.rol);
        if (permitidos.length > 0 && !permitidos.includes(rolActual)) {
            return res.status(403).json({
                success: false,
                error: `Acceso denegado. Se requiere rol: ${permitidos.join(' o ')}.`
            });
        }

        next();
    };
}
// FIN FN: authorize

// INICIO FN: requirePermission
function requirePermission(permiso) {
    return (req, res, next) => {
        if (!req.user) {
            return respuestaNoAutorizado(res, 'Debes iniciar sesión para acceder a este recurso.');
        }

        if (!tienePermiso(req.user, permiso)) {
            return res.status(403).json({
                success: false,
                error: `Acceso denegado. Falta el permiso "${permiso}".`
            });
        }

        next();
    };
}
// FIN FN: requirePermission

module.exports = {
    authenticate,
    authorize,
    requirePermission,
    extraerToken
};

// FIN BLOQUE: Middlewares de autenticación y autorización