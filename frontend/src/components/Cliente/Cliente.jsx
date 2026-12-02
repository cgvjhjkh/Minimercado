import { useEffect } from 'react';
import { usePageScript } from '../../hooks/usePageScript';
import { PRODUCTOS_FOTOS } from '../../lib/catalogoFotos';
import { OFERTAS_PRODUCTOS } from '../../lib/ofertasFotos';
import html from './Cliente.html?raw';
import script from './Cliente.script.js?raw';
import './Cliente.css';

// El script clásico no puede importar módulos: se le entrega el catálogo local
// ya generado desde Inicio para no duplicar productos ni rutas.
window.__PRODUCTOS_FOTOS__ = PRODUCTOS_FOTOS;
window.__OFERTAS_PRODUCTOS__ = OFERTAS_PRODUCTOS;

// INICIO FN: Cliente
export default function Cliente() {
  useEffect(() => {
    document.title = "MiMini – Cliente";
  }, []);

  // El script clásico de la pantalla consulta /api/productos por sí mismo,
  // para que el catálogo y las ofertas vengan siempre de MySQL.
  usePageScript(script, "Cliente");

  return <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;
}
// FIN FN: Cliente
