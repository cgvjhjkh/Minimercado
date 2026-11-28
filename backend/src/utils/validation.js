const { ROLES, normalizarRol } = require('../config/permissions');

// ============================================================================
// Validaciones de entrada para registro / creación de usuarios
// ============================================================================
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOC_RE = /^[A-Za-z0-9-]{5,30}$/;
const TEL_RE = /^[0-9+\s()-]{7,20}$/;

const ROLES_REGISTRO_PUBLICO = [ROLES.CLIENTE];
// El administrador crea empleados, repartidores y otros administradores.
const ROLES_STAFF = [ROLES.EMPLEADO, ROLES.REPARTIDOR, ROLES.ADMIN];

function normalizarCorreo(correo) {
    return String(correo || '').trim().toLowerCase();
}

function validarCorreo(correo) {
    return EMAIL_RE.test(normalizarCorreo(correo));
}

function validarContrasena(contrasena) {
    if (typeof contrasena !== 'string' || contrasena.length < 8) {
        return 'La contraseña debe tener al menos 8 caracteres.';
    }
    if (!/[A-Za-z]/.test(contrasena) || !/[0-9]/.test(contrasena)) {
        return 'La contraseña debe incluir al menos una letra y un número.';
    }
    return null;
}

function validarFechaNacimiento(fecha) {
    if (!fecha) return null;
    const valor = new Date(fecha);
    if (Number.isNaN(valor.getTime())) return 'La fecha de nacimiento no es válida.';
    if (valor > new Date()) return 'La fecha de nacimiento no puede ser futura.';
    return null;
}

/**
 * Valida y normaliza los datos de registro.
 * @param {object} body
 * @param {{ rolesPermitidos?: string[] }} opciones
 * @returns {{ valido: boolean, errores: string[], datos: object }}
 */
function validarRegistro(body = {}, { rolesPermitidos = ROLES_REGISTRO_PUBLICO } = {}) {
    const errores = [];

    const nombre_completo = String(body.nombre_completo || '').trim();
    const correo = normalizarCorreo(body.correo);
    const contrasena = body.contrasena ?? body.contrasena_hash ?? '';
    const telefono = body.telefono ? String(body.telefono).trim() : null;
    const doc_identidad = body.doc_identidad ? String(body.doc_identidad).trim() : null;
    const fecha_nacimiento = body.fecha_nacimiento ? String(body.fecha_nacimiento).trim() : null;
    const rolSolicitado = normalizarRol(body.rol) || ROLES.CLIENTE;

    if (nombre_completo.length < 3) {
        errores.push('El nombre completo es obligatorio (mínimo 3 caracteres).');
    } else if (nombre_completo.length > 150) {
        errores.push('El nombre completo no puede superar los 150 caracteres.');
    }

    if (!correo) {
        errores.push('El correo electrónico es obligatorio.');
    } else if (!validarCorreo(correo)) {
        errores.push('El correo electrónico no tiene un formato válido.');
    } else if (correo.length > 150) {
        errores.push('El correo electrónico es demasiado largo.');
    }

    const errorContrasena = validarContrasena(contrasena);
    if (errorContrasena) errores.push(errorContrasena);

    if (telefono && !TEL_RE.test(telefono)) {
        errores.push('El teléfono no tiene un formato válido.');
    }

    if (doc_identidad && !DOC_RE.test(doc_identidad)) {
        errores.push('El documento de identidad no tiene un formato válido.');
    }

    const errorFecha = validarFechaNacimiento(fecha_nacimiento);
    if (errorFecha) errores.push(errorFecha);

    if (!rolesPermitidos.map(normalizarRol).includes(rolSolicitado)) {
        errores.push('El rol solicitado no está permitido en este registro.');
    }

    return {
        valido: errores.length === 0,
        errores,
        datos: {
            nombre_completo,
            correo,
            contrasena,
            telefono,
            doc_identidad,
            fecha_nacimiento,
            rol: rolSolicitado
        }
    };
}

module.exports = {
    ROLES_REGISTRO_PUBLICO,
    ROLES_STAFF,
    normalizarCorreo,
    validarCorreo,
    validarContrasena,
    validarRegistro
};
