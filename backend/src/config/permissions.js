// INICIO BLOQUE: Roles y permisos centralizados
// El rol que se guarda en la base puede ser "administrador" o "admin"; ambos
// se normalizan a "admin" para que el resto del sistema use un solo nombre.
// ============================================================================
const ROLES = Object.freeze({
    CLIENTE: 'cliente',
    EMPLEADO: 'empleado',
    REPARTIDOR: 'repartidor',
    ADMIN: 'admin'
});

const PERMISOS_POR_ROL = Object.freeze({
    admin: ['*'],
    empleado: [
        'inventario:leer',
        'inventario:actualizar',
        'pedidos:leer',
        'pedidos:preparar',
        'danos:reportar'
    ],
    repartidor: [
        'pedidos:leer',
        'pedidos:entregar',
        'ubicacion:actualizar'
    ],
    cliente: [
        'perfil:leer',
        'pedidos:crear',
        'pedidos:leer'
    ]
});

// INICIO FN: normalizarRol
function normalizarRol(rol) {
    if (!rol) return null;
    const valor = String(rol).trim().toLowerCase();
    return valor === 'administrador' ? ROLES.ADMIN : valor;
}
// FIN FN: normalizarRol

// INICIO FN: permisosPorRol
function permisosPorRol(rol) {
    return PERMISOS_POR_ROL[normalizarRol(rol)] || [];
}
// FIN FN: permisosPorRol

// INICIO FN: tienePermiso
function tienePermiso(usuario, permiso) {
    if (!usuario || !permiso) return false;
    const permisos = Array.isArray(usuario.permisos)
        ? usuario.permisos
        : permisosPorRol(usuario.rol);
    return permisos.includes('*') || permisos.includes(permiso);
}
// FIN FN: tienePermiso

module.exports = {
    ROLES,
    PERMISOS_POR_ROL,
    normalizarRol,
    permisosPorRol,
    tienePermiso
};

// FIN BLOQUE: Roles y permisos centralizados