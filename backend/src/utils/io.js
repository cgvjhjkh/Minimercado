// Registro global de Socket.IO para que las rutas que no reciben `io` como
// parámetro puedan emitir eventos en tiempo real (por ejemplo, alertas de stock).
let io = null;

// INICIO FN: setIO
function setIO(instancia) {
    io = instancia || null;
}
// FIN FN: setIO

// INICIO FN: getIO
function getIO() {
    return io;
}
// FIN FN: getIO

module.exports = { setIO, getIO };
