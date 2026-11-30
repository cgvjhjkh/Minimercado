const express = require('express');
const { getPool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { normalizarCorreo, validarCorreo } = require('../utils/validation');
const { enviarMensajeContacto } = require('../services/correo');

const router = express.Router();

// INICIO FN: texto
function texto(valor, limite) {
    return String(valor ?? '').trim().slice(0, limite);
}
// FIN FN: texto

// POST /api/contacto -> formulario público: guarda en MySQL y avisa por correo.
// INICIO RUTA: POST /
router.post('/', async (req, res) => {
    try {
        const pool = getPool();
        if (!pool) {
            return res.status(503).json({
                success: false,
                error: 'El formulario no está disponible en este momento. Intenta más tarde.'
            });
        }

        const nombre = texto(req.body.nombre, 150);
        const correo = normalizarCorreo(req.body.correo);
        const telefono = texto(req.body.telefono, 30);
        const asunto = texto(req.body.asunto, 150);
        const mensaje = texto(req.body.mensaje, 2000);

        if (nombre.length < 2) {
            return res.status(400).json({ success: false, error: 'Escribe tu nombre.' });
        }
        if (!validarCorreo(correo) || correo.length > 190) {
            return res.status(400).json({ success: false, error: 'Escribe un correo válido.' });
        }
        if (mensaje.length < 10) {
            return res.status(400).json({
                success: false,
                error: 'Escribe un mensaje de al menos 10 caracteres.'
            });
        }

        const [resultado] = await pool.execute(
            `INSERT INTO contacto (nombre, correo, telefono, asunto, mensaje)
             VALUES (?, ?, ?, ?, ?)`,
            [nombre, correo, telefono || null, asunto || null, mensaje]
        );

        // Si el correo falla, el mensaje no se pierde: ya está en la base de datos.
        let correoEnviado = false;
        try {
            correoEnviado = await enviarMensajeContacto({
                nombre, correo, telefono, asunto, mensaje
            });
        } catch (error) {
            console.error('⚠️ No se pudo enviar el correo de contacto:', error.message);
        }

        return res.status(201).json({
            success: true,
            mensaje: '¡Mensaje enviado! Te responderemos pronto.',
            id_contacto: resultado.insertId,
            correo_enviado: correoEnviado
        });
    } catch (error) {
        console.error('❌ Error al guardar el mensaje de contacto:', error);
        return res.status(500).json({
            success: false,
            error: 'No se pudo enviar el mensaje. Intenta nuevamente.'
        });
    }
});
// FIN RUTA: POST /

// GET /api/contacto -> bandeja de mensajes del panel administrativo.
// INICIO RUTA: GET /
router.get('/', authenticate, authorize(['admin']), async (req, res) => {
    try {
        const pool = getPool();
        if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

        const [filas] = await pool.execute(
            `SELECT id_contacto, nombre, correo, telefono, asunto, mensaje, leido, fecha_envio
             FROM contacto
             ORDER BY fecha_envio DESC, id_contacto DESC
             LIMIT 200`
        );
        const [totales] = await pool.execute(
            'SELECT COUNT(*) AS total, COALESCE(SUM(leido = 0), 0) AS sin_leer FROM contacto'
        );

        return res.json({
            success: true,
            mensajes: filas.map((fila) => ({ ...fila, leido: Boolean(fila.leido) })),
            total: Number(totales[0]?.total || 0),
            sin_leer: Number(totales[0]?.sin_leer || 0)
        });
    } catch (error) {
        console.error('❌ Error al listar mensajes de contacto:', error);
        return res.status(500).json({ success: false, error: 'No se pudieron cargar los mensajes.' });
    }
});
// FIN RUTA: GET /

// PATCH /api/contacto/:id/leido -> marca un mensaje como leído o pendiente.
// INICIO RUTA: PATCH /:id/leido
router.patch('/:id/leido', authenticate, authorize(['admin']), async (req, res) => {
    try {
        const pool = getPool();
        if (!pool) return res.status(503).json({ success: false, error: 'BD no disponible' });

        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, error: 'Mensaje no válido.' });
        }

        const leido = req.body?.leido === undefined ? true : Boolean(req.body.leido);
        const [resultado] = await pool.execute(
            'UPDATE contacto SET leido = ? WHERE id_contacto = ?',
            [leido ? 1 : 0, id]
        );

        if (!resultado.affectedRows) {
            return res.status(404).json({ success: false, error: 'Mensaje no encontrado.' });
        }

        return res.json({ success: true, mensaje: 'Estado del mensaje actualizado.', leido });
    } catch (error) {
        console.error('❌ Error al actualizar el mensaje de contacto:', error);
        return res.status(500).json({ success: false, error: 'No se pudo actualizar el mensaje.' });
    }
});
// FIN RUTA: PATCH /:id/leido

module.exports = router;
