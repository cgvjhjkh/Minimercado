# Minimercado

Sistema web de minimercado con API real en MySQL, paneles por rol y rastreo de
pedidos en tiempo real. Todo funciona en celular, tablet y escritorio.

## Qué incluye

- **Tienda pública** (`/`): catálogo desde MySQL, filtros, ofertas, carrito,
  Login/Registro (edad mínima 18 años), recuperación de contraseña por correo,
  Google OAuth y formulario de contacto con Google Maps
  (`Cl. 18 #107a-2, Medellín, Antioquia`).
- **Cliente** (`/cliente`): catálogo con búsqueda y filtros en una fila, tarjetas
  uniformes, *Inventario* también en cards con existencias, carrito → *Pagar* →
  *Mis Pedidos*.
  La edición de datos sigue en el menú de la foto (no hay “Mi Perfil” duplicado).
- **Empleado** (`/empleado`): inventario, entradas y ajustes de stock, picking,
  reportes de daño e historial. Las cards del inicio llevan a su sección:
  *Productos en Stock* → inventario completo, *Stock Bajo* → inventario
  filtrado, *Pedidos Pendientes* → picking, *Reportes Daño Hoy* → daños.
- **Administrador** (`/administrador`): dashboard con cards navegables,
  usuarios, productos, pedidos, asignación, promociones, mensajes, contactos y
  reportes. Las cards filtran por URL (`?tab=...&filtro=...`).
- **Repartidor** (`/repartidor`, `/repartidor/mapa`): pedidos asignados,
  cambio de estado, disponibilidad, perfil, GPS en vivo, mapa Leaflet y ruta
  histórica con OSRM.
- **Notificaciones y chat** en Admin, Cliente, Empleado y Repartidor: campana y
  mensajería junto a la foto de perfil, con actualización por Socket.io.
- **Carrusel** alimentado solo por las promociones creadas desde el admin.
- **Paleta oficial**: verde `#2E7D32`, fondo `#FFF3C4` y logo `/img/logo.png`.

## Tecnología

- Backend: Node.js 18+, Express, MySQL2, Socket.io, Multer, bcryptjs, dotenv.
- Frontend: React 18, Vite 5, React Router, Bootstrap 5, Bootstrap Icons, Leaflet.
- Un solo archivo de entorno: `backend/.env`.

## Estructura

```
Minimercado/
├── backend/
│   ├── .env                       configuración privada (ignorada por Git)
│   ├── src/
│   │   ├── config/                db.js, schema.js, permissions.js
│   │   ├── controllers/           adminController.js
│   │   ├── middleware/            auth.js, db.js
│   │   ├── routes/                auth, admin, adminUsuarios, cliente,
│   │   │                          empleado, repartidor, productos,
│   │   │                          promociones, contacto, notificaciones, chat
│   │   ├── services/              correo.js
│   │   ├── sockets/               tracking.js
│   │   ├── utils/                 jwt, password, validation, roles,
│   │   │                          notificaciones, codigoInicial, chat
│   │   └── server.js              Express, rutas /api y arranque
│   └── uploads/                   imágenes subidas (ignoradas por Git)
├── frontend/
│   ├── public/img/                logo y recursos
│   └── src/
│       ├── components/            Inicio, Cliente, Empleado, Administrador,
│       │   │                     Repartidor, Acciones, Chat, Notificaciones,
│       │   │                     Perfil, Auth
│       ├── context/               SocketContext.jsx
│       ├── hooks/                 usePageScript, usePortalNode,
│       │                          useRepartidor, useTrackingMap
│       ├── lib/                   api, auth, auth-token, catalogo,
│       │                          repartidorApi
│       ├── styles/                theme.css, responsive.css
│       ├── App.jsx                rutas y guardia por rol
│       └── main.jsx
├── scripts/dev.js                 arranca backend + frontend juntos
├── start-dev.bat                  atajo de Windows
└── .gitignore                     secretos, compilados, logs, uploads y temporales
```

## Cómo organizar el código

Para que cada parte sea fácil de ubicar, el código fuente usa delimitadores
cortos y uniformes (sin comentarios largos):

| Marcador | Dónde | Ejemplo |
|---|---|---|
| `INICIO FN` / `FIN FN` | Funciones y componentes | `// INICIO FN: renderProducts` |
| `INICIO RUTA` / `FIN RUTA` | Endpoints Express | `// INICIO RUTA: POST /productos` |
| `INICIO FORM` / `FIN FORM` | Formularios HTML y JSX | `<!-- INICIO FORM: loginForm -->` |
| `INICIO SECCION` / `FIN SECCION` | Secciones de los HTML | `<!-- INICIO SECCION: contacto -->` |
| `INICIO BLOQUE` / `FIN BLOQUE` | Bloques de configuración, CSS y scripts | `/* INICIO BLOQUE: Base */` |

Regla: todo lo que se abre se cierra con el mismo nombre. No se agregaron
comentarios extensos; solo etiquetas que indican qué cumple cada parte.

## Puesta en marcha (desarrollo)

Requisitos: Node.js 18+, MySQL/MariaDB con la base `minimercado`.

**Windows:** doble clic en `start-dev.bat`.

**Desde la raíz:**

```bash
npm run instalar     # solo la primera vez
npm run dev          # backend 3000 + frontend 5173
```

**Manual (dos terminales):**

```bash
# Terminal 1
cd backend
npm install
npm run dev

# Terminal 2
cd frontend
npm install
npm run dev
```

Abre **http://localhost:5173**. Vite reenvía `/api` y `/socket.io` al backend.
Si abres **http://localhost:3000** sin compilar el frontend verás una página de
ayuda del backend.

## Producción (un solo servidor)

```bash
npm run build        # genera frontend/dist
npm start            # API + frontend en http://localhost:3000
```

## Configuración: un solo `.env`

El archivo real es **`backend/.env`**. No hay `.env.example`: las variables
están documentadas aquí y el archivo está ignorado por Git porque contiene
secretos. Créalo con estos valores:

```ini
# Servidor
PORT=3000
API_URL=http://localhost:3000
FRONTEND_URL=http://localhost:5173
CORS_ORIGIN=*

# MySQL
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=root
DB_NAME=minimercado

# JWT (opcional en desarrollo, obligatorio en producción)
# JWT_SECRET=cambia-esto-en-produccion
# JWT_EXPIRES_IN=8h
# BCRYPT_ROUNDS=10

# Google OAuth
GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...

# Correo: recuperación de contraseña y verificación inicial
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM=...
SMTP_FROM_NAME=Minimercado
# CONTACTO_DESTINATARIO=correo-al-que-llegan-los-mensajes

# Ajustes opcionales de MySQL
# DB_CONNECTION_LIMIT=10
# DB_CONNECT_RETRIES=5
# DB_CONNECT_RETRY_DELAY_MS=2000
```

Notas:

- `JWT_SECRET` queda **comentado** en el archivo actual para no invalidar las
  sesiones existentes. Sin él se usa un secreto de desarrollo y aparece un
  aviso en consola. En producción configúralo con un valor largo y aleatorio.
- `API_URL` es leído por el backend; el frontend usa `http://localhost:3000`
  por defecto y solo necesitaría `frontend/.env` con `VITE_API_URL` si el
  backend estuviera en otra dirección.
- Si MySQL no está disponible, el backend arranca en modo demo y la API
  responde `503`.

## Usuarios de desarrollo

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@minimercado.com` | `Admin12345` |
| Empleado | `empleado@mimini.com` | `Empleado1234` |

Las contraseñas nuevas se guardan con **bcrypt**. El login también acepta
contraseñas antiguas en texto plano y las re-encripta al entrar. El panel de
administración nunca recibe `contrasena_hash`.

## API principal

### Autenticación y cuenta

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/register` | Registro (cliente con validación de mayoría de edad) |
| POST | `/api/auth/registrar-cliente` | Registro público de cliente |
| POST | `/api/auth/login` | Login con JWT |
| GET | `/api/auth/me` | Usuario actual |
| PUT | `/api/auth/perfil` | Datos y foto de perfil |
| POST | `/api/auth/cambiar-contrasena` | Cambio de contraseña |
| POST | `/api/auth/forgot-password` | Envía código de 6 dígitos |
| POST | `/api/auth/verificar-codigo` | Valida el código |
| POST | `/api/auth/reset-password` | Nueva contraseña |
| GET | `/api/auth/google/estado` | Estado de Google OAuth |
| GET | `/api/auth/google` | Inicio de sesión con Google |
| GET | `/api/auth/google/callback` | Retorno de Google |

### Administración

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/admin/resumen` | KPIs del dashboard |
| GET | `/api/admin/pedidos` | Pedidos con filtros |
| PATCH | `/api/admin/pedidos/:id` | Cambio de estado |
| POST | `/api/admin/productos` | Crear producto |
| PUT | `/api/admin/productos/:id` | Editar producto |
| GET | `/api/admin/categorias` | Categorías |
| GET | `/api/admin/reportes/ventas` | Ventas por periodo |
| GET | `/api/admin/usuarios` | Usuarios (sin contraseñas) |
| POST | `/api/admin/usuarios` | Crear usuario |
| PUT | `/api/admin/usuarios/:id` | Editar usuario |
| PATCH | `/api/admin/usuarios/:id/estado` | Activar/inactivar |
| DELETE | `/api/admin/usuarios/:id` | Eliminar (con validaciones) |

### Catálogo, pedidos y promociones

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/productos` | Productos (con descuentos) |
| POST | `/api/productos` | Crear producto con imagen |
| PUT | `/api/productos/:id` | Editar producto |
| DELETE | `/api/productos/:id` | Eliminar producto |
| GET | `/api/promociones` | Promociones del carrusel |
| POST | `/api/promociones` | Crear promoción (solo admin) |
| PUT/PATCH | `/api/promociones/:id` | Editar promoción (solo admin) |
| DELETE | `/api/promociones/:id` | Eliminar promoción (solo admin) |
| POST | `/api/promociones/usar` | Aplicar cupón |
| GET | `/api/cliente/pedidos` | Pedidos del cliente |
| POST | `/api/cliente/pedidos` | Crear pedido |
| POST | `/api/contacto` | Enviar mensaje de contacto |
| GET | `/api/contacto` | Bandeja (solo admin) |

### Empleado

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/empleado/inventario` | Productos y stock |
| POST | `/api/empleado/inventario/:id/entrada` | Registrar entrada |
| PATCH | `/api/empleado/inventario/:id/stock` | Ajustar stock |
| GET | `/api/empleado/pedidos` | Pedidos para picking |
| PATCH | `/api/empleado/pedidos/:id/items/:detalle` | Marcar item |
| POST | `/api/empleado/pedidos/:id/empacar` | Empacar y notificar |
| GET | `/api/empleado/danos` | Historial de daños |
| POST | `/api/empleado/danos` | Reportar daño y descontar stock |

### Repartidor y rastreo

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/repartidor/:id/pedidos` | Pedidos asignados (`?todos=1`) |
| GET | `/api/repartidor/:id/pedidos-disponibles` | Pedidos sin asignar |
| PUT | `/api/repartidor/pedido/:id/asignar` | Asignar (solo admin) |
| PUT | `/api/repartidor/pedido/:id/estado` | Cambiar estado |
| GET | `/api/repartidor/:id/estadisticas` | Entregas y ganancia (8 %) |
| PUT | `/api/repartidor/:id/disponibilidad` | Activar/pausar |
| PUT | `/api/repartidor/:id/perfil` | Nombre, teléfono y vehículo |
| POST | `/api/ubicacion/actualizar` | Guardar y emitir GPS |
| GET | `/api/ubicacion/:id` | Última ubicación |
| GET | `/api/ubicacion/:id/historial` | Historial de GPS |
| GET | `/api/ruta/:id_pedido` | Ruta histórica |
| GET | `/api/geocodificar?direccion=` | Geocodificación cacheada |

La asignación solo la hace un administrador; `preparando` y `cancelado` están
reservados a admin/empleado.

### Notificaciones, chat y salud

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/notificaciones/:id_usuario?limit=30` | Lista y contador |
| PATCH | `/api/notificaciones/:id/leida` | Marcar leída |
| PATCH | `/api/notificaciones/:id/no-leida` | Marcar no leída |
| PATCH | `/api/notificaciones/usuario/:id/leer-todas` | Marcar todas |
| GET | `/api/chat/contactos` | Contactos permitidos |
| GET | `/api/chat/no-leidos` | Total de mensajes sin leer |
| GET | `/api/chat/historial/:idUsuario` | Conversación |
| POST | `/api/chat` | Enviar mensaje |
| PATCH | `/api/chat/leer/:idUsuario` | Marcar conversación leída |
| GET | `/api/health` | Estado de la API y de la BD |

Eventos Socket.io: `nueva_notificacion`, `contador_no_leidos`,
`pedido_asignado`, `pedido_estado_actualizado`, `ubicacion_actualizada`,
`mi_ubicacion`, `mensaje_nuevo` y `join_room` / `unirse_repartidor`.

## Rutas del frontend

`/` inicio · `/cliente` · `/empleado` · `/administrador` · `/repartidor` ·
`/repartidor/mapa` (también para admin) · `/auth/google/retorno`.
Cada ruta exige sesión y rol; las antiguas (`/cliente.html`, `/mapa.html`, etc.)
redirigen a las nuevas.

## Base de datos

Al arrancar se aplican migraciones idempotentes: columnas nuevas, estados de
pedidos, tipos de notificación, índices y el arreglo del trigger de
`inventario` (el original se respalda en `migracion_triggers`). Los directorios
de `uploads` se crean automáticamente.

### Catálogo, imágenes y ofertas

El catálogo de productos vive en MySQL (`producto` + `categoria`) y el panel
del empleado usa `inventario`. Para cargar los productos e imágenes que están en
`frontend/public/fotos` dentro de la base de datos:

```bash
cd backend
npm run seed:catalogo
```

El script copia las imágenes a `backend/uploads/productos` y guarda su ruta en
`producto.foto_portada`. Los tres productos de oferta quedan con
`producto.descuento = 15`, por lo que aparecen tanto en **Productos** como en
**Promociones** del administrador y en el catálogo del cliente.

### Reglas de stock

- Cuando `producto.stock_actual` llega a **0**, el producto se desactiva
  automáticamente (`estado = 'inactivo'`) y deja de mostrarse en la tienda.
- Al reponerlo, se reactiva solo si la desactivación fue automática.
- Cuando el stock queda en **15 unidades o menos**, se crea una notificación
  para todos los usuarios con rol `admin` y se emite por Socket.IO.
- `producto.stock_actual` es la fuente de verdad y se mantiene sincronizado con
  `inventario.existencia` en entradas, ajustes, daños y pedidos.

## Pruebas

Con backend y frontend levantados, desde `backend`:

```bash
node tmp/smoke-all.js          # prueba de todos los módulos (API + Socket.io)
node tmp/limpiar-smoke.js      # limpia usuarios smoke_*@test.local
node tmp/verificar-residuos.js # confirma que no quedaron residuos
```

Desde la raíz:

```bash
cmd /c "npm run build"         # compilación de producción
```

También puedes verificar la salud con `GET http://localhost:3000/api/health`;
debe responder `"baseDeDatos": "conectada"` con MySQL disponible.

## Qué no se sube a GitHub

`.gitignore` excluye `node_modules`, `dist`, `.env`/`.env.*`, logs, carpetas de
editor, temporales, scripts de prueba locales (`backend/tmp/`,
`backend/test_*.js`) y las imágenes subidas por usuarios (`backend/uploads/*`,
conservando solo los `.gitkeep`). Los archivos que ya estaban versionados en
esas rutas deben eliminarse del índice manualmente si se desea; no se hizo
commit ni push.

## Solución de problemas

- **API 503**: MySQL no disponible o credenciales incorrectas en `backend/.env`.
- **Pantalla de ayuda en el puerto 3000**: normal en desarrollo; usa el 5173 o
  ejecuta `npm run build`.
- **Aviso de JWT_SECRET**: esperado si la variable está comentada. Configúrala
  en producción.
- **Sin imágenes subidas**: revisa permisos de `backend/uploads` (se crea solo).
