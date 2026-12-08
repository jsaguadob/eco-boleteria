package co.eco.pruebas.api;

import co.eco.pruebas.soporte.ClienteApi;
import co.eco.pruebas.soporte.ClienteApi.Respuesta;
import co.eco.pruebas.soporte.CodigoBoleta;
import co.eco.pruebas.soporte.Datos;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DisplayName("Compras · API Node + base de datos")
class CompraApiTest {

    private ClienteApi api;

    @BeforeEach
    void sesion() {
        api = new ClienteApi().conSesion();
    }

    @Test
    @DisplayName("Una compra válida genera una boleta verificable por unidad y calcula el total")
    void compraValida() {
        Map<String, Object> pedido = Datos.compra(Datos.cedulaNueva(), 3);
        pedido.put("nombre", "valentina");
        Respuesta r = api.comprar(pedido);

        assertEquals(201, r.estado(), r.cuerpo().toString());
        assertEquals("Valentina", r.texto("nombre"), "El nombre se guarda capitalizado");
        JsonNode boletas = r.cuerpo().path("boletas");
        assertEquals(3, boletas.size());
        Set<String> unicos = new HashSet<>();
        boletas.forEach(b -> {
            assertTrue(CodigoBoleta.esValido(b.asText()), "Dígito de control inválido: " + b.asText());
            unicos.add(b.asText());
        });
        assertEquals(3, unicos.size(), "Los códigos no se repiten");

        int precio = precioDe(Datos.EVENTO_A);
        assertEquals(precio * 3, r.cuerpo().path("total").asInt());
    }

    @Test
    @DisplayName("Tope de 3 boletas por cédula en un concierto: 2 + 2 se rechaza, 2 + 1 se acepta, 3 + 1 se rechaza")
    void topeDeTresPorCedula() {
        String cedula = Datos.cedulaNueva();
        assertEquals(201, api.comprar(Datos.compra(cedula, 2)).estado());

        Respuesta exceso = api.comprar(Datos.compra(cedula, 2));
        assertEquals(409, exceso.estado());
        assertEquals("TOPE_CEDULA", exceso.texto("motivo"));
        assertEquals(1, exceso.cuerpo().path("disponibles").asInt());

        assertEquals(201, api.comprar(Datos.compra(cedula, 1)).estado());
        Respuesta agotado = api.comprar(Datos.compra(cedula, 1));
        assertEquals(409, agotado.estado());
        assertEquals(0, agotado.cuerpo().path("disponibles").asInt());

        Respuesta cupo = api.get("/api/cupo?cedula=" + cedula + "&evento=" + Datos.EVENTO_A);
        assertEquals(3, cupo.cuerpo().path("compradas").asInt());
        assertEquals(0, cupo.cuerpo().path("disponibles").asInt());
    }

    @Test
    @DisplayName("El tope es por concierto: con 3 boletas de un concierto se pueden comprar otras 3 de otro")
    void topePorConcierto() {
        String cedula = Datos.cedulaNueva();
        assertEquals(201, api.comprar(Datos.compra(cedula, Datos.EVENTO_A, 3, "debito")).estado());
        assertEquals(201, api.comprar(Datos.compra(cedula, Datos.EVENTO_B, 3, "credito")).estado());
        assertEquals(409, api.comprar(Datos.compra(cedula, Datos.EVENTO_B, 1, "credito")).estado());

        assertEquals(3, api.get("/api/cupo?cedula=" + cedula + "&evento=" + Datos.EVENTO_B).cuerpo().path("compradas").asInt());
        Respuesta otro = api.get("/api/cupo?cedula=" + cedula + "&evento=valle-acustico-2027");
        assertEquals(0, otro.cuerpo().path("compradas").asInt());
        assertEquals(3, otro.cuerpo().path("disponibles").asInt());
    }

    @Test
    @DisplayName("Consultar el cupo exige indicar el concierto")
    void cupoSinConcierto() {
        assertEquals(400, api.get("/api/cupo?cedula=" + Datos.cedulaNueva()).estado());
    }

    @Test
    @DisplayName("Compras simultáneas de la misma cédula no superan el tope")
    void comprasSimultaneas() {
        String cedula = Datos.cedulaNueva();
        List<CompletableFuture<Respuesta>> envios = IntStream.range(0, 4)
                .mapToObj(i -> api.postAsincrono("/api/compras", Datos.compra(cedula, 2)))
                .toList();
        long aceptadas = envios.stream().map(CompletableFuture::join).filter(r -> r.estado() == 201).count();

        assertEquals(1, aceptadas, "Solo una compra de 2 cabe en el tope de 3");
        assertEquals(2, api.get("/api/cupo?cedula=" + cedula + "&evento=" + Datos.EVENTO_A).cuerpo().path("compradas").asInt());
    }

    @ParameterizedTest(name = "medio de pago {0}")
    @ValueSource(strings = {"debito", "credito", "punto_fisico"})
    @DisplayName("Se aceptan los tres medios de pago")
    void mediosDePago(String metodo) {
        Respuesta r = api.comprar(Datos.compra(Datos.cedulaNueva(), Datos.EVENTO_B, 1, metodo));
        assertEquals(201, r.estado());
        assertEquals(metodo, r.texto("metodoPago"));
    }

    @ParameterizedTest(name = "{0} = \"{1}\" → 400")
    @CsvSource({
        "nombre, Ana María",
        "nombre, A",
        "apellido, ''",
        "apellido, Pérez2",
        "cedula, 12ab45",
        "cedula, 12345",
        "cedula, 0123456789",
        "cantidad, 0",
        "cantidad, 4",
        "metodoPago, efectivo",
        "metodoPago, ''",
    })
    @DisplayName("Datos inválidos se rechazan indicando el campo")
    void datosInvalidos(String campo, String valor) {
        Map<String, Object> pedido = Datos.compra(Datos.cedulaNueva(), 1);
        pedido.put(campo, campo.equals("cantidad") ? Integer.parseInt(valor) : valor);
        Respuesta r = api.comprar(pedido);

        assertEquals(400, r.estado(), r.cuerpo().toString());
        assertTrue(r.cuerpo().path("errores").has(campo), "Debe señalar el campo " + campo + ": " + r.cuerpo());
    }

    @Test
    @DisplayName("Una cédula registrada no puede usarse con otro nombre")
    void cedulaDeOtroTitular() {
        String cedula = Datos.cedulaNueva();
        assertEquals(201, api.comprar(Datos.compra(cedula, 1)).estado());

        Map<String, Object> suplantacion = Datos.compra(cedula, 1);
        suplantacion.put("nombre", "Andrés");
        Respuesta r = api.comprar(suplantacion);
        assertEquals(409, r.estado());
        assertEquals("TITULAR_DISTINTO", r.texto("motivo"));
    }

    @Test
    @DisplayName("El mismo titular escrito con otras tildes o mayúsculas sí se reconoce")
    void mismoTitularConTildes() {
        String cedula = Datos.cedulaNueva();
        Map<String, Object> primera = Datos.compra(cedula, 1);
        primera.put("nombre", "José");
        assertEquals(201, api.comprar(primera).estado());

        Map<String, Object> segunda = Datos.compra(cedula, 1);
        segunda.put("nombre", "JOSE");
        segunda.put("apellido", "ospina");
        assertEquals(201, api.comprar(segunda).estado());
    }

    @Test
    @DisplayName("Un evento que no existe → 404")
    void eventoInexistente() {
        assertEquals(404, api.comprar(Datos.compra(Datos.cedulaNueva(), "concierto-fantasma", 1, "debito")).estado());
    }

    @Test
    @DisplayName("La respuesta trae todo lo que se muestra en el área y la compra suma al aforo vendido")
    void compraParaElArea() {
        int vendidasAntes = vendidasDe(Datos.EVENTO_B);
        Respuesta compra = api.comprar(Datos.compra(Datos.cedulaNueva(), Datos.EVENTO_B, 2, "punto_fisico"));

        assertEquals(201, compra.estado());
        for (String campo : List.of("id", "nombre", "apellido", "cedula", "cantidad", "metodoPago", "total", "operador", "creadaEn")) {
            assertTrue(compra.cuerpo().has(campo), "Falta " + campo);
        }
        assertEquals("Marimberos del Puerto", compra.cuerpo().path("evento").path("artista").asText());
        assertEquals("Operario", compra.texto("operador"));
        assertTrue(vendidasDe(Datos.EVENTO_B) >= vendidasAntes + 2);
    }

    @Test
    @DisplayName("Privacidad: no existe un listado de compras de otros clientes")
    void sinListadoDeCompras() {
        assertEquals(405, api.get("/api/compras").estado());
    }

    @Test
    @DisplayName("Consulta con cédula + primer apellido devuelve solo las compras de ese cliente")
    void consultaDeUnCliente() {
        String cedula = Datos.cedulaNueva();
        assertEquals(201, api.comprar(Datos.compra(cedula, Datos.EVENTO_A, 1, "debito")).estado());
        assertEquals(201, api.comprar(Datos.compra(cedula, Datos.EVENTO_B, 1, "credito")).estado());
        assertEquals(201, api.comprar(Datos.compra(Datos.cedulaNueva(), 1)).estado()); // otro cliente

        Respuesta r = api.post("/api/consulta", Map.of("cedula", cedula, "apellido", "OSPINA"));
        assertEquals(200, r.estado(), r.cuerpo().toString());
        assertEquals(2, r.cuerpo().path("compras").size());
        assertEquals(2, r.cuerpo().path("compradas").asInt());
        assertEquals(2, r.cuerpo().path("porEvento").size(), "Cupo separado por concierto");
        r.cuerpo().path("porEvento").forEach(p -> assertEquals(2, p.path("disponibles").asInt()));
        r.cuerpo().path("compras").forEach(c -> assertEquals(cedula, c.path("cedula").asText()));
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource({
        "apellido equivocado, Restrepo",
        "cédula sin compras, Ospina",
    })
    @DisplayName("Consulta con datos que no coinciden: mismo mensaje, sin revelar si la cédula existe")
    void consultaNoCoincide(String caso, String apellido) {
        String cedula = Datos.cedulaNueva();
        if (caso.startsWith("apellido")) {
            assertEquals(201, api.comprar(Datos.compra(cedula, 1)).estado());
        }
        Respuesta r = api.post("/api/consulta", Map.of("cedula", cedula, "apellido", apellido));
        assertEquals(404, r.estado());
        assertEquals("No encontramos compras con esa cédula y ese apellido.", r.texto("error"));
    }

    @Test
    @DisplayName("Sin sesión no se puede consultar")
    void consultaSinSesion() {
        assertEquals(401, new ClienteApi().post("/api/consulta", Map.of("cedula", "1144556677", "apellido", "Ospina")).estado());
    }

    @Test
    @DisplayName("Sin sesión no se puede comprar")
    void compraSinSesion() {
        assertEquals(401, new ClienteApi().comprar(Datos.compra(Datos.cedulaNueva(), 1)).estado());
    }

    private int precioDe(String eventoId) {
        return evento(eventoId).path("precio").asInt();
    }

    private int vendidasDe(String eventoId) {
        return evento(eventoId).path("vendidas").asInt();
    }

    private JsonNode evento(String eventoId) {
        for (JsonNode e : api.get("/api/eventos").cuerpo()) {
            if (e.path("id").asText().equals(eventoId)) {
                return e;
            }
        }
        throw new AssertionError("No existe el evento " + eventoId);
    }
}
