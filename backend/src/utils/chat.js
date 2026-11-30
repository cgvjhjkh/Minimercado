// INICIO BLOQUE: Helpers de chat: identidades, autorización por pedido y contactos.
const { crearNotificacion } = require('./notificaciones');

// INICIO FN: idDe
const idDe = (valor) => {
    const id = Number(valor);
    return Number.isInteger(id) && id > 0 ? id : null;
};
// FIN FN: idDe

const ROLES_ATENCION = new Set(['admin', 'administrador', 'empleado']);

// INICIO FN: perfilDelUsuario
async function perfilDelUsuario(pool, idUsuario) {
    const [filas] = await pool.execute(
        `SELECT u.id_usuario, u.rol, u.nombre_completo,
                c.id_cliente, r.id_repartidor, e.id_empleado
           FROM usuario u
           LEFT JOIN cliente c ON c.id_usuario = u.id_usuario
           LEFT JOIN repartidor r ON r.id_usuario = u.id_usuario
           LEFT JOIN empleado e ON e.id_usuario = u.id_usuario
          WHERE u.id_usuario = ?
          LIMIT 1`,
        [idUsuario]
    );
    return filas[0] || null;
}
// FIN FN: perfilDelUsuario

// INICIO FN: rolDelUsuario
async function rolDelUsuario(pool, idUsuario) {
    const [filas] = await pool.execute(
        'SELECT rol FROM usuario WHERE id_usuario = ? LIMIT 1',
        [idUsuario]
    );
    return filas[0]?.rol || null;
}
// FIN FN: rolDelUsuario

// INICIO FN: pedidoDelUsuario
async function pedidoDelUsuario(pool, idPedido) {
    const [filas] = await pool.execute(
        `SELECT p.id_pedido, p.estado, p.fecha_pedido,
                cu.id_usuario AS id_cliente_usuario,
                ru.id_usuario AS id_repartidor_usuario
           FROM pedido p
           JOIN cliente c ON c.id_cliente = p.id_cliente
           JOIN usuario cu ON cu.id_usuario = c.id_usuario
           LEFT JOIN repartidor r ON r.id_repartidor = p.id_repartidor
           LEFT JOIN usuario ru ON ru.id_usuario = r.id_usuario
          WHERE p.id_pedido = ?
          LIMIT 1`,
        [idPedido]
    );
    return filas[0] || null;
}
// FIN FN: pedidoDelUsuario

// Devuelve { autorizado, id_pedido, motivo }.
// INICIO FN: puedeConversar
async function puedeConversar(pool, usuarioActual, idOtro, idPedidoSolicitado = null) {
    const idActual = idDe(usuarioActual?.id_usuario);
    const idOtroValido = idDe(idOtro);
    const idPedido = idDe(idPedidoSolicitado);

    if (!idActual || !idOtroValido || idActual === idOtroValido) {
        return { autorizado: false, motivo: 'Destinatario inválido.' };
    }

    const [rolActual, rolOtro] = await Promise.all([
        rolDelUsuario(pool, idActual),
        rolDelUsuario(pool, idOtroValido)
    ]);
    if (!rolActual || !rolOtro) {
        return { autorizado: false, motivo: 'Usuario no encontrado.' };
    }

    // Empleados y administradores son el canal de soporte de la tienda.
    if (ROLES_ATENCION.has(rolActual) || ROLES_ATENCION.has(rolOtro)) {
        return { autorizado: true, id_pedido: idPedido };
    }

    // Cliente <-> repartidor: solo si el pedido los relaciona.
    const esCliente = (rol) => rol === 'cliente';
    const esRepartidor = (rol) => rol === 'repartidor';
    const parejaReparto =
        (esCliente(rolActual) && esRepartidor(rolOtro)) ||
        (esRepartidor(rolActual) && esCliente(rolOtro));

    if (!parejaReparto) {
        return { autorizado: false, motivo: 'No puedes conversar con este usuario.' };
    }

    if (!idPedido) {
        return {
            autorizado: false,
            motivo: 'Selecciona el pedido para conversar con el repartidor asignado.'
        };
    }

    const pedido = await pedidoDelUsuario(pool, idPedido);
    if (!pedido) return { autorizado: false, motivo: 'Pedido no encontrado.' };

    const relationa =
        Number(pedido.id_cliente_usuario) === idActual &&
        Number(pedido.id_repartidor_usuario) === idOtroValido;
    const inversa =
        Number(pedido.id_repartidor_usuario) === idActual &&
        Number(pedido.id_cliente_usuario) === idOtroValido;

    if (!relationa && !inversa) {
        return {
            autorizado: false,
            motivo: 'Ese repartidor no está asignado al pedido seleccionado.'
        };
    }

    return { autorizado: true, id_pedido: idPedido };
}
// FIN FN: puedeConversar

// INICIO FN: contactosBase
async function contactosBase(pool, idUsuario, rol) {
    const contactos = new Map();
    const agregar = (fila, pedido = null) => {
        const id = idDe(fila.id_usuario);
        if (!id || id === Number(idUsuario) || contactos.has(id)) return;
        contactos.set(id, {
            id_usuario: id,
            nombre_completo: fila.nombre_completo || 'Usuario',
            rol: fila.rol || 'usuario',
            id_pedido: pedido ? Number(pedido.id_pedido) : null,
            pedido_estado: pedido?.estado || null,
            pedido_fecha: pedido?.fecha_pedido || null
        });
    };

    if (rol === 'cliente') {
        const [filas] = await pool.execute(
            `SELECT ur.id_usuario, ur.nombre_completo, ur.rol,
                    p.id_pedido, p.estado, p.fecha_pedido
               FROM pedido p
               JOIN cliente c ON c.id_cliente = p.id_cliente
               JOIN repartidor r ON r.id_repartidor = p.id_repartidor
               JOIN usuario ur ON ur.id_usuario = r.id_usuario
              WHERE c.id_usuario = ?
              ORDER BY p.fecha_pedido DESC
              LIMIT 40`,
            [idUsuario]
        );
        filas.forEach((fila) => agregar(fila, fila));
    }

    if (rol === 'repartidor') {
        const [filas] = await pool.execute(
            `SELECT uc.id_usuario, uc.nombre_completo, uc.rol,
                    p.id_pedido, p.estado, p.fecha_pedido
               FROM pedido p
               JOIN repartidor r ON r.id_repartidor = p.id_repartidor
               JOIN cliente c ON c.id_cliente = p.id_cliente
               JOIN usuario uc ON uc.id_usuario = c.id_usuario
              WHERE r.id_usuario = ?
              ORDER BY p.fecha_pedido DESC
              LIMIT 60`,
            [idUsuario]
        );
        filas.forEach((fila) => agregar(fila, fila));
    }

    // Canal de soporte: administradores y empleados activos.
    const [staff] = await pool.execute(
        `SELECT id_usuario, nombre_completo, rol
           FROM usuario
          WHERE rol IN ('admin', 'empleado') AND estado = 'activo'
            AND id_usuario <> ?
          ORDER BY rol, nombre_completo
          LIMIT 30`,
        [idUsuario]
    );
    staff.forEach((fila) => agregar(fila));

    // Admin/empleado también ven a quienes ya les escribieron.
    if (ROLES_ATENCION.has(rol)) {
        const [historial] = await pool.execute(
            `SELECT u.id_usuario, u.nombre_completo, u.rol
               FROM mensajes_chat m
               JOIN usuario u ON u.id_usuario = IF(m.id_emisor = ?, m.id_receptor, m.id_emisor)
              WHERE m.id_emisor = ? OR m.id_receptor = ?
              ORDER BY m.id_mensaje DESC
              LIMIT 60`,
            [idUsuario, idUsuario, idUsuario]
        );
        historial.forEach((fila) => agregar(fila));
    }

    return [...contactos.values()];
}
// FIN FN: contactosBase

// INICIO FN: obtenerContactos
async function obtenerContactos(pool, usuario) {
    const idUsuario = idDe(usuario?.id_usuario);
    if (!idUsuario) return [];

    const rol = usuario?.rol || (await rolDelUsuario(pool, idUsuario));
    const base = await contactosBase(pool, idUsuario, rol);

    const contactos = await Promise.all(base.map(async (contacto) => {
        const [mensajes] = await pool.execute(
            `SELECT id_emisor, contenido, creado_en
               FROM mensajes_chat
              WHERE (id_emisor = ? AND id_receptor = ?)
                 OR (id_emisor = ? AND id_receptor = ?)
              ORDER BY id_mensaje DESC
              LIMIT 1`,
            [idUsuario, contacto.id_usuario, contacto.id_usuario, idUsuario]
        );
        const [noLeidos] = await pool.execute(
            `SELECT COUNT(*) AS total
               FROM mensajes_chat
              WHERE id_receptor = ? AND id_emisor = ? AND leido = 0`,
            [idUsuario, contacto.id_usuario]
        );

        const ultimo = mensajes[0];
        return {
            ...contacto,
            ultimo_mensaje: ultimo?.contenido || '',
            ultimo_mensaje_propio: ultimo ? Number(ultimo.id_emisor) === idUsuario : false,
            fecha_ultimo: ultimo?.creado_en || null,
            no_leidos: Number(noLeidos[0]?.total || 0)
        };
    }));

    return contactos.sort((a, b) => {
        if (b.no_leidos !== a.no_leidos) return b.no_leidos - a.no_leidos;
        return String(b.fecha_ultimo || b.pedido_fecha || '').localeCompare(
            String(a.fecha_ultimo || a.pedido_fecha || '')
        );
    });
}
// FIN FN: obtenerContactos

// INICIO FN: guardarMensaje
async function guardarMensaje(pool, io, usuarioActual, datos) {
    const idEmisor = idDe(usuarioActual?.id_usuario);
    const idReceptor = idDe(datos?.id_receptor);
    const contenido = String(datos?.contenido || '').trim();
    const idPedido = idDe(datos?.id_pedido);

    if (!idEmisor) return { error: 'Sesión no válida.', status: 401 };
    if (!idReceptor || !contenido) {
        return { error: 'El destinatario y el mensaje son obligatorios.', status: 400 };
    }
    if (contenido.length > 2000) {
        return { error: 'El mensaje no puede superar los 2000 caracteres.', status: 400 };
    }

    const acceso = await puedeConversar(pool, { id_usuario: idEmisor }, idReceptor, idPedido);
    if (!acceso.autorizado) {
        return { error: acceso.motivo || 'Conversación no permitida.', status: 403 };
    }

    const [resultado] = await pool.execute(
        `INSERT INTO mensajes_chat
            (id_emisor, id_receptor, contenido, leido, id_pedido)
         VALUES (?, ?, ?, 0, ?)`,
        [idEmisor, idReceptor, contenido, acceso.id_pedido || null]
    );

    const [emisor] = await pool.execute(
        'SELECT nombre_completo FROM usuario WHERE id_usuario = ? LIMIT 1',
        [idEmisor]
    );

    const mensaje = {
        id_mensaje: resultado.insertId,
        id_emisor: idEmisor,
        id_receptor: idReceptor,
        id_pedido: acceso.id_pedido || null,
        contenido,
        leido: false,
        fecha: new Date().toISOString()
    };

    const evento = {
        ...mensaje,
        nombre: emisor[0]?.nombre_completo || 'Usuario'
    };

    if (io) {
        io.to(`usuario:${idReceptor}`).emit('nuevo_mensaje', evento);
        io.to(`usuario:${idEmisor}`).emit('nuevo_mensaje', evento);
    }

    try {
        await crearNotificacion(pool, io, {
            id_usuario: idReceptor,
            titulo: 'Nuevo mensaje',
            mensaje: `${evento.nombre}: ${contenido.slice(0, 120)}`,
            tipo: 'mensaje_chat',
            datos: { id_emisor: idEmisor, id_pedido: mensaje.id_pedido }
        });
    } catch (error) {
        console.error('No se pudo notificar el mensaje de chat:', error.message);
    }

    return { mensaje };
}
// FIN FN: guardarMensaje

module.exports = {
    idDe,
    perfilDelUsuario,
    puedeConversar,
    obtenerContactos,
    guardarMensaje
};

// FIN BLOQUE: Helpers de chat: identidades, autorización por pedido y contactos.