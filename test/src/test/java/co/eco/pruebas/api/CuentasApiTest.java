package co.eco.pruebas.api;

import co.eco.pruebas.soporte.ClienteApi;
import co.eco.pruebas.soporte.ClienteApi.Respuesta;
import co.eco.pruebas.soporte.Datos;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DisplayName("Cuentas de cliente · API Node")
class CuentasApiTest {

    @Test
    @DisplayName("Registrarse crea la cuenta con la cédula y entra de una vez como cliente")
    void registroEntraComoCliente() {
        String cedula = Datos.cedulaNueva();
        ClienteApi cliente = new ClienteApi();
        Map<String, Object> cuenta = Datos.cuenta(cedula);
        cuenta.put("nombre", "valentina");
        Respuesta r = cliente.registrar(cuenta);

        assertEquals(201, r.estado(), r.cuerpo().toString());
        assertEquals("cliente", r.cuerpo().path("perfil").path("rol").asText());
        assertEquals("Valentina", r.cuerpo().path("perfil").path("nombre").asText(), "El nombre se guarda capitalizado");
        assertEquals(cedula, r.cuerpo().path("perfil").path("cedula").asText());

        Respuesta mias = cliente.get("/api/mis-compras");
        assertEquals(200, mias.estado());
        assertEquals(0, mias.cuerpo().path("compras").size());
        assertEquals(0, mias.cuerpo().path("porEvento").size());
        assertEquals(3, mias.cuerpo().path("maximo").asInt());
    }

    @Test
    @DisplayName("El cliente vuelve a entrar con su usuario (sin importar mayúsculas) y su contraseña")
    void loginDelCliente() {
        Map<String, Object> cuenta = Datos.cuenta(Datos.cedulaNueva());
        new ClienteApi().registrar(cuenta);

        Respuesta r = new ClienteApi().login(cuenta.get("usuario").toString().toUpperCase(), "Concierto2027");
        assertEquals(200, r.estado(), r.cuerpo().toString());
        assertEquals("cliente", r.cuerpo().path("perfil").path("rol").asText());

        Respuesta mala = new ClienteApi().login(cuenta.get("usuario").toString(), "Concierto2028");
        assertEquals(401, mala.estado());
        assertEquals("Usuario o contraseña incorrectos.", mala.texto("error"));
    }

    @Test
    @DisplayName("No se repite el usuario ni se abren dos cuentas con la misma cédula")
    void usuarioYCedulaUnicos() {
        String cedula = Datos.cedulaNueva();
        Map<String, Object> cuenta = Datos.cuenta(cedula);
        assertEquals(201, new ClienteApi().registrar(cuenta).estado());

        Map<String, Object> mismoUsuario = Datos.cuenta(Datos.cedulaNueva());
        mismoUsuario.put("usuario", cuenta.get("usuario"));
        Respuesta r1 = new ClienteApi().registrar(mismoUsuario);
        assertEquals(409, r1.estado());
        assertEquals("USUARIO_EXISTE", r1.texto("motivo"));

        Map<String, Object> mismaCedula = Datos.cuenta(cedula);
        mismaCedula.put("usuario", "otro" + cedula);
        Respuesta r2 = new ClienteApi().registrar(mismaCedula);
        assertEquals(409, r2.estado());
        assertEquals("CEDULA_CON_CUENTA", r2.texto("motivo"));
    }

    @Test
    @DisplayName("Una cédula que ya compró en taquilla solo puede abrir cuenta con el mismo titular")
    void titularDeLaCedula() {
        String cedula = Datos.cedulaNueva();
        Map<String, Object> compra = Datos.compra(cedula, 1);
        compra.put("nombre", "Camila");
        compra.put("apellido", "Rentería");
        assertEquals(201, new ClienteApi().conSesion().comprar(compra).estado());

        Respuesta r = new ClienteApi().registrar(Datos.cuenta(cedula)); // Valentina Ospina
        assertEquals(409, r.estado());
        assertEquals("TITULAR_DISTINTO", r.texto("motivo"));

        Map<String, Object> cuenta = Datos.cuenta(cedula);
        cuenta.put("nombre", "Camila");
        cuenta.put("apellido", "Renteria");
        Respuesta ok = new ClienteApi().registrar(cuenta);
        assertEquals(201, ok.estado(), "Las tildes no cambian el titular: " + ok.cuerpo());
        ClienteApi camila = new ClienteApi().conToken(ok.texto("token"));
        assertEquals(1, camila.get("/api/mis-compras").cuerpo().path("compras").size(),
                "Ve la compra que hizo antes en taquilla");
    }

    @ParameterizedTest(name = "{0} = ''{1}'' → 400")
    @CsvSource({
        "usuario, ab",
        "usuario, operario",
        "usuario, 'con espacio'",
        "contrasena, corta1",
        "contrasena, solamenteletras",
        "contrasena, 12345678",
        "cedula, 12ab",
        "nombre, 'Ana María'",
    })
    @DisplayName("Datos de registro inválidos")
    void registroInvalido(String campo, String valor) {
        Map<String, Object> cuenta = Datos.cuenta(Datos.cedulaNueva());
        cuenta.put(campo, valor);
        Respuesta r = new ClienteApi().registrar(cuenta);
        assertEquals(400, r.estado(), r.cuerpo().toString());
        assertFalse(r.cuerpo().path("errores").path(campo).asText().isBlank(), "Debe señalar el campo " + campo);
    }

    @Test
    @DisplayName("Cada rol ve solo lo suyo: el cliente no consulta a otros y el operario no tiene «mis compras»")
    void permisosPorRol() {
        ClienteApi cliente = new ClienteApi().conCuentaNueva();
        assertEquals(403, cliente.get("/api/cupo?cedula=1144556677&evento=" + Datos.EVENTO_A).estado());
        assertEquals(403, cliente.post("/api/consulta", Map.of("cedula", "1144556677", "apellido", "Ospina")).estado());

        ClienteApi operario = new ClienteApi().conSesion();
        assertEquals(403, operario.get("/api/mis-compras").estado());

        Respuesta sinSesion = new ClienteApi().get("/api/mis-compras");
        assertEquals(401, sinSesion.estado());
        assertTrue(sinSesion.texto("error").length() > 0);
    }
}
