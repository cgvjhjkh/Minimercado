// INICIO BLOQUE: API de conversaciones entre cliente, repartidor, empleado y admin.
const express = require('express');
const { getPool } = require('../config/db');
const { authenticate } = require('../middleware/auth');
const {
    idDe,
    puedeConversar,
    obtenerContactos,
    guardarMensaje
} = require('../utils/chat');

// INICIO FN: crearRouterChat
function crearRouterChat(io) {
    const router = express.Router();

    const checkDB = (req, res, next) => {
        if (!getPool()) {
            return res.status(503).json({
                success: false,
                error: 'Base de datos no disponible. Modo demo activado.'
            });
        }
        next();
    };

    router.use(authenticate);
    router.use(checkDB);

    // Contactos posibles: repartidor asignado, clientes de mis pedidos y soporte.
    router.get('/contactos', async (req, res) => {
        try {
            const contactos = await obtenerContactos(getPool(), req.user);
            res.json({ success: true, contactos });
        } catch (error) {
            console.error('Error listando contactos de chat:', error.message);
            res.status(500).json({ success: false, error: 'No se pudieron cargar los contactos.' });
        }
    });

    router.get('/no-leidos', async (req, res) => {
        try {
            const [filas] = await getPool().execute(
                `SELECT COUNT(*) AS total
                   FROM mensajes_chat
                  WHERE id_receptor = ? AND leido = 0`,
                [req.user.id_usuario]
            );
            res.json({ success: true, total: Number(filas[0]?.total || 0) });
        } catch (error) {
            console.error('Error contando mensajes no leídos:', error.message);
            res.status(500).json({ success: false, error: 'No se pudo obtener el contador.' });
        }
    });

    // Historial con un contacto. Se valida la relación antes de devolverlo.
    router.get('/historial/:idUsuario', async (req, res) => {
        try {
            const idOtro = idDe(req.params.idUsuario);
            const idPedido = idDe(req.query.id_pedido);
            const acceso = await puedeConversar(getPool(), req.user, idOtro, idPedido);
            if (!acceso.autorizado) {
                return res.status(403).json({ success: false, error: acceso.motivo });
            }

            const idActual = Number(req.user.id_usuario);
            const sql = `
                SELECT id_mensaje, id_emisor, id_receptor, id_pedido, contenido, leido, creado_en
                  FROM mensajes_chat
                 WHERE ((id_emisor = ? AND id_receptor = ?)
                     OR (id_emisor = ? AND id_receptor = ?))
                   ${acceso.id_pedido ? 'AND id_pedido = ?' : ''}
                 ORDER BY id_mensaje ASC
                 LIMIT 300`;
            const parametros = [idActual, idOtro, idOtro, idActual];
            if (acceso.id_pedido) parametros.push(acceso.id_pedido);

            const [mensajes] = await getPool().execute(sql, parametros);

            await getPool().execute(
                `UPDATE mensajes_chat
                    SET leido = 1
                  WHERE id_receptor = ? AND id_emisor = ? AND leido = 0`,
                [idActual, idOtro]
            );

            res.json({
                success: true,
                id_pedido: acceso.id_pedido || null,
                mensajes: mensajes.map((mensaje) => ({
                    ...mensaje,
                    leido: Boolean(mensaje.leido),
                    fecha: mensaje.creado_en
                }))
            });
        } catch (error) {
            console.error('Error obteniendo historial de chat:', error.message);
            res.status(500).json({ success: false, error: 'No se pudo cargar la conversación.' });
        }
    });

    router.post('/', async (req, res) => {
        try {
            const resultado = await guardarMensaje(getPool(), io, req.user, req.body);
            if (resultado.error) {
                return res.status(resultado.status || 400).json({
                    success: false,
                    error: resultado.error
                });
            }
            res.status(201).json({ success: true, mensaje: resultado.mensaje });
        } catch (error) {
            console.error('Error guardando mensaje de chat:', error.message);
            res.status(500).json({ success: false, error: 'No se pudo enviar el mensaje.' });
        }
    });

    router.patch('/leer/:idUsuario', async (req, res) => {
        try {
            const idOtro = idDe(req.params.idUsuario);
            if (!idOtro) {
                return res.status(400).json({ success: false, error: 'Contacto inválido.' });
            }
            await getPool().execute(
                `UPDATE mensajes_chat
                    SET leido = 1
                  WHERE id_receptor = ? AND id_emisor = ? AND leido = 0`,
                [req.user.id_usuario, idOtro]
            );
            res.json({ success: true });
        } catch (error) {
            console.error('Error marcando mensajes como leídos:', error.message);
            res.status(500).json({ success: false, error: 'No se pudieron marcar los mensajes.' });
        }
    });

    return router;
}
// FIN FN: crearRouterChat

module.exports = crearRouterChat;

// FIN BLOQUE: API de conversaciones entre cliente, repartidor, empleado y admin.