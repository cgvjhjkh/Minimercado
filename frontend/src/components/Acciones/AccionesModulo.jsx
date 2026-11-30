import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import CampanitaNotificaciones from '../Notificaciones/CampanitaNotificaciones';
import PanelChat from '../Chat/PanelChat';
import './AccionesModulo.css';

// INICIO FN: leerUsuario
function leerUsuario() {
  try {
    return JSON.parse(localStorage.getItem('usuario')) || null;
  } catch {
    return null;
  }
}
// FIN FN: leerUsuario

// Las pantallas clásicas y el panel de repartidor tienen topbars distintos.
// El menú va al lado izquierdo, donde está el título; notificaciones y chat
// siguen junto a la foto de perfil. Ambos se sincronizan con pantallas lazy.
// INICIO FN: usarContenedoresTopbar
function usarContenedoresTopbar() {
  const [nodos, setNodos] = useState({ menu: null, acciones: null });

  useEffect(() => {
    let temporizador;

    const buscar = () => {
      const barra = document.querySelector('.topbar, .rp-topbar');
      if (!barra) {
        setNodos((anterior) =>
          anterior.menu || anterior.acciones ? { menu: null, acciones: null } : anterior
        );
        return;
      }

      let menu = barra.querySelector(':scope > .acciones-modulo-menu');
      if (!menu) {
        menu = document.createElement('div');
        menu.className = 'acciones-modulo-menu';
        barra.insertBefore(menu, barra.firstChild);
      }

      let acciones = barra.querySelector(':scope > .acciones-modulo');
      if (!acciones) {
        acciones = document.createElement('div');
        acciones.className = 'acciones-modulo';
        const referencia =
          barra.querySelector('.user-pill') || barra.querySelector('.rp-driver-chip');
        if (referencia) barra.insertBefore(acciones, referencia);
        else barra.appendChild(acciones);
      }

      setNodos((anterior) =>
        anterior.menu === menu && anterior.acciones === acciones
          ? anterior
          : { menu, acciones }
      );
    };

    buscar();
    const observer = new MutationObserver(buscar);
    observer.observe(document.body, { childList: true, subtree: true });
    temporizador = window.setInterval(buscar, 400);

    return () => {
      observer.disconnect();
      window.clearInterval(temporizador);
    };
  }, []);

  return nodos;
}
// FIN FN: usarContenedoresTopbar

// INICIO FN: clicarBotonRepartidor
function clicarBotonRepartidor(titulo) {
  const botones = document.querySelectorAll('.rp-icon-btn');
  const boton = [...botones].find((elemento) => elemento.title === titulo);
  boton?.click();
}
// FIN FN: clicarBotonRepartidor

// INICIO FN: seleccionarPestanaRepartidor
function seleccionarPestanaRepartidor(texto) {
  const pestanas = document.querySelectorAll('.rp-tab');
  const pestana = [...pestanas].find((elemento) => elemento.textContent.includes(texto));
  pestana?.click();
}
// FIN FN: seleccionarPestanaRepartidor

// INICIO FN: AccionesModulo
export default function AccionesModulo() {
  const ubicacion = useLocation();
  const { menu: nodoMenu, acciones: nodoAcciones } = usarContenedoresTopbar();
  const usuario = leerUsuario();
  const rol = usuario?.rol === 'administrador' ? 'admin' : usuario?.rol;
  const esRepartidor = ubicacion.pathname === '/repartidor';

  useEffect(() => {
    window.toggleSidebar(false);
  }, [ubicacion.pathname]);

  const cerrarDrawer = () => window.toggleSidebar(false);
  const alternarMenu = () => {
    if (esRepartidor) window.toggleSidebar('repartidor');
    else window.toggleSidebar();
  };

  return (
    <>
      {nodoMenu && createPortal(
        <div
          className={`hamburger d-md-none hamburger-global${esRepartidor ? ' rp-hamburger' : ''}`}
          data-sidebar-toggle
          role="button"
          tabIndex={0}
          aria-label="Abrir menú"
          onClick={alternarMenu}
          onKeyDown={(evento) => {
            if (evento.key === 'Enter' || evento.key === ' ') {
              evento.preventDefault();
              alternarMenu();
            }
          }}
        >
          <span /><span /><span />
        </div>,
        nodoMenu
      )}

      {nodoAcciones && createPortal(
        <div className="acciones-modulo-contenido">
          <CampanitaNotificaciones rol={rol} />
          <PanelChat />
        </div>,
        nodoAcciones
      )}

      {esRepartidor && createPortal(
        <nav className="sidebar modulo-drawer" aria-label="Menú del repartidor">
          <div className="brand">
            <div className="d-flex align-items-center gap-2 mb-1">
              <div className="modulo-drawer-icono">
                <i className="bi bi-bicycle" />
              </div>
              <div><h5>MiMini</h5><small>Panel Repartidor</small></div>
            </div>
          </div>

          <div className="py-3 flex-grow-1">
            <button
              type="button"
              className="nav-link"
              onClick={() => {
                seleccionarPestanaRepartidor('Asignados');
                cerrarDrawer();
              }}
            >
              <i className="bi bi-box-seam" /> Pedidos asignados
            </button>
            <button
              type="button"
              className="nav-link"
              onClick={() => {
                seleccionarPestanaRepartidor('Historial');
                cerrarDrawer();
              }}
            >
              <i className="bi bi-clock-history" /> Historial
            </button>
            <button
              type="button"
              className="nav-link"
              onClick={() => {
                clicarBotonRepartidor('Sincronizar pedidos');
                cerrarDrawer();
              }}
            >
              <i className="bi bi-arrow-repeat" /> Sincronizar pedidos
            </button>
            <button
              type="button"
              className="nav-link"
              onClick={() => {
                clicarBotonRepartidor('Mi perfil');
                cerrarDrawer();
              }}
            >
              <i className="bi bi-person-gear" /> Mi perfil
            </button>
            <a
              className="nav-link"
              href="/repartidor/mapa"
              target="_blank"
              rel="noreferrer"
              onClick={cerrarDrawer}
            >
              <i className="bi bi-map" /> Mapa en pantalla completa
            </a>
          </div>

          <div className="p-2 pb-4">
            <button
              type="button"
              className="nav-link"
              onClick={() => {
                clicarBotonRepartidor('Cerrar sesión');
                cerrarDrawer();
              }}
            >
              <i className="bi bi-box-arrow-right" /> Cerrar Sesión
            </button>
          </div>
        </nav>,
        document.body
      )}
    </>
  );
}
// FIN FN: AccionesModulo
