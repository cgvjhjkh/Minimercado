const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { getPool } = require('../config/db');
const { normalizarRol, permisosPorRol, ROLES } = require('../config/permissions');
const { requireDB } = require('../middleware/db');
const { authenticate, authorize } = require('../middleware/auth');
const { hashPassword, verifyPassword } = require('../utils/password');
const { firmarToken } = require('../utils/jwt');
const { resolverRolDB } = require('../utils/roles');
const { correoConfigurado, enviarCodigoRecuperacion } = require('../services/correo');
const { emitirCodigoInicial, validarCodigoInicial } = require('../utils/codigoInicial');
const {
    ROLES_REGISTRO_PUBLICO,
    ROLES_STAFF,
    normalizarCorreo,
    validarCorreo,
    validarContrasena,
    validarFechaNacimiento,
    validarRegistro
} = require('../utils/validation');

const router = express.Router();

// INICIO BLOQUE: Utilidades internas del módulo de autenticación

const SELECT_USUARIO = `
    SELECT u.id_usuario, u.nombre_completo, u.correo, u.foto_perfil,
           u.telefono, u.doc_identidad, u.fecha_nacimiento, u.rol, u.estado,
           u.debe_cambiar_contrasena, u.contrasena_hash,
           c.id_cliente, r.id_repartidor, e.id_empleado
    FROM usuario u
    LEFT JOIN cliente c ON u.id_usuario = c.id_usuario
    LEFT JOIN repartidor r ON u.id_usuario = r.id_usuario
    LEFT JOIN empleado e ON u.id_usuario = e.id_usuario
`;

// INICIO FN: serializarUsuario
function serializarUsuario(row) {
    const rol = normalizarRol(row.rol);
    return {
        id_usuario: row.id_usuario,
        nombre_completo: row.nombre_completo,
        correo: row.correo,
        foto_perfil: row.foto_perfil ?? null,
        telefono: row.telefono ?? null,
        doc_identidad: row.doc_identidad ?? null,
        fecha_nacimiento: row.fecha_nacimiento ?? null,
        rol,
        estado: row.estado,
        debe_cambiar_contrasena: Boolean(row.debe_cambiar_contrasena),
        id_cliente: row.id_cliente ?? null,
        id_repartidor: row.id_repartidor ?? null,
        id_empleado: row.id_empleado ?? null,
        permisos: permisosPorRol(rol)
    };
}
// FIN FN: serializarUsuario

// INICIO FN: obtenerUsuarioPorId
async function obtenerUsuarioPorId(idUsuario) {
    const [rows] = await getPool().execute(
        `${SELECT_USUARIO} WHERE u.id_usuario = ? LIMIT 1`,
        [idUsuario]
    );
    return rows.length ? serializarUsuario(rows[0]) : null;
}
// FIN FN: obtenerUsuarioPorId

/**
 * Crea la fila de perfil asociada al usuario.
 * En el registro público de clientes un fallo es crítico (estricto=true).
 * Para empleados/repartidores el perfil es opcional: si la tabla tiene
 * columnas obligatorias que no conocemos, el usuario igual puede iniciar sesión.
 */
// INICIO FN: crearPerfil
async function crearPerfil(connection, rol, idUsuario, { estricto = false } = {}) {
    try {
        if (rol === ROLES.CLIENTE) {
            await connection.execute(
                `INSERT INTO cliente (id_usuario, puntos_fidelidad, total_compras)
                 VALUES (?, 0, 0.00)`,
                [idUsuario]
            );
        } else if (rol === ROLES.EMPLEADO) {
            await connection.execute('INSERT INTO empleado (id_usuario) VALUES (?)', [idUsuario]);
        } else if (rol === ROLES.REPARTIDOR) {
            await connection.execute('INSERT INTO repartidor (id_usuario) VALUES (?)', [idUsuario]);
        }
    } catch (error) {
        if (estricto) throw error;
        console.warn(
            `⚠️ No se pudo crear el perfil "${rol}" para el usuario ${idUsuario}: ${error.message}`
        );
    }
}
// FIN FN: crearPerfil

// INICIO FN: existeCorreo
async function existeCorreo(correo) {
    const [rows] = await getPool().execute(
        'SELECT id_usuario FROM usuario WHERE correo = ? LIMIT 1',
        [correo]
    );
    return rows.length > 0;
}
// FIN FN: existeCorreo

// INICIO FN: existeDocumento
async function existeDocumento(docIdentidad) {
    if (!docIdentidad) return false;
    const [rows] = await getPool().execute(
        'SELECT id_usuario FROM usuario WHERE doc_identidad = ? LIMIT 1',
        [docIdentidad]
    );
    return rows.length > 0;
}
// FIN FN: existeDocumento

/**
 * Registro compartido por /register (solo clientes) y /register-staff (staff).
 */
// INICIO FN: registrarUsuario
async function registrarUsuario(req, res, rolesPermitidos) {
    const { valido, errores, datos } = validarRegistro(req.body, { rolesPermitidos });
    if (!valido) {
        return res.status(400).json({
            success: false,
            error: errores[0],
            errores
        });
    }

    const pool = getPool();

    if (await existeCorreo(datos.correo)) {
        return res.status(409).json({
            success: false,
            error: 'El correo ya está registrado.'
        });
    }

    if (await existeDocumento(datos.doc_identidad)) {
        return res.status(409).json({
            success: false,
            error: 'El documento de identidad ya está registrado.'
        });
    }

    // Las cuentas creadas por un admin (empleado, repartidor o admin) siempre
    // exigen verificar por correo el primer cambio de contraseña.
    const esStaff = datos.rol !== ROLES.CLIENTE;
    if (esStaff && !correoConfigurado()) {
        return res.status(503).json({
            success: false,
            error: 'El envío de correos no está configurado. No se puede crear la cuenta sin enviar el código de verificación.'
        });
    }

    const contrasenaHash = await hashPassword(datos.contrasena);
    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const rolDB = await resolverRolDB(connection, datos.rol);

        const [resultado] = await connection.execute(
            `INSERT INTO usuario
                (nombre_completo, correo, contrasena_hash, telefono, doc_identidad,
                 fecha_nacimiento, rol, estado, debe_cambiar_contrasena)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'activo', ?)`,
            [
                datos.nombre_completo,
                datos.correo,
                contrasenaHash,
                datos.telefono || null,
                datos.doc_identidad || null,
                datos.fecha_nacimiento || null,
                rolDB,
                esStaff ? 1 : 0
            ]
        );

        const idUsuario = resultado.insertId;
        await crearPerfil(connection, datos.rol, idUsuario, {
            estricto: datos.rol === ROLES.CLIENTE
        });

        await connection.commit();

        let codigoEnviado = null;
        if (esStaff) {
            try {
                await emitirCodigoInicial({
                    idUsuario: idUsuario,
                    correo: datos.correo,
                    nombre: datos.nombre_completo,
                    contrasenaTemporal: datos.contrasena
                });
                codigoEnviado = true;
            } catch (errorCorreo) {
                console.error('⚠️ No se pudo enviar el código inicial:', errorCorreo.message);
                codigoEnviado = false;
            }
        }

        let usuario;
        try {
            usuario = await obtenerUsuarioPorId(idUsuario);
        } catch (error) {
            // Si alguna tabla de perfil no existe, se devuelve lo mínimo necesario.
            console.warn('⚠️ No se pudo leer el usuario recién creado:', error.message);
        }

        usuario = usuario || {
            id_usuario: idUsuario,
            nombre_completo: datos.nombre_completo,
            correo: datos.correo,
            telefono: datos.telefono,
            doc_identidad: datos.doc_identidad,
            fecha_nacimiento: datos.fecha_nacimiento,
            rol: datos.rol,
            estado: 'activo',
            debe_cambiar_contrasena: esStaff,
            id_cliente: null,
            id_repartidor: null,
            id_empleado: null,
            permisos: permisosPorRol(datos.rol)
        };

        const token = firmarToken(usuario);
        return res.status(201).json({
            success: true,
            mensaje: esStaff && codigoEnviado
                ? 'Usuario registrado. Enviamos el código de verificación a tu correo.'
                : 'Usuario registrado exitosamente.',
            token,
            usuario,
            codigo_enviado: codigoEnviado
        });
    } catch (error) {
        await connection.rollback();
        console.error('Error en registro:', error);

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                error: 'El correo o documento ya están registrados.'
            });
        }

        return res.status(500).json({
            success: false,
            error: 'No se pudo crear la cuenta. Intenta nuevamente.'
        });
    } finally {
        connection.release();
    }
}
// FIN FN: registrarUsuario

// INICIO BLOQUE: POST /api/auth/register
// INICIO RUTA: POST /register
router.post('/register', requireDB, (req, res) =>
    registrarUsuario(req, res, ROLES_REGISTRO_PUBLICO)
);

// Alias de compatibilidad con el frontend anterior.
router.post('/registrar-cliente', requireDB, (req, res) =>
    registrarUsuario(req, res, ROLES_REGISTRO_PUBLICO)
);

// INICIO BLOQUE: POST /api/auth/register-staff
router.post(
    '/register-staff',
    requireDB,
    authenticate,
    authorize(ROLES.ADMIN),
    (req, res) => registrarUsuario(req, res, ROLES_STAFF)
);

// Alias semántico para crear empleados.
router.post(
    '/register-empleado',
    requireDB,
    authenticate,
    authorize(ROLES.ADMIN),
    (req, res) => registrarUsuario(req, res, ROLES_STAFF)
);

// FIN BLOQUE: Utilidades internas del módulo de autenticación
// INICIO BLOQUE: POST /api/auth/login
router.post('/login', requireDB, async (req, res) => {
    try {
        const correo = normalizarCorreo(req.body.correo);
        const contrasena = req.body.contrasena ?? req.body.contrasena_hash ?? '';

        if (!correo || !contrasena) {
            return res.status(400).json({
                success: false,
                error: 'Correo y contraseña son obligatorios.'
            });
        }

        const [rows] = await getPool().execute(
            `${SELECT_USUARIO} WHERE u.correo = ? LIMIT 1`,
            [correo]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                error: 'Correo o contraseña incorrectos.'
            });
        }

        const fila = rows[0];

        if (String(fila.estado).toLowerCase() !== 'activo') {
            return res.status(403).json({
                success: false,
                error: 'Tu cuenta está inactiva. Contacta al administrador.'
            });
        }

        const { valida, rehash } = await verifyPassword(contrasena, fila.contrasena_hash);
        if (!valida) {
            return res.status(401).json({
                success: false,
                error: 'Correo o contraseña incorrectos.'
            });
        }

        // Migración transparente: si la contraseña estaba en texto plano,
        // se reemplaza por un hash bcrypt en el primer inicio de sesión.
        if (rehash) {
            try {
                const nuevoHash = await hashPassword(contrasena);
                await getPool().execute(
                    'UPDATE usuario SET contrasena_hash = ? WHERE id_usuario = ?',
                    [nuevoHash, fila.id_usuario]
                );
            } catch (error) {
                console.warn('⚠️ No se pudo migrar la contraseña a bcrypt:', error.message);
            }
        }

        await getPool().execute(
            'UPDATE usuario SET ultimo_acceso = NOW() WHERE id_usuario = ?',
            [fila.id_usuario]
        );

        const usuario = serializarUsuario(fila);
        const token = firmarToken(usuario);

        return res.json({
            success: true,
            mensaje: `Bienvenido ${usuario.nombre_completo}.`,
            token,
            usuario
        });
    } catch (error) {
        console.error('Error en login:', error);
        return res.status(500).json({
            success: false,
            error: 'Error interno al iniciar sesión.'
        });
    }
});
// FIN RUTA: POST /register

// INICIO BLOQUE: GET /api/auth/me
// INICIO RUTA: GET /me
router.get('/me', authenticate, async (req, res) => {
    try {
        // Se lee de la BD para incluir foto_perfil y datos siempre actualizados.
        const usuario = await obtenerUsuarioPorId(req.user.id_usuario);
        if (!usuario) {
            return res.status(404).json({
                success: false,
                error: 'Usuario no encontrado.'
            });
        }
        res.json({ success: true, usuario });
    } catch (error) {
        console.error('Error al obtener el perfil:', error);
        res.status(500).json({
            success: false,
            error: 'No se pudo obtener el perfil.'
        });
    }
});
// FIN RUTA: GET /me

// INICIO BLOQUE: POST /api/auth/cambiar-contrasena
// INICIO RUTA: POST /cambiar-contrasena
router.post('/cambiar-contrasena', authenticate, requireDB, async (req, res) => {
    try {
        const contrasenaActual = String(req.body.contrasena_actual ?? req.body.contrasena ?? '');
        const nuevaContrasena = String(req.body.nueva_contrasena ?? req.body.password ?? '');

        if (!contrasenaActual || !nuevaContrasena) {
            return res.status(400).json({
                success: false,
                error: 'Contraseña actual y nueva contraseña son obligatorias.'
            });
        }

        const errorContrasena = validarContrasena(nuevaContrasena);
        if (errorContrasena) {
            return res.status(400).json({ success: false, error: errorContrasena });
        }

        const [rows] = await getPool().execute(
            `${SELECT_USUARIO} WHERE u.id_usuario = ? LIMIT 1`,
            [req.user.id_usuario]
        );
        if (rows.length === 0) {
            return res.status(404).json({ success: false, error: 'Usuario no encontrado.' });
        }

        const { valida } = await verifyPassword(contrasenaActual, rows[0].contrasena_hash);
        if (!valida) {
            return res.status(401).json({
                success: false,
                error: 'La contraseña actual no es correcta.'
            });
        }

        // Primer cambio de una cuenta creada por el admin: exigir el código
        // enviado al correo registrado. El código se consume solo si es válido.
        if (rows[0].debe_cambiar_contrasena) {
            const verificacion = await validarCodigoInicial({
                idUsuario: req.user.id_usuario,
                correo: rows[0].correo,
                codigo: req.body.codigo ?? req.body.codigo_verificacion
            });
            if (!verificacion.valido) {
                return res.status(400).json({ success: false, error: verificacion.error });
            }
        }

        const hashContrasena = await hashPassword(nuevaContrasena);
        await getPool().execute(
            `UPDATE usuario
             SET contrasena_hash = ?, debe_cambiar_contrasena = 0
             WHERE id_usuario = ?`,
            [hashContrasena, req.user.id_usuario]
        );

        // Una vez cambiada, se invalidan los códigos de recuperación pendientes.
        await asegurarTablaRecuperacion();
        await getPool().execute(
            'UPDATE token_recuperacion SET usado = 1, usado_en = NOW() WHERE usuario_id = ? AND usado = 0',
            [req.user.id_usuario]
        );

        const [actualizado] = await getPool().execute(
            `${SELECT_USUARIO} WHERE u.id_usuario = ? LIMIT 1`,
            [req.user.id_usuario]
        );

        return res.json({
            success: true,
            mensaje: 'Contraseña actualizada correctamente.',
            usuario: serializarUsuario(actualizado[0])
        });
    } catch (error) {
        console.error('❌ Error en cambiar-contrasena:', error);
        return res.status(500).json({
            success: false,
            error: 'No se pudo actualizar la contraseña. Intenta nuevamente.'
        });
    }
});
// FIN RUTA: POST /cambiar-contrasena

// INICIO BLOQUE: POST /api/auth/reenviar-codigo-inicial
// INICIO RUTA: POST /reenviar-codigo-inicial
router.post('/reenviar-codigo-inicial', requireDB, async (req, res) => {
    try {
        const correo = normalizarCorreo(req.body.correo);
        if (!correo) {
            return res.status(400).json({
                success: false,
                error: 'Correo electrónico es requerido.'
            });
        }

        const [rows] = await getPool().execute(
            `SELECT id_usuario, nombre_completo, correo, estado, debe_cambiar_contrasena
             FROM usuario WHERE correo = ? LIMIT 1`,
            [correo]
        );

        const usuario = rows[0];
        if (!usuario || String(usuario.estado).toLowerCase() !== 'activo' || !usuario.debe_cambiar_contrasena) {
            return res.json({
                success: true,
                mensaje: 'Si la cuenta tiene un cambio de contraseña pendiente, recibirás un código nuevo.'
            });
        }

        if (!correoConfigurado()) {
            return res.status(503).json({
                success: false,
                error: 'El envío de correos no está configurado. Contacta al administrador.'
            });
        }

        await emitirCodigoInicial({
            idUsuario: usuario.id_usuario,
            correo: usuario.correo,
            nombre: usuario.nombre_completo
        });

        return res.json({
            success: true,
            mensaje: `Enviamos un código nuevo a ${usuario.correo}.`,
            correo: usuario.correo
        });
    } catch (error) {
        console.error('❌ Error al reenviar código inicial:', error);
        return res.status(500).json({
            success: false,
            error: 'No se pudo reenviar el código. Intenta nuevamente.'
        });
    }
});
// FIN RUTA: POST /reenviar-codigo-inicial

// INICIO BLOQUE: POST /api/auth/logout
// INICIO RUTA: POST /logout
router.post('/logout', authenticate, (req, res) => {
    res.json({ success: true, mensaje: 'Sesión cerrada correctamente.' });
});
// FIN RUTA: POST /logout

// FIN BLOQUE: POST /api/auth/login
// INICIO BLOQUE: Recuperación de contraseña con código de 6 dígitos enviado por correo
// 1) POST /forgot-password genera el código, lo guarda hasheado y lo envía.
// 2) POST /verificar-codigo valida correo + código y entrega un token de un
//    solo uso para cambiar la contraseña.
// 3) POST /reset-password usa ese token para guardar la contraseña nueva.
// La tabla se crea/adapta en ejecución para no depender de una migración manual.
// ============================================================================
let tablaRecuperacionLista = false;
const MAX_INTENTOS_CODIGO = 5;
const MINUTOS_CODIGO = 10;
const MINUTOS_TOKEN = 15;

// INICIO FN: asegurarColumna
async function asegurarColumna(nombre, definicion) {
    const [columnas] = await getPool().execute(
        `SELECT COUNT(*) AS existe
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'token_recuperacion'
           AND COLUMN_NAME = ?`,
        [nombre]
    );
    if (Number(columnas[0]?.existe || 0) === 0) {
        await getPool().execute(`ALTER TABLE token_recuperacion ADD COLUMN ${nombre} ${definicion}`);
    }
}
// FIN FN: asegurarColumna

// INICIO FN: asegurarColumnaNullable
async function asegurarColumnaNullable(nombre, definicion) {
    const [columnas] = await getPool().execute(
        `SELECT IS_NULLABLE
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'token_recuperacion'
           AND COLUMN_NAME = ?`,
        [nombre]
    );
    if (columnas[0] && columnas[0].IS_NULLABLE === 'NO') {
        await getPool().execute(`ALTER TABLE token_recuperacion MODIFY COLUMN ${nombre} ${definicion}`);
    }
}
// FIN FN: asegurarColumnaNullable

// INICIO FN: asegurarTablaRecuperacion
async function asegurarTablaRecuperacion() {
    if (tablaRecuperacionLista) return;

    await getPool().execute(`
        CREATE TABLE IF NOT EXISTS token_recuperacion (
            id INT AUTO_INCREMENT PRIMARY KEY,
            usuario_id INT NOT NULL,
            codigo_hash VARCHAR(64) NULL,
            token_hash VARCHAR(64) NULL,
            creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            expira_en DATETIME NOT NULL,
            usado TINYINT(1) NOT NULL DEFAULT 0,
            usado_en DATETIME NULL,
            intentos INT NOT NULL DEFAULT 0,
            INDEX idx_recuperacion_codigo (codigo_hash),
            INDEX idx_recuperacion_token (token_hash),
            INDEX idx_recuperacion_usuario (usuario_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Compatibilidad con la tabla creada por la versión anterior (solo token_hash).
    await asegurarColumna('codigo_hash', 'VARCHAR(64) NULL AFTER usuario_id');
    await asegurarColumna('token_hash', 'VARCHAR(64) NULL AFTER codigo_hash');
    await asegurarColumnaNullable('token_hash', 'VARCHAR(64) NULL');
    await asegurarColumna('intentos', 'INT NOT NULL DEFAULT 0 AFTER usado_en');

    tablaRecuperacionLista = true;
}
// FIN FN: asegurarTablaRecuperacion

// INICIO FN: hashTokenRecuperacion
function hashTokenRecuperacion(valor) {
    return crypto.createHash('sha256').update(String(valor)).digest('hex');
}
// FIN FN: hashTokenRecuperacion

// INICIO FN: hashCodigoRecuperacion
function hashCodigoRecuperacion(correo, codigo) {
    return hashTokenRecuperacion(`${correo}:${String(codigo)}`);
}
// FIN FN: hashCodigoRecuperacion

// INICIO FN: generarCodigoRecuperacion
function generarCodigoRecuperacion() {
    return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}
// FIN FN: generarCodigoRecuperacion

// INICIO FN: urlFrontend
function urlFrontend() {
    return String(process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '');
}
// FIN FN: urlFrontend

// INICIO FN: mensajeCorreoEnviado
function mensajeCorreoEnviado(correo) {
    return `Enviamos un código de 6 dígitos a ${correo}. Revisa tu bandeja de entrada y tu carpeta de spam.`;
}
// FIN FN: mensajeCorreoEnviado

// POST /api/auth/forgot-password
// INICIO RUTA: POST /forgot-password
router.post('/forgot-password', requireDB, async (req, res) => {
    try {
        const correo = normalizarCorreo(req.body.correo);

        if (!correo) {
            return res.status(400).json({
                success: false,
                error: 'Correo electrónico es requerido.'
            });
        }

        await asegurarTablaRecuperacion();

        const [rows] = await getPool().execute(
            `SELECT id_usuario, nombre_completo, correo, estado
             FROM usuario WHERE correo = ? LIMIT 1`,
            [correo]
        );

        // Misma respuesta para correos inexistentes o inactivos: no revelar cuentas.
        if (rows.length === 0 || String(rows[0].estado).toLowerCase() !== 'activo') {
            return res.json({
                success: true,
                mensaje: 'Si el correo está registrado, recibirás un código de 6 dígitos.'
            });
        }

        if (!correoConfigurado()) {
            return res.status(503).json({
                success: false,
                error: 'El envío de correos no está configurado. Contacta al administrador.'
            });
        }

        const usuario = rows[0];
        const codigo = generarCodigoRecuperacion();

        // Invalida códigos/tokens anteriores del mismo usuario.
        await getPool().execute(
            `UPDATE token_recuperacion
             SET usado = 1, usado_en = NOW(), codigo_hash = NULL, token_hash = NULL
             WHERE usuario_id = ? AND usado = 0`,
            [usuario.id_usuario]
        );

        const [resultado] = await getPool().execute(
            `INSERT INTO token_recuperacion (usuario_id, codigo_hash, creado_en, expira_en)
             VALUES (?, ?, NOW(), DATE_ADD(NOW(), INTERVAL ${MINUTOS_CODIGO} MINUTE))`,
            [usuario.id_usuario, hashCodigoRecuperacion(correo, codigo)]
        );

        try {
            await enviarCodigoRecuperacion({ correo, nombre: usuario.nombre_completo, codigo });
        } catch (error) {
            await getPool().execute(
                'UPDATE token_recuperacion SET usado = 1, usado_en = NOW() WHERE id = ?',
                [resultado.insertId]
            );
            throw error;
        }

        return res.json({
            success: true,
            mensaje: mensajeCorreoEnviado(correo),
            correo,
            expiraMinutos: MINUTOS_CODIGO
        });
    } catch (error) {
        if (error.code === 'SMTP_NO_CONFIGURADO') {
            return res.status(503).json({
                success: false,
                error: 'El envío de correos no está configurado. Contacta al administrador.'
            });
        }
        console.error('❌ Error en forgot-password:', error);
        return res.status(500).json({
            success: false,
            error: 'No se pudo iniciar la recuperación. Intenta nuevamente.'
        });
    }
});
// FIN RUTA: POST /forgot-password

// POST /api/auth/verificar-codigo
// Body: { correo, codigo } -> devuelve un token de un solo uso.
// INICIO RUTA: POST /verificar-codigo
router.post('/verificar-codigo', requireDB, async (req, res) => {
    try {
        const correo = normalizarCorreo(req.body.correo);
        const codigo = String(req.body.codigo || '').replace(/\s/g, '');

        if (!correo || !/^\d{6}$/.test(codigo)) {
            return res.status(400).json({
                success: false,
                error: 'Ingresa tu correo y el código de 6 dígitos.'
            });
        }

        await asegurarTablaRecuperacion();

        const [codigos] = await getPool().execute(
            `SELECT id, intentos FROM token_recuperacion
             WHERE codigo_hash = ? AND expira_en > NOW() AND usado = 0 LIMIT 1`,
            [hashCodigoRecuperacion(correo, codigo)]
        );

        if (codigos.length === 0) {
            // Contabiliza intentos solo sobre el código vigente de ese correo.
            const [usuarios] = await getPool().execute(
                'SELECT id_usuario FROM usuario WHERE correo = ? LIMIT 1',
                [correo]
            );
            if (usuarios.length > 0) {
                const [vigentes] = await getPool().execute(
                    `SELECT id, intentos FROM token_recuperacion
                     WHERE usuario_id = ? AND usado = 0 AND expira_en > NOW()
                       AND codigo_hash IS NOT NULL
                     ORDER BY id DESC LIMIT 1`,
                    [usuarios[0].id_usuario]
                );
                if (vigentes.length > 0) {
                    const intentos = Number(vigentes[0].intentos || 0) + 1;
                    if (intentos >= MAX_INTENTOS_CODIGO) {
                        await getPool().execute(
                            `UPDATE token_recuperacion
                             SET intentos = ?, codigo_hash = NULL, expira_en = NOW()
                             WHERE id = ?`,
                            [intentos, vigentes[0].id]
                        );
                    } else {
                        await getPool().execute(
                            'UPDATE token_recuperacion SET intentos = ? WHERE id = ?',
                            [intentos, vigentes[0].id]
                        );
                    }
                }
            }
            return res.status(400).json({
                success: false,
                error: 'El código es incorrecto, expiró o ya fue usado. Solicita uno nuevo.'
            });
        }

        const fila = codigos[0];
        if (Number(fila.intentos || 0) >= MAX_INTENTOS_CODIGO) {
            await getPool().execute(
                'UPDATE token_recuperacion SET codigo_hash = NULL, expira_en = NOW() WHERE id = ?',
                [fila.id]
            );
            return res.status(400).json({
                success: false,
                error: 'Demasiados intentos. Solicita un código nuevo.'
            });
        }

        const token = crypto.randomBytes(32).toString('hex');
        await getPool().execute(
            `UPDATE token_recuperacion
             SET token_hash = ?, codigo_hash = NULL, intentos = 0,
                 expira_en = DATE_ADD(NOW(), INTERVAL ${MINUTOS_TOKEN} MINUTE)
             WHERE id = ?`,
            [hashTokenRecuperacion(token), fila.id]
        );

        return res.json({
            success: true,
            token,
            mensaje: 'Código verificado. Ahora puedes crear tu nueva contraseña.'
        });
    } catch (error) {
        console.error('❌ Error en verificar-codigo:', error);
        return res.status(500).json({ success: false, error: 'No se pudo verificar el código.' });
    }
});
// FIN RUTA: POST /verificar-codigo

// GET /api/auth/verificar-token?token=... (compatibilidad con enlaces anteriores)
// INICIO RUTA: GET /verificar-token
router.get('/verificar-token', requireDB, async (req, res) => {
    try {
        const token = String(req.query.token || '');
        if (!token) {
            return res.json({ success: true, valido: false });
        }
        await asegurarTablaRecuperacion();
        const [rows] = await getPool().execute(
            `SELECT id FROM token_recuperacion
             WHERE token_hash = ? AND expira_en > NOW() AND usado = 0 LIMIT 1`,
            [hashTokenRecuperacion(token)]
        );
        return res.json({ success: true, valido: rows.length > 0 });
    } catch (error) {
        console.error('❌ Error en verificar-token:', error);
        return res.status(500).json({ success: false, error: 'No se pudo verificar el token.' });
    }
});
// FIN RUTA: GET /verificar-token

// POST /api/auth/reset-password
// Body: { token, nueva_contrasena } (también acepta `password` y `contrasena`).
// INICIO RUTA: POST /reset-password
router.post('/reset-password', requireDB, async (req, res) => {
    try {
        const token = String(req.body.token || '');
        const nuevaContrasena = req.body.nueva_contrasena ?? req.body.password ?? req.body.contrasena ?? '';

        if (!token || !nuevaContrasena) {
            return res.status(400).json({
                success: false,
                error: 'Token y nueva contraseña son obligatorios.'
            });
        }

        const errorContrasena = validarContrasena(nuevaContrasena);
        if (errorContrasena) {
            return res.status(400).json({ success: false, error: errorContrasena });
        }

        await asegurarTablaRecuperacion();
        const tokenHash = hashTokenRecuperacion(token);

        const [tokenRows] = await getPool().execute(
            `SELECT id, usuario_id FROM token_recuperacion
             WHERE token_hash = ? AND expira_en > NOW() AND usado = 0 LIMIT 1`,
            [tokenHash]
        );

        if (tokenRows.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'El código de recuperación es inválido o ya expiró. Solicita uno nuevo.'
            });
        }

        const idUsuario = tokenRows[0].usuario_id;
        const [userRows] = await getPool().execute(
            'SELECT id_usuario FROM usuario WHERE id_usuario = ? LIMIT 1',
            [idUsuario]
        );

        if (userRows.length === 0) {
            return res.status(400).json({ success: false, error: 'Usuario no encontrado.' });
        }

        const hashContrasena = await hashPassword(String(nuevaContrasena));
        await getPool().execute(
            'UPDATE usuario SET contrasena_hash = ?, debe_cambiar_contrasena = 0 WHERE id_usuario = ?',
            [hashContrasena, idUsuario]
        );
        await getPool().execute(
            'UPDATE token_recuperacion SET usado = 1, usado_en = NOW() WHERE usuario_id = ? AND usado = 0',
            [idUsuario]
        );

        return res.json({
            success: true,
            mensaje: 'Contraseña restablecida correctamente. Ya puedes iniciar sesión.'
        });
    } catch (error) {
        console.error('❌ Error en reset-password:', error);
        return res.status(500).json({
            success: false,
            error: 'No se pudo restablecer la contraseña. Intenta nuevamente.'
        });
    }
});
// FIN RUTA: POST /reset-password

// FIN BLOQUE: Recuperación de contraseña con código de 6 dígitos enviado por correo
// INICIO BLOQUE: Google OAuth 2.0 (sin dependencias adicionales)
// Si no hay credenciales configuradas, /estado devuelve disponible:false y el
// frontend oculta/desactiva el botón en lugar de romper el flujo normal.
// ============================================================================
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_CALLBACK_URL = process.env.GOOGLE_CALLBACK_URL ||
    `${process.env.API_URL || 'http://localhost:3000'}/api/auth/google/callback`;

// INICIO FN: googleDisponible
function googleDisponible() {
    return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
}
// FIN FN: googleDisponible

// INICIO FN: leerCookie
function leerCookie(req, nombre) {
    const match = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${nombre}=([^;]+)`));
    return match ? decodeURIComponent(match[1]) : null;
}
// FIN FN: leerCookie

// INICIO FN: redirigirErrorGoogle
function redirigirErrorGoogle(res, mensaje) {
    return res.redirect(`${urlFrontend()}/?google_error=${encodeURIComponent(mensaje)}`);
}
// FIN FN: redirigirErrorGoogle

// GET /api/auth/google/estado
// INICIO RUTA: GET /google/estado
router.get('/google/estado', (req, res) => {
    res.json({ success: true, disponible: googleDisponible() });
});
// FIN RUTA: GET /google/estado

// GET /api/auth/google -> redirige al consentimiento de Google
// INICIO RUTA: GET /google
router.get('/google', (req, res) => {
    if (!googleDisponible()) {
        return redirigirErrorGoogle(res, 'El inicio de sesión con Google no está configurado.');
    }

    const state = crypto.randomBytes(16).toString('hex');
    res.cookie('google_oauth_state', state, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 10 * 60 * 1000
    });

    const parametros = new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        redirect_uri: GOOGLE_CALLBACK_URL,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account'
    });

    return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${parametros}`);
});
// FIN RUTA: GET /google

// GET /api/auth/google/callback -> crea/vincula usuario y devuelve el JWT
// INICIO RUTA: GET /google/callback
router.get('/google/callback', requireDB, async (req, res) => {
    try {
        const { code, state, error } = req.query;

        if (error || !code) {
            return redirigirErrorGoogle(res, 'No se completó la autorización con Google.');
        }
        if (!state || state !== leerCookie(req, 'google_oauth_state')) {
            return redirigirErrorGoogle(res, 'La solicitud de Google no es válida. Intenta de nuevo.');
        }
        res.clearCookie('google_oauth_state');

        const respuestaToken = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code: String(code),
                client_id: GOOGLE_CLIENT_ID,
                client_secret: GOOGLE_CLIENT_SECRET,
                redirect_uri: GOOGLE_CALLBACK_URL,
                grant_type: 'authorization_code'
            })
        });
        const datosToken = await respuestaToken.json();
        if (!datosToken.id_token) {
            throw new Error(datosToken.error_description || 'Google no devolvió un token válido.');
        }

        const respuestaInfo = await fetch(
            `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(datosToken.id_token)}`
        );
        const info = await respuestaInfo.json();

        if (info.aud !== GOOGLE_CLIENT_ID) {
            throw new Error('El token de Google no corresponde a esta aplicación.');
        }
        if (String(info.email_verified) !== 'true') {
            throw new Error('El correo de Google no está verificado.');
        }

        const correo = normalizarCorreo(info.email);
        if (!correo) throw new Error('Google no devolvió un correo válido.');

        const [existentes] = await getPool().execute(
            `${SELECT_USUARIO} WHERE u.correo = ? LIMIT 1`,
            [correo]
        );

        let usuario;
        if (existentes.length > 0) {
            const fila = existentes[0];
            if (String(fila.estado).toLowerCase() !== 'activo') {
                return redirigirErrorGoogle(res, 'Tu cuenta está inactiva. Contacta al administrador.');
            }
            usuario = serializarUsuario(fila);

            // Si el cuenta ya existía pero aún no tiene imagen, tomamos la de Google.
            const fotoGoogle = typeof info.picture === 'string' ? info.picture.slice(0, 500) : '';
            if (!usuario.foto_perfil && fotoGoogle) {
                await getPool().execute(
                    'UPDATE usuario SET foto_perfil = ? WHERE id_usuario = ?',
                    [fotoGoogle, usuario.id_usuario]
                );
                usuario.foto_perfil = fotoGoogle;
            }
        } else {
            const nombre = String(info.name || correo.split('@')[0] || 'Usuario Google').slice(0, 150);
            // La foto del perfil de Google se usa como avatar del correo.
            const fotoGoogle = typeof info.picture === 'string' ? info.picture.slice(0, 500) : null;
            // Contraseña imposible de adivinar: el usuario nunca la necesita.
            const contrasenaHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
            const connection = await getPool().getConnection();
            try {
                await connection.beginTransaction();
                const rolDB = await resolverRolDB(connection, ROLES.CLIENTE);
                const [resultado] = await connection.execute(
                    `INSERT INTO usuario (nombre_completo, correo, contrasena_hash, foto_perfil, rol, estado)
                     VALUES (?, ?, ?, ?, ?, 'activo')`,
                    [nombre, correo, contrasenaHash, fotoGoogle, rolDB]
                );
                await crearPerfil(connection, ROLES.CLIENTE, resultado.insertId, { estricto: true });
                await connection.commit();
                usuario = await obtenerUsuarioPorId(resultado.insertId);
            } catch (error) {
                await connection.rollback();
                throw error;
            } finally {
                connection.release();
            }
        }

        await getPool().execute(
            'UPDATE usuario SET ultimo_acceso = NOW() WHERE id_usuario = ?',
            [usuario.id_usuario]
        );

        const token = firmarToken(usuario);
        const parametros = new URLSearchParams({ token, usuario: JSON.stringify(usuario) });
        return res.redirect(`${urlFrontend()}/auth/google/retorno?${parametros}`);
    } catch (error) {
        console.error('❌ Error en Google OAuth:', error);
        return redirigirErrorGoogle(res, 'No se pudo iniciar sesión con Google. Intenta de nuevo.');
    }
});
// FIN RUTA: GET /google/callback

// INICIO BLOQUE: PUT /api/auth/perfil
const PERFILES_DIR = path.join(__dirname, '..', '..', 'uploads', 'perfiles');
fs.mkdirSync(PERFILES_DIR, { recursive: true });

const storagePerfiles = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, PERFILES_DIR),
    filename: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();
        cb(null, `user-${req.user.id_usuario}-${Date.now()}${extension}`);
    }
});

const uploadFoto = multer({
    storage: storagePerfiles,
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const permitidos = ['image/jpeg', 'image/png', 'image/webp'];
        if (!permitidos.includes(file.mimetype)) {
            return cb(new Error('Formato no permitido. Usa JPG, PNG o WEBP.'));
        }
        cb(null, true);
    }
});

// Convierte los errores de Multer en respuestas 400 legibles.
// INICIO FN: subirFotoPerfil
function subirFotoPerfil(req, res, next) {
    uploadFoto.single('foto')(req, res, (error) => {
        if (!error) return next();

        const mensaje = error.code === 'LIMIT_FILE_SIZE'
            ? 'La imagen supera el límite de 2 MB.'
            : error.message || 'No se pudo subir la imagen.';

        return res.status(400).json({ success: false, error: mensaje });
    });
}
// FIN FN: subirFotoPerfil

// Normaliza fechas del input HTML (YYYY-MM-DD) o ISO completo.
// INICIO FN: normalizarFechaNacimiento
function normalizarFechaNacimiento(valor) {
    if (!valor) return { ok: true, valor: null };

    const texto = String(valor).trim();
    if (!texto) return { ok: true, valor: null };

    const coincidencia = texto.match(/^\d{4}-\d{2}-\d{2}/);
    if (!coincidencia) return { ok: false, valor: null };

    return { ok: true, valor: coincidencia[0] };
}
// FIN FN: normalizarFechaNacimiento

// INICIO RUTA: PUT /perfil
router.put('/perfil', authenticate, subirFotoPerfil, async (req, res) => {
    try {
        const idUsuario = req.user.id_usuario;
        const { nombre_completo, correo, telefono, doc_identidad, fecha_nacimiento } = req.body;

        if (!nombre_completo || !String(nombre_completo).trim()) {
            return res.status(400).json({
                success: false,
                error: 'El nombre completo es obligatorio.'
            });
        }

        const correoNormalizado = normalizarCorreo(correo);
        if (!validarCorreo(correoNormalizado) || correoNormalizado.length > 190) {
            return res.status(400).json({
                success: false,
                error: 'Escribe un correo electrónico válido.'
            });
        }

        const [duplicados] = await getPool().execute(
            'SELECT id_usuario FROM usuario WHERE correo = ? AND id_usuario <> ? LIMIT 1',
            [correoNormalizado, idUsuario]
        );
        if (duplicados.length) {
            return res.status(409).json({
                success: false,
                error: 'Ese correo ya está registrado por otro usuario.'
            });
        }

        const fecha = normalizarFechaNacimiento(fecha_nacimiento);
        if (!fecha.ok) {
            return res.status(400).json({
                success: false,
                error: 'La fecha de nacimiento no es válida.'
            });
        }

        const errorFecha = validarFechaNacimiento(fecha.valor);
        if (errorFecha) {
            return res.status(400).json({ success: false, error: errorFecha });
        }

        const campos = [
            'nombre_completo = ?',
            'correo = ?',
            'telefono = ?',
            'doc_identidad = ?',
            'fecha_nacimiento = ?'
        ];
        const valores = [
            String(nombre_completo).trim(),
            correoNormalizado,
            telefono || null,
            doc_identidad || null,
            fecha.valor
        ];

        if (req.file) {
            campos.push('foto_perfil = ?');
            valores.push(`/uploads/perfiles/${req.file.filename}`);
        }

        valores.push(idUsuario);

        await getPool().execute(
            `UPDATE usuario SET ${campos.join(', ')} WHERE id_usuario = ?`,
            valores
        );

        // Elimina la foto anterior si se reemplazó (sin bloquear la respuesta).
        const fotoAnterior = req.user.foto_perfil;
        if (req.file && fotoAnterior && fotoAnterior.startsWith('/uploads/perfiles/')) {
            fs.unlink(path.join(PERFILES_DIR, path.basename(fotoAnterior)), () => {});
        }

        const usuario = await obtenerUsuarioPorId(idUsuario);

        return res.json({
            success: true,
            mensaje: 'Perfil actualizado correctamente.',
            usuario,
            // El correo viaja dentro del JWT: lo renovamos para que no quede viejo.
            token: firmarToken(usuario)
        });
    } catch (error) {
        // Si Multer ya guardó el archivo y la BD falló, no dejamos huérfanos.
        if (req.file) fs.unlink(req.file.path, () => {});

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                error: String(error.sqlMessage || '').toLowerCase().includes('correo')
                    ? 'Ese correo ya está registrado por otro usuario.'
                    : 'El documento de identidad ya está registrado.'
            });
        }

        console.error('Error al actualizar el perfil:', error);
        return res.status(500).json({
            success: false,
            error: 'No se pudo actualizar el perfil.'
        });
    }
});
// FIN RUTA: PUT /perfil

module.exports = router;

// FIN BLOQUE: Google OAuth 2.0 (sin dependencias adicionales)
// FIN BLOQUE: POST /api/auth/register
// FIN BLOQUE: POST /api/auth/register-staff
// FIN BLOQUE: GET /api/auth/me
// FIN BLOQUE: POST /api/auth/cambiar-contrasena
// FIN BLOQUE: POST /api/auth/reenviar-codigo-inicial
// FIN BLOQUE: POST /api/auth/logout
// FIN BLOQUE: PUT /api/auth/perfil