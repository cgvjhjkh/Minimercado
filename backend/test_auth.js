const http = require('http');

const data = JSON.stringify({ correo: 'empleado@mimini.com', contrasena: 'Empleado1234' });

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/auth/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = http.request(options, (res) => {
  let body = '';
  res.on('data', (chunk) => { body += chunk; });
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    console.log('Headers:', JSON.stringify(res.headers));
    console.log('Body:', body);
    try {
      const parsed = JSON.parse(body);
      console.log('Parsed OK:', JSON.stringify(parsed, null, 2));
      process.exit(0);
    } catch (e) {
      console.log('JSON parse error:', e.message);
      process.exit(1);
    }
  });
});

req.on('error', (e) => {
  console.log('Request error:', e.message);
  process.exit(1);
});

req.write(data);
req.end();