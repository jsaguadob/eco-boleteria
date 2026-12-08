package co.eco.pruebas.api;

import co.eco.pruebas.soporte.ClienteApi;
import co.eco.pruebas.soporte.ClienteApi.Respuesta;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

@DisplayName("Login · API Node")
class LoginApiTest {

    private final ClienteApi api = new ClienteApi();

    @Test
    @DisplayName("Operario / Caliventas recibe una sesión firmada")
    void credencialesCorrectas() {
        Respuesta r = api.login("Operario", "Caliventas");

        assertEquals(200, r.estado());
        assertEquals("Operario", r.cuerpo().path("perfil").path("usuario").asText());
        assertEquals("operario", r.cuerpo().path("perfil").path("rol").asText());
        assertEquals(2, r.texto("token").split("\\.").length, "token = carga.firma");
    }

    @ParameterizedTest(name = "{0} / {1} → 401")
    @CsvSource({
        "Operario, caliventas",
        "OPERARIO, Caliventas",
        "Operario, 'Caliventas '",
        "Cajero, Caliventas",
    })
    @DisplayName("Credenciales incorrectas: mismo mensaje sin revelar qué campo falló")
    void credencialesIncorrectas(String usuario, String contrasena) {
        Respuesta r = api.login(usuario, contrasena);

        assertEquals(401, r.estado());
        assertEquals("Usuario o contraseña incorrectos.", r.texto("error"));
        assertFalse(r.cuerpo().has("token"));
    }

    @Test
    @DisplayName("Campos vacíos → 400")
    void camposVacios() {
        assertEquals(400, api.post("/api/login", Map.of("usuario", "", "contrasena", "")).estado());
    }

    @Test
    @DisplayName("Sin sesión, la API de eventos responde 401")
    void sinSesion() {
        assertEquals(401, api.get("/api/eventos").estado());
    }

    @Test
    @DisplayName("Una sesión alterada se rechaza")
    void sesionAlterada() {
        String token = api.login("Operario", "Caliventas").texto("token");
        String alterado = token.substring(0, token.length() - 2) + (token.endsWith("A") ? "BB" : "AA");

        assertEquals(401, new ClienteApi().conToken(alterado).get("/api/eventos").estado());
        assertEquals(200, new ClienteApi().conToken(token).get("/api/eventos").estado());
    }

    @Test
    @DisplayName("GET /api/login no está permitido")
    void metodoNoPermitido() {
        assertEquals(405, api.get("/api/login").estado());
    }
}
