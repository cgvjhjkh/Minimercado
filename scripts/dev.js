// Arranca backend y frontend juntos sin dependencias externas.
// Uso: npm run dev   (desde la raíz del proyecto)
const { spawn, execSync } = require('child_process');
const path = require('path');
const net = require('net');

const raiz = path.join(__dirname, '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const esWindows = process.platform === 'win32';

const procesos = [
  { nombre: 'backend ', color: '\x1b[36m', args: ['--prefix', 'backend', 'run', 'dev'], puerto: 3000 },
  { nombre: 'frontend', color: '\x1b[35m', args: ['--prefix', 'frontend', 'run', 'dev'], puerto: 5173 }
];

// INICIO FN: puertoLibre
// Comprueba si un puerto TCP puede escucharse (es decir, si está libre).
const puertoLibre = (puerto) =>
  new Promise((resolver) => {
    const servidor = net.createServer();
    servidor.once('error', () => resolver(false));
    servidor.once('listening', () => servidor.close(() => resolver(true)));
    servidor.listen(puerto);
  });
// FIN FN: puertoLibre

// INICIO FN: liberarPuerto
// Si el puerto está ocupado por una ejecución anterior (nodemon, vite o node),
// cierra el árbol de procesos que lo está usando. Solo aplica en Windows.
const liberarPuerto = (puerto) => {
  if (!esWindows) return false;

  let pids = [];
  try {
    const salida = execSync(`netstat -ano -p tcp | findstr ":${puerto}"`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    });
    pids = salida
      .split(/\r?\n/)
      .map((linea) => linea.trim().split(/\s+/))
      .filter((partes) => partes[3] === 'LISTENING' && /^\d+$/.test(partes[partes.length - 1]))
      .map((partes) => partes[partes.length - 1]);
  } catch {
    return false;
  }

  pids = [...new Set(pids)];
  pids.forEach((pid) => {
    try {
      execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
    } catch {
      // El proceso pudo cerrarse solo; continuamos.
    }
  });

  return pids.length > 0;
};
// FIN FN: liberarPuerto

// INICIO FN: detenerHijo
// En Windows, hijo.kill() no mata a los nietos (nodemon -> node, vite).
// taskkill /T cierra todo el árbol para no dejar procesos huérfanos.
const detenerHijo = (hijo) => {
  if (!hijo || hijo.exitCode !== null) return;

  if (esWindows) {
    try {
      execSync(`taskkill /PID ${hijo.pid} /T /F`, { stdio: 'ignore' });
      return;
    } catch {
      // Si taskkill falla, intentamos el cierre normal.
    }
  }

  try {
    hijo.kill();
  } catch {
    // Ya estaba cerrado.
  }
};
// FIN FN: detenerHijo

// INICIO FN: arrancar
const arrancar = async () => {
  for (const proceso of procesos) {
    if (await puertoLibre(proceso.puerto)) continue;

    console.warn(
      `\x1b[33m[aviso]\x1b[0m El puerto ${proceso.puerto} está ocupado. ` +
        'Cerrando la ejecución anterior...'
    );
    liberarPuerto(proceso.puerto);

    if (!(await puertoLibre(proceso.puerto))) {
      console.error(
        `\x1b[31m[error]\x1b[0m No se pudo liberar el puerto ${proceso.puerto}. ` +
          'Ciérralo manualmente y vuelve a intentarlo.'
      );
      process.exit(1);
    }
  }

  const hijos = procesos.map(({ nombre, color, args }) => {
    const hijo = spawn(npm, args, { cwd: raiz, shell: esWindows });

    const escribir = (flujo, datos) => {
      String(datos)
        .split(/\r?\n/)
        .filter((linea) => linea.trim())
        .forEach((linea) => flujo.write(`${color}[${nombre}]\x1b[0m ${linea}\n`));
    };

    hijo.stdout.on('data', (d) => escribir(process.stdout, d));
    hijo.stderr.on('data', (d) => escribir(process.stderr, d));
    hijo.on('exit', (codigo) => {
      escribir(process.stdout, `terminó con código ${codigo}`);
    });

    return hijo;
  });

  // INICIO FN: detener
  const detener = () => {
    hijos.forEach(detenerHijo);
    process.exit(0);
  };
  // FIN FN: detener

  process.on('SIGINT', detener);
  process.on('SIGTERM', detener);
  // Al cerrar la terminal también limpiamos los procesos hijos.
  process.on('exit', () => hijos.forEach(detenerHijo));

  console.log('\x1b[32mMinimercado\x1b[0m');
  console.log('  Backend : http://localhost:3000');
  console.log('  Tienda  : http://localhost:5173');
  console.log('  (Ctrl+C detiene ambos procesos)\n');
};
// FIN FN: arrancar

arrancar();
