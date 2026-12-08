package co.eco.pruebas.e2e;

import co.eco.pruebas.soporte.ClienteApi;
import co.eco.pruebas.soporte.CodigoBoleta;
import co.eco.pruebas.soporte.Datos;
import co.eco.pruebas.soporte.Navegador;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.Select;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Un cliente crea su cuenta, aparta sillas Premium 15 minutos, paga y ve sus boletas. */
@DisplayName("Cliente con cuenta propia · interfaz (Selenium)")
class ClienteE2ETest {

    private Navegador navegador;

    @BeforeEach
    void abrir() {
        navegador = new Navegador();
    }

    @AfterEach
    void cerrar() {
        navegador.close();
    }

    private void clic(WebElement elemento) {
        ((JavascriptExecutor) navegador.driver()).executeScript("arguments[0].scrollIntoView({block:'center'})", elemento);
        Navegador.pausa(300);
        elemento.click();
    }

    private WebElement sillaLibre(String zona, int indice) {
        List<WebElement> libres = navegador.driver().findElements(By.cssSelector("#mapa .silla--" + zona + ":not([disabled])"));
        return libres.get(indice);
    }

    @Test
    @DisplayName("Registro → reserva de 2 sillas Premium con reloj de 15 min → pago → «Mis compras» → vuelve a entrar")
    void compraCompletaDelCliente() {
        String cedula = Datos.cedulaNueva();
        String usuario = "vale" + cedula;

        navegador.abrir("/");
        clic(navegador.porId("link-registro"));
        navegador.espera().until(ExpectedConditions.urlContains("registro.html"));
        navegador.escribir("nombre", "Valentina");
        navegador.escribir("apellido", "Ospina");
        navegador.escribir("cedula", cedula);
        navegador.escribir("usuario", usuario);
        navegador.escribir("contrasena", "Concierto2027");
        navegador.escribir("confirmacion", "Concierto2027");
        clic(navegador.porId("btn-crear-cuenta"));

        navegador.espera().until(ExpectedConditions.urlContains("panel.html"));
        navegador.espera().until(ExpectedConditions.textToBePresentInElementLocated(By.id("usuario-actual"), "Valentina"));
        assertEquals("Mis compras", navegador.porId("titulo-area").getText());
        assertTrue(navegador.driver().findElements(By.id("form-consulta")).isEmpty(), "El cliente no consulta a otros");
        assertTrue(navegador.porId("comprador-nombre").getText().contains("Valentina Ospina"));

        // Elige dos sillas Premium en el mapa
        new Select(navegador.porId("evento")).selectByValue(Datos.EVENTO_A);
        navegador.espera().until(ExpectedConditions.numberOfElementsToBeMoreThan(By.cssSelector("#mapa .silla--premium"), 40));
        String primera = sillaLibre("premium", 0).getAttribute("data-silla");
        clic(sillaLibre("premium", 0));
        clic(sillaLibre("premium", 1));
        // el mapa se vuelve a pintar en cada clic: se busca la silla otra vez por su id
        assertEquals("true", navegador.driver().findElement(By.cssSelector("#mapa [data-silla='" + primera + "']")).getAttribute("aria-pressed"));
        assertTrue(navegador.porId("seleccion").getText().contains("Premium"));

        clic(navegador.porId("btn-registrar"));
        WebElement reloj = navegador.porId("tiempo-restante");
        assertTrue(reloj.getText().matches("1[45]:\\d\\d"), "El reloj arranca en 15 minutos: " + reloj.getText());
        assertTrue(navegador.porId("resumen-compra").getText().contains("2 × Premium"));
        Navegador.pausa(2000); // en modo lento se ve correr el reloj

        new Select(navegador.porId("metodo-pago")).selectByValue("credito");
        clic(navegador.porId("btn-confirmar"));

        WebElement compra = navegador.visible(By.cssSelector("#area-compras .compra-registrada"));
        assertTrue(compra.getText().contains("Premium"));
        assertTrue(compra.getText().contains("comprada en línea"));
        List<WebElement> talones = compra.findElements(By.cssSelector(".talon"));
        assertEquals(2, talones.size());
        talones.forEach(t -> {
            assertTrue(CodigoBoleta.esValido(t.findElement(By.cssSelector(".talon__codigo")).getText()));
            assertTrue(t.findElement(By.cssSelector(".talon__silla")).getText().startsWith("Premium fila"));
        });
        assertTrue(navegador.porId("comprador-cupo").getText().contains("1"), "Le queda 1 boleta");

        // Cierra sesión y vuelve a entrar con su usuario: sus boletas siguen ahí
        clic(navegador.porId("tab-salir"));
        navegador.espera().until(ExpectedConditions.visibilityOfElementLocated(By.id("btn-ingresar")));
        navegador.ingresar(usuario, "Concierto2027");
        navegador.espera().until(ExpectedConditions.urlContains("panel.html"));
        clic(navegador.porId("tab-compra"));
        assertEquals(1, navegador.driver().findElements(By.cssSelector("#area-compras .compra-registrada")).size());
    }

    @Test
    @DisplayName("Un palco que otra persona tiene apartado se ve ocupado y no se puede elegir")
    void sillaApartadaSeVeOcupada() {
        ClienteApi otra = new ClienteApi().conCuentaNueva();
        List<String> sillas = otra.palcoLibre(Datos.EVENTO_B);
        assertEquals(201, otra.reservar(Datos.reserva(Datos.EVENTO_B, "palco", sillas)).estado());

        Map<String, Object> cuenta = Datos.cuenta(Datos.cedulaNueva());
        assertEquals(201, new ClienteApi().registrar(cuenta).estado());
        navegador.ingresar(cuenta.get("usuario").toString(), "Concierto2027");
        navegador.espera().until(ExpectedConditions.urlContains("panel.html"));
        clic(navegador.porId("tab-compra"));
        new Select(navegador.porId("evento")).selectByValue(Datos.EVENTO_B);

        WebElement silla = navegador.visible(By.cssSelector("#mapa [data-silla='" + sillas.get(0) + "']"));
        navegador.espera().until(ExpectedConditions.attributeContains(silla, "class", "silla--ocupada"));
        assertFalse(silla.isEnabled());
    }

    @Test
    @DisplayName("Tocar una silla de un palco elige el palco completo (4 sillas)")
    void palcoCompletoEnElMapa() {
        Map<String, Object> cuenta = Datos.cuenta(Datos.cedulaNueva());
        assertEquals(201, new ClienteApi().registrar(cuenta).estado());
        navegador.ingresar(cuenta.get("usuario").toString(), "Concierto2027");
        navegador.espera().until(ExpectedConditions.urlContains("panel.html"));
        clic(navegador.porId("tab-compra"));
        new Select(navegador.porId("evento")).selectByValue(Datos.EVENTO_A);
        navegador.espera().until(ExpectedConditions.numberOfElementsToBeMoreThan(By.cssSelector("#mapa .silla--palco"), 30));

        clic(sillaLibre("palco", 0));
        navegador.espera().until(ExpectedConditions.numberOfElementsToBe(By.cssSelector("#mapa .silla--palco[aria-pressed=true]"), 4));
        List<WebElement> elegidas = navegador.driver().findElements(By.cssSelector("#mapa .silla--palco[aria-pressed=true]"));
        String palco = elegidas.get(0).getAttribute("data-silla").substring(0, 6);
        elegidas.forEach(s -> assertTrue(s.getAttribute("data-silla").startsWith(palco), "Las 4 sillas son del mismo palco"));
        assertTrue(navegador.porId("seleccion").getText().contains("completo"));
    }

    @Test
    @DisplayName("Registro: los datos inválidos se marcan en cada campo")
    void registroInvalido() {
        navegador.abrir("/registro.html");
        navegador.escribir("nombre", "Ana María");
        navegador.escribir("cedula", "12");
        navegador.escribir("usuario", "ab");
        navegador.escribir("contrasena", "corta");
        navegador.escribir("confirmacion", "otra");
        clic(navegador.porId("btn-crear-cuenta"));

        for (String campo : List.of("nombre", "apellido", "cedula", "usuario", "contrasena", "confirmacion")) {
            assertFalse(navegador.driver().findElement(By.cssSelector("[data-error-de=" + campo + "]")).getText().isBlank(),
                    "Falta el error de " + campo);
        }
        assertTrue(navegador.ruta().contains("registro.html"), "No debe salir del registro");
    }
}
