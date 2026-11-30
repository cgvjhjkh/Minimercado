const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { executeQuery } = require("../middleware/db");
const { authenticate, authorize } = require("../middleware/auth");

// Las imágenes que el administrador sube para el carrusel se guardan en
// backend/uploads/promociones y se sirven por /uploads/promociones/...
const uploadDir = path.join(__dirname, "../../uploads/promociones");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || ".jpg";
    cb(null, `promo_${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("El archivo debe ser una imagen"));
    }
    cb(null, true);
  },
});

// INICIO FN: subirImagenPromo
function subirImagenPromo(req, res, next) {
  upload.single("imagen")(req, res, (error) => {
    if (error) {
      return res.status(400).json({ success: false, error: error.message });
    }
    next();
  });
}
// FIN FN: subirImagenPromo

// La columna se asegura una sola vez. Si la BD no permite ALTER, la API sigue
// funcionando y el carrusel usa las imágenes locales de respaldo.
let estadoColumnaImagen = null;
// INICIO FN: asegurarColumnaImagen
async function asegurarColumnaImagen() {
  if (estadoColumnaImagen !== null) return estadoColumnaImagen;
  try {
    const columnas = await executeQuery("SHOW COLUMNS FROM cupon LIKE 'imagen'");
    if (!Array.isArray(columnas) || columnas.length === 0) {
      await executeQuery(
        "ALTER TABLE cupon ADD COLUMN imagen VARCHAR(255) DEFAULT NULL AFTER descripcion"
      );
    }
    estadoColumnaImagen = true;
  } catch (error) {
    console.warn("No se pudo asegurar la columna imagen de cupon:", error.message);
    estadoColumnaImagen = false;
  }
  return estadoColumnaImagen;
}
// FIN FN: asegurarColumnaImagen

/**
 * GET /api/promociones - Listar todos los cupones (con su imagen de carrusel)
 */
// INICIO RUTA: GET /
router.get("/", async (req, res) => {
  try {
    const conImagen = await asegurarColumnaImagen();
    const columnaImagen = conImagen ? "imagen" : "NULL AS imagen";
    const rows = await executeQuery(
      `SELECT 
        id_cupon,
        id_cupon AS id,
        codigo,
        codigo AS nombre,
        descripcion,
        ${columnaImagen},
        ${columnaImagen} AS imagen_url,
        tipo_descuento,
        valor_descuento AS descuento,
        fecha_inicio,
        fecha_fin,
        fecha_fin AS valido_hasta,
        limite_uso,
        usos_actuales,
        estado,
        IF(estado = 'activo', 1, 0) AS activo
      FROM cupon
      ORDER BY id_cupon DESC`
    );
    const lista = Array.isArray(rows) ? rows : [];
    res.json({ success: true, cupones: lista, promociones: lista });
  } catch (error) {
    console.error("Error obteniendo cupones:", error);
    res.status(500).json({ success: false, error: "Error interno" });
  }
});
// FIN RUTA: GET /

/**
 * POST /api/promociones - Crear cupón con imagen, fecha_fin y limite_uso
 */
// Solo el administrador puede crear ofertas del carrusel; el listado público sigue abierto.
const soloAdmin = [authenticate, authorize(["admin"])];

// INICIO RUTA: POST /
router.post("/", ...soloAdmin, subirImagenPromo, async (req, res) => {
  try {
    const codigo = String(req.body.nombre ?? req.body.codigo ?? "").trim().toUpperCase();
    const descripcion = req.body.descripcion ? String(req.body.descripcion).trim() : null;
    const tipo_descuento = req.body.tipo_descuento || "porcentaje";
    const valor_descuento = Number(req.body.descuento ?? req.body.valor_descuento ?? 0);

    // Captura fecha_fin sin importar cómo la llame el input del formulario
    const fecha_fin = req.body.fecha_fin || req.body.valido_hasta || req.body.fechaExpiracion || null;
    const limite_uso = req.body.limite_uso || req.body.max_usos || req.body.usos_maximos || null;

    if (!codigo) {
      return res.status(400).json({ success: false, error: "Código obligatorio" });
    }

    const existente = await executeQuery(
      "SELECT id_cupon FROM cupon WHERE codigo = ?",
      [codigo]
    );
    if (Array.isArray(existente) && existente.length > 0) {
      return res.status(409).json({ success: false, error: "Ya existe un cupón con ese código" });
    }

    const conImagen = await asegurarColumnaImagen();
    const imagen = req.file
      ? `/uploads/promociones/${req.file.filename}`
      : req.body.imagen || null;

    const columnas = `codigo, descripcion, tipo_descuento, valor_descuento, fecha_inicio, fecha_fin, limite_uso, usos_actuales, estado${conImagen ? ", imagen" : ""}`;
    const marcadores = `?, ?, ?, ?, CURDATE(), ?, ?, 0, 'activo'${conImagen ? ", ?" : ""}`;
    const valores = [codigo, descripcion, tipo_descuento, valor_descuento, fecha_fin, limite_uso];
    if (conImagen) valores.push(imagen);

    const result = await executeQuery(
      `INSERT INTO cupon (${columnas}) VALUES (${marcadores})`,
      valores
    );

    const columnaImagen = conImagen ? "imagen" : "NULL AS imagen";
    const nueva = await executeQuery(
      `SELECT 
        id_cupon,
        id_cupon AS id,
        codigo,
        codigo AS nombre,
        descripcion,
        ${columnaImagen},
        ${columnaImagen} AS imagen_url,
        valor_descuento AS descuento,
        fecha_fin,
        fecha_fin AS valido_hasta,
        limite_uso,
        usos_actuales,
        estado,
        IF(estado = 'activo', 1, 0) AS activo
      FROM cupon
      WHERE id_cupon = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      cupon: Array.isArray(nueva) ? nueva[0] : nueva,
      mensaje: "Cupón creado"
    });
  } catch (error) {
    console.error("Error creando cupón:", error);
    res.status(500).json({ success: false, error: "Error interno al crear cupón" });
  }
});
// FIN RUTA: POST /

/**
 * Función compartida para PUT y PATCH (permite cambiar estado, editar todo y cambiar imagen)
 */
// INICIO FN: actualizarCupon
async function actualizarCupon(req, res) {
  try {
    const { id } = req.params;

    // 1. Buscar el cupón actual para no sobrescribir campos con null si solo viene 'activo'
    const actualRows = await executeQuery("SELECT * FROM cupon WHERE id_cupon = ?", [id]);
    const actual = Array.isArray(actualRows) ? actualRows[0] : null;

    if (!actual) {
      return res.status(404).json({ success: false, error: "Cupón no encontrado" });
    }

    const codigo = (req.body.nombre ?? req.body.codigo)
      ? String(req.body.nombre ?? req.body.codigo).trim().toUpperCase()
      : actual.codigo;

    const descripcion = req.body.descripcion !== undefined
      ? req.body.descripcion
      : actual.descripcion;

    const valor_descuento = (req.body.descuento ?? req.body.valor_descuento) !== undefined
      ? Number(req.body.descuento ?? req.body.valor_descuento)
      : actual.valor_descuento;

    const fecha_fin = (req.body.fecha_fin ?? req.body.valido_hasta) !== undefined
      ? (req.body.fecha_fin || req.body.valido_hasta || null)
      : actual.fecha_fin;

    const limite_uso = (req.body.limite_uso ?? req.body.max_usos) !== undefined
      ? (req.body.limite_uso || req.body.max_usos || null)
      : actual.limite_uso;

    // Determinar el nuevo estado (si envían activo: true/false o estado: 'activo'/'inactivo')
    let nuevoEstado = actual.estado;
    if (req.body.estado !== undefined) {
      nuevoEstado = req.body.estado === "activo" || req.body.estado === 1 ? "activo" : "inactivo";
    } else if (req.body.activo !== undefined) {
      nuevoEstado = req.body.activo === true || req.body.activo === 1 || req.body.activo === "1"
        ? "activo"
        : "inactivo";
    } else {
      // Si llaman a PUT/PATCH sin cuerpo, alterna el estado automáticamente
      nuevoEstado = actual.estado === "activo" ? "inactivo" : "activo";
    }

    const updates = [
      "codigo = ?",
      "descripcion = ?",
      "valor_descuento = ?",
      "fecha_fin = ?",
      "limite_uso = ?",
      "estado = ?",
    ];
    const valores = [codigo, descripcion, valor_descuento, fecha_fin, limite_uso, nuevoEstado];

    const conImagen = await asegurarColumnaImagen();
    if (conImagen) {
      let imagen = actual.imagen ?? null;
      if (req.file) {
        imagen = `/uploads/promociones/${req.file.filename}`;
      } else if (req.body.imagen !== undefined) {
        imagen = req.body.imagen || null;
      }
      updates.push("imagen = ?");
      valores.push(imagen);
    }

    valores.push(id);
    await executeQuery(
      `UPDATE cupon SET ${updates.join(", ")} WHERE id_cupon = ?`,
      valores
    );

    res.json({
      success: true,
      estado: nuevoEstado,
      activo: nuevoEstado === "activo" ? 1 : 0,
      mensaje: `Cupón ${nuevoEstado}`
    });
  } catch (error) {
    console.error("Error actualizando cupón:", error);
    res.status(500).json({ success: false, error: "Error interno al actualizar" });
  }
}
// FIN FN: actualizarCupon

// INICIO RUTA: PUT /:id
router.put("/:id", ...soloAdmin, subirImagenPromo, actualizarCupon);
// FIN RUTA: PUT /:id
// INICIO RUTA: PATCH /:id
router.patch("/:id", ...soloAdmin, subirImagenPromo, actualizarCupon);
// FIN RUTA: PATCH /:id
// INICIO RUTA: PATCH /:id/estado
router.patch("/:id/estado", ...soloAdmin, actualizarCupon);
// FIN RUTA: PATCH /:id/estado

/**
 * POST /api/promociones/usar - Validar y sumar +1 uso cuando un cliente compra con el cupón
 */
// INICIO RUTA: POST /usar
router.post("/usar", async (req, res) => {
  try {
    const codigo = String(req.body.codigo ?? req.body.nombre ?? "").trim().toUpperCase();
    if (!codigo) {
      return res.status(400).json({ success: false, error: "Ingresa un código de cupón" });
    }

    const rows = await executeQuery("SELECT * FROM cupon WHERE codigo = ?", [codigo]);
    const cupon = Array.isArray(rows) ? rows[0] : null;

    if (!cupon) {
      return res.status(404).json({ success: false, error: "El cupón no existe" });
    }
    if (cupon.estado !== "activo") {
      return res.status(400).json({ success: false, error: "Este cupón está inactivo" });
    }
    if (cupon.fecha_fin && new Date(cupon.fecha_fin) < new Date(new Date().toDateString())) {
      return res.status(400).json({ success: false, error: "Este cupón ya venció" });
    }
    if (cupon.limite_uso !== null && cupon.usos_actuales >= cupon.limite_uso) {
      return res.status(400).json({ success: false, error: "Este cupón alcanzó su límite de usos" });
    }

    // Incrementa usos_actuales en +1
    await executeQuery(
      "UPDATE cupon SET usos_actuales = COALESCE(usos_actuales, 0) + 1 WHERE id_cupon = ?",
      [cupon.id_cupon]
    );

    res.json({
      success: true,
      mensaje: "Cupón aplicado",
      descuento: cupon.valor_descuento,
      tipo_descuento: cupon.tipo_descuento
    });
  } catch (error) {
    console.error("Error aplicando cupón:", error);
    res.status(500).json({ success: false, error: "Error interno al aplicar cupón" });
  }
});
// FIN RUTA: POST /usar

/**
 * DELETE /api/promociones/:id - Eliminación física de la BD y de su imagen local
 */
// INICIO RUTA: DELETE /:id
router.delete("/:id", ...soloAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const conImagen = await asegurarColumnaImagen();
    const filas = conImagen
      ? await executeQuery("SELECT imagen FROM cupon WHERE id_cupon = ?", [id])
      : [];
    const imagen = Array.isArray(filas) && filas[0] ? filas[0].imagen : null;

    await executeQuery("DELETE FROM cupon WHERE id_cupon = ?", [id]);

    if (imagen && imagen.startsWith("/uploads/promociones/")) {
      const archivo = path.join(uploadDir, path.basename(imagen));
      fs.promises.unlink(archivo).catch(() => {});
    }

    res.json({ success: true, mensaje: "Eliminada permanentemente de la BD" });
  } catch (error) {
    console.error("Error eliminando cupón:", error);
    res.status(500).json({ success: false, error: "Error interno al eliminar" });
  }
});
// FIN RUTA: DELETE /:id

module.exports = router;
