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
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.Select;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Pestañas Eventos, Compra y Cerrar sesión en un navegador real. */
@DisplayName("Panel de ventas · interfaz (Selenium)")
class PanelE2ETest {

    private Navegador navegador;

    @BeforeEach
    void ingresar() {
        navegador = new Navegador();
        navegador.ingresarComoOperario();
    }

    @AfterEach
    void cerrar() {
        navegador.close();
    }

    @Test
    @DisplayName("Eventos: el carrusel tiene al menos 3 conciertos y las flechas lo mueven")
    void carruselDeConciertos() {
        navegador.espera().until(ExpectedConditions.numberOfElementsToBeMoreThan(By.cssSelector(".diapositiva"), 2));
        List<WebElement> puntos = navegador.driver().findElements(By.cssSelector(".carrusel__punto"));
        assertTrue(puntos.size() >= 3);
        assertEquals("true", puntos.get(0).getAttribute("aria-current"));

        navegador.porId("carrusel-siguiente").click();
        assertEquals("true", puntos.get(1).getAttribute("aria-current"));
        navegador.porId("carrusel-anterior").click();
        navegador.porId("carrusel-anterior").click();
        assertEquals("true", puntos.get(puntos.size() - 1).getAttribute("aria-current"), "Debe dar la vuelta al final");

        // cada diapositiva trae su afiche (imagen SVG generada)
        assertTrue(navegador.driver().findElements(By.cssSelector(".diapositiva__afiche svg")).size() >= 3);
    }

    @Test
    @DisplayName("El botón Comprar del carrusel abre la pestaña Compra con el evento elegido")
    void comprarDesdeElCarrusel() {
        WebElement boton = navegador.visible(By.cssSelector(".diapositiva[aria-hidden=false] [data-comprar]"));
        String evento = boton.getAttribute("data-comprar");
        boton.click();

        assertTrue(navegador.porId("panel-compra").isDisplayed());
        assertEquals(evento, new Select(navegador.porId("evento")).getFirstSelectedOption().getAttribute("value"));
    }

    @Test
    @DisplayName("Compra: la lista de pago se habilita solo después de registrar y la compra pasa al área")
    void compraCompletaLlegaAlArea() {
        navegador.porId("tab-compra").click();
        WebElement metodo = navegador.porId("metodo-pago");
        assertFalse(metodo.isEnabled(), "El medio de pago no debe estar disponible antes del registro");

        String cedula = Datos.cedulaNueva();
        llenarRegistro("Camila", "Rentería", cedula, Datos.EVENTO_B, "2");
        navegador.porId("btn-registrar").click();

        navegador.espera().until(ExpectedConditions.elementToBeClickable(By.id("metodo-pago")));
        assertFalse(navegador.porId("nombre").isEnabled(), "El registro queda bloqueado mientras se elige el pago");
        new Select(navegador.porId("metodo-pago")).selectByValue("credito");
        navegador.porId("btn-confirmar").click();

        WebElement compra = navegador.visible(By.cssSelector("#area-compras .compra-registrada"));
        assertTrue(compra.getText().contains("Camila Rentería"));
        assertTrue(compra.getText().contains("CC ••••••" + cedula.substring(6)), "La cédula va enmascarada");
        assertFalse(compra.getText().contains(cedula), "La cédula completa no debe verse en pantalla");
        assertTrue(compra.getText().contains("Tarjeta de crédito"));
        List<String> codigos = compra.findElements(By.cssSelector(".talon__codigo")).stream().map(WebElement::getText).toList();
        assertEquals(2, codigos.size());
        codigos.forEach(c -> assertTrue(CodigoBoleta.esValido(c), "Código inválido en el área: " + c));
        assertTrue(navegador.porId("mensaje-compra").getText().startsWith("Compra registrada"));
        assertTrue(navegador.porId("nombre").isEnabled(), "Tras comprar, el formulario vuelve al paso 1");

        // Al empezar con el siguiente cliente, el comprobante anterior desaparece.
        navegador.porId("nombre").sendKeys("Luis");
        assertTrue(navegador.driver().findElements(By.cssSelector("#area-compras .compra-registrada")).isEmpty());
        assertTrue(navegador.porId("area-vacia").isDisplayed());
    }

    @Test
    @DisplayName("Privacidad: el área no muestra compras hechas antes ni de otros clientes")
    void areaNoMuestraComprasAjenas() {
        assertEquals(201, new ClienteApi().conSesion().comprar(Datos.compra(Datos.cedulaNueva(), 1)).estado());

        navegador.porId("tab-compra").click();
        assertTrue(navegador.porId("area-vacia").isDisplayed());
        assertTrue(navegador.driver().findElements(By.cssSelector("#area-compras .compra-registrada")).isEmpty());
    }

    @Test
    @DisplayName("Compra: una cédula con 3 boletas no puede pasar al pago")
    void cedulaSinCupoNoAvanza() {
        String cedula = Datos.cedulaNueva();
        assertEquals(201, new ClienteApi().conSesion().comprar(Datos.compra(cedula, 3)).estado());

        navegador.porId("tab-compra").click();
        llenarRegistro("Valentina", "Ospina", cedula, Datos.EVENTO_A, "1");
        navegador.porId("btn-registrar").click();

        WebElement mensaje = navegador.porId("mensaje-compra");
        navegador.espera().until(ExpectedConditions.textToBePresentInElement(mensaje, "ya compró las 3 boletas"));
        assertFalse(navegador.porId("metodo-pago").isEnabled());
    }

    @Test
    @DisplayName("Compra: datos inválidos se marcan en el campo sin llamar al servidor")
    void validacionDelFormulario() {
        navegador.porId("tab-compra").click();
        llenarRegistro("Ana María", "Pérez", "12ab", "", "1");
        navegador.porId("btn-registrar").click();

        assertNotEquals("", navegador.visible(By.cssSelector("[data-error-de=nombre]")).getText());
        assertNotEquals("", navegador.visible(By.cssSelector("[data-error-de=cedula]")).getText());
        assertNotEquals("", navegador.visible(By.cssSelector("[data-error-de=eventoId]")).getText());
        assertFalse(navegador.porId("metodo-pago").isEnabled());
    }

    @Test
    @DisplayName("Consultar con cédula y primer apellido muestra todas las compras de ese cliente")
    void consultarComprasDeUnCliente() {
        String cedula = Datos.cedulaNueva();
        ClienteApi api = new ClienteApi().conSesion();
        assertEquals(201, api.comprar(Datos.compra(cedula, Datos.EVENTO_A, 1, "debito")).estado());
        assertEquals(201, api.comprar(Datos.compra(cedula, Datos.EVENTO_B, 2, "punto_fisico")).estado());

        navegador.porId("tab-compra").click();
        navegador.escribir("consulta-cedula", cedula);
        navegador.escribir("consulta-apellido", "ospina");
        navegador.porId("btn-consultar").click();

        navegador.espera().until(d -> d.findElements(By.cssSelector("#area-compras .compra-registrada")).size() == 2);
        String texto = navegador.porId("area-compras").getText();
        assertTrue(texto.contains("Compras de Valentina Ospina"));
        // el cupo se muestra por concierto: 1 de 3 en uno y 2 de 3 en el otro
        List<String> cupos = navegador.driver().findElements(By.cssSelector(".cupos-evento strong")).stream().map(WebElement::getText).sorted().toList();
        assertEquals(List.of("1 de 3", "2 de 3"), cupos);
        assertFalse(texto.contains(cedula), "La cédula completa no debe verse");
        assertEquals(3, navegador.driver().findElements(By.cssSelector("#area-compras .talon")).size());

        navegador.escribir("consulta-cedula", cedula);
        navegador.escribir("consulta-apellido", "Restrepo");
        navegador.porId("btn-consultar").click();
        navegador.espera().until(ExpectedConditions.textToBePresentInElementLocated(By.id("mensaje-consulta"), "No encontramos"));
        assertTrue(navegador.driver().findElements(By.cssSelector("#area-compras .compra-registrada")).isEmpty());
    }

    @Test
    @DisplayName("Cerrar sesión vuelve al login y el panel deja de estar disponible")
    void cerrarSesion() {
        navegador.porId("tab-salir").click();
        navegador.porId("form-login");

        navegador.abrir("/panel.html");
        navegador.espera().until(ExpectedConditions.not(ExpectedConditions.urlContains("panel.html")));
        navegador.porId("form-login");
    }

    private void llenarRegistro(String nombre, String apellido, String cedula, String evento, String cantidad) {
        navegador.escribir("nombre", nombre);
        navegador.escribir("apellido", apellido);
        navegador.escribir("cedula", cedula);
        navegador.espera().until(d -> d.findElements(By.cssSelector("#evento option")).size() > 1);
        new Select(navegador.porId("evento")).selectByValue(evento);
        new Select(navegador.porId("cantidad")).selectByValue(cantidad);
    }
}
