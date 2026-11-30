import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PAGINA_POR_ROL } from './lib/auth';
import { leerSesion } from './lib/api';
import PerfilMenu from './components/Perfil/PerfilMenu.jsx';
import AccionesModulo from './components/Acciones/AccionesModulo.jsx';
import { SocketProvider } from './context/SocketContext';

// Carga perezosa: cada pantalla trae solo su propio CSS
// INICIO FN: Inicio
const Inicio = lazy(() => import('./components/Inicio/Inicio.jsx'));
// FIN FN: Inicio
// INICIO FN: Cliente
const Cliente = lazy(() => import('./components/Cliente/Cliente.jsx'));
// FIN FN: Cliente
// INICIO FN: Empleado
const Empleado = lazy(() => import('./components/Empleado/Empleado.jsx'));
// FIN FN: Empleado
// INICIO FN: Administrador
const Administrador = lazy(() => import('./components/Administrador/Administrador.jsx'));
// FIN FN: Administrador
// INICIO FN: Repartidor
const Repartidor = lazy(() => import('./components/Repartidor/Repartidor.jsx'));
// FIN FN: Repartidor
// INICIO FN: MapaMonitor
const MapaMonitor = lazy(() => import('./components/Repartidor/MapaMonitor.jsx'));
// FIN FN: MapaMonitor
// INICIO FN: GoogleRetorno
const GoogleRetorno = lazy(() => import('./components/Auth/GoogleRetorno.jsx'));
// FIN FN: GoogleRetorno

// INICIO FN: normalizarRol
const normalizarRol = (rol) => (rol === 'administrador' ? 'admin' : rol);
// FIN FN: normalizarRol

// Guardia de sesión: sin sesión válida -> inicio; con otro rol -> su propia pantalla
// INICIO FN: RutaProtegida
function RutaProtegida({ rol, roles, children }) {
  const usuario = leerSesion();
  if (!usuario) return <Navigate to="/" replace />;
  // Contraseña temporal pendiente: el inicio muestra el modal de cambio obligatorio.
  if (usuario.debe_cambiar_contrasena) return <Navigate to="/" replace />;

  const permitidos = (roles || [rol]).map(normalizarRol);
  if (!permitidos.includes(normalizarRol(usuario.rol))) {
    return <Navigate to={PAGINA_POR_ROL[usuario.rol] || '/'} replace />;
  }

  window.usuarioActual = usuario; // lo leen los scripts de cada pantalla

  return (
    <>
      {children}
      <AccionesModulo />
      <PerfilMenu />
    </>
  );
}
// FIN FN: RutaProtegida

// INICIO FN: App
export default function App() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/auth/google/retorno" element={<GoogleRetorno />} />
        <Route path="/cliente" element={<RutaProtegida rol="cliente"><Cliente /></RutaProtegida>} />
        <Route path="/empleado" element={<RutaProtegida rol="empleado"><Empleado /></RutaProtegida>} />
        <Route path="/administrador" element={<RutaProtegida rol="admin"><Administrador /></RutaProtegida>} />
        <Route path="/repartidor" element={<RutaProtegida rol="repartidor"><Repartidor /></RutaProtegida>} />
        <Route path="/repartidor/mapa" element={<RutaProtegida roles={['repartidor', 'admin']}><MapaMonitor /></RutaProtegida>} />

        {/* Compatibilidad con los enlaces antiguos *.html */}
        <Route path="/index.html" element={<Navigate to="/" replace />} />
        <Route path="/cliente.html" element={<Navigate to="/cliente" replace />} />
        <Route path="/empleado.html" element={<Navigate to="/empleado" replace />} />
        <Route path="/administrador.html" element={<Navigate to="/administrador" replace />} />
        <Route path="/repartidor.html" element={<Navigate to="/repartidor" replace />} />
        <Route path="/mapa.html" element={<Navigate to="/repartidor/mapa" replace />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
// FIN FN: App
