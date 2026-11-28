const { executeQuery } = require('../middleware/db');

async function main() {
  try {
    console.log('=== TABLA cupon - ESTRUCTURA ===');
    const [cols] = await executeQuery('DESCRIBE cupon');
    cols.forEach(x => console.log(x.Field + ': ' + x.Type));
    
    console.log('\n=== TABLA cupon - DATOS ===');
    const [rows] = await executeQuery('SELECT * FROM cupon');
    console.log('Total filas:', rows.length);
    rows.forEach(x => console.log('ID:', x.id_cupon, '| Codigo:', x.codigo, '| Descuento:', x.descuento, '| Activo:', x.activo));
  } catch (error) {
    console.error('Error:', error.message);
  }
}

main();