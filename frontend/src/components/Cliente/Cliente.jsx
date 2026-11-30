import { useEffect } from 'react';
import { usePageScript } from '../../hooks/usePageScript';
import html from './Cliente.html?raw';
import script from './Cliente.script.js?raw';
import './Cliente.css';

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
