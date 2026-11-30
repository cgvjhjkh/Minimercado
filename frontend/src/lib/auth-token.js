// Módulo de gestión de tokens de autenticación
// Almacena y recupera el JWT y datos de usuario del localStorage

// Guardar token y usuario en localStorage
// INICIO FN: setToken
export function setToken(token) {
  if (token) {
    localStorage.setItem('token', token);
  } else {
    localStorage.removeItem('token');
  }
}
// FIN FN: setToken

// Obtener token de localStorage
// INICIO FN: getToken
export function getToken() {
  return localStorage.getItem('token');
}
// FIN FN: getToken

// Remover token de localStorage
// INICIO FN: removeToken
export function removeToken() {
  localStorage.removeItem('token');
  removeUser();
}
// FIN FN: removeToken

// Guardar usuario en localStorage
// INICIO FN: setUser
export function setUser(user) {
  if (user) {
    localStorage.setItem('usuario', JSON.stringify(user));
  } else {
    localStorage.removeItem('usuario');
  }
}
// FIN FN: setUser

// Obtener usuario de localStorage
// INICIO FN: getUser
export function getUser() {
  const userStr = localStorage.getItem('usuario');
  return userStr ? JSON.parse(userStr) : null;
}
// FIN FN: getUser

// Remover usuario de localStorage
// INICIO FN: removeUser
export function removeUser() {
  localStorage.removeItem('usuario');
}
// FIN FN: removeUser

// Verificar si hay sesión activa
// INICIO FN: hasSession
export function hasSession() {
  return !!getToken() && !!getUser();
}
// FIN FN: hasSession

// Obtener datos completos de la sesión actual
// INICIO FN: getSession
export function getSession() {
  return {
    token: getToken(),
    user: getUser()
  };
}
// FIN FN: getSession

// Inicializar sesión desde los datos del servidor
// INICIO FN: initSession
export function initSession(token, userData) {
  setToken(token);
  setUser(userData);
}
// FIN FN: initSession