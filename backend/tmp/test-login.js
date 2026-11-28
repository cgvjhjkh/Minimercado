const http = require('http');

// Opción 1: Login
const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/auth/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': 52
  }
};

const req = http.request(options, (res) => {
  let data = '';
  
  res.on('data', (chunk) => {
    data += chunk;
  });
  
  res.on('end', () => {
    console.log('Status:', res.statusCode);
    console.log('Response:', data);
    
    // Si hay token, probar el endpoint /me
    if (data && data.includes('token')) {
      const token = JSON.parse(data).token;
      console.log('\n--- Probar endpoint /me ---');
      
      const meOptions = {
        hostname: 'localhost',
        port: 3000,
        path: '/me',
        method: 'GET',
        headers: {
          'Authorization': 'Bearer ' + token
        }
      };
      
      const meReq = http.request(meOptions, (meRes) => {
        let meData = '';
        meRes.on('data', (chunk) => {
          meData += chunk;
        });
        meRes.on('end', () => {
          console.log('Me Status:', meRes.statusCode);
          console.log('Me Response:', meData);
        });
      });
      
       meReq.on('error', (e) => {
         console.error('Error al consultar /me:', e.message);
       });
       
       meReq.write();
    }
  });
});

const body = JSON.stringify({ correo: 'admin@minimercado.com', password: 'admin123' });
console.log('Enviando login...');
req.write(req.end());
console.log('Body:', body);