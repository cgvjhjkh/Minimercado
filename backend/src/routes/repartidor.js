const express = require('express');
const { ROLES } = require('../config/permissions');
const { authenticate, authorize, requirePermission } = require('../middleware/auth');

const router = express.Router();

// ============================================================================
// Módulo repartidor: rutas privadas de ejemplo.
// ============================================================================
router.use(authenticate, authorize(ROLES.REPARTIDOR, ROLES.ADMIN));

router.get('/ping', (req, res) => {
    res.json({
        success: true,
        mensaje: 'Módulo de repartidor protegido correctamente.',
        usuario: req.user
    });
});

router.get('/perfil', (req, res) => {
    res.json({ success: true, usuario: req.user });
});

router.get('/entregas', requirePermission('pedidos:entregar'), (req, res) => {
    res.json({
        success: true,
        mensaje: 'Acceso autorizado a entregas.',
        permisos: req.user.permisos,
        data: []
    });
});

module.exports = router;
