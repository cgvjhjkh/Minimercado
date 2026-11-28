import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles/theme.css';
import 'bootstrap-icons/font/bootstrap-icons.css';
import * as bootstrap from 'bootstrap';
import App from './App.jsx';

// Los scripts de las pantallas usan `bootstrap.Modal` como variable global
window.bootstrap = bootstrap;

// Menú lateral de Cliente/Administrador: se despliega en tablet y celular.
window.toggleSidebar = (forzar) => {
  const sidebar = document.querySelector('.sidebar');
  if (!sidebar) return;
  const abierta = sidebar.classList.toggle('sidebar-abierta', forzar);
  document.body.classList.toggle('sidebar-overlay-activo', abierta);
};

document.addEventListener('click', (evento) => {
  if (evento.target.closest('.sidebar .nav-link')) window.toggleSidebar(false);
});

// Sin <StrictMode>: la lógica de las pantallas debe ejecutarse una sola vez por carga
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
