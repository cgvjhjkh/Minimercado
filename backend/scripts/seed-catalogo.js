// INICIO BLOQUE: Carga el catálogo local de fotos a MySQL.
// Uso: npm run seed:catalogo (desde backend) o node scripts/seed-catalogo.js
// Copia cada imagen a backend/uploads/productos y guarda su ruta en
// producto.foto_portada. Los productos que están en ofertas reciben descuento.
require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const mysql = require('mysql2/promise');

const REPO_ROOT = path.join(__dirname, '..', '..');
const PUBLIC_DIR = path.join(REPO_ROOT, 'frontend', 'public');
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'productos');
const STOCK_INICIAL = 25;
const DESCUENTO_OFERTA = 15;

// INICIO FN: normalizar
function normalizar(valor) {
    return String(valor == null ? '' : valor)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}
// FIN FN: normalizar

// INICIO FN: copiarImagen
function copiarImagen(urlPublica, prefijo) {
    const rutaRelativa = decodeURIComponent(String(urlPublica || '').replace(/^\//, ''));
    const origen = path.join(PUBLIC_DIR, rutaRelativa);
    if (!fs.existsSync(origen)) return null;

    const extension = path.extname(rutaRelativa) || '.jpg';
    const base = path
        .basename(rutaRelativa, extension)
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48) || 'imagen';
    const nombre = `${prefijo}_${base}${extension}`;
    const destino = path.join(UPLOAD_DIR, nombre);

    if (!fs.existsSync(destino)) {
        fs.copyFileSync(origen, destino);
    }

    return `/uploads/productos/${encodeURIComponent(nombre)}`;
}
// FIN FN: copiarImagen

// INICIO FN: asegurarCategoria
async function asegurarCategoria(conexion, nombre, cache) {
    if (cache.has(nombre)) return cache.get(nombre);

    const [filas] = await conexion.execute(
        'SELECT id_categoria FROM categoria WHERE LOWER(nombre) = LOWER(?) LIMIT 1',
        [nombre]
    );
    if (filas.length) {
        cache.set(nombre, filas[0].id_categoria);
        return filas[0].id_categoria;
    }

    const [creada] = await conexion.execute(
        'INSERT INTO categoria (nombre, estado) VALUES (?, ?)',
        [nombre, 'activo']
    );
    cache.set(nombre, creada.insertId);
    return creada.insertId;
}
// FIN FN: asegurarCategoria

// INICIO FN: asegurarColumna
async function asegurarColumna(conexion, tabla, columna, definicion) {
    const [filas] = await conexion.execute(
        `SELECT COUNT(*) AS total
           FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = ?
            AND COLUMN_NAME = ?`,
        [tabla, columna]
    );
    if (Number(filas[0]?.total || 0) === 0) {
        await conexion.execute(
            `ALTER TABLE \`${tabla}\` ADD COLUMN \`${columna}\` ${definicion}`
        );
        console.log(`➕ Columna creada: ${tabla}.${columna}`);
    }
}
// FIN FN: asegurarColumna

// INICIO FN: main
async function main() {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });

    const catalogoUrl = pathToFileURL(
        path.join(REPO_ROOT, 'frontend', 'src', 'lib', 'catalogoFotos.js')
    ).href;
    const ofertasUrl = pathToFileURL(
        path.join(REPO_ROOT, 'frontend', 'src', 'lib', 'ofertasFotos.js')
    ).href;

    const { PRODUCTOS_FOTOS } = await import(catalogoUrl);
    const { OFERTAS_FOTOS } = await import(ofertasUrl);

    const ofertasPorNombre = new Map(
        OFERTAS_FOTOS.map((oferta) => [normalizar(oferta.producto), oferta])
    );

    const conexion = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD ?? 'root',
        database: process.env.DB_NAME || 'minimercado'
    });

    try {
        await asegurarColumna(
            conexion,
            'producto',
            'descuento',
            'DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER precio_venta'
        );
        await asegurarColumna(
            conexion,
            'producto',
            'alerta_stock_bajo',
            'TINYINT(1) NOT NULL DEFAULT 0 AFTER estado'
        );

        const categorias = new Map();
        let creados = 0;
        let actualizados = 0;
        let imagenes = 0;

        for (let indice = 0; indice < PRODUCTOS_FOTOS.length; indice += 1) {
            const item = PRODUCTOS_FOTOS[indice];
            const nombre = String(item.name || '').trim();
            if (!nombre) continue;

            const oferta = ofertasPorNombre.get(normalizar(nombre)) || null;
            const imagenOrigen = oferta?.img || item.img;
            const prefijo = oferta
                ? `oferta_${String(oferta.id).replace(/[^a-zA-Z0-9]+/g, '_')}`
                : `producto_${String(indice + 1).padStart(3, '0')}`;
            let foto = copiarImagen(imagenOrigen, prefijo);
            if (!foto && imagenOrigen !== item.img) {
                foto = copiarImagen(item.img, prefijo);
            }
            if (foto) imagenes += 1;

            const categoria = await asegurarCategoria(
                conexion,
                String(item.cat || 'Sin categoría'),
                categorias
            );
            const descuento = oferta ? DESCUENTO_OFERTA : 0;

            const [existentes] = await conexion.execute(
                'SELECT id_producto, stock_actual FROM producto WHERE nombre = ? LIMIT 1',
                [nombre]
            );

            let idProducto;
            let stockActual;

            if (existentes.length) {
                idProducto = existentes[0].id_producto;
                stockActual = Number(existentes[0].stock_actual || 0);
                await conexion.execute(
                    `UPDATE producto
                        SET foto_portada = COALESCE(?, foto_portada),
                            descripcion = COALESCE(NULLIF(descripcion, ''), ?),
                            id_categoria = ?,
                            descuento = GREATEST(descuento, ?)
                      WHERE id_producto = ?`,
                    [foto, item.desc || null, categoria, descuento, idProducto]
                );
                actualizados += 1;
            } else {
                stockActual = STOCK_INICIAL;
                const [insertado] = await conexion.execute(
                    `INSERT INTO producto
                        (nombre, descripcion, precio_venta, descuento, stock_actual,
                         estado, foto_portada, id_categoria, alerta_stock_bajo)
                     VALUES (?, ?, ?, ?, ?, 'activo', ?, ?, 0)`,
                    [
                        nombre,
                        item.desc || null,
                        Number(item.price || 0),
                        descuento,
                        stockActual,
                        foto,
                        categoria
                    ]
                );
                idProducto = insertado.insertId;
                creados += 1;
            }

            const [inventario] = await conexion.execute(
                'SELECT id_inventario FROM inventario WHERE id_producto = ? LIMIT 1',
                [idProducto]
            );
            if (inventario.length) {
                await conexion.execute(
                    'UPDATE inventario SET existencia = ? WHERE id_inventario = ?',
                    [stockActual, inventario[0].id_inventario]
                );
            } else {
                await conexion.execute(
                    `INSERT INTO inventario (id_producto, existencia, stock_minimo)
                     VALUES (?, ?, ?)`,
                    [idProducto, stockActual, 15]
                );
            }
        }

        console.log(`✅ Catálogo cargado: ${creados} creados, ${actualizados} actualizados, ${imagenes} imágenes.`);
    } finally {
        await conexion.end();
    }
}
// FIN FN: main

main().catch((error) => {
    console.error('❌ No se pudo cargar el catálogo:', error);
    process.exit(1);
});
// FIN BLOQUE: Carga del catálogo local a MySQL.
