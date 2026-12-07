package co.eco.pruebas.api;

import co.eco.pruebas.soporte.ClienteApi;
import co.eco.pruebas.soporte.ClienteApi.Respuesta;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DisplayName("Eventos · API Node")
class EventosApiTest {

    @Test
    @DisplayName("Hay al menos 3 conciertos próximos, ordenados por fecha y con datos completos")
    void conciertosProximos() {
        Respuesta r = new ClienteApi().conSesion().get("/api/eventos");
        assertEquals(200, r.estado());
        assertTrue(r.cuerpo().size() >= 3, "Mínimo 3 conciertos para el carrusel");

        List<Instant> fechas = new ArrayList<>();
        for (JsonNode e : r.cuerpo()) {
            Instant fecha = Instant.parse(e.path("fecha").asText());
            assertTrue(fecha.isAfter(Instant.now()), "Debe ser una fecha próxima: " + e);
            assertTrue(e.path("precio").asInt() > 0);
            assertTrue(e.path("aforo").asInt() >= e.path("vendidas").asInt());
            assertEquals(3, e.path("paleta").size(), "El afiche necesita 3 colores");
            fechas.add(fecha);
        }
        assertEquals(fechas.stream().sorted().toList(), fechas);
    }

    @Test
    @DisplayName("El servicio informa su almacenamiento (postgres en Netlify y CI)")
    void salud() {
        Respuesta r = new ClienteApi().get("/api/salud");
        assertEquals(200, r.estado());
        assertTrue(List.of("postgres", "memoria").contains(r.texto("almacenamiento")));
    }
}
