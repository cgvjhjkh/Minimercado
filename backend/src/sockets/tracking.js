const { getPool } = require('../config/db');
const { verificarToken } = require('../utils/jwt');
const { normalizarRol } = require('../config/permissions');
const { contarNoLeidas } = require('../utils/notificaciones');
const { guardarMensaje, perfilDelUsuario } = require('../utils/chat');

// Eventos de Socket.IO para notificaciones y chat en tiempo real.
// INICIO FN: registerSocketEvents
function registerSocketEvents(io) {
    io.use(async (socket, next) => {
        const token = socket.handshake.auth?.token || socket.handshake.query?.token;
        // Se mantiene la conexión anónima por compatibilidad, pero ningún
        // evento de notificación o chat opera sin un usuario autenticado.
        if (!token) return next();

        try {
            const payload = verificarToken(token);
            socket.usuario = {
                id: Number(payload.sub),
                rol: normalizarRol(payload.rol || 'anon')
            };
            next();
        } catch (error) {
            next(new Error('Token inválido o expirado.'));
        }
    });

    io.on('connection', (socket) => {
        const usuario = socket.usuario || { id: null, rol: 'anon' };
        console.log(`📡 WebSocket conectado: ${socket.id} - Rol: ${usuario.rol} - ID: ${usuario.id}`);

        const unirSalas = async (datos = {}) => {
            if (usuario.id) socket.join(`usuario:${usuario.id}`);
            if (usuario.rol) socket.join(`rol:${usuario.rol}`);

            const idRepartidor = Number(
                datos.id_repartidor ||
                (await perfilDelUsuario(getPool(), usuario.id))?.id_repartidor
            );
            if (idRepartidor) socket.join(`repartidor_${idRepartidor}`);
        };

        const emitirContador = async (destino = socket) => {
            if (!usuario.id) return;
            try {
                const total = await contarNoLeidas(usuario.id);
                destino.emit('contador_no_leidos', {
                    count: total,
                    id_usuario: usuario.id,
                    rol: usuario.rol
                });
            } catch (error) {
                console.error('Error enviando contador de notificaciones:', error.message);
            }
        };

        unirSalas().catch(() => {});
        emitirContador().catch(() => {});

        // Compatibilidad con los clientes que piden su sala explícitamente.
        socket.on('join_room', async (datos = {}) => {
            try {
                await unirSalas(datos);
                await emitirContador();
            } catch (error) {
                console.error('Error al unir sala:', error.message);
            }
        });

        socket.on('repartidor_conectado', async (datos = {}) => {
            try {
                const perfil = await perfilDelUsuario(getPool(), usuario.id);
                if (perfil?.id_repartidor) {
                    socket.join(`repartidor_${perfil.id_repartidor}`);
                }
                socket.emit('repartidor_activo', datos);
            } catch (error) {
                console.error('Error registrando repartidor conectado:', error.message);
            }
        });

        socket.on('unirse_repartidor', async (datos = {}) => {
            const idRepartidor = Number(datos.id_repartidor);
            if (idRepartidor) socket.join(`repartidor_${idRepartidor}`);
        });

        socket.on('solicitar_contador', () => {
            emitirContador().catch(() => {});
        });

        socket.on('notificacion_marcar_leido', async (datos = {}) => {
            const idNotificacion = Number(datos.id_notificacion);
            const pool = getPool();
            if (!idNotificacion || !pool || !usuario.id) return;

            try {
                await pool.execute(
                    `UPDATE notificacion
                        SET leida = 1
                      WHERE id_notificacion = ? AND id_usuario = ?`,
                    [idNotificacion, usuario.id]
                );
                await emitirContador();
            } catch (error) {
                console.error('Error marcando notificación como leída:', error.message);
            }
        });

        // Chat validado contra la relación real pedido -> cliente -> repartidor.
        socket.on('mensaje_chat_enviar', async (datos = {}) => {
            const pool = getPool();
            if (!pool || !usuario.id) return;

            try {
                const resultado = await guardarMensaje(
                    pool,
                    io,
                    { id_usuario: usuario.id, rol: usuario.rol },
                    datos
                );
                if (resultado.error) {
                    socket.emit('mensaje_chat_error', { error: resultado.error });
                }
            } catch (error) {
                console.error('Error enviando mensaje de chat:', error.message);
                socket.emit('mensaje_chat_error', { error: 'No se pudo enviar el mensaje.' });
            }
        });

        socket.on('disconnect', () => {
            console.log(`📡 WebSocket desconectado: ${socket.id} - Rol: ${usuario.rol}`);
        });
    });
}
// FIN FN: registerSocketEvents

module.exports = registerSocketEvents;
