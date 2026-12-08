package co.eco.pruebas.soporte;

import java.io.File;
import java.io.IOException;
import java.net.ServerSocket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;

/**
 * Arranca {@code node server/servidor-local.mjs} en un puerto libre y lo apaga al terminar la JVM.
 * Si existe DATABASE_URL en el entorno el servidor usa PostgreSQL; si no, datos en memoria.
 */
final class ServidorLocal {

    private ServidorLocal() {
    }

    static String iniciar() {
        return iniciar(java.util.Map.of(), "servidor-local.log");
    }

    /** Arranca otro servidor con variables extra (p. ej. reservas cortas para probar el vencimiento). */
    static String iniciar(java.util.Map<String, String> variables, String nombreLog) {
        Path raiz = buscarRaizDelProyecto();
        int puerto = puertoLibre();
        Path log = raiz.resolve("test/target/" + nombreLog);
        try {
            Files.createDirectories(log.getParent());
            ProcessBuilder pb = new ProcessBuilder("node", "server/servidor-local.mjs")
                    .directory(raiz.toFile())
                    .redirectErrorStream(true)
                    .redirectOutput(log.toFile());
            pb.environment().put("PORT", String.valueOf(puerto));
            pb.environment().put("ECO_LOCAL", "1");
            pb.environment().putAll(variables);
            Process proceso = pb.start();
            Runtime.getRuntime().addShutdownHook(new Thread(proceso::destroy));

            String url = "http://localhost:" + puerto;
            esperarSalud(url, proceso, log);
            return url;
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo arrancar Node. ¿Está instalado y en el PATH?", e);
        }
    }

    private static void esperarSalud(String url, Process proceso, Path log) throws IOException {
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();
        Instant limite = Instant.now().plusSeconds(20);
        while (Instant.now().isBefore(limite)) {
            if (!proceso.isAlive()) {
                throw new IllegalStateException("El servidor local terminó al arrancar:\n" + Files.readString(log));
            }
            try {
                HttpResponse<String> r = http.send(HttpRequest.newBuilder(URI.create(url + "/api/salud")).build(),
                        HttpResponse.BodyHandlers.ofString());
                if (r.statusCode() == 200) {
                    return;
                }
            } catch (IOException e) {
                // todavía no escucha
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(e);
            }
            try {
                Thread.sleep(200);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(e);
            }
        }
        throw new IllegalStateException("El servidor local no respondió en 20 s:\n" + Files.readString(log));
    }

    private static Path buscarRaizDelProyecto() {
        File dir = new File(System.getProperty("user.dir")).getAbsoluteFile();
        while (dir != null) {
            if (new File(dir, "server/servidor-local.mjs").isFile()) {
                return dir.toPath();
            }
            dir = dir.getParentFile();
        }
        throw new IllegalStateException("No se encontró server/servidor-local.mjs desde " + System.getProperty("user.dir"));
    }

    private static int puertoLibre() {
        try (ServerSocket s = new ServerSocket(0)) {
            return s.getLocalPort();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
