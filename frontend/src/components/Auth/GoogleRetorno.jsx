import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { initSession } from '../../lib/auth-token';
import { PAGINA_POR_ROL } from '../../lib/auth';

// El backend redirige aquí después de Google OAuth con el JWT en la URL.
// Solo guarda la sesión y envía al usuario a su pantalla según el rol.
// INICIO FN: GoogleRetorno
export default function GoogleRetorno() {
  const navigate = useNavigate();
  const [mensaje, setMensaje] = useState('Iniciando sesión con Google…');
  const [error, setError] = useState(false);

  useEffect(() => {
    const parametros = new URLSearchParams(window.location.search);
    const token = parametros.get('token');
    const textoUsuario = parametros.get('usuario');

    if (!token) {
      setMensaje('No se recibió la sesión de Google. Intenta de nuevo desde el inicio.');
      setError(true);
      return;
    }

    try {
      const usuario = textoUsuario ? JSON.parse(textoUsuario) : null;
      if (!usuario) throw new Error('Usuario no recibido');

      initSession(token, usuario);
      window.usuarioActual = usuario;
      setMensaje('¡Bienvenido! Redirigiendo…');
      navigate(PAGINA_POR_ROL[usuario.rol] || '/cliente', { replace: true });
    } catch (err) {
      console.error('Error al guardar la sesión de Google:', err);
      setMensaje('No se pudo completar el inicio de sesión con Google.');
      setError(true);
    }
  }, [navigate]);

  return (
    <main className="container py-5 text-center">
      <div className="card mx-auto shadow-sm" style={{ maxWidth: '420px' }}>
        <div className="card-body p-4">
          <img src="/img/logo.png" alt="Minimercado" style={{ height: '56px' }} className="mb-3" />
          <h1 className="h5 mb-2">{error ? 'Inicio de sesión' : 'Un momento…'}</h1>
          <p className={error ? 'text-danger mb-3' : 'text-muted mb-3'}>{mensaje}</p>
          {error && (
            <a href="/" className="btn btn-success">Volver al inicio</a>
          )}
        </div>
      </div>
    </main>
  );
}
// FIN FN: GoogleRetorno
