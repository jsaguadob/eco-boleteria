// Formulario de compra en dos pasos:
//  1) Registro del cliente (primer nombre, primer apellido, cédula, evento y cantidad).
//  2) Al registrar, se habilita la lista de medios de pago y se confirma la compra.
// La regla de 3 boletas por cédula se consulta al servidor antes de habilitar el paso 2,
// y el servidor la vuelve a validar al confirmar (el navegador nunca es la última palabra).
import { api } from './api.js';
import { limpiarArea, mostrarCompra } from './area.js';
import { METODOS, pesos } from './formato.js';

const LETRAS = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'-]{1,29}$/;
const CEDULA = /^[1-9][0-9]{5,9}$/;

export function crearFormularioCompra({ alComprar }) {
  const form = document.getElementById('form-compra');
  const pasoRegistro = document.getElementById('paso-registro');
  const pasoPago = document.getElementById('paso-pago');
  const campos = {
    nombre: document.getElementById('nombre'),
    apellido: document.getElementById('apellido'),
    cedula: document.getElementById('cedula'),
    eventoId: document.getElementById('evento'),
    cantidad: document.getElementById('cantidad'),
    metodoPago: document.getElementById('metodo-pago'),
  };
  const ayudaCupo = document.getElementById('cupo-cedula');
  const resumen = document.getElementById('resumen-compra');
  const mensaje = document.getElementById('mensaje-compra');
  const btnRegistrar = document.getElementById('btn-registrar');
  const btnConfirmar = document.getElementById('btn-confirmar');
  let eventos = [];

  const datos = () => ({
    nombre: campos.nombre.value.trim(),
    apellido: campos.apellido.value.trim(),
    cedula: campos.cedula.value.replace(/[.\s]/g, ''),
    eventoId: campos.eventoId.value,
    cantidad: Number(campos.cantidad.value),
    metodoPago: campos.metodoPago.value,
  });

  function avisar(texto, tipo = 'error') {
    mensaje.textContent = texto;
    mensaje.className = `mensaje mensaje--${tipo}`;
    mensaje.hidden = !texto;
  }

  function marcarErrores(errores = {}) {
    form.querySelectorAll('[data-error-de]').forEach((el) => {
      const texto = errores[el.dataset.errorDe] ?? '';
      el.textContent = texto;
      campos[el.dataset.errorDe]?.setAttribute('aria-invalid', String(Boolean(texto)));
    });
    const primero = Object.keys(errores)[0];
    if (primero) campos[primero]?.focus();
  }

  function validarRegistro(d) {
    const errores = {};
    if (!LETRAS.test(d.nombre)) errores.nombre = 'Solo el primer nombre, sin espacios.';
    if (!LETRAS.test(d.apellido)) errores.apellido = 'Solo el primer apellido, sin espacios.';
    if (!CEDULA.test(d.cedula)) errores.cedula = 'Entre 6 y 10 dígitos, sin puntos.';
    if (!d.eventoId) errores.eventoId = 'Selecciona un concierto.';
    if (!(d.cantidad >= 1 && d.cantidad <= 3)) errores.cantidad = 'De 1 a 3.';
    return errores;
  }

  function irAPaso(numero, enfocar = true) {
    pasoRegistro.disabled = numero !== 1;
    pasoPago.disabled = numero !== 2;
    form.dataset.paso = String(numero);
    if (enfocar) (numero === 1 ? campos.nombre : campos.metodoPago).focus();
  }

  function actualizarResumen() {
    const d = datos();
    const evento = eventos.find((e) => e.id === d.eventoId);
    if (!evento) { resumen.textContent = ''; return; }
    const metodo = METODOS[d.metodoPago] ? ` con ${METODOS[d.metodoPago].toLowerCase()}` : '';
    resumen.innerHTML = '';
    resumen.append(`${d.nombre} ${d.apellido} · ${d.cantidad} × ${evento.artista}${metodo}. Total: `);
    const total = document.createElement('strong');
    total.textContent = pesos(evento.precio * d.cantidad);
    resumen.append(total);
  }

  async function registrar() {
    avisar('');
    const d = datos();
    const errores = validarRegistro(d);
    marcarErrores(errores);
    if (Object.keys(errores).length) return;

    btnRegistrar.disabled = true;
    try {
      const cupo = await api.cupo(d.cedula);
      ayudaCupo.textContent = `Esta cédula lleva ${cupo.compradas} de ${cupo.maximo} boletas.`;
      if (cupo.disponibles < d.cantidad) {
        marcarErrores({
          cantidad: cupo.disponibles ? `Solo puede comprar ${cupo.disponibles} más.` : 'Ya no puede comprar más.',
        });
        avisar(cupo.disponibles
          ? `La cédula ${d.cedula} solo puede comprar ${cupo.disponibles} boleta(s) más.`
          : `La cédula ${d.cedula} ya compró las ${cupo.maximo} boletas permitidas.`);
        return;
      }
      const evento = eventos.find((e) => e.id === d.eventoId);
      if (evento && evento.aforo - evento.vendidas < d.cantidad) {
        avisar('No hay aforo suficiente para ese concierto.');
        return;
      }
      actualizarResumen();
      irAPaso(2);
    } catch (error) {
      avisar(error.message);
    } finally {
      btnRegistrar.disabled = false;
    }
  }

  async function confirmar(e) {
    e.preventDefault();
    if (form.dataset.paso !== '2') return registrar();
    avisar('');
    const d = datos();
    if (!METODOS[d.metodoPago]) {
      marcarErrores({ metodoPago: 'Elige cómo se pagan las boletas.' });
      return;
    }
    btnConfirmar.disabled = true;
    btnConfirmar.textContent = 'Registrando…';
    try {
      const compra = await api.comprar(d);
      mostrarCompra(compra);
      avisar(`Compra registrada: ${compra.boletas.length} boleta(s) para ${compra.nombre} ${compra.apellido}.`, 'exito');
      form.reset();
      marcarErrores();
      ayudaCupo.textContent = 'Máximo 3 boletas por cédula.';
      resumen.textContent = '';
      irAPaso(1);
      alComprar?.(compra);
    } catch (error) {
      marcarErrores(error.datos?.errores);
      avisar(error.message);
      if (error.datos?.errores || ['TOPE_CEDULA', 'TITULAR_DISTINTO', 'SIN_AFORO'].includes(error.datos?.motivo)) {
        irAPaso(1);
      }
    } finally {
      btnConfirmar.disabled = false;
      btnConfirmar.textContent = 'Confirmar compra';
    }
  }

  btnRegistrar.addEventListener('click', registrar);
  document.getElementById('btn-editar').addEventListener('click', () => { avisar(''); irAPaso(1); });
  campos.metodoPago.addEventListener('change', () => { marcarErrores(); actualizarResumen(); });
  form.addEventListener('submit', confirmar);
  // Al empezar a registrar al siguiente cliente se retira el comprobante del anterior.
  pasoRegistro.addEventListener('input', limpiarArea);
  campos.cedula.addEventListener('input', () => {
    campos.cedula.value = campos.cedula.value.replace(/\D/g, '');
    ayudaCupo.textContent = 'Máximo 3 boletas por cédula.';
  });

  irAPaso(1, false);

  return {
    cargarEventos(lista) {
      eventos = lista;
      const elegido = campos.eventoId.value;
      campos.eventoId.length = 1; // conserva la opción "Selecciona…"
      for (const e of lista) {
        const libres = e.aforo - e.vendidas;
        const op = new Option(`${e.artista} — ${new Date(e.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' })}`, e.id);
        op.disabled = libres <= 0;
        campos.eventoId.add(op);
      }
      campos.eventoId.value = elegido;
    },
    preseleccionar(eventoId) {
      if (form.dataset.paso !== '1') irAPaso(1);
      campos.eventoId.value = eventoId;
      (campos.nombre.value ? campos.cantidad : campos.nombre).focus();
    },
  };
}
