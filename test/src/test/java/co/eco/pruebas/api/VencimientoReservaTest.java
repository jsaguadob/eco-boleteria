package co.eco.pruebas.api;

import co.eco.pruebas.soporte.ClienteApi;
import co.eco.pruebas.soporte.ClienteApi.Respuesta;
import co.eco.pruebas.soporte.Datos;
import co.eco.pruebas.soporte.Entorno;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assumptions.assumeFalse;

/**
 * Vencimiento de la reserva. Esperar 15 minutos reales no es práctico, así que se arranca un servidor
 * local aparte con ECO_RESERVA_SEGUNDOS=2 (la variable solo se respeta en modo local).
 */
@DisplayName("Reservas · vencimiento (servidor local con reservas de 2 s)")
class VencimientoReservaTest {

    private static String base;

    @BeforeAll
    static void servidorConReservasCortas() {
        assumeFalse(Entorno.sitioRemoto(), "Solo en local: el sitio publicado usa los 15 minutos reales");
        base = Entorno.servidorAparte(Map.of("ECO_RESERVA_SEGUNDOS", "2"), "servidor-vencimiento.log");
    }

    @Test
    @DisplayName("Si pasa el tiempo sin pagar, la reserva vence y las sillas vuelven a estar libres")
    void reservaVencida() throws InterruptedException {
        ClienteApi cliente = new ClienteApi(base).conCuentaNueva();
        List<String> sillas = cliente.sillasLibres(Datos.EVENTO_A, "premium", 2);
        Respuesta reserva = cliente.reservar(Datos.reserva(Datos.EVENTO_A, "premium", sillas));
        assertEquals(201, reserva.estado(), reserva.cuerpo().toString());
        assertEquals(2, reserva.cuerpo().path("segundosRestantes").asInt());

        Thread.sleep(2_500);

        Respuesta pago = cliente.confirmar(reserva.texto("id"), "debito");
        assertEquals(410, pago.estado());
        assertEquals("RESERVA_VENCIDA", pago.texto("motivo"));
        List<String> ocupadas = cliente.sillasOcupadas(Datos.EVENTO_A);
        sillas.forEach(s -> assertFalse(ocupadas.contains(s), s + " debería quedar libre"));

        ClienteApi otra = new ClienteApi(base).conCuentaNueva();
        assertEquals(201, otra.reservar(Datos.reserva(Datos.EVENTO_A, "premium", sillas)).estado(),
                "Otra persona ya puede tomar esas sillas");
    }
}
