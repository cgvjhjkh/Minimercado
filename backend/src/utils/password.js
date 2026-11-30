const bcrypt = require('bcryptjs');

// INICIO BLOQUE: Hash y verificación de contraseñas
// - Las contraseñas nuevas se guardan con bcrypt.
// - Los usuarios antiguos que aún tengan la contraseña en texto plano pueden
//   iniciar sesión una vez; al hacerlo su hash se actualiza automáticamente.
// ============================================================================
const BCRYPT_ROUNDS = Math.min(
    Math.max(Number(process.env.BCRYPT_ROUNDS) || 10, 8),
    15
);

const HASH_RE = /^\$2[aby]\$\d{2}\$/;

// INICIO FN: esHashBcrypt
function esHashBcrypt(valor) {
    return typeof valor === 'string' && HASH_RE.test(valor);
}
// FIN FN: esHashBcrypt

// INICIO FN: hashPassword
async function hashPassword(contrasena) {
    return bcrypt.hash(String(contrasena), BCRYPT_ROUNDS);
}
// FIN FN: hashPassword

/**
 * Compara una contraseña en texto plano con el valor almacenado.
 * @returns {Promise<{ valida: boolean, rehash: boolean }>}
 *          rehash=true indica que el valor era texto plano y debe migrarse.
 */
// INICIO FN: verifyPassword
async function verifyPassword(contrasena, almacenada) {
    if (!almacenada) return { valida: false, rehash: false };

    if (esHashBcrypt(almacenada)) {
        return { valida: await bcrypt.compare(String(contrasena), almacenada), rehash: false };
    }

    // Compatibilidad con registros antiguos en texto plano.
    const valida = String(contrasena) === String(almacenada);
    return { valida, rehash: valida };
}
// FIN FN: verifyPassword

module.exports = {
    BCRYPT_ROUNDS,
    esHashBcrypt,
    hashPassword,
    verifyPassword
};

// FIN BLOQUE: Hash y verificación de contraseñas