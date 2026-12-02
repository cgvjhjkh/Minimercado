const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { executeQuery } = require('../middleware/db');
const { sincronizarInventario, evaluarStockProducto } = require('../utils/stock');

// Configuración de multer para guardar imágenes en backend/uploads
const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `prod_${Date.now()}${ext}`);
  }
});

const upload = multer({ storage });

// La columna descuento se asegura en ejecución (igual que cupon.imagen) para no
// depender de una migración manual. Si la BD no permite ALTER, la API sigue
// funcionando y el frontend simplemente no muestra porcentajes de oferta.
let estadoColumnaDescuento = null;
// INICIO FN: asegurarColumnaDescuento
async function asegurarColumnaDescuento() {
  if (estadoColumnaDescuento !== null) return estadoColumnaDescuento;
  try {
    const columnas = await executeQuery("SHOW COLUMNS FROM producto LIKE 'descuento'");
    if (!Array.isArray(columnas) || columnas.length === 0) {
      await executeQuery(
        'ALTER TABLE producto ADD COLUMN descuento DECIMAL(5,2) DEFAULT 0 AFTER precio_venta'
      );
    }
    estadoColumnaDescuento = true;
  } catch (error) {
    console.warn('No se pudo asegurar la columna descuento de producto:', error.message);
    estadoColumnaDescuento = false;
  }
  return estadoColumnaDescuento;
}
// FIN FN: asegurarColumnaDescuento

// INICIO FN: descuentoValido
function descuentoValido(valor) {
  const numero = Number(valor ?? 0);
  if (!Number.isFinite(numero)) return 0;
  return Math.min(100, Math.max(0, numero));
}
// FIN FN: descuentoValido

/**
 * Helper: convierte el nombre de categoría ("Alimentos") a su id_categoria
 */
// INICIO FN: resolverIdCategoria
async function resolverIdCategoria(categoriaInput, idCategoriaInput) {
  if (idCategoriaInput && !Number.isNaN(Number(idCategoriaInput))) {
    return Number(idCategoriaInput);
  }
  if (!categoriaInput) return null;

  const nombreCat = String(categoriaInput).trim();
  const encontrada = await executeQuery(
    'SELECT id_categoria FROM categoria WHERE LOWER(nombre) = LOWER(?) LIMIT 1',
    [nombreCat]
  );

  if (Array.isArray(encontrada) && encontrada.length > 0) {
    return encontrada[0].id_categoria;
  }

  const creada = await executeQuery(
    'INSERT INTO categoria (nombre) VALUES (?)',
    [nombreCat]
  );
  return creada.insertId;
}
// FIN FN: resolverIdCategoria

/**
 * GET /api/productos - Listar productos activos con stock y foto
 */
// INICIO RUTA: GET /
router.get('/', async (req, res) => {
  try {
    const conDescuento = await asegurarColumnaDescuento();
    const exprDescuento = conDescuento ? 'p.descuento' : 'NULL';
    const rows = await executeQuery(`
      SELECT 
        p.id_producto,
        p.id_producto AS id,
        p.codigo_barras,
        p.nombre,
        p.descripcion,
        p.marca,
        p.precio_venta,
        p.precio_venta AS precio,
        ${exprDescuento} AS descuento,
        p.costo_compra,
        p.costo_compra AS precio_de_costo,
        p.stock_actual,
        p.stock_actual AS stock,
        p.foto_portada,
        p.foto_portada AS imagen,
        p.foto_portada AS imagen_url,
        p.foto_portada AS foto,
        p.estado,
        IF(p.estado = 'activo', 1, 0) AS activo,
        p.alerta_stock_bajo,
        p.id_categoria,
        c.nombre AS nombre_categoria,
        c.nombre AS categoria
      FROM producto p
      LEFT JOIN categoria c ON p.id_categoria = c.id_categoria
      ORDER BY p.id_producto DESC
    `);

    const lista = Array.isArray(rows) ? rows : [];
    res.json({ success: true, productos: lista, data: lista });
  } catch (error) {
    console.error('Error al obtener productos:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});
// FIN RUTA: GET /
/**
 * POST /api/productos - Crear producto con stock y foto
 */
// INICIO RUTA: POST /
router.post('/', upload.single('foto'), async (req, res) => {
  try {
    const nombre = req.body.nombre ? String(req.body.nombre).trim() : '';
    const descripcion = req.body.descripcion ? String(req.body.descripcion).trim() : null;
    const marca = req.body.marca ? String(req.body.marca).trim() : null;
    const codigo_barras = req.body.codigo_barras || req.body.codigo || null;
    const precio_venta = Number(req.body.precio_venta ?? req.body.precio ?? 0);
    const costo_compra = Number(req.body.costo_compra ?? req.body.precio_de_costo ?? 0);
    const stock_actual = Number(req.body.stock_actual ?? req.body.stock ?? 0);
    const foto_portada = req.file ? `/uploads/${req.file.filename}` : (req.body.foto_portada || null);
    const estado = req.body.activo === '0' || req.body.activo === 0 || req.body.estado === 'inactivo'
      ? 'inactivo'
      : 'activo';
    const conDescuento = await asegurarColumnaDescuento();
    const descuento = descuentoValido(req.body.descuento ?? req.body.discount);

    const id_categoria = await resolverIdCategoria(req.body.categoria, req.body.id_categoria);

    if (!nombre || !id_categoria) {
      return res.status(400).json({
        success: false,
        error: 'Faltan campos obligatorios: nombre y categoria'
      });
    }

    const columnas = `codigo_barras, nombre, descripcion, marca, precio_venta, stock_actual, costo_compra, estado, foto_portada, id_categoria${conDescuento ? ', descuento' : ''}`;
    const marcadores = `?, ?, ?, ?, ?, ?, ?, ?, ?, ?${conDescuento ? ', ?' : ''}`;
    const valores = [
      codigo_barras,
      nombre,
      descripcion,
      marca,
      precio_venta,
      stock_actual,
      costo_compra,
      estado,
      foto_portada,
      id_categoria
    ];
    if (conDescuento) valores.push(descuento);

    const result = await executeQuery(
      `INSERT INTO producto (${columnas}) VALUES (${marcadores})`,
      valores
    );

    // El empleado trabaja sobre `inventario`; se crea la fila espejo y se aplican
    // las reglas de stock (desactivar en 0, avisar al admin en <= 15).
    await sincronizarInventario(result.insertId, stock_actual);
    await evaluarStockProducto(result.insertId);

    const nuevoProducto = await executeQuery(`
      SELECT 
        p.id_producto,
        p.id_producto AS id,
        p.codigo_barras,
        p.nombre,
        p.descripcion,
        p.marca,
        p.precio_venta,
        p.precio_venta AS precio,
        ${conDescuento ? 'p.descuento' : 'NULL'} AS descuento,
        p.costo_compra,
        p.stock_actual,
        p.stock_actual AS stock,
        p.foto_portada,
        p.foto_portada AS imagen,
        p.foto_portada AS imagen_url,
        p.foto_portada AS foto,
        p.estado,
        IF(p.estado = 'activo', 1, 0) AS activo,
        p.alerta_stock_bajo,
        p.id_categoria,
        c.nombre AS nombre_categoria,
        c.nombre AS categoria
      FROM producto p
      LEFT JOIN categoria c ON p.id_categoria = c.id_categoria
      WHERE p.id_producto = ?
    `, [result.insertId]);

    res.status(201).json({
      success: true,
      producto: Array.isArray(nuevoProducto) ? nuevoProducto[0] : nuevoProducto,
      mensaje: 'Producto creado exitosamente'
    });
  } catch (error) {
    console.error('Error al crear producto:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});
// FIN RUTA: POST /

/**
 * PUT /api/productos/:id - Actualizar producto (incluye stock y foto)
 */
// INICIO RUTA: PUT /:id
router.put('/:id', upload.single('foto'), async (req, res) => {
  try {
    const { id } = req.params;
    const conDescuento = await asegurarColumnaDescuento();

    const existente = await executeQuery(
      'SELECT id_producto FROM producto WHERE id_producto = ? OR codigo_barras = ?',
      [id, id]
    );

    if (!Array.isArray(existente) || existente.length === 0) {
      return res.status(404).json({
        success: false,
        error: `Producto "${id}" no encontrado`
      });
    }

    const idReal = existente[0].id_producto;
    const updates = [];
    const values = [];

    if (req.body.categoria !== undefined || req.body.id_categoria !== undefined) {
      const id_categoria = await resolverIdCategoria(req.body.categoria, req.body.id_categoria);
      if (id_categoria) {
        updates.push('id_categoria = ?');
        values.push(id_categoria);
      }
    }
    if (req.body.nombre !== undefined) {
      updates.push('nombre = ?');
      values.push(String(req.body.nombre).trim());
    }
    if (req.body.codigo_barras !== undefined) {
      updates.push('codigo_barras = ?');
      values.push(req.body.codigo_barras || null);
    }
    if (req.body.descripcion !== undefined) {
      updates.push('descripcion = ?');
      values.push(req.body.descripcion);
    }
    if (req.body.marca !== undefined) {
      updates.push('marca = ?');
      values.push(req.body.marca);
    }
    if (req.body.precio !== undefined || req.body.precio_venta !== undefined) {
      updates.push('precio_venta = ?');
      values.push(Number(req.body.precio_venta ?? req.body.precio));
    }
    if (conDescuento && (req.body.descuento !== undefined || req.body.discount !== undefined)) {
      updates.push('descuento = ?');
      values.push(descuentoValido(req.body.descuento ?? req.body.discount));
    }
    if (req.body.stock !== undefined || req.body.stock_actual !== undefined) {
      updates.push('stock_actual = ?');
      values.push(Number(req.body.stock_actual ?? req.body.stock));
    }
    if (req.body.costo_compra !== undefined || req.body.precio_de_costo !== undefined) {
      updates.push('costo_compra = ?');
      values.push(Number(req.body.costo_compra ?? req.body.precio_de_costo));
    }
    if (req.body.activo !== undefined || req.body.estado !== undefined) {
      const nuevoEstado = req.body.estado === 'inactivo' || req.body.activo === 0 || req.body.activo === '0' || req.body.activo === false
        ? 'inactivo'
        : 'activo';
      updates.push('estado = ?');
      values.push(nuevoEstado);
      // Un cambio manual de estado anula la marca de desactivación automática:
      // si el admin lo desactiva, una reposición posterior no debe reactivarlo.
      updates.push('desactivado_por_stock = 0');
    }
    if (req.file) {
      updates.push('foto_portada = ?');
      values.push(`/uploads/${req.file.filename}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, error: 'Nada que actualizar' });
    }

    values.push(idReal);

    await executeQuery(
      `UPDATE producto SET ${updates.join(', ')} WHERE id_producto = ?`,
      values
    );

    // Mantiene inventario y reglas de stock alineados con lo editado en el admin.
    if (req.body.stock !== undefined || req.body.stock_actual !== undefined) {
      await sincronizarInventario(
        idReal,
        Number(req.body.stock_actual ?? req.body.stock)
      );
    }
    await evaluarStockProducto(idReal);

    const actualizado = await executeQuery(`
      SELECT 
        p.id_producto,
        p.id_producto AS id,
        p.codigo_barras,
        p.nombre,
        p.descripcion,
        p.marca,
        p.precio_venta,
        p.precio_venta AS precio,
        ${conDescuento ? 'p.descuento' : 'NULL'} AS descuento,
        p.costo_compra,
        p.stock_actual,
        p.stock_actual AS stock,
        p.foto_portada,
        p.foto_portada AS imagen,
        p.foto_portada AS imagen_url,
        p.foto_portada AS foto,
        p.estado,
        IF(p.estado = 'activo', 1, 0) AS activo,
        p.alerta_stock_bajo,
        p.id_categoria,
        c.nombre AS nombre_categoria,
        c.nombre AS categoria
      FROM producto p
      LEFT JOIN categoria c ON p.id_categoria = c.id_categoria
      WHERE p.id_producto = ?
    `, [idReal]);

    res.json({
      success: true,
      producto: Array.isArray(actualizado) ? actualizado[0] : actualizado,
      mensaje: 'Producto actualizado exitosamente'
    });
  } catch (error) {
    console.error('Error al actualizar producto:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});
// FIN RUTA: PUT /:id

/**
 * DELETE /api/productos/:id - Desactivar producto (soft delete)
 */
// INICIO RUTA: DELETE /:id
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await executeQuery(
      "UPDATE producto SET estado = 'inactivo' WHERE id_producto = ? OR codigo_barras = ?",
      [id, id]
    );
    res.json({ success: true, mensaje: 'Producto eliminado exitosamente' });
  } catch (error) {
    console.error('Error al eliminar producto:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});
// FIN RUTA: DELETE /:id

module.exports = router;