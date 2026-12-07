package co.eco.pruebas.soporte;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

/** Cliente HTTP mínimo para la API Node de la taquilla. */
public final class ClienteApi {

    public static final String USUARIO = "Operario";
    public static final String CONTRASENA = "Caliventas";

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

    private final String base;
    private String token;

    public ClienteApi() {
        this.base = Entorno.baseUrl();
    }

    /** Respuesta con código HTTP y cuerpo JSON ya interpretado. */
    public record Respuesta(int estado, JsonNode cuerpo) {
        public String texto(String campo) {
            return cuerpo.path(campo).asText();
        }
    }

    public ClienteApi conSesion() {
        Respuesta r = login(USUARIO, CONTRASENA);
        if (r.estado() != 200) {
            throw new IllegalStateException("No se pudo iniciar sesión para la prueba: " + r);
        }
        this.token = r.texto("token");
        return this;
    }

    public ClienteApi conToken(String token) {
        this.token = token;
        return this;
    }

    public Respuesta login(String usuario, String contrasena) {
        return post("/api/login", Map.of("usuario", usuario, "contrasena", contrasena));
    }

    public Respuesta get(String ruta) {
        return enviar(peticion(ruta).GET().build());
    }

    public Respuesta post(String ruta, Object cuerpo) {
        return enviar(peticion(ruta).POST(cuerpoJson(cuerpo)).build());
    }

    public CompletableFuture<Respuesta> postAsincrono(String ruta, Object cuerpo) {
        return HTTP.sendAsync(peticion(ruta).POST(cuerpoJson(cuerpo)).build(), HttpResponse.BodyHandlers.ofString())
                .thenApply(ClienteApi::aRespuesta);
    }

    public Respuesta comprar(Map<String, Object> compra) {
        return post("/api/compras", compra);
    }

    private HttpRequest.Builder peticion(String ruta) {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(base + ruta))
                .timeout(Duration.ofSeconds(30))
                .header("content-type", "application/json")
                .header("accept", "application/json");
        if (token != null) {
            b.header("authorization", "Bearer " + token);
        }
        return b;
    }

    private static HttpRequest.BodyPublisher cuerpoJson(Object cuerpo) {
        try {
            return HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(cuerpo));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static Respuesta enviar(HttpRequest req) {
        try {
            return aRespuesta(HTTP.send(req, HttpResponse.BodyHandlers.ofString()));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }

    private static Respuesta aRespuesta(HttpResponse<String> r) {
        try {
            String cuerpo = r.body();
            return new Respuesta(r.statusCode(), JSON.readTree(cuerpo == null || cuerpo.isBlank() ? "{}" : cuerpo));
        } catch (IOException e) {
            throw new UncheckedIOException("La respuesta no es JSON: " + r.body(), e);
        }
    }
}
