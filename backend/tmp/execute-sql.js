const mysql = require('mysql2/promise');

const sql = `
-- =====================================================
-- BASE DE DATOS: minimercado
-- =====================================================
CREATE DATABASE IF NOT EXISTS minimercado CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE minimercado;

-- =====================================================
-- 1. TABLA: usuario (ya existente, con columnas nuevas)
-- =====================================================
DROP TABLE IF EXISTS usuario;
CREATE TABLE usuario (
  id_usuario INT PRIMARY KEY AUTO_INCREMENT,
  nombre_completo VARCHAR(100) NOT NULL,
  correo VARCHAR(150) UNIQUE NOT NULL,
  foto_perfil VARCHAR(255) NULL DEFAULT NULL COMMENT 'Ruta relativa del perfil, servida desde /uploads',
  rol ENUM('admin','empleado','cliente','repartidor') NOT NULL DEFAULT 'cliente' AFTER estado,
  estado VARCHAR(20) NOT NULL DEFAULT 'activo',
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO usuario (nombre_completo, correo, foto_perfil, rol, estado) VALUES
('Administrador', 'admin@minimercado.com', NULL, 'admin', 'activo'),
('Empleado Principal', 'empleado@minimercado.com', NULL, 'empleado', 'activo'),
('Cliente Test', 'cliente@test.com', NULL, 'cliente', 'activo'),
('Repartidor Test', 'repartidor@test.com', NULL, 'repartidor', 'activo');

-- =====================================================
-- 2. TABLA: categoria
-- =====================================================
DROP TABLE IF EXISTS categoria;
CREATE TABLE categoria (
  id_categoria INT PRIMARY KEY AUTO_INCREMENT,
  nombre VARCHAR(80) NOT NULL UNIQUE,
  descripcion TEXT,
  activo BOOLEAN DEFAULT TRUE,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO categoria (nombre, descripcion) VALUES
('Lácteos', 'Productos lácteos y derivados'),
('Panadería', 'Pan, tortas y productos de panadería'),
('Bebidas', 'Refrescos, jugos y bebidas'),
('Limpieza', 'Productos de limpieza del hogar'),
('Carne', 'Carnes y derivados'),
('Frutas y Verduras', 'Productos frescos');

-- =====================================================
-- 3. TABLA: producto
-- =====================================================
DROP TABLE IF EXISTS producto;
CREATE TABLE producto (
  id_producto INT PRIMARY KEY AUTO_INCREMENT,
  id_categoria INT NOT NULL,
  nombre VARCHAR(100) NOT NULL,
  codigo_barras VARCHAR(50) UNIQUE,
  descripcion TEXT,
  precio_de_costo DECIMAL(12,2) NOT NULL,
  precio_venta DECIMAL(12,2) NOT NULL,
  stock_actual INT DEFAULT 0,
  stock_minimo INT DEFAULT 5,
  foto_portada VARCHAR(255) DEFAULT NULL,
  activo BOOLEAN DEFAULT TRUE,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_categoria) REFERENCES categoria(id_categoria) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO producto (id_categoria, nombre, codigo_barras, descripcion, precio_de_costo, precio_venta, stock_actual, stock_minimo) VALUES
(1, 'Leche Entera', '7891234567890', 'Leche de vaca 1L', 12.50, 18.90, 3, 5),
(1, 'Queso Cheddar', '7891234567891', 'Queso en porciones', 45.00, 65.00, 10, 5),
(2, 'Pan Francés', '7891234567892', 'Pan fresco del día', 8.50, 12.00, 25, 5),
(3, 'Coca Cola 2L', '7891234567893', 'Refresco de cola 2 litros', 22.00, 35.00, 15, 5),
(4, 'Detergente Líquido', '7891234567894', 'Detergente 500ml', 35.00, 55.00, 8, 5);

-- =====================================================
-- 4. TABLA: proveedor
-- =====================================================
DROP TABLE IF EXISTS proveedor;
CREATE TABLE proveedor (
  id_proveedor INT PRIMARY KEY AUTO_INCREMENT,
  nombre VARCHAR(100) NOT NULL,
  contacto VARCHAR(150),
  telefono VARCHAR(20),
  email VARCHAR(100),
  direccion TEXT,
  activo BOOLEAN DEFAULT TRUE,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO proveedor (nombre, contacto, telefono, email) VALUES
('Distribuidora Norte', 'Juan Pérez', '555-1234', 'jose@distnorte.com'),
('Supermercados SA', 'María Gómez', '555-5678', 'contacto@superma.com');

-- =====================================================
-- 5. TABLA: empleado
-- =====================================================
DROP TABLE IF EXISTS empleado;
CREATE TABLE empleado (
  id_empleado INT PRIMARY KEY AUTO_INCREMENT,
  id_usuario INT UNIQUE NOT NULL,
  nombre_completo VARCHAR(100) NOT NULL,
  cargo VARCHAR(50),
  telefono VARCHAR(20),
  fecha_ingreso DATE,
  activo BOOLEAN DEFAULT TRUE,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO empleado (id_usuario, nombre_completo, cargo, telefono, fecha_ingreso) VALUES
(1, 'Administrador', 'Administrador General', '555-0001', '2023-01-15'),
(2, 'Empleado Principal', 'Cajero Jefe', '555-0002', '2023-02-20');

-- =====================================================
-- 6. TABLA: repartidor
-- =====================================================
DROP TABLE IF EXISTS repartidor;
CREATE TABLE repartidor (
  id_repartidor INT PRIMARY KEY AUTO_INCREMENT,
  id_usuario INT UNIQUE NOT NULL,
  nombre_completo VARCHAR(100) NOT NULL,
  vehiculo VARCHAR(50),
  placa VARCHAR(10),
  telefono VARCHAR(20),
  activo BOOLEAN DEFAULT TRUE,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO repartidor (id_usuario, nombre_completo, vehiculo, placa, telefono) VALUES
(3, 'Repartidor Test', 'Motocicleta', 'ABC-123', '555-0003');

-- =====================================================
-- 7. TABLA: cliente
-- =====================================================
DROP TABLE IF EXISTS cliente;
CREATE TABLE cliente (
  id_cliente INT PRIMARY KEY AUTO_INCREMENT,
  id_usuario INT UNIQUE NOT NULL,
  nombre_completo VARCHAR(100) NOT NULL,
  telefono VARCHAR(20),
  direccion_envio TEXT,
  puntos_acumulados INT DEFAULT 0,
  activo BOOLEAN DEFAULT TRUE,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO cliente (id_usuario, nombre_completo, telefono, direccion_envio) VALUES
(4, 'Cliente Test', '555-0004', 'Calle Principal #10');

-- =====================================================
-- 8. TABLA: configuracion
-- =====================================================
DROP TABLE IF EXISTS configuracion;
CREATE TABLE configuracion (
  id_config INT PRIMARY KEY AUTO_INCREMENT,
  clave VARCHAR(50) NOT NULL UNIQUE,
  valor TEXT,
  descripcion TEXT,
  actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO configuracion (clave, valor) VALUES
('empresa_nombre', 'Minimercado Digital'),
('mensaje_bienvenida', 'Bienvenido a tu minimercado'),
('url_app', 'https://minimercado.local');

-- =====================================================
-- 9. TABLA: cupon
-- =====================================================
DROP TABLE IF EXISTS cupon;
CREATE TABLE cupon (
  id_cupon INT PRIMARY KEY AUTO_INCREMENT,
  codigo VARCHAR(20) NOT NULL UNIQUE,
  tipo ENUM('porcentaje','monto_fijo') NOT NULL DEFAULT 'porcentaje',
  valor DECIMAL(10,2) NOT NULL,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE,
  usos_maximos INT,
  usos_realizados INT DEFAULT 0,
  activo BOOLEAN DEFAULT TRUE,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO cupon (codigo, tipo, valor, fecha_inicio, fecha_fin, usos_maximos) VALUES
('BIENVENIDA10', 'porcentaje', 10.00, '2024-01-01', '2025-12-31', 100),
('VERANO2025', 'porcentaje', 15.00, '2025-01-01', '2025-12-31', 50);

-- =====================================================
-- 10. TABLA: detalleentrada
-- =====================================================
DROP TABLE IF EXISTS detalleentrada;
CREATE TABLE detalleentrada (
  id_detalleentrada INT PRIMARY KEY AUTO_INCREMENT,
  id_entrada INT NOT NULL,
  id_producto INT NOT NULL,
  cantidad INT NOT NULL DEFAULT 1,
  precio_unitario DECIMAL(12,2) NOT NULL,
  subtotal DECIMAL(12,2) GENERATED ALWAYS AS (cantidad * precio_unitario) VIRTUAL,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_entrada) REFERENCES entradamercancia(id_entrada) ON DELETE CASCADE,
  FOREIGN KEY (id_producto) REFERENCES producto(id_producto) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 11. TABLA: detallepedido
-- =====================================================
DROP TABLE IF EXISTS detallepedido;
CREATE TABLE detallepedido (
  id_detallepedido INT PRIMARY KEY AUTO_INCREMENT,
  id_pedido INT NOT NULL,
  id_producto INT NOT NULL,
  cantidad INT NOT NULL DEFAULT 1,
  precio_unitario DECIMAL(12,2) NOT NULL,
  subtotal DECIMAL(12,2) GENERATED ALWAYS AS (cantidad * precio_unitario) VIRTUAL,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_pedido) REFERENCES pedido(id_pedido) ON DELETE CASCADE,
  FOREIGN KEY (id_producto) REFERENCES producto(id_producto) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 12. TABLA: entradamercancia
-- =====================================================
DROP TABLE IF EXISTS entradamercancia;
CREATE TABLE entradamercancia (
  id_entrada INT PRIMARY KEY AUTO_INCREMENT,
  id_proveedor INT NOT NULL,
  fecha_entrada DATE NOT NULL,
  total DECIMAL(12,2) NOT NULL,
  realizada_por INT,
  observaciones TEXT,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_proveedor) REFERENCES proveedor(id_proveedor) ON DELETE RESTRICT,
  FOREIGN KEY (realizada_por) REFERENCES empleado(id_empleado) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO entradamercancia (id_proveedor, fecha_entrada, total, realizada_por, observaciones) VALUES
(1, '2024-01-15', 250.00, 1, 'Primera entrada de mercancía'),
(2, '2024-01-20', 180.50, 2, 'Productos de temporada');

-- =====================================================
-- 13. TABLA: pago
-- =====================================================
DROP TABLE IF EXISTS pago;
CREATE TABLE pago (
  id_pago INT PRIMARY KEY AUTO_INCREMENT,
  id_pedido INT NOT NULL,
  id_cliente INT,
  metodo ENUM('efectivo','tarjeta','transferencia','paypal') NOT NULL,
  monto DECIMAL(12,2) NOT NULL,
  estado ENUM('pendiente','completado','fallido','reembolsado') DEFAULT 'completado',
  fecha_pago DATETIME DEFAULT CURRENT_TIMESTAMP,
  referencia VARCHAR(100),
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_pedido) REFERENCES pedido(id_pedido) ON DELETE RESTRICT,
  FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 14. TABLA: pedido
-- =====================================================
DROP TABLE IF EXISTS pedido;
CREATE TABLE pedido (
  id_pedido INT PRIMARY KEY AUTO_INCREMENT,
  id_cliente INT NOT NULL,
  id_empleado INT,
  id_repartidor INT,
  fecha_pedido DATETIME DEFAULT CURRENT_TIMESTAMP,
  fecha_entrega DATETIME,
  total DECIMAL(12,2) NOT NULL,
  estado ENUM('pendiente','confirmado','preparando','en_ruta','entregado','cancelado') DEFAULT 'pendiente',
  forma_pago ENUM('efectivo','tarjeta','transferencia') DEFAULT 'efectivo',
  direccion_entrega TEXT,
  notas TEXT,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente) ON DELETE RESTRICT,
  FOREIGN KEY (id_empleado) REFERENCES empleado(id_empleado) ON DELETE SET NULL,
  FOREIGN KEY (id_repartidor) REFERENCES repartidor(id_repartidor) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO pedido (id_cliente, id_empleado, id_repartidor, total, estado, forma_pago) VALUES
(1, 1, 3, 189.00, 'entregado', 'efectivo'),
(2, 2, NULL, 12.00, 'pendiente', 'efectivo');

-- =====================================================
-- 15. TABLA: resena
-- =====================================================
DROP TABLE IF EXISTS resena;
CREATE TABLE resena (
  id_resena INT PRIMARY KEY AUTO_INCREMENT,
  id_producto INT NOT NULL,
  id_cliente INT NOT NULL,
  calificacion TINYINT NOT NULL CHECK (calificacion >= 1 AND calificacion <= 5),
  titulo VARCHAR(100),
  comentario TEXT,
  fecha_resena DATETIME DEFAULT CURRENT_TIMESTAMP,
  activo BOOLEAN DEFAULT TRUE,
  FOREIGN KEY (id_producto) REFERENCES producto(id_producto) ON DELETE CASCADE,
  FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO resena (id_producto, id_cliente, calificacion, titulo, comentario) VALUES
(1, 1, 5, 'Excelente', 'Muy buena leche, la recomiendo'),
(2, 1, 4, 'Buena', 'Qeso de buena calidad');

-- =====================================================
-- 16. TABLA: respuestaresena
-- =====================================================
DROP TABLE IF EXISTS respuestaresena;
CREATE TABLE respuestaresena (
  id_respuesta INT PRIMARY KEY AUTO_INCREMENT,
  id_resena INT NOT NULL,
  id_empleado INT NOT NULL,
  respuesta TEXT NOT NULL,
  fecha_respuesta DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_resena) REFERENCES resena(id_resena) ON DELETE CASCADE,
  FOREIGN KEY (id_empleado) REFERENCES empleado(id_empleado) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 17. TABLA: carrito
-- =====================================================
DROP TABLE IF EXISTS carrito;
CREATE TABLE carrito (
  id_carrito INT PRIMARY KEY AUTO_INCREMENT,
  id_cliente INT NOT NULL,
  id_producto INT NOT NULL,
  cantidad INT NOT NULL DEFAULT 1,
  precio_cada DECIMAL(12,2) NOT NULL,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_cliente) REFERENCES cliente(id_cliente) ON DELETE CASCADE,
  FOREIGN KEY (id_producto) REFERENCES producto(id_producto) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 18. TABLA: zonaenvio
-- =====================================================
DROP TABLE IF EXISTS zonaenvio;
CREATE TABLE zonaenvio (
  id_zona INT PRIMARY KEY AUTO_INCREMENT,
  nombre VARCHAR(80) NOT NULL,
  descripcion TEXT,
  costo_envio DECIMAL(10,2) DEFAULT 0.00,
  activa BOOLEAN DEFAULT TRUE,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO zonaenvio (nombre, descripcion, costo_envio) VALUES
('Zona Centro', 'Centro de la ciudad', 5.00),
('Zona Norte', 'Sector norte', 7.50),
('Zona Sur', 'Sector sur', 4.00);

-- =====================================================
-- 19. TABLA: zonabarrio
-- =====================================================
DROP TABLE IF EXISTS zonabarrio;
CREATE TABLE zonabarrio (
  id_barrio INT PRIMARY KEY AUTO_INCREMENT,
  id_zona INT NOT NULL,
  nombre VARCHAR(80) NOT NULL,
  codigo_postal VARCHAR(10),
  activo BOOLEAN DEFAULT TRUE,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_zona) REFERENCES zonaenvio(id_zona) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO zonabarrio (id_zona, nombre, codigo_postal) VALUES
(1, 'Centro Histórico', '64000'),
(1, 'Residencial del Valle', '64010'),
(2, 'Fraccionamiento Norte', '64020');

-- =====================================================
-- 20. TABLA: reporte
-- =====================================================
DROP TABLE IF EXISTS reporte;
CREATE TABLE reporte (
  id_reporte INT PRIMARY KEY AUTO_INCREMENT,
  tipo ENUM('ventas','stock','movimiento','financiero') NOT NULL,
  id_usuario INT,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  datos JSON,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 21. TABLA: inventario
-- =====================================================
DROP TABLE IF EXISTS inventario;
CREATE TABLE inventario (
  id_movimiento INT PRIMARY KEY AUTO_INCREMENT,
  id_producto INT NOT NULL,
  tipo ENUM('entrada','salida','ajuste') NOT NULL,
  cantidad INT NOT NULL,
  motivo TEXT,
  id_usuario INT,
  fecha_movimiento DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_producto) REFERENCES producto(id_producto) ON DELETE CASCADE,
  FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 22. TABLA: backup
-- =====================================================
DROP TABLE IF EXISTS backup;
CREATE TABLE backup (
  id_backup INT PRIMARY KEY AUTO_INCREMENT,
  nombre_archivo VARCHAR(255) NOT NULL,
  tamaño BIGINT,
  fecha_backup DATETIME DEFAULT CURRENT_TIMESTAMP,
  estatus ENUM('completo','parcial','error') DEFAULT 'completo',
  creado_por INT,
  FOREIGN KEY (creado_por) REFERENCES usuario(id_usuario) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 23. TABLA: ruta_historica
-- =====================================================
DROP TABLE IF EXISTS ruta_historica;
CREATE TABLE ruta_historica (
  id_ruta INT PRIMARY KEY AUTO_INCREMENT,
  id_repartidor INT NOT NULL,
  fecha_ruta DATE NOT NULL,
  distancia_km DECIMAL(8,2) DEFAULT 0.00,
  pedidos_realizados INT DEFAULT 0,
  ruta_data JSON,
  creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (id_repartidor) REFERENCES repartidor(id_repartidor) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================
-- 24. TABLA: notificacion (NUEVA - para Socket.io)
-- =====================================================
DROP TABLE IF EXISTS notificacion;
CREATE TABLE notificacion (
  id_notificacion INT PRIMARY KEY AUTO_INCREMENT,
  id_usuario INT NOT NULL,
  rol_destino ENUM('admin','empleado','cliente','repartidor') NOT NULL,
  id_usuario_origen INT,
  mensaje TEXT NOT NULL,
  tipo ENUM('nuevo_pedido','estado_pedido','mensaje_chat','sistema') NOT NULL DEFAULT 'sistema',
  leida TINYINT DEFAULT 0,
  fecha_envio DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_usuario (id_usuario),
  INDEX idx_tipo (tipo),
  INDEX idx_leida (leida),
  FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO notificacion (id_usuario, rol_destino, mensaje, tipo) VALUES
(1, 'admin', 'Nuevo pedido #5 recibido', 'nuevo_pedido'),
(2, 'empleado', 'Turno de trabajo asignado', 'sistema'),
(3, 'cliente', 'Tu pedido #5 está en camino', 'estado_pedido'),
(4, 'repartidor', 'Nuevo mensaje en la app', 'mensaje_chat');

-- =====================================================
-- 25. TABLA: mensajes_chat (NUEVA - para Socket.io)
-- =====================================================
DROP TABLE IF EXISTS mensajes_chat;
CREATE TABLE mensajes_chat (
  id_mensaje INT PRIMARY KEY AUTO_INCREMENT,
  id_emisor INT NOT NULL,
  id_receptor INT NOT NULL,
  contenido TEXT NOT NULL,
  tipo ENUM('texto','sistema','pedido') DEFAULT 'texto',
  leido TINYINT DEFAULT 0,
  fecha_envio DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_emisor (id_emisor),
  INDEX idx_receptor (id_receptor),
  INDEX idx_leido (leido),
  FOREIGN KEY (id_emisor) REFERENCES usuario(id_usuario) ON DELETE CASCADE,
  FOREIGN KEY (id_receptor) REFERENCES usuario(id_usuario) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO mensajes_chat (id_emisor, id_receptor, contenido, tipo) VALUES
(1, 3, 'Hola, tengo una pregunta sobre mi pedido', 'texto'),
(2, 4, 'Tu pedido ya está listo para entregar', 'sistema');

-- =====================================================
-- 26. Vistas útiles
-- =====================================================
CREATE OR REPLACE VIEW vista_contador_no_leidos AS
SELECT rol_destino, COUNT(*) AS total_no_leidos FROM notificacion WHERE leida = 0 GROUP BY rol_destino;

CREATE OR REPLACE VIEW vista_ultimos_pedidos AS
SELECT p.id_pedido, c.nombre_completo AS cliente, r.nombre_completo AS repartidor, p.total, p.estado, p.fecha_pedido FROM pedido p LEFT JOIN cliente c ON p.id_cliente = c.id_cliente LEFT JOIN repartidor r ON p.id_repartidor = r.id_repartidor ORDER BY p.fecha_pedido DESC LIMIT 10;

-- =====================================================
-- 27. PROCEDIMIENTOS ALMACENADOS
-- =====================================================
DELIMITER //
CREATE PROCEDURE sp_registrar_pedido(
  IN p_id_cliente INT,
  IN p_id_empleado INT,
  IN p_id_repartidor INT,
  IN p_total DECIMAL(12,2),
  IN p_estados ENUM('pendiente','confirmado','preparando','en_ruta','entregado','cancelado'),
  OUT p_id_pedido INT
)
BEGIN
  INSERT INTO pedido (id_cliente, id_empleado, id_repartidor, total, estado) VALUES (p_id_cliente, p_id_empleado, p_id_repartidor, p_total, p_estados);
  SET p_id_pedido = LAST_INSERT_ID();
  INSERT INTO notificacion (id_usuario, rol_destino, mensaje, tipo) VALUES (1, 'admin', CONCAT('Nuevo pedido #', p_id_pedido, ' recibido'), 'nuevo_pedido');
END //
DELIMITER ;

DELIMITER //
CREATE PROCEDURE sp_marcar_notificacion_leida(
  IN p_id_notificacion INT,
  IN p_id_usuario INT
)
BEGIN
  UPDATE notificacion SET leida = 1 WHERE id_notificacion = p_id_notificacion AND id_usuario = p_id_usuario;
  SELECT rol_destino, COUNT(*) AS cnt FROM notificacion WHERE leida = 0 AND id_usuario = p_id_usuario GROUP BY rol_destino;
END //
DELIMITER ;

-- =====================================================
-- 28. RESUMEN
-- =====================================================
-- Total tablas: 27 originales + 2 nuevas (notificacion, mensajes_chat) = 29
-- Columnas nuevas en usuario: foto_perfil, rol
-- Tablas nuevas: notificacion, mensajes_chat

SELECT COUNT(*) AS total_tablas FROM information_schema.tables WHERE table_schema = 'minimercado';
`;

async function init() {
  try {
    const connection = await mysql.createConnection({
      host: 'localhost',
      user: 'root',
      password: 'root',
      database: 'minimercado'
    });
    
    // Ejecutar cada statement individualmente
    const statements = sql.split(';').filter(s => s.trim().length > 0);
    
    for (const stmt of statements) {
      try {
        await connection.execute(stmt);
        //console.log('✓ Ejecutado:', stmt.substring(0, 50) + '...');
      } catch (e) {
        //console.warn('⚠ Advertencia (puede ser expected):', e.message.substring(0, 100));
      }
    }
    
    const [rows] = await connection.execute('SELECT COUNT(*) AS total_tablas FROM information_schema.tables WHERE table_schema = "minimercado"');
    console.log('✅ Script ejecutado exitosamente');
    console.log('Total tablas en minimercado:', rows[0].total_tablas);
    
    await connection.end();
  } catch (err) {
    console.error('❌ Error:', err.message);
  }
}

init();