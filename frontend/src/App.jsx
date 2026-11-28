import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PAGINA_POR_ROL } from './lib/auth';
<<<<<<< HEAD
import PerfilMenu from './components/Perfil/PerfilMenu.jsx';
import { SocketProvider } from './context/SocketContext';

=======
import { leerSesion } from './lib/api';
import PerfilMenu from './components/Perfil/PerfilMenu.jsx';
import { SocketProvider } from './context/SocketContext';

// Carga perezosa: cada pantalla trae solo su propio CSS
>>>>>>> jeison
const Inicio = lazy(() => import('./components/Inicio/Inicio.jsx'));
const Cliente = lazy(() => import('./components/Cliente/Cliente.jsx'));
const Empleado = lazy(() => import('./components/Empleado/Empleado.jsx'));
const Administrador = lazy(() => import('./components/Administrador/Administrador.jsx'));
const Repartidor = lazy(() => import('./components/Repartidor/Repartidor.jsx'));
<<<<<<< HEAD
const MapaMonitor = lazy(() => import('./components/Repartidor/MapaMonitor.jsx'));

function leerUsuario() {
  try {
    return JSON.parse(localStorage.getItem('usuario'));
  } catch {
    return null;
  }
}

const normalizarRol = (rol) => (rol === 'administrador' ? 'admin' : rol);

function RutaProtegida({ rol, roles, children }) {
  const usuario = leerUsuario();
  if (!usuario) return <Navigate to="/" replace />;
  const rolActual = normalizarRol(usuario.rol);
  const permitidos = (roles || [rol]).map(normalizarRol);
  if (!permitidos.includes(rolActual)) {
    return <Navigate to={PAGINA_POR_ROL[usuario.rol] || '/'} replace />;
  }
  window.usuarioActual = usuario;
  return children;
}

export default function App() {
  const usuario = leerUsuario();
  const rol = usuario ? (usuario.rol === 'administrador' ? 'admin' : usuario.rol) : null;
  const id_usuario = usuario ? usuario.id_usuario : null;

=======
const GoogleRetorno = lazy(() => import('./components/Auth/GoogleRetorno.jsx'));

const normalizarRol = (rol) => (rol === 'administrador' ? 'admin' : rol);

// Guardia de sesión: sin sesión válida -> inicio; con otro rol -> su propia pantalla
function RutaProtegida({ rol, children }) {
  const usuario = leerSesion();
  if (!usuario) return <Navigate to="/" replace />;
  // Contraseña temporal pendiente: el inicio muestra el modal de cambio obligatorio.
  if (usuario.debe_cambiar_contrasena) return <Navigate to="/" replace />;
  if (normalizarRol(usuario.rol) !== rol) {
    return <Navigate to={PAGINA_POR_ROL[usuario.rol] || '/'} replace />;
  }
  window.usuarioActual = usuario; // lo leen los scripts de cada pantalla

  return (
    <>
      {children}
      <PerfilMenu />
    </>
  );
}

// Obtener datos de sesión una vez al inicio
const usuarioInicial = leerSesion();

export default function App() {
>>>>>>> jeison
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Inicio />} />
<<<<<<< HEAD
        <Route path="/cliente" element={<RutaProtegida rol="cliente"><Cliente /></RutaProtegida>} />
        <Route path="/empleado" element={<RutaProtegida rol="empleado"><Empleado /></RutaProtegida>} />
        <Route path="/administrador" element={<RutaProtegida rol="admin"><Administrador /><PerfilMenu /></RutaProtegida>} />
        <Route path="/repartidor" element={<RutaProtegida rol="repartidor"><Repartidor /></RutaProtegida>} />
        <Route path="/repartidor/mapa" element={<RutaProtegida roles={['repartidor', 'admin']}><MapaMonitor /></RutaProtegida>} />

=======
        <Route path="/auth/google/retorno" element={<GoogleRetorno />} />
        <Route path="/cliente" element={<RutaProtegida rol="cliente"><Cliente /></RutaProtegida>} />
        <Route path="/empleado" element={<RutaProtegida rol="empleado"><Empleado /></RutaProtegida>} />
        <Route path="/administrador" element={<RutaProtegida rol="admin"><Administrador /></RutaProtegida>} />
        <Route path="/repartidor" element={<RutaProtegida rol="repartidor"><Repartidor /></RutaProtegida>} />

        {/* Compatibilidad con los enlaces antiguos *.html */}
>>>>>>> jeison
        <Route path="/index.html" element={<Navigate to="/" replace />} />
        <Route path="/cliente.html" element={<Navigate to="/cliente" replace />} />
        <Route path="/empleado.html" element={<Navigate to="/empleado" replace />} />
        <Route path="/administrador.html" element={<Navigate to="/administrador" replace />} />
        <Route path="/repartidor.html" element={<Navigate to="/repartidor" replace />} />
<<<<<<< HEAD
        <Route path="/mapa.html" element={<Navigate to="/repartidor/mapa" replace />} />
=======
>>>>>>> jeison

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}