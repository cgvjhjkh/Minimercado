// ============================================================================
// Roles y permisos centralizados
// ----------------------------------------------------------------------------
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

function normalizarRol(rol) {
    if (!rol) return null;
    const valor = String(rol).trim().toLowerCase();
    return valor === 'administrador' ? ROLES.ADMIN : valor;
}

function permisosPorRol(rol) {
    return PERMISOS_POR_ROL[normalizarRol(rol)] || [];
}

function tienePermiso(usuario, permiso) {
    if (!usuario || !permiso) return false;
    const permisos = Array.isArray(usuario.permisos)
        ? usuario.permisos
        : permisosPorRol(usuario.rol);
    return permisos.includes('*') || permisos.includes(permiso);
}

module.exports = {
    ROLES,
    PERMISOS_POR_ROL,
    normalizarRol,
    permisosPorRol,
    tienePermiso
};
