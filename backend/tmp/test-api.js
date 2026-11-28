const http = require('http');

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/auth/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': 60
  }
};

const req = http.request(options, (res) => {
  let data = '';
  
  res.on('data', (chunk) => {
    data += chunk;
  });
  
  res.on('end', () => {
    console.log(`Status: ${res.statusCode}`);
    console.log('Response:', data);
  });
});

const body = JSON.stringify({ correo: 'admin@minimercado.com', password: 'admin123' });
console.log('Enviando body:', body);

req.on('error', (e) => {
  console.error('Error:', e.message);
});

req.write(body);
req.end();