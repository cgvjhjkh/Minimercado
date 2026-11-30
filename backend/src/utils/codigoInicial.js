const crypto = require('crypto');
const { getPool } = require('../config/db');
const { correoConfigurado, enviarCodigoVerificacionInicial } = require('../services/correo');

// INICIO BLOQUE: Código de verificación para el PRIMER cambio de contraseña.
// Usa la misma tabla token_recuperacion, pero con un prefijo propio en el hash
// para que un código de recuperación normal no pueda usarse aquí (y viceversa).
// ============================================================================
const MINUTOS_CODIGO = 10;
const MAX_INTENTOS = 5;
let tablaLista = false;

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

// INICIO FN: asegurarTabla
async function asegurarTabla() {
    if (tablaLista) return;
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
    await asegurarColumna('codigo_hash', 'VARCHAR(64) NULL AFTER usuario_id');
    await asegurarColumna('token_hash', 'VARCHAR(64) NULL AFTER codigo_hash');
    await asegurarColumnaNullable('token_hash', 'VARCHAR(64) NULL');
    await asegurarColumna('intentos', 'INT NOT NULL DEFAULT 0 AFTER usado_en');
    tablaLista = true;
}
// FIN FN: asegurarTabla

// INICIO FN: hashCodigo
function hashCodigo(correo, codigo) {
    return crypto.createHash('sha256')
        .update(`inicial:${String(correo).trim().toLowerCase()}:${String(codigo)}`)
        .digest('hex');
}
// FIN FN: hashCodigo

// INICIO FN: generarCodigo
function generarCodigo() {
    return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}
// FIN FN: generarCodigo

// INICIO FN: invalidarCodigos
async function invalidarCodigos(idUsuario) {
    await getPool().execute(
        `UPDATE token_recuperacion
         SET usado = 1, usado_en = NOW(), codigo_hash = NULL
         WHERE usuario_id = ? AND usado = 0 AND codigo_hash IS NOT NULL`,
        [idUsuario]
    );
}
// FIN FN: invalidarCodigos

/**
 * Genera el código, lo guarda hasheado y lo envía al correo registrado.
 * Lanza SMTP_NO_CONFIGURADO si el servidor de correo no está configurado.
 */
// INICIO FN: emitirCodigoInicial
async function emitirCodigoInicial({ idUsuario, correo, nombre, contrasenaTemporal }) {
    await asegurarTabla();

    if (!correoConfigurado()) {
        const error = new Error('El envío de correos no está configurado en el servidor.');
        error.code = 'SMTP_NO_CONFIGURADO';
        throw error;
    }

    await invalidarCodigos(idUsuario);

    const codigo = generarCodigo();
    const [resultado] = await getPool().execute(
        `INSERT INTO token_recuperacion (usuario_id, codigo_hash, creado_en, expira_en)
         VALUES (?, ?, NOW(), DATE_ADD(NOW(), INTERVAL ${MINUTOS_CODIGO} MINUTE))`,
        [idUsuario, hashCodigo(correo, codigo)]
    );

    try {
        await enviarCodigoVerificacionInicial({
            correo,
            nombre,
            codigo,
            contrasenaTemporal
        });
    } catch (error) {
        await getPool().execute(
            'UPDATE token_recuperacion SET usado = 1, usado_en = NOW() WHERE id = ?',
            [resultado.insertId]
        );
        throw error;
    }

    return { expiraMinutos: MINUTOS_CODIGO };
}
// FIN FN: emitirCodigoInicial

/**
 * Valida el código del primer cambio. En caso de acierto lo consume (un solo uso).
 * @returns {{ valido: boolean, error?: string }}
 */
// INICIO FN: validarCodigoInicial
async function validarCodigoInicial({ idUsuario, correo, codigo }) {
    const codigoTexto = String(codigo ?? '').replace(/\s/g, '');

    if (!/^\d{6}$/.test(codigoTexto)) {
        return { valido: false, error: 'Ingresa el código de 6 dígitos enviado a tu correo.' };
    }

    await asegurarTabla();

    const [codigos] = await getPool().execute(
        `SELECT id, intentos FROM token_recuperacion
         WHERE usuario_id = ? AND codigo_hash = ? AND expira_en > NOW() AND usado = 0
         LIMIT 1`,
        [idUsuario, hashCodigo(correo, codigoTexto)]
    );

    if (codigos.length === 0) {
        const [vigentes] = await getPool().execute(
            `SELECT id, intentos FROM token_recuperacion
             WHERE usuario_id = ? AND usado = 0 AND expira_en > NOW()
               AND codigo_hash IS NOT NULL
             ORDER BY id DESC LIMIT 1`,
            [idUsuario]
        );
        if (vigentes.length) {
            const intentos = Number(vigentes[0].intentos || 0) + 1;
            if (intentos >= MAX_INTENTOS) {
                await getPool().execute(
                    'UPDATE token_recuperacion SET intentos = ?, codigo_hash = NULL, expira_en = NOW() WHERE id = ?',
                    [intentos, vigentes[0].id]
                );
            } else {
                await getPool().execute(
                    'UPDATE token_recuperacion SET intentos = ? WHERE id = ?',
                    [intentos, vigentes[0].id]
                );
            }
        }
        return {
            valido: false,
            error: 'El código es incorrecto, expiró o ya fue usado. Solicita uno nuevo.'
        };
    }

    const fila = codigos[0];
    if (Number(fila.intentos || 0) >= MAX_INTENTOS) {
        await getPool().execute(
            'UPDATE token_recuperacion SET codigo_hash = NULL, expira_en = NOW() WHERE id = ?',
            [fila.id]
        );
        return { valido: false, error: 'Demasiados intentos. Solicita un código nuevo.' };
    }

    await getPool().execute(
        'UPDATE token_recuperacion SET usado = 1, usado_en = NOW(), codigo_hash = NULL WHERE id = ?',
        [fila.id]
    );

    return { valido: true };
}
// FIN FN: validarCodigoInicial

module.exports = {
    MINUTOS_CODIGO,
    emitirCodigoInicial,
    validarCodigoInicial,
    invalidarCodigos
};

// FIN BLOQUE: Código de verificación para el PRIMER cambio de contraseña.