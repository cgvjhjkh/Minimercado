const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const { initDB, isDBReady } = require('./config/db');
const { setIO } = require('./utils/io');
const registerSocketEvents = require('./sockets/tracking');

const authRoutes = require('./routes/auth');
const adminUsuariosRoutes = require('./routes/adminUsuarios');
const adminRoutes = require('./routes/admin');
const clienteRoutes = require('./routes/cliente');
const crearRouterEmpleado = require('./routes/empleado');
const crearRouterRepartidor = require('./routes/repartidor');
const productoRoutes = require('./routes/productos');
const promocionesRoutes = require('./routes/promociones');
const contactoRoutes = require('./routes/contacto');
const notificacionesRoutes = require('./routes/notificaciones');
const crearRouterChat = require('./routes/chat');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: process.env.CORS_ORIGIN || '*',
        methods: ['GET', 'POST']
    }
});

// INICIO BLOQUE: Middlewares globales
app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '1mb' }));

// FIN BLOQUE: Middlewares globales
// INICIO BLOQUE: Rutas de la API
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        servicio: 'minimercado-api',
        baseDeDatos: isDBReady() ? 'conectada' : 'modo-demo',
        timestamp: new Date().toISOString()
    });
});

// Rutas de autenticación
app.use('/api/auth', authRoutes);
app.use('/api/admin/usuarios', adminUsuariosRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/cliente', clienteRoutes);
// Estos routers ya incluyen el segmento /empleado o /repartidor en sus rutas.
app.use('/api', crearRouterEmpleado(io));
app.use('/api', crearRouterRepartidor(io));
app.use('/api/productos', productoRoutes);
app.use('/api/promociones', promocionesRoutes);
app.use('/api/contacto', contactoRoutes);
app.use('/api/notificaciones', notificacionesRoutes);
app.use('/api/chat', crearRouterChat(io));

// 404 específico para la API (evita devolver el index.html en rutas /api).
app.use('/api', (req, res) => {
    res.status(404).json({ success: false, error: 'Ruta de API no encontrada.' });
});

// FIN BLOQUE: Rutas de la API
// INICIO BLOQUE: WebSocket
setIO(io);
registerSocketEvents(io);

// FIN BLOQUE: WebSocket
// INICIO BLOQUE: Archivos subidos por los usuarios (fotos de perfil)
const uploadsPath = path.join(__dirname, '..', 'uploads');
app.use('/uploads', express.static(uploadsPath));

// INICIO BLOQUE: Frontend (build de producción)
const distPath = path.join(__dirname, '..', '..', 'frontend', 'dist');
if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get(/^\/(?!api|socket\.io).*/, (req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
    });
}

// FIN BLOQUE: Archivos subidos por los usuarios (fotos de perfil)
// INICIO BLOQUE: Manejo centralizado de errores
app.use((error, req, res, next) => {
    console.error('❌ Error no controlado:', error);

    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({ success: false, error: 'JSON inválido en la petición.' });
    }

    res.status(500).json({ success: false, error: 'Error interno del servidor.' });
});

// FIN BLOQUE: Manejo centralizado de errores
// INICIO BLOQUE: Arranque
const PORT = process.env.PORT || 3000;

// Mensaje claro si el puerto ya está ocupado por otra instancia del backend.
server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
        console.error(
            `❌ El puerto ${PORT} ya está en uso. Cierra la instancia anterior ` +
                '(o ejecuta `npm run dev` de nuevo para liberarlo automáticamente).'
        );
        process.exit(1);
    }

    console.error('❌ Error del servidor:', error);
    process.exit(1);
});

server.listen(PORT, async () => {
    console.log(`🚀 API corriendo en http://localhost:${PORT}`);
    const conectado = await initDB();
    if (conectado) {
        console.log('✅ Base de datos conectada.');
    }
});

// FIN BLOQUE: Arranque
// FIN BLOQUE: Frontend (build de producción)