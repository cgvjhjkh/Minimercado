const { ROLES, normalizarRol } = require('../config/permissions');

// INICIO BLOQUE: Validaciones de entrada para registro / creación de usuarios
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOC_RE = /^[A-Za-z0-9-]{5,30}$/;
const TEL_RE = /^[0-9+\s()-]{7,20}$/;

const ROLES_REGISTRO_PUBLICO = [ROLES.CLIENTE];
// El administrador crea empleados, repartidores y otros administradores.
const ROLES_STAFF = [ROLES.EMPLEADO, ROLES.REPARTIDOR, ROLES.ADMIN];

// INICIO FN: normalizarCorreo
function normalizarCorreo(correo) {
    return String(correo || '').trim().toLowerCase();
}
// FIN FN: normalizarCorreo

// INICIO FN: validarCorreo
function validarCorreo(correo) {
    return EMAIL_RE.test(normalizarCorreo(correo));
}
// FIN FN: validarCorreo

// INICIO FN: validarContrasena
function validarContrasena(contrasena) {
    if (typeof contrasena !== 'string' || contrasena.length < 8) {
        return 'La contraseña debe tener al menos 8 caracteres.';
    }
    if (!/[A-Za-z]/.test(contrasena) || !/[0-9]/.test(contrasena)) {
        return 'La contraseña debe incluir al menos una letra y un número.';
    }
    return null;
}
// FIN FN: validarContrasena

// INICIO FN: esFechaISOValida
function esFechaISOValida(fecha) {
    const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
    if (!coincidencia) return false;

    const anio = Number(coincidencia[1]);
    const mes = Number(coincidencia[2]);
    const dia = Number(coincidencia[3]);
    const valor = new Date(anio, mes - 1, dia);

    return valor.getFullYear() === anio
        && valor.getMonth() === mes - 1
        && valor.getDate() === dia;
}
// FIN FN: esFechaISOValida

// INICIO FN: calcularEdad
function calcularEdad(fechaISO, hoy = new Date()) {
    const [anio, mes, dia] = fechaISO.split('-').map(Number);
    let edad = hoy.getFullYear() - anio;
    if (hoy.getMonth() + 1 < mes || (hoy.getMonth() + 1 === mes && hoy.getDate() < dia)) {
        edad -= 1;
    }
    return edad;
}
// FIN FN: calcularEdad

// INICIO FN: validarFechaNacimiento
function validarFechaNacimiento(fecha) {
    if (!fecha) return null;
    if (!esFechaISOValida(fecha)) return 'La fecha de nacimiento no es válida.';

    const [anio, mes, dia] = fecha.split('-').map(Number);
    const valor = new Date(anio, mes - 1, dia);
    const hoy = new Date();
    if (valor > hoy) return 'La fecha de nacimiento no puede ser futura.';
    if (calcularEdad(fecha, hoy) < 18) {
        return 'Debes tener al menos 18 años para crear una cuenta.';
    }
    return null;
}
// FIN FN: validarFechaNacimiento

/**
 * Valida y normaliza los datos de registro.
 * @param {object} body
 * @param {{ rolesPermitidos?: string[] }} opciones
 * @returns {{ valido: boolean, errores: string[], datos: object }}
 */
// INICIO FN: validarRegistro
function validarRegistro(body = {}, { rolesPermitidos = ROLES_REGISTRO_PUBLICO } = {}) {
    const errores = [];
    const rolesNormalizados = rolesPermitidos.map(normalizarRol);
    const esRegistroPublico = rolesNormalizados.includes(ROLES.CLIENTE);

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

    if (esRegistroPublico) {
        if (!telefono) errores.push('El teléfono es obligatorio.');
        if (!doc_identidad) errores.push('El documento de identidad es obligatorio.');
        if (!fecha_nacimiento) errores.push('La fecha de nacimiento es obligatoria.');
    }

    if (telefono && !TEL_RE.test(telefono)) {
        errores.push('El teléfono no tiene un formato válido.');
    }

    if (doc_identidad && !DOC_RE.test(doc_identidad)) {
        errores.push('El documento de identidad no tiene un formato válido.');
    }

    const errorFecha = validarFechaNacimiento(fecha_nacimiento);
    if (errorFecha) errores.push(errorFecha);

    if (!rolesNormalizados.includes(rolSolicitado)) {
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
// FIN FN: validarRegistro

module.exports = {
    ROLES_REGISTRO_PUBLICO,
    ROLES_STAFF,
    normalizarCorreo,
    validarCorreo,
    validarContrasena,
    validarFechaNacimiento,
    validarRegistro
};

// FIN BLOQUE: Validaciones de entrada para registro / creación de usuarios