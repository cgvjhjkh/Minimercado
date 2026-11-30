import React, { useState, useEffect } from 'react';
import {
  Container,
  Table,
  TableRow,
  TableCell,
  TableHead,
  Badge,
  Button,
  Alert,
} from 'react-bootstrap';
import { authFetch } from '../../lib/api';

// INICIO FN: GestionUsuarios
const GestionUsuarios = () => {
  const [usuarios, setUsuarios] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Cargar usuarios al montar el componente
  useEffect(() => {
    cargarUsuarios();
  }, []);

  const cargarUsuarios = async () => {
    setLoading(true);
    setError('');

    try {
      const res = await authFetch('/api/admin/usuarios');
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Error desconocido');
      }

      setUsuarios(data.usuarios || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error('Error cargando usuarios:', err);
      setError(err.message || 'No se pudieron cargar los usuarios');
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Container>
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Cargando...</span>
          </div>
          <p className="mt-3">Cargando usuarios...</p>
        </div>
      </Container>
    );
  }

  if (error) {
    return (
      <Container>
        <Alert variant="info">
          <strong>Error:</strong> {error}
        </Alert>
      </Container>
    );
  }

  return (
    <Container>
      <h2>Gestión de Usuarios</h2>

      {/* Contador total */}
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h4>Total usuarios registrados: <Badge variant="primary">{total}</Badge></h4>
        <small className="text-muted">Base de datos MySQL Workbench</small>
      </div>

      <Table bordered>
        <TableHead>
          <TableRow>
            <TableCell>ID</TableCell>
            <TableCell>Nombre</TableCell>
            <TableCell>Correo</TableCell>
            <TableCell>Rol</TableCell>
            <TableCell>Teléfono</TableCell>
            <TableCell style={{ width: '120px' }}>Acciones</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {usuarios.length === 0 ? (
            <TableRow>
              <TableCell colSpan="6" className="text-center text-muted">
                No hay usuarios registrados
              </TableCell>
            </TableRow>
          ) : (
            usuarios.map((user) => (
              <TableRow key={user.id}>
                <TableCell>{user.id}</TableCell>
                <TableCell>{user.nombre}</TableCell>
                <TableCell>{user.email}</TableCell>
                <TableCell>
                  <Badge
                    style={
                      user.rol === 'admin'
                        ? { backgroundColor: 'var(--color-acento)', color: 'var(--color-negro)' }
                        : user.rol === 'empleado'
                          ? { backgroundColor: 'var(--color-acento)', color: 'var(--color-negro)' }
                          : { backgroundColor: 'var(--color-primario)', color: 'var(--color-blanco)' }
                    }
                  >
                    {user.rol}
                  </Badge>
                </TableCell>
                <TableCell>{user.telefono || '—'}</TableCell>
                <TableCell>
                  <Button
                    size="sm"
                    variant="outline-primary"
                    onClick={() => editarUsuario(user)
                    }
                  >
                    <i className="bi bi-pencil"></i> Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline-dark"
                    style={{ color: 'var(--color-negro)' }}
                    onClick={() => eliminarUsuario(user.id)
                    }
                  >
                    <i className="bi bi-trash"></i> Eliminar
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </Container>
  );
};
// FIN FN: GestionUsuarios

export default GestionUsuarios;