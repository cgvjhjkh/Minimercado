import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePageScript } from '../../hooks/usePageScript';
import html from './Administrador.html?raw';
import script from './Administrador.script.js?raw';
import './Administrador.css';

// INICIO FN: Administrador
export default function Administrador() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    document.title = 'MiMini – Administrador';
  }, []);

  // Ejecuta la lógica original de la página una vez que el HTML ya está en el DOM.
  usePageScript(script, 'Administrador');

  // Puente: el script clásico pide cambiar de módulo/filtro y React Router
  // actualiza la URL sin recargar la página.
  useEffect(() => {
    window.adminNavegar = (tab, filtro = '') => {
      const params = new URLSearchParams({ tab });
      if (filtro) params.set('filtro', filtro);
      navigate(`/administrador?${params.toString()}`);
    };

    return () => {
      delete window.adminNavegar;
    };
  }, [navigate]);

  // La URL manda: aplica la pestaña y el filtro correspondientes.
  useEffect(() => {
    const tab = searchParams.get('tab') || 'dashboard';
    const filtro = searchParams.get('filtro') || '';
    window.aplicarRutaAdmin?.(tab, filtro);
  }, [searchParams]);

  // Enlaces reales <a data-nav> con navegación SPA (sin recargar).
  useEffect(() => {
    const onClick = (event) => {
      const enlace = event.target.closest('a[data-nav]');
      if (!enlace) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
      navigate(enlace.getAttribute('href'));
    };

    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [navigate]);

  return <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;
}
// FIN FN: Administrador
