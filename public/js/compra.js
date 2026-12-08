// Formulario de compra en tres pasos, como una boletería real:
//  1) Datos del comprador (el operario los escribe; un cliente los trae de su cuenta).
//  2) Concierto, localidad y sillas en el mapa → «Reservar por 15 minutos».
//  3) Con la reserva activa corre el reloj; se elige el medio de pago y se confirma.
// El servidor es la última palabra: valida tope por cédula, sillas libres y vencimiento.
import { api } from './api.js';
import { cargarMisCompras, enmascararCedula, limpiarArea, mostrarCompra } from './area.js';
import { escapar, METODOS, pesos } from './formato.js';
import { crearMapa } from './mapa.js';
import { nombreSilla, palcoDeSilla, SILLAS_POR_PALCO } from './plano.js';

const LETRAS = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ'-]{1,29}$/;
const CEDULA = /^[1-9][0-9]{5,9}$/;

export function crearFormularioCompra({ perfil, alCambiarVentas }) {
  const esCliente = perfil.rol === 'cliente';
  const $ = (id) => document.getElementById(id);
  const form = $('form-compra');
  const pasoRegistro = $('paso-registro');
  const pasoPago = $('paso-pago');
  const campos = {
    nombre: $('nombre'), apellido: $('apellido'), cedula: $('cedula'),
    eventoId: $('evento'), cantidad: $('cantidad'), metodoPago: $('metodo-pago'),
  };
  const mensaje = $('mensaje-compra');
  const btnReservar = $('btn-registrar');
  const btnConfirmar = $('btn-confirmar');
  const localidades = $('localidades');
  const contenedorMapa = $('mapa');
  const seleccionTexto = $('seleccion');
  const campoCantidad = $('campo-cantidad');
  const temporizador = $('temporizador');
  const tiempoRestante = $('tiempo-restante');
  const resumen = $('resumen-compra');

  let eventos = [];
  let zonaElegida = 'general';
  let reserva = null;
  let reloj = null;
  let disponiblesCliente = 3;
  let comprasCliente = { porEvento: [], maximo: 3 }; // «Mis compras»: el tope se mira por concierto

  const mapa = crearMapa(contenedorMapa, {
    alCambiar: ({ zona, limite }) => {
      if (limite === 'palco') {
        avisar('El palco completo (4 boletas) solo lo puede comprar una cédula que todavía no tiene boletas.');
        return;
      }
      if (limite) {
        avisar(`Puedes elegir máximo ${Math.min(3, disponiblesCliente)} silla(s).`);
        return;
      }
      zonaElegida = zona ?? zonaElegida;
      marcarErrores();
      pintarLocalidades();
      actualizarSeleccion();
    },
  });

  // ---- Modo cliente: datos fijos de la cuenta ----
  if (esCliente) {
    $('datos-operario').remove();
    campos.nombre = campos.apellido = campos.cedula = null;
    $('datos-cliente').hidden = false;
    $('comprador-nombre').textContent = `${perfil.nombre} ${perfil.apellido}`;
    $('comprador-cedula').textContent = `CC ${enmascararCedula(perfil.cedula)}`;
  }

  const eventoActual = () => eventos.find((e) => e.id === campos.eventoId.value);
  const zonaActual = () => eventoActual()?.zonas.find((z) => z.id === zonaElegida);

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

  function pintarLocalidades() {
    const ev = eventoActual();
    localidades.innerHTML = ev ? ev.zonas.map((z) => {
      const palco = z.id === 'palco';
      const libres = palco ? Math.floor(z.disponibles / SILLAS_POR_PALCO) : z.disponibles;
      const detalle = palco ? `${libres} palco${libres === 1 ? '' : 's'} libre${libres === 1 ? '' : 's'} · ${SILLAS_POR_PALCO} sillas` : `${libres.toLocaleString('es-CO')} disponibles`;
      return `
      <button type="button" class="localidad localidad--${z.id}" data-zona="${z.id}" aria-pressed="${z.id === zonaElegida}"
        ${libres <= 0 ? 'disabled' : ''}>
        <span class="localidad__nombre">${palco ? 'Palco completo' : escapar(z.nombre)}</span>
        <strong class="localidad__precio">${pesos(palco ? z.precio * SILLAS_POR_PALCO : z.precio)}</strong>
        <small>${libres <= 0 ? 'Agotada' : detalle}</small>
      </button>`;
    }).join('') : '';
    campoCantidad.hidden = zonaElegida !== 'general';
  }

  const cantidadElegida = () => (zonaElegida === 'general' ? Number(campos.cantidad.value) : mapa.seleccion().sillas.length);

  function actualizarSeleccion() {
    const z = zonaActual();
    seleccionTexto.textContent = '';
    if (!z) return;
    const sillas = mapa.seleccion().sillas;
    if (z.id === 'palco' && !sillas.length) {
      seleccionTexto.textContent = `Palco: toca un palco en el mapa. Se vende completo: ${SILLAS_POR_PALCO} sillas por ${pesos(z.precio * SILLAS_POR_PALCO)}.`;
      return;
    }
    if (z.numerada && !sillas.length) {
      seleccionTexto.textContent = `${z.nombre}: toca las sillas en el mapa (${pesos(z.precio)} c/u).`;
      return;
    }
    const n = cantidadElegida();
    const detalle = z.id === 'palco'
      ? `palco ${palcoDeSilla(sillas[0])} completo, ${n} sillas`
      : z.numerada ? sillas.map(nombreSilla).join(' · ') : `${n} boleta${n > 1 ? 's' : ''} de pie`;
    seleccionTexto.append(`${z.nombre} — ${detalle}. Total: `);
    const total = document.createElement('strong');
    total.textContent = pesos(z.precio * n);
    seleccionTexto.append(total);
  }

  async function cargarSillas() {
    const ev = eventoActual();
    contenedorMapa.hidden = !ev;
    if (!ev) {
      localidades.innerHTML = '';
      actualizarSeleccion();
      return;
    }
    const { ocupadas } = await api.sillas(ev.id);
    mapa.cargar({ zonas: ev.zonas, ocupadas });
    pintarLocalidades();
    actualizarSeleccion();
  }

  function irAPaso(numero, enfocar = true) {
    pasoRegistro.disabled = numero !== 1;
    pasoPago.disabled = numero !== 2;
    form.dataset.paso = String(numero);
    if (enfocar) (numero === 1 ? (campos.nombre ?? campos.eventoId) : campos.metodoPago).focus();
  }

  // ---- Reloj de 15 minutos ----
  function detenerReloj() {
    clearInterval(reloj);
    reloj = null;
    temporizador.hidden = true;
  }

  function iniciarReloj(segundos) {
    detenerReloj();
    const fin = Date.now() + segundos * 1000;
    temporizador.hidden = false;
    const pintar = () => {
      const quedan = Math.max(0, Math.round((fin - Date.now()) / 1000));
      tiempoRestante.textContent = `${String(Math.floor(quedan / 60)).padStart(2, '0')}:${String(quedan % 60).padStart(2, '0')}`;
      temporizador.classList.toggle('temporizador--urgente', quedan <= 120);
      if (quedan === 0) vencer();
    };
    pintar();
    reloj = setInterval(pintar, 1000);
  }

  async function vencer() {
    detenerReloj();
    reserva = null;
    irAPaso(1, false);
    avisar('Tu reserva venció: pasaron los 15 minutos y las sillas quedaron libres. Elige de nuevo.');
    await recargar();
  }

  // ---- Paso 1 → reservar ----
  function validarDatos() {
    const errores = {};
    if (!esCliente) {
      if (!LETRAS.test(campos.nombre.value.trim())) errores.nombre = 'Solo el primer nombre, sin espacios.';
      if (!LETRAS.test(campos.apellido.value.trim())) errores.apellido = 'Solo el primer apellido, sin espacios.';
      if (!CEDULA.test(campos.cedula.value)) errores.cedula = 'Entre 6 y 10 dígitos, sin puntos.';
    }
    if (!campos.eventoId.value) errores.eventoId = 'Selecciona un concierto.';
    else if (zonaElegida !== 'general' && !mapa.seleccion().sillas.length) {
      errores.sillas = zonaElegida === 'palco' ? 'Toca en el mapa el palco que quieres.' : 'Toca en el mapa las sillas que quieres.';
    }
    return errores;
  }

  async function reservar() {
    avisar('');
    const errores = validarDatos();
    marcarErrores(errores);
    if (Object.keys(errores).length) return;

    const cuerpo = {
      eventoId: campos.eventoId.value,
      zona: zonaElegida,
      sillas: zonaElegida === 'general' ? [] : mapa.seleccion().sillas,
      cantidad: cantidadElegida(),
    };
    if (!esCliente) {
      Object.assign(cuerpo, { nombre: campos.nombre.value.trim(), apellido: campos.apellido.value.trim(), cedula: campos.cedula.value });
    }

    btnReservar.disabled = true;
    try {
      reserva = await api.reservar(cuerpo);
      const sillas = reserva.sillas.length ? ` (${reserva.sillas.map(nombreSilla).join(' · ')})` : '';
      resumen.textContent = `${reserva.nombre} ${reserva.apellido} · ${reserva.cantidad} × ${reserva.zonaNombre} para ${reserva.artista}${sillas}. Total: `;
      const total = document.createElement('strong');
      total.textContent = pesos(reserva.total);
      resumen.append(total);
      iniciarReloj(reserva.segundosRestantes);
      irAPaso(2);
    } catch (error) {
      marcarErrores(error.datos?.errores);
      avisar(error.message);
      if (error.datos?.motivo === 'SILLA_OCUPADA') await cargarSillas();
    } finally {
      btnReservar.disabled = false;
    }
  }

  // ---- Paso 2 → confirmar o cancelar ----
  async function confirmar(e) {
    e.preventDefault();
    if (form.dataset.paso !== '2') return reservar();
    avisar('');
    if (!METODOS[campos.metodoPago.value]) {
      marcarErrores({ metodoPago: 'Elige cómo se pagan las boletas.' });
      return;
    }
    btnConfirmar.disabled = true;
    btnConfirmar.textContent = 'Registrando…';
    try {
      const compra = await api.confirmar(reserva.id, campos.metodoPago.value);
      detenerReloj();
      reserva = null;
      reiniciarFormulario();
      avisar(`Compra registrada: ${compra.boletas.length} boleta(s) para ${compra.nombre} ${compra.apellido}.`, 'exito');
      if (esCliente) fijarCupoCliente(await cargarMisCompras());
      else mostrarCompra(compra);
      await recargar();
    } catch (error) {
      avisar(error.message);
      if ([404, 409, 410].includes(error.estado)) {
        detenerReloj();
        reserva = null;
        irAPaso(1, false);
        await recargar();
      }
    } finally {
      btnConfirmar.disabled = false;
      btnConfirmar.textContent = 'Confirmar compra';
    }
  }

  async function cancelar() {
    if (reserva) await api.cancelar(reserva.id).catch(() => {});
    detenerReloj();
    reserva = null;
    irAPaso(1);
    avisar('Reserva cancelada: las sillas quedaron libres.', 'exito');
    await recargar();
  }

  function reiniciarFormulario() {
    const evento = campos.eventoId.value;
    form.reset();
    campos.eventoId.value = evento;
    marcarErrores();
    resumen.textContent = '';
    zonaElegida = 'general';
    mapa.limpiar();
    irAPaso(1, false);
  }

  function fijarCupoCliente(resumenCompras) {
    comprasCliente = resumenCompras;
    actualizarCupoCliente();
  }

  /** El cupo del cliente depende del concierto elegido: hasta 3 boletas por concierto, o un palco. */
  function actualizarCupoCliente() {
    if (!esCliente) return;
    const ev = eventoActual();
    const maximo = comprasCliente.maximo ?? 3;
    const compradas = ev ? (comprasCliente.porEvento.find((p) => p.eventoId === ev.id)?.compradas ?? 0) : 0;
    disponiblesCliente = Math.max(0, maximo - compradas);
    mapa.fijarMaximo(Math.min(maximo, disponiblesCliente));
    mapa.permitirPalco(compradas === 0);
    let texto;
    if (!ev) texto = 'Puedes comprar hasta 3 boletas por concierto, o un palco completo de 4.';
    else if (compradas === 0) texto = `Para ${ev.artista} puedes comprar hasta 3 boletas, o un palco completo de 4.`;
    else if (compradas > maximo) texto = `Ya compraste un palco completo para ${ev.artista}.`;
    else if (disponiblesCliente > 0) texto = `Para ${ev.artista} puedes comprar ${disponiblesCliente} boleta(s) más.`;
    else texto = `Ya compraste las 3 boletas permitidas para ${ev.artista}.`;
    $('comprador-cupo').textContent = texto;
  }

  async function recargar() {
    await alCambiarVentas?.();
    await cargarSillas().catch(() => {});
  }

  // ---- Eventos de la interfaz ----
  btnReservar.addEventListener('click', reservar);
  $('btn-cancelar-reserva').addEventListener('click', cancelar);
  form.addEventListener('submit', confirmar);
  campos.eventoId.addEventListener('change', () => { zonaElegida = 'general'; mapa.limpiar(); actualizarCupoCliente(); cargarSillas(); });
  campos.cantidad.addEventListener('change', actualizarSeleccion);
  campos.metodoPago.addEventListener('change', () => marcarErrores());
  localidades.addEventListener('click', (e) => {
    const b = e.target.closest('[data-zona]');
    if (!b || b.disabled) return;
    mapa.elegirZona(b.dataset.zona);
    if (b.dataset.zona !== 'general') contenedorMapa.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  if (!esCliente) {
    // Al empezar con el siguiente cliente se retira el comprobante del anterior.
    ['nombre', 'apellido', 'cedula'].forEach((c) => campos[c].addEventListener('input', limpiarArea));
    campos.cedula.addEventListener('input', () => { campos.cedula.value = campos.cedula.value.replace(/\D/g, ''); });
  }

  contenedorMapa.hidden = true;
  irAPaso(1, false);
  if (esCliente) cargarMisCompras().then(fijarCupoCliente).catch(() => {});

  return {
    cargarEventos(lista) {
      eventos = lista;
      const elegido = campos.eventoId.value;
      campos.eventoId.length = 1; // conserva «Selecciona…»
      for (const e of lista) {
        const libres = e.zonas.reduce((s, z) => s + z.disponibles, 0);
        const op = new Option(`${e.artista} — ${new Date(e.fecha).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' })}`, e.id);
        op.disabled = libres <= 0;
        campos.eventoId.add(op);
      }
      campos.eventoId.value = elegido;
      pintarLocalidades();
    },
    preseleccionar(eventoId) {
      if (form.dataset.paso !== '1') return;
      campos.eventoId.value = eventoId;
      zonaElegida = 'general';
      mapa.limpiar();
      actualizarCupoCliente();
      cargarSillas();
      (campos.nombre && !campos.nombre.value ? campos.nombre : campos.eventoId).focus();
    },
    /** Al cerrar sesión, libera la reserva pendiente. */
    async liberar() {
      if (reserva) await api.cancelar(reserva.id).catch(() => {});
    },
  };
}
