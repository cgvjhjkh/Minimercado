const http = require('http');

const data = JSON.stringify({ correo: 'admin@minimercado.com', contrasena: 'admin123' });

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
  
  res.on('data', (chunk) => {
    body += chunk;
  });
  
  res.on('end', () => {
    console.log(`STATUS: ${res.statusCode}`);
    console.log(`BODY: ${body}`);
    
    if (res.statusCode === 200) {
      const result = JSON.parse(body);
      if (result.token) {
        console.log('\n✅ Login exitoso! Token obtenido.');
        
        // Probar /me con el token
        const meOptions = {
          hostname: 'localhost',
          port: 3000,
          path: '/me',
          method: 'GET',
          headers: {
            'Authorization': 'Bearer ' + result.token
          }
        };
        
        const meReq = http.request(meOptions, (meRes) => {
          let meBody = '';
          meRes.on('data', (chunk) => {
            meBody += chunk;
          });
          meRes.on('end', () => {
            console.log(`\nSTATUS /me: ${meRes.statusCode}`);
            console.log(`BODY /me: ${meBody}`);
            
            if (meRes.statusCode === 200) {
              const meData = JSON.parse(meBody);
              console.log(`\n✅ Usuario: ${meData.usuario.nombre_completo} (${meData.usuario.rol})`);
              console.log(`   Correo: ${meData.usuario.correo}`);
              if (meData.usuario.foto_perfil) {
                console.log(`   Foto: ${meData.usuario.foto_perfil}`);
              }
            }
          });
        });
        
        meReq.on('error', (e) => {
          console.error('❌ Error /me:', e.message);
        });
        
        meReq.write();
      }
    } else if (res.statusCode === 401) {
      console.log('\n❌ Error 401: Correo o contraseña incorrectos');
    }
    
    req.destroy();
  });
});

req.on('error', (e) => {
  console.error(`❌ Error de conexión: ${e.message}`);
});

console.log('Enviando login...');
req.write(data);
req.end();