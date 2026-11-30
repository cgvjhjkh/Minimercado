const express = require('express');
const router = express.Router();
const { getPool } = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

// GET /api/admin/usuarios - Traer todos los usuarios (solo admin)
// INICIO RUTA: GET /usuarios
router.get('/usuarios', authenticate, authorize(['admin']), async (req, res) => {
  try {
    const pool = getPool();

    if (!pool) {
      return res.status(503).json({
        success: false,
        error: 'Base de datos no disponible. Intenta nuevamente más tarde.'
      });
    }

    const [rows] = await pool.execute(
      'SELECT id, nombre, email, rol, telefono, creado_en FROM usuarios'
    );

    // POR SEGURIDAD: Excluimos explícitamente el campo password / hash
    // Los campos sensibles nunca deben filtrarse en respuestas de API
    const usuarios = rows.map(({ password, contrasena_hash, ...usuario }) => usuario);

    res.json({
      success: true,
      total: rows.length,
      usuarios
    });
  } catch (error) {
    console.error('❌ Error al traer usuarios:', error);
    res.status(500).json({
      success: false,
      error: 'Error interno al traer la lista de usuarios.'
    });
  }
});
// FIN RUTA: GET /usuarios

module.exports = router;