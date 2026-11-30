import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles/theme.css';
import './styles/responsive.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import * as bootstrap from 'bootstrap';
import App from './App.jsx';

// Los scripts de las pantallas usan `bootstrap.Modal` como variable global
window.bootstrap = bootstrap;

// Menú lateral de Cliente/Administrador/Empleado/Repartidor: se despliega en tablet y celular.
window.toggleSidebar = (forzar) => {
  const sidebar = document.querySelector('.sidebar');
  if (!sidebar) return false;

  // Los módulos antiguos pasan su nombre ('admin', 'cliente', ...): eso debe
  // alternar el estado, no forzar la apertura.
  const abierta = typeof forzar === 'boolean'
    ? forzar
    : !sidebar.classList.contains('sidebar-abierta');

  sidebar.classList.toggle('sidebar-abierta', abierta);
  document.body.classList.toggle('sidebar-overlay-activo', abierta);
  return abierta;
};

document.addEventListener('click', (evento) => {
  if (evento.target.closest('.hamburger, [data-sidebar-toggle]')) return;

  if (evento.target.closest('.sidebar .nav-link, .modulo-drawer button')) {
    window.toggleSidebar(false);
    return;
  }

  if (
    document.body.classList.contains('sidebar-overlay-activo') &&
    !evento.target.closest('.sidebar')
  ) {
    window.toggleSidebar(false);
  }
});

// Sin <StrictMode>: la lógica de las pantallas debe ejecutarse una sola vez por carga
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
