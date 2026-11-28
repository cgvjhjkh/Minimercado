const { getPool } = require('../config/db');

// Eventos de Socket.io para notificaciones y chat en tiempo real
function registerSocketEvents(io) {
    // Autenticación opcional del socket
    io.use((socket, next) => {
        const token = socket.handshake.auth?.token || socket.handshake.query?.token;
        if (!token) return next(); // Permitir conexión sin token para compatibilidad

        try {
            // Validación simple: el payload debe tener 'sub' (usuario id)
            const payload = Buffer.from(token.split('.')[1] || '', 'base64').toString('utf-8');
            const parsed = JSON.parse(payload);
            if (parsed && parsed.sub) {
                socket.usuario = { id: parsed.sub, rol: parsed.rol || 'anon' };
            }
            next();
        } catch (error) {
            next();
        }
    });

    io.on('connection', (socket) => {
        const usuario = socket.usuario || { id: null, rol: 'anon' };
        console.log(`📡 WebSocket conectado: ${socket.id} - Rol: ${usuario.rol} - ID: ${usuario.id}`);

        // 1. UNIRSE A ROOMS SEGÚN EL ROL
        // Cada usuario se une a su room personal y al room de su rol
        if (usuario.id) {
            socket.join(`usuario:${usuario.id}`);
        }
        if (usuario.rol) {
            socket.join(`rol:${usuario.rol}`);
        }

        // 2. Solicitar contador de no leídos al conectar
        if (usuario.id) {
            const pool = getPool();
            if (pool) {
                pool.execute(
                    `SELECT COUNT(*) AS cnt FROM notificacion WHERE leida = 0 AND rol_destino = ?`,
                    [usuario.rol]
                ).then(([rows]) => {
                    const count = rows[0].cnt;
                    socket.emit('contador_no_leidos', { count, rol: usuario.rol });
                }).catch(() => {});
            }
        }

        // 3. EVENTO: Marcar notificaciones como leídas
        socket.on('notificacion_marcar_leido', async (data = {}) => {
            const { id_notificacion } = data;
            if (!id_notificacion) return;

            const pool = getPool();
            if (!pool) return;

            try {
                // Marcar como leída en BD
                await pool.execute(
                    'UPDATE notificacion SET leida = 1 WHERE id_notificacion = ?',
                    [id_notificacion]
                );

                // Actualizar contador para el rol correspondiente
                const rol = usuario.rol || 'anon';
                await pool.execute(
                    'SELECT COUNT(*) AS cnt FROM notificacion WHERE leida = 0 AND rol_destino = ?',
                    [rol]
                ).then(([rows]) => {
                    const newCount = rows[0].cnt;
                    // Emitir a TODOS los del mismo rol (para actualizar sus badges)
                    io.to(`rol:${rol}`).emit('contador_actualizado', { count: newCount, rol });
                    // También emitir al usuario específico si está conectado
                    socket.emit('contador_no_leidos', { count: newCount, rol });
                });
            } catch (err) {
                console.error('Error marcando notificación como leída:', err.message);
            }
        });

        // 3b. EVENTO: Obtener nuevo contador (re-sincronización)
        socket.on('solicitar_contador', async () => {
            const usuario = socket.usuario || { id: null, rol: 'anon' };
            if (!usuario.id) return;
            const pool = getPool();
            if (!pool) return;
            try {
                await pool.execute(
                    'SELECT COUNT(*) AS cnt FROM notificacion WHERE leida = 0 AND rol_destino = ?',
                    [usuario.rol]
                ).then(([rows]) => {
                    socket.emit('contador_no_leidos', { count: rows[0].cnt, rol: usuario.rol });
                });
            } catch (err) {
                console.error('Error obteniendo contador:', err.message);
            }
        });

        // 4. EVENTO: Enviar notificación a usuario/rol específico
        // El backend puede emitir: io.to(`usuario:${id}`).emit('nueva_notificacion', {...})
        // Pero también permitimos que el backend emita eventos generales

        // 5. EVENTO: Nuevo mensaje de chat (guardar en BD y broadcasting)
        socket.on('mensaje_chat_enviar', async (data = {}) => {
            const { id_receptor, contenido, tipo } = data;
            if (!id_receptor || !contenido) return;

            const pool = getPool();
            if (!pool) return;

            try {
                // Guardar en BD
                await pool.execute(
                    'INSERT INTO mensajes_chat (id_emisor, id_receptor, contenido, tipo) VALUES (?, ?, ?, ?)',
                    [usuario.id, id_receptor, contenido, tipo || 'texto']
                );

                // Obtener nombre del emisor para el mensaje
                const [userRows] = await pool.execute(
                    'SELECT nombre_completo FROM usuario WHERE id_usuario = ?',
                    [usuario.id]
                );
                const nombre = userRows.length ? userRows[0].nombre_completo : 'Usuario';

                // Emitir al receptor específico
                io.to(`usuario:${id_receptor}`).emit('nuevo_mensaje', {
                    id_emisor: usuario.id,
                    nombre,
                    contenido,
                    tipo: tipo || 'texto',
                    fecha: new Date().toLocaleString()
                });

                // También emitir al room del rol (por si el admin/empleado necesita verlo)
                if (usuario.rol) {
                    io.to(`rol:${usuario.rol}`).emit('nuevo_mensaje_publico', {
                        id_emisor: usuario.id,
                        rol: usuario.rol,
                        nombre,
                        contenido,
                        tipo: tipo || 'texto'
                    });
                }
            } catch (err) {
                console.error('Error guardando/chat Enviando mensaje:', err.message);
            }
        });

        // 6. Evento de desconexión
        socket.on('disconnect', () => {
            console.log(`📡 WebSocket desconectado: ${socket.id} - Rol: ${usuario.rol}`);
        });
    });
}

module.exports = registerSocketEvents;