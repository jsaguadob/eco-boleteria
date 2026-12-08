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
    @DisplayName("Cada concierto tiene Palco, Premium, Preferencial y General, de la más cara a la más barata")
    void localidadesConPrecios() {
        Respuesta r = new ClienteApi().conSesion().get("/api/eventos");
        for (JsonNode e : r.cuerpo()) {
            JsonNode zonas = e.path("zonas");
            List<String> ids = new ArrayList<>();
            zonas.forEach(z -> ids.add(z.path("id").asText()));
            assertEquals(List.of("palco", "premium", "preferencial", "general"), ids, e.path("id").asText());

            int general = zonas.get(3).path("precio").asInt();
            assertEquals(e.path("precio").asInt(), general, "El precio base es el de General");
            assertEquals(general * 4, zonas.get(0).path("precio").asInt(), "Palco = 4 × General");
            for (int i = 1; i < zonas.size(); i++) {
                assertTrue(zonas.get(i - 1).path("precio").asInt() > zonas.get(i).path("precio").asInt(),
                        "Los precios deben bajar de Palco a General");
            }
            assertEquals(40, zonas.get(0).path("capacidad").asInt(), "10 palcos de 4 sillas");
            assertEquals(48, zonas.get(1).path("capacidad").asInt(), "Premium: filas A–C × 16");
            assertEquals(100, zonas.get(2).path("capacidad").asInt(), "Preferencial: filas D–H × 20");
            assertTrue(zonas.get(3).path("numerada").asBoolean() == false, "General es de pie");
            zonas.forEach(z -> assertTrue(z.path("disponibles").asInt() <= z.path("capacidad").asInt()));
        }
    }

    @Test
    @DisplayName("El servicio informa su almacenamiento (postgres en Netlify y CI)")
    void salud() {
        Respuesta r = new ClienteApi().get("/api/salud");
        assertEquals(200, r.estado());
        assertTrue(List.of("postgres", "memoria").contains(r.texto("almacenamiento")));
    }
}
