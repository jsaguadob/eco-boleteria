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
        this(Entorno.baseUrl());
    }

    public ClienteApi(String base) {
        this.base = base;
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

    /** Crea una cuenta de cliente y queda con su sesión. */
    public Respuesta registrar(Map<String, Object> cuenta) {
        Respuesta r = post("/api/registro", cuenta);
        if (r.estado() == 201) {
            this.token = r.texto("token");
        }
        return r;
    }

    /** Cuenta de cliente nueva (cédula y usuario únicos) con su sesión abierta. */
    public ClienteApi conCuentaNueva() {
        Respuesta r = registrar(Datos.cuenta(Datos.cedulaNueva()));
        if (r.estado() != 201) {
            throw new IllegalStateException("No se pudo crear la cuenta de prueba: " + r);
        }
        return this;
    }

    public Respuesta reservar(Map<String, Object> reserva) {
        return post("/api/reservas", reserva);
    }

    public Respuesta confirmar(String reservaId, String metodoPago) {
        return post("/api/reservas/confirmar", Map.of("reservaId", reservaId, "metodoPago", metodoPago));
    }

    public Respuesta cancelar(String reservaId) {
        return post("/api/reservas/cancelar", Map.of("reservaId", reservaId));
    }

    public java.util.List<String> sillasOcupadas(String evento) {
        java.util.List<String> ocupadas = new java.util.ArrayList<>();
        get("/api/sillas?evento=" + evento).cuerpo().path("ocupadas").forEach(s -> ocupadas.add(s.asText()));
        return ocupadas;
    }

    /** {@code n} sillas libres de una localidad numerada, al azar para no chocar entre pruebas. */
    public java.util.List<String> sillasLibres(String evento, String zona, int n) {
        java.util.List<String> libres = new java.util.ArrayList<>(Datos.sillasDeZona(zona));
        libres.removeAll(sillasOcupadas(evento));
        java.util.Collections.shuffle(libres);
        if (libres.size() < n) {
            throw new IllegalStateException("No quedan " + n + " sillas libres en " + zona);
        }
        return new java.util.ArrayList<>(libres.subList(0, n));
    }

    /** Las 4 sillas de un palco totalmente libre, elegido al azar. */
    public java.util.List<String> palcoLibre(String evento) {
        java.util.List<String> ocupadas = sillasOcupadas(evento);
        java.util.List<Integer> palcos = new java.util.ArrayList<>(java.util.stream.IntStream.rangeClosed(1, 10).boxed().toList());
        java.util.Collections.shuffle(palcos);
        for (int p : palcos) {
            java.util.List<String> sillas = Datos.sillasDelPalco(p);
            if (sillas.stream().noneMatch(ocupadas::contains)) {
                return sillas;
            }
        }
        throw new IllegalStateException("No quedan palcos libres en " + evento);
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
