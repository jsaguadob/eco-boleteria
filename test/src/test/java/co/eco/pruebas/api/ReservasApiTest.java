package co.eco.pruebas.api;

import co.eco.pruebas.soporte.ClienteApi;
import co.eco.pruebas.soporte.ClienteApi.Respuesta;
import co.eco.pruebas.soporte.CodigoBoleta;
import co.eco.pruebas.soporte.Datos;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Reserva de 15 minutos, sillas numeradas por localidad y pago de la reserva. */
@DisplayName("Reservas y sillas · API Node + base de datos")
class ReservasApiTest {

    private static final String EVENTO = Datos.EVENTO_A;

    private static int precio(String zona) {
        for (JsonNode e : new ClienteApi().conSesion().get("/api/eventos").cuerpo()) {
            if (e.path("id").asText().equals(EVENTO)) {
                for (JsonNode z : e.path("zonas")) {
                    if (z.path("id").asText().equals(zona)) {
                        return z.path("precio").asInt();
                    }
                }
            }
        }
        throw new IllegalStateException("Sin precio para " + zona);
    }

    @Test
    @DisplayName("Reservar sillas Premium las aparta 15 minutos con el precio de la localidad")
    void reservaPremiumDeQuinceMinutos() {
        ClienteApi cliente = new ClienteApi().conCuentaNueva();
        List<String> sillas = cliente.sillasLibres(EVENTO, "premium", 2);
        Respuesta r = cliente.reservar(Datos.reserva(EVENTO, "premium", sillas));

        assertEquals(201, r.estado(), r.cuerpo().toString());
        int restantes = r.cuerpo().path("segundosRestantes").asInt();
        assertTrue(restantes > 880 && restantes <= 900, "Deben quedar ~15 minutos y quedan " + restantes + " s");
        Duration hastaVencer = Duration.between(Instant.now(), Instant.parse(r.texto("expiraEn")));
        assertTrue(hastaVencer.toMinutes() >= 14 && hastaVencer.toMinutes() <= 15);

        assertEquals(precio("premium"), r.cuerpo().path("precioUnitario").asInt());
        assertEquals(precio("premium") * 2, r.cuerpo().path("total").asInt());
        assertEquals("Valentina", r.texto("nombre"), "Los datos salen de la cuenta");
        assertTrue(cliente.sillasOcupadas(EVENTO).containsAll(sillas), "Las sillas apartadas se ven ocupadas");
    }

    @Test
    @DisplayName("Una silla apartada no la puede tomar otra persona")
    void sillaApartadaNoSeRepite() {
        ClienteApi ana = new ClienteApi().conCuentaNueva();
        ClienteApi luis = new ClienteApi().conCuentaNueva();
        List<String> sillas = ana.sillasLibres(EVENTO, "palco", 2);
        assertEquals(201, ana.reservar(Datos.reserva(EVENTO, "palco", sillas)).estado());

        Respuesta r = luis.reservar(Datos.reserva(EVENTO, "palco", List.of(sillas.get(1))));
        assertEquals(409, r.estado());
        assertEquals("SILLA_OCUPADA", r.texto("motivo"));
        assertEquals(sillas.get(1), r.cuerpo().path("sillas").get(0).asText());
    }

    @Test
    @DisplayName("Dos personas piden la misma silla al mismo tiempo: solo una la consigue")
    void mismaSillaEnParalelo() {
        String silla = new ClienteApi().conSesion().sillasLibres(EVENTO, "preferencial", 1).get(0);
        List<CompletableFuture<Respuesta>> pedidos = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            ClienteApi c = new ClienteApi().conCuentaNueva();
            pedidos.add(c.postAsincrono("/api/reservas", Datos.reserva(EVENTO, "preferencial", List.of(silla))));
        }
        long ganadoras = pedidos.stream().map(CompletableFuture::join).filter(r -> r.estado() == 201).count();
        assertEquals(1, ganadoras);
    }

    @Test
    @DisplayName("Pagar la reserva genera una boleta por silla y aparece en «Mis compras»")
    void pagarLaReserva() {
        ClienteApi cliente = new ClienteApi().conCuentaNueva();
        List<String> sillas = cliente.sillasLibres(EVENTO, "premium", 3);
        Respuesta reserva = cliente.reservar(Datos.reserva(EVENTO, "premium", sillas));
        Respuesta compra = cliente.confirmar(reserva.texto("id"), "credito");

        assertEquals(201, compra.estado(), compra.cuerpo().toString());
        assertEquals("web", compra.texto("canal"));
        assertEquals("premium", compra.texto("zona"));
        assertEquals(precio("premium") * 3, compra.cuerpo().path("total").asInt());
        JsonNode boletas = compra.cuerpo().path("boletas");
        assertEquals(3, boletas.size());
        boletas.forEach(b -> assertTrue(CodigoBoleta.esValido(b.asText())));
        List<String> asignadas = new ArrayList<>();
        compra.cuerpo().path("sillas").forEach(s -> asignadas.add(s.asText()));
        assertEquals(sillas.stream().sorted().toList(), asignadas.stream().sorted().toList());

        JsonNode mias = cliente.get("/api/mis-compras").cuerpo();
        assertEquals(1, mias.path("compras").size());
        assertEquals(3, mias.path("compradas").asInt());
        assertEquals(0, mias.path("disponibles").asInt());

        Respuesta otraVez = cliente.confirmar(reserva.texto("id"), "credito");
        assertEquals(409, otraVez.estado(), "Una reserva no se paga dos veces");
        assertEquals("RESERVA_CERRADA", otraVez.texto("motivo"));
    }

    @Test
    @DisplayName("Nadie puede pagar ni cancelar la reserva de otra persona")
    void reservaAjena() {
        ClienteApi duena = new ClienteApi().conCuentaNueva();
        Respuesta reserva = duena.reservar(Datos.reservaGeneral(EVENTO, 1));
        String id = reserva.texto("id");

        ClienteApi otra = new ClienteApi().conCuentaNueva();
        assertEquals(404, otra.confirmar(id, "debito").estado());
        assertEquals(404, otra.cancelar(id).estado());
        assertEquals(404, new ClienteApi().conSesion().confirmar(id, "debito").estado(), "Ni siquiera el operario");
        assertEquals(201, duena.confirmar(id, "debito").estado());
    }

    @Test
    @DisplayName("Cancelar la reserva libera las sillas al instante")
    void cancelarLiberaSillas() {
        ClienteApi cliente = new ClienteApi().conCuentaNueva();
        List<String> sillas = cliente.sillasLibres(EVENTO, "palco", 2);
        Respuesta reserva = cliente.reservar(Datos.reserva(EVENTO, "palco", sillas));
        assertTrue(cliente.sillasOcupadas(EVENTO).containsAll(sillas));

        Respuesta r = cliente.cancelar(reserva.texto("id"));
        assertEquals(200, r.estado());
        assertEquals("cancelada", r.texto("estado"));
        List<String> ocupadas = cliente.sillasOcupadas(EVENTO);
        sillas.forEach(s -> assertFalse(ocupadas.contains(s), s + " debería quedar libre"));
        Respuesta pago = cliente.confirmar(reserva.texto("id"), "debito");
        assertEquals(409, pago.estado(), "Una reserva cancelada no se paga");
        assertEquals("RESERVA_CERRADA", pago.texto("motivo"));
    }

    @Test
    @DisplayName("Reservar de nuevo reemplaza la reserva anterior y suelta sus sillas")
    void nuevaReservaReemplazaLaAnterior() {
        ClienteApi cliente = new ClienteApi().conCuentaNueva();
        List<String> primeras = cliente.sillasLibres(EVENTO, "premium", 2);
        Respuesta primera = cliente.reservar(Datos.reserva(EVENTO, "premium", primeras));
        Respuesta segunda = cliente.reservar(Datos.reservaGeneral(EVENTO, 2));
        assertEquals(201, segunda.estado());

        List<String> ocupadas = cliente.sillasOcupadas(EVENTO);
        primeras.forEach(s -> assertFalse(ocupadas.contains(s)));
        assertEquals(409, cliente.confirmar(primera.texto("id"), "debito").estado());
    }

    @Test
    @DisplayName("El tope de 3 boletas por cédula también aplica a las reservas")
    void topeEnReservas() {
        ClienteApi cliente = new ClienteApi().conCuentaNueva();
        Respuesta reserva = cliente.reservar(Datos.reservaGeneral(EVENTO, 2));
        assertEquals(201, cliente.confirmar(reserva.texto("id"), "punto_fisico").estado());

        Respuesta r = cliente.reservar(Datos.reserva(Datos.EVENTO_B, "premium", cliente.sillasLibres(Datos.EVENTO_B, "premium", 2)));
        assertEquals(409, r.estado());
        assertEquals("TOPE_CEDULA", r.texto("motivo"));
        assertEquals(1, r.cuerpo().path("disponibles").asInt());
    }

    @Test
    @DisplayName("El cliente compra a su nombre: los datos que mande en la petición se ignoran")
    void clienteNoSuplantaAOtro() {
        ClienteApi cliente = new ClienteApi().conCuentaNueva();
        Map<String, Object> pedido = Datos.reservaGeneral(EVENTO, 1);
        pedido.put("nombre", "Otro");
        pedido.put("apellido", "Nombre");
        pedido.put("cedula", "1144556677");
        Respuesta r = cliente.reservar(pedido);
        assertEquals(201, r.estado(), r.cuerpo().toString());
        assertEquals("Valentina", r.texto("nombre"));
        assertFalse(r.texto("cedula").equals("1144556677"));
    }

    @Test
    @DisplayName("Selección inválida: localidad numerada sin sillas o con sillas de otra localidad")
    void seleccionInvalida() {
        ClienteApi cliente = new ClienteApi().conCuentaNueva();
        Respuesta sinSillas = cliente.reservar(Datos.reserva(EVENTO, "palco", List.of()));
        assertEquals(400, sinSillas.estado());
        assertFalse(sinSillas.cuerpo().path("errores").path("sillas").asText().isBlank());

        Respuesta mezcladas = cliente.reservar(Datos.reserva(EVENTO, "premium", List.of("PAL-01-1")));
        assertEquals(400, mezcladas.estado());

        Respuesta zonaFalsa = cliente.reservar(Datos.reserva(EVENTO, "vip", List.of("PRE-A-01")));
        assertEquals(400, zonaFalsa.estado());
        assertFalse(zonaFalsa.cuerpo().path("errores").path("zona").asText().isBlank());

        Respuesta cuatro = cliente.reservar(Datos.reserva(EVENTO, "preferencial", cliente.sillasLibres(EVENTO, "preferencial", 4)));
        assertEquals(400, cuatro.estado(), "Máximo 3 sillas");
    }

    @Test
    @DisplayName("El operario también reserva en taquilla para un cliente y el canal queda como taquilla")
    void operarioReservaParaCliente() {
        ClienteApi operario = new ClienteApi().conSesion();
        Map<String, Object> pedido = Datos.reserva(EVENTO, "preferencial", operario.sillasLibres(EVENTO, "preferencial", 2));
        pedido.put("nombre", "Camila");
        pedido.put("apellido", "Rentería");
        pedido.put("cedula", Datos.cedulaNueva());
        Respuesta reserva = operario.reservar(pedido);
        assertEquals(201, reserva.estado(), reserva.cuerpo().toString());

        Respuesta compra = operario.confirmar(reserva.texto("id"), "debito");
        assertEquals(201, compra.estado());
        assertEquals("taquilla", compra.texto("canal"));
        assertEquals("Operario", compra.texto("operador"));
    }
}
