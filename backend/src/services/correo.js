const nodemailer = require('nodemailer');
require('dotenv').config({ quiet: true });

const SMTP_HOST = String(process.env.SMTP_HOST || '').trim();
const SMTP_PORT = Number(process.env.SMTP_PORT || (String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' ? 465 : 587));
const SMTP_USER = String(process.env.SMTP_USER || '').trim();
const SMTP_PASS = String(process.env.SMTP_PASS || '').trim();
const SMTP_FROM = String(process.env.SMTP_FROM || SMTP_USER || '').trim();
const SMTP_FROM_NAME = String(process.env.SMTP_FROM_NAME || 'Minimercado').trim();
const SMTP_SECURE = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || SMTP_PORT === 465;

let transporter = null;

// INICIO FN: correoConfigurado
function correoConfigurado() {
    return Boolean(SMTP_HOST && SMTP_FROM);
}
// FIN FN: correoConfigurado

// INICIO FN: obtenerTransporter
function obtenerTransporter() {
    if (transporter) return transporter;

    transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: SMTP_SECURE,
        auth: SMTP_USER && SMTP_PASS ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000
    });

    return transporter;
}
// FIN FN: obtenerTransporter

 function escaparHtml(valor) {
    return String(valor ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

/**
 * Envía el código de 6 dígitos para recuperar la contraseña.
 * Lanza un error con code = 'SMTP_NO_CONFIGURADO' cuando no hay credenciales.
 */
// INICIO FN: enviarCodigoRecuperacion
async function enviarCodigoRecuperacion({ correo, nombre, codigo }) {
    if (!correoConfigurado()) {
        const error = new Error('El envío de correos no está configurado en el servidor.');
        error.code = 'SMTP_NO_CONFIGURADO';
        throw error;
    }

    const codigoSeguro = escaparHtml(codigo);
    const nombreSeguro = escaparHtml(nombre || 'cliente');
    const correoSeguro = escaparHtml(correo);

    await obtenerTransporter().sendMail({
        from: `"${SMTP_FROM_NAME}" <${SMTP_FROM}>`,
        to: correo,
        subject: 'Tu código para recuperar la contraseña - Minimercado',
        text:
            `Hola ${nombre || 'cliente'}:\n\n` +
            `Recibimos una solicitud para restablecer la contraseña de ${correo}.\n\n` +
            `Tu código de verificación es: ${codigo}\n\n` +
            `El código vence en 10 minutos y solo puede usarse una vez.\n` +
            `Si no fuiste tú, ignora este correo y tu contraseña permanecerá sin cambios.\n\n` +
            `Minimercado`,
        html: `
            <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#1f2937;">
                <h2 style="color:#2E7D32;">Recuperación de contraseña</h2>
                <p>Hola ${nombreSeguro}:</p>
                <p>Recibimos una solicitud para restablecer la contraseña de <strong>${correoSeguro}</strong>.</p>
                <p>Tu código de verificación es:</p>
                <div style="margin:24px 0;text-align:center;">
                    <span style="display:inline-block;padding:14px 28px;border-radius:10px;background:#FFF3C4;color:#1b5e20;font-size:32px;letter-spacing:10px;font-weight:bold;">${codigoSeguro}</span>
                </div>
                <p>El código vence en <strong>10 minutos</strong> y solo puede usarse una vez.</p>
                <p style="color:#6b7280;font-size:13px;">Si no fuiste tú, ignora este correo y tu contraseña permanecerá sin cambios.</p>
                <p style="margin-top:28px;">Minimercado</p>
            </div>
        `
    });
}
// FIN FN: enviarCodigoRecuperacion

/**
 * Envía la contraseña temporal y el código de 6 dígitos que exige el primer
 * cambio de contraseña de una cuenta creada por el administrador.
 * Lanza un error con code = 'SMTP_NO_CONFIGURADO' cuando no hay credenciales.
 */
// INICIO FN: enviarCodigoVerificacionInicial
async function enviarCodigoVerificacionInicial({ correo, nombre, codigo, contrasenaTemporal }) {
    if (!correoConfigurado()) {
        const error = new Error('El envío de correos no está configurado en el servidor.');
        error.code = 'SMTP_NO_CONFIGURADO';
        throw error;
    }

    const codigoSeguro = escaparHtml(codigo);
    const nombreSeguro = escaparHtml(nombre || 'cliente');
    const correoSeguro = escaparHtml(correo);
    const temporalSeguro = escaparHtml(contrasenaTemporal || 'la que te entregó el administrador');

    await obtenerTransporter().sendMail({
        from: `"${SMTP_FROM_NAME}" <${SMTP_FROM}>`,
        to: correo,
        subject: 'Activa tu cuenta de Minimercado: código de verificación - Minimercado',
        text:
            `Hola ${nombre || 'cliente'}:\n\n` +
            `El administrador creó tu cuenta en Minimercado con el correo ${correo}.\n\n` +
            `Contraseña temporal: ${contrasenaTemporal || 'la que te entregó el administrador'}\n` +
            `Código de verificación: ${codigo}\n\n` +
            `Inicia sesión con esa contraseña y usa el código de 6 dígitos para crear tu contraseña definitiva.\n` +
            `El código vence en 10 minutos y solo puede usarse una vez. Si vence, solicita uno nuevo desde el mismo formulario.\n\n` +
            `Si no esperabas este correo, ignóralo.\n\n` +
            `Minimercado`,
        html: `
            <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#1f2937;">
                <h2 style="color:#2E7D32;">Bienvenido a Minimercado</h2>
                <p>Hola ${nombreSeguro}:</p>
                <p>El administrador creó tu cuenta con el correo <strong>${correoSeguro}</strong>.</p>
                <p><strong>Contraseña temporal:</strong></p>
                <div style="margin:12px 0;padding:12px;border-radius:10px;background:#FFF3C4;color:#1b5e20;font-size:18px;font-weight:bold;">${temporalSeguro}</div>
                <p><strong>Código de verificación (6 dígitos):</strong></p>
                <div style="margin:24px 0;text-align:center;">
                    <span style="display:inline-block;padding:14px 28px;border-radius:10px;background:#2E7D32;color:#ffffff;font-size:32px;letter-spacing:10px;font-weight:bold;">${codigoSeguro}</span>
                </div>
                <p>Inicia sesión con la contraseña temporal y usa el código para crear tu contraseña definitiva.</p>
                <p>El código vence en <strong>10 minutos</strong> y solo puede usarse una vez. Si vence, solicita uno nuevo desde el mismo formulario.</p>
                <p style="color:#6b7280;font-size:13px;">Si no esperabas este correo, ignóralo.</p>
                <p style="margin-top:28px;">Minimercado</p>
            </div>
        `
    });
}
// FIN FN: enviarCodigoVerificacionInicial

/**
 * Reenvía al correo de la tienda un mensaje escrito desde el formulario
 * público de contacto. No lanza si SMTP está caído: el mensaje ya quedó
 * guardado en MySQL y el usuario debe recibir confirmación igualmente.
 */
// INICIO FN: enviarMensajeContacto
async function enviarMensajeContacto({ nombre, correo, telefono, asunto, mensaje }) {
    if (!correoConfigurado()) return false;

    const destinatario = String(process.env.CONTACTO_DESTINATARIO || SMTP_USER || SMTP_FROM).trim();
    if (!destinatario) return false;

    const nombreSeguro = escaparHtml(nombre);
    const correoSeguro = escaparHtml(correo);
    const telefonoSeguro = escaparHtml(telefono || 'No indicado');
    const asuntoSeguro = escaparHtml(asunto || 'Sin asunto');
    const mensajeSeguro = escaparHtml(mensaje).replace(/\n/g, '<br>');

    await obtenerTransporter().sendMail({
        from: `"${SMTP_FROM_NAME}" <${SMTP_FROM}>`,
        to: destinatario,
        replyTo: correo,
        subject: `Nuevo mensaje de contacto: ${asunto || 'Sin asunto'}`,
        text:
            `Nuevo mensaje desde el sitio web de Minimercado.\n\n` +
            `Nombre: ${nombre}\nCorreo: ${correo}\nTeléfono: ${telefono || 'No indicado'}\n` +
            `Asunto: ${asunto || 'Sin asunto'}\n\n${mensaje}\n`,
        html: `
            <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#1f2937;">
                <h2 style="color:#2E7D32;">Nuevo mensaje de contacto</h2>
                <p><strong>Nombre:</strong> ${nombreSeguro}</p>
                <p><strong>Correo:</strong> ${correoSeguro}</p>
                <p><strong>Teléfono:</strong> ${telefonoSeguro}</p>
                <p><strong>Asunto:</strong> ${asuntoSeguro}</p>
                <div style="margin:20px 0;padding:16px;border-radius:10px;background:#FFF3C4;">
                    ${mensajeSeguro}
                </div>
                <p style="color:#6b7280;font-size:13px;">Responde directamente a este correo para contactar al cliente.</p>
            </div>
        `
    });

    return true;
}
// FIN FN: enviarMensajeContacto

module.exports = {
    correoConfigurado,
    enviarCodigoRecuperacion,
    enviarCodigoVerificacionInicial,
    enviarMensajeContacto
};
