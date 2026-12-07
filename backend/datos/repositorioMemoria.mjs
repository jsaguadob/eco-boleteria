// Repositorio en memoria: SOLO para desarrollo local sin base de datos (ECO_LOCAL=1).
// Implementa la misma interfaz que el de PostgreSQL y aplica las mismas reglas de dominio.
import { EVENTOS_INICIALES, OPERADOR_INICIAL } from '../dominio/catalogo.mjs';
import { generarCodigos } from '../dominio/boletas.mjs';
import { verificarEvento, verificarTopeYTitular } from '../dominio/reglas.mjs';
import { hashClave } from '../seguridad/claves.mjs';

export function crearRepositorioMemoria() {
  const operadores = new Map([[OPERADOR_INICIAL.usuario, {
    usuario: OPERADOR_INICIAL.usuario, claveHash: hashClave(OPERADOR_INICIAL.clave), nombre: OPERADOR_INICIAL.nombre,
  }]]);
  const eventos = EVENTOS_INICIALES.map((e) => ({ ...e, paleta: e.paleta.split(',') }));
  const clientes = new Map();
  const compras = [];
  let secuencia = 0;

  const vendidas = (eventoId) => compras.filter((c) => c.evento.id === eventoId).reduce((s, c) => s + c.cantidad, 0);
  const compradas = (cedula) => compras.filter((c) => c.cedula === cedula).reduce((s, c) => s + c.cantidad, 0);
  const conVentas = (e) => ({ ...e, fecha: new Date(e.fecha).toISOString(), vendidas: vendidas(e.id) });

  return {
    tipo: 'memoria',

    async buscarOperador(usuario) {
      return operadores.get(usuario) ?? null;
    },

    async listarEventos() {
      return eventos.map(conVentas).sort((a, b) => a.fecha.localeCompare(b.fecha));
    },

    async cupoCedula(cedula) {
      return { compradas: compradas(cedula), titular: clientes.get(cedula) ?? null };
    },

    async comprasDeCedula(cedula) {
      return {
        titular: clientes.get(cedula) ?? null,
        compras: compras.filter((c) => c.cedula === cedula).reverse(),
      };
    },

    async registrarCompra(solicitud, operador) {
      const base = eventos.find((e) => e.id === solicitud.eventoId);
      const evento = base ? conVentas(base) : null;
      verificarEvento(evento, solicitud.cantidad);
      const titular = clientes.get(solicitud.cedula) ?? null;
      verificarTopeYTitular({ titular, compradas: compradas(solicitud.cedula), solicitud });

      if (!titular) clientes.set(solicitud.cedula, { nombre: solicitud.nombre, apellido: solicitud.apellido });
      const t = clientes.get(solicitud.cedula);
      const compra = {
        id: ++secuencia,
        cedula: solicitud.cedula,
        nombre: t.nombre,
        apellido: t.apellido,
        cantidad: solicitud.cantidad,
        metodoPago: solicitud.metodoPago,
        total: evento.precio * solicitud.cantidad,
        operador,
        creadaEn: new Date().toISOString(),
        evento: { id: evento.id, artista: evento.artista, titulo: evento.titulo, lugar: evento.lugar, fecha: evento.fecha },
        boletas: generarCodigos(solicitud.cantidad).sort(),
      };
      compras.push(compra);
      return compra;
    },
  };
}
