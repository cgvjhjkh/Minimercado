import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { io } from 'socket.io-client';
import { getToken } from '../../lib/auth-token';
import './PanelChat.css';

const RAW_BASE = (
  import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3000' : '')
).replace(/\/$/, '');
const API = `${RAW_BASE}/api`;

// INICIO FN: leerUsuario
function leerUsuario() {
  try {
    return JSON.parse(localStorage.getItem('usuario')) || null;
  } catch {
    return null;
  }
}
// FIN FN: leerUsuario

// INICIO FN: cabeceras
const cabeceras = () => ({
  'Content-Type': 'application/json',
  Accept: 'application/json',
  Authorization: `Bearer ${getToken() || ''}`
});
// FIN FN: cabeceras

// INICIO FN: etiquetaRol
const etiquetaRol = (rol) => ({
  cliente: 'Cliente',
  repartidor: 'Repartidor',
  empleado: 'Empleado',
  admin: 'Administración'
}[rol] || 'Usuario');

function fechaLegible(valor) {
  if (!valor) return '';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '';
  return fecha.toLocaleString('es-CO', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
  });
}
// FIN FN: etiquetaRol

// INICIO FN: normalizarMensaje
const normalizarMensaje = (mensaje) => ({
  ...mensaje,
  leido: Boolean(mensaje.leido),
  fecha: mensaje.fecha || mensaje.creado_en
});
// FIN FN: normalizarMensaje

// INICIO FN: PanelChat
export default function PanelChat() {
  const usuario = leerUsuario();
  const idUsuario = Number(usuario?.id_usuario);

  const [abierto, setAbierto] = useState(false);
  const [contactos, setContactos] = useState([]);
  const [activo, setActivo] = useState(null);
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState('');
  const [cargando, setCargando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const raizRef = useRef(null);
  const activoRef = useRef(null);
  const finRef = useRef(null);

  activoRef.current = activo;

  const cargarContactos = useCallback(async () => {
    if (!idUsuario) return;
    try {
      const respuesta = await fetch(`${API}/chat/contactos`, {
        headers: cabeceras()
      });
      const data = await respuesta.json();
      if (!respuesta.ok || data.success === false) {
        throw new Error(data.error || `Error ${respuesta.status}`);
      }
      setContactos(data.contactos || []);
      setError('');
    } catch (err) {
      setError(err.message || 'No se pudieron cargar los contactos');
    }
  }, [idUsuario]);

  useEffect(() => {
    cargarContactos();
  }, [cargarContactos]);

  useEffect(() => {
    if (!idUsuario) return undefined;

    const socket = io(RAW_BASE || window.location.origin, {
      transports: ['websocket', 'polling'],
      auth: { token: getToken() || undefined }
    });

    socket.on('connect', () => {
      socket.emit('join_room', { rol: usuario?.rol, id_usuario: idUsuario });
    });

    socket.on('nuevo_mensaje', (mensaje) => {
      const normalizado = normalizarMensaje(mensaje);
      const actual = activoRef.current;
      const esDeLaConversacion =
        actual &&
        ((normalizado.id_emisor === idUsuario && normalizado.id_receptor === actual.id_usuario) ||
          (normalizado.id_emisor === actual.id_usuario && normalizado.id_receptor === idUsuario));

      if (esDeLaConversacion) {
        setMensajes((lista) => lista.some((m) => m.id_mensaje === normalizado.id_mensaje)
          ? lista
          : [...lista, normalizado]);
      }
      cargarContactos();
    });

    socket.on('mensaje_chat_error', (data) => setError(data?.error || 'No se pudo enviar el mensaje.'));

    return () => socket.disconnect();
  }, [idUsuario, usuario?.rol, cargarContactos]);

  useEffect(() => {
    if (!abierto) return undefined;
    const alHacerClic = (evento) => {
      if (!raizRef.current?.contains(evento.target)) setAbierto(false);
    };
    document.addEventListener('click', alHacerClic);
    return () => document.removeEventListener('click', alHacerClic);
  }, [abierto]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [mensajes]);

  const abrirContacto = async (contacto) => {
    setActivo(contacto);
    setMensajes([]);
    setCargando(true);
    setError('');

    setContactos((lista) => lista.map((item) =>
      item.id_usuario === contacto.id_usuario ? { ...item, no_leidos: 0 } : item
    ));

    try {
      const parametro = contacto.id_pedido ? `?id_pedido=${contacto.id_pedido}` : '';
      const respuesta = await fetch(`${API}/chat/historial/${contacto.id_usuario}${parametro}`, {
        headers: cabeceras()
      });
      const data = await respuesta.json();
      if (!respuesta.ok || data.success === false) {
        throw new Error(data.error || `Error ${respuesta.status}`);
      }
      setMensajes((data.mensajes || []).map(normalizarMensaje));
    } catch (err) {
      setError(err.message || 'No se pudo cargar la conversación');
    } finally {
      setCargando(false);
    }
  };

  const enviar = async (evento) => {
    evento.preventDefault();
    const contenido = texto.trim();
    if (!contenido || !activo || enviando) return;

    setEnviando(true);
    setError('');
    try {
      const respuesta = await fetch(`${API}/chat`, {
        method: 'POST',
        headers: cabeceras(),
        body: JSON.stringify({
          id_receptor: activo.id_usuario,
          id_pedido: activo.id_pedido || null,
          contenido
        })
      });
      const data = await respuesta.json();
      if (!respuesta.ok || data.success === false) {
        throw new Error(data.error || `Error ${respuesta.status}`);
      }
      const mensaje = normalizarMensaje(data.mensaje);
      setMensajes((lista) => lista.some((m) => m.id_mensaje === mensaje.id_mensaje)
        ? lista
        : [...lista, mensaje]);
      setTexto('');
      cargarContactos();
    } catch (err) {
      setError(err.message || 'No se pudo enviar el mensaje');
    } finally {
      setEnviando(false);
    }
  };

  if (!idUsuario) return null;

  const noLeidos = contactos.reduce((total, contacto) => total + Number(contacto.no_leidos || 0), 0);

  return (
    <div className="chat-global" ref={raizRef}>
      <button
        type="button"
        className={`icon-btn chat-boton${abierto ? ' abierto' : ''}`}
        title="Mensajes"
        aria-label="Abrir mensajes"
        aria-expanded={abierto}
        onClick={() => setAbierto((valor) => !valor)}
      >
        <i className="bi bi-chat-dots" />
        {noLeidos > 0 && (
          <span className="badge-dot chat-contador">{noLeidos > 9 ? '9+' : noLeidos}</span>
        )}
      </button>

      {abierto && (
        <div className="chat-panel">
          <div className="chat-cabecera">
            <strong>
              {activo ? (
                <>
                  <button type="button" className="chat-volver" onClick={() => setActivo(null)}>
                    <i className="bi bi-arrow-left" />
                  </button>
                  {activo.nombre_completo}
                </>
              ) : 'Mensajes'}
            </strong>
            {activo && activo.id_pedido && (
              <small>Pedido #{activo.id_pedido}</small>
            )}
          </div>

          {error && <div className="chat-error">{error}</div>}

          {!activo ? (
            <div className="chat-contactos">
              {contactos.length === 0 && (
                <div className="chat-estado">
                  <i className="bi bi-chat-square-dots d-block mb-2" />
                  Aún no tienes contactos disponibles.
                </div>
              )}
              {contactos.map((contacto) => (
                <button
                  type="button"
                  key={contacto.id_usuario}
                  className="chat-contacto"
                  onClick={() => abrirContacto(contacto)}
                >
                  <span className="chat-avatar">{contacto.nombre_completo?.charAt(0) || '?'}</span>
                  <span className="chat-contacto-datos">
                    <span className="chat-contacto-nombre">
                      {contacto.nombre_completo}
                      <small>{etiquetaRol(contacto.rol)}</small>
                    </span>
                    <span className="chat-contacto-preview">
                      {contacto.ultimo_mensaje || (
                        contacto.id_pedido
                          ? `Pedido #${contacto.id_pedido} · ${contacto.pedido_estado || 'asignado'}`
                          : 'Inicia una conversación'
                      )}
                    </span>
                  </span>
                  {contacto.no_leidos > 0 && (
                    <span className="chat-no-leidos">{contacto.no_leidos}</span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="chat-mensajes">
                {cargando && <div className="chat-estado">Cargando conversación…</div>}
                {!cargando && mensajes.length === 0 && (
                  <div className="chat-estado">Escribe el primer mensaje.</div>
                )}
                {mensajes.map((mensaje) => (
                  <div
                    key={mensaje.id_mensaje || `${mensaje.fecha}-${mensaje.contenido}`}
                    className={`chat-burbuja${Number(mensaje.id_emisor) === idUsuario ? ' propia' : ''}`}
                  >
                    <span>{mensaje.contenido}</span>
                    <small>{fechaLegible(mensaje.fecha)}</small>
                  </div>
                ))}
                <div ref={finRef} />
              </div>

              {/* INICIO FORM: chat-formulario */}
              <form className="chat-formulario" onSubmit={enviar}>
                <input
                  type="text"
                  value={texto}
                  maxLength={2000}
                  placeholder="Escribe un mensaje…"
                  onChange={(evento) => setTexto(evento.target.value)}
                  aria-label="Mensaje"
                />
                <button type="submit" disabled={!texto.trim() || enviando}>
                  <i className="bi bi-send-fill" />
                </button>
              </form>
              {/* FIN FORM: chat-formulario */}
            </>
          )}
        </div>
      )}
    </div>
  );
}
// FIN FN: PanelChat
