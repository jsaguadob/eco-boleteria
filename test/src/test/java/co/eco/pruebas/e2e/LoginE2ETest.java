package co.eco.pruebas.e2e;

import co.eco.pruebas.soporte.Navegador;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.openqa.selenium.By;
import org.openqa.selenium.Keys;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Prueba automática del Login en un navegador real (requisito de entrega). */
@DisplayName("Login · interfaz (Selenium)")
class LoginE2ETest {

    private Navegador navegador;

    @BeforeEach
    void abrirNavegador() {
        navegador = new Navegador();
    }

    @AfterEach
    void cerrarNavegador() {
        navegador.close();
    }

    @Test
    @DisplayName("Operario / Caliventas abre automáticamente la segunda ventana con 3 pestañas")
    void credencialesCorrectasAbrenElPanel() {
        navegador.ingresarComoOperario();

        assertTrue(navegador.ruta().startsWith("/panel.html"), "Debe quedar en el panel: " + navegador.ruta());
        List<String> pestanas = navegador.driver().findElements(By.cssSelector("[role=tab]"))
                .stream().map(WebElement::getText).toList();
        assertEquals(List.of("Eventos", "Compra", "Cerrar sesión"), pestanas);
        assertEquals("true", navegador.porId("tab-eventos").getAttribute("aria-selected"));
    }

    @ParameterizedTest(name = "usuario=\"{0}\" contraseña=\"{1}\" se rechaza")
    @CsvSource({
        "Operario, caliventas",
        "operario, Caliventas",
        "Operario, Caliventas2",
        "Admin, Caliventas",
    })
    @DisplayName("Credenciales incorrectas muestran error y se queda en el login")
    void credencialesIncorrectasNoIngresan(String usuario, String contrasena) {
        navegador.ingresar(usuario, contrasena);

        WebElement mensaje = navegador.porId("mensaje-login");
        assertEquals("Usuario o contraseña incorrectos.", mensaje.getText());
        assertTrue(navegador.ruta().matches("/(index\\.html)?"), "No debe salir del login: " + navegador.ruta());
    }

    @Test
    @DisplayName("Campos vacíos avisan sin enviar el formulario")
    void camposVaciosAvisan() {
        navegador.abrir("/");
        navegador.porId("btn-ingresar").click();

        assertEquals("Escribe el usuario y la contraseña.", navegador.porId("mensaje-login").getText());
        assertEquals("usuario", navegador.driver().switchTo().activeElement().getAttribute("id"));
    }

    @Test
    @DisplayName("La tecla Enter también ingresa")
    void enterEnviaElFormulario() {
        navegador.abrir("/");
        navegador.escribir("usuario", "Operario");
        navegador.escribir("contrasena", "Caliventas");
        navegador.porId("contrasena").sendKeys(Keys.ENTER);

        navegador.espera().until(ExpectedConditions.urlContains("panel.html"));
    }

    @Test
    @DisplayName("Entrar directo a panel.html sin sesión redirige al login")
    void panelSinSesionRedirigeAlLogin() {
        navegador.abrir("/panel.html");

        navegador.espera().until(ExpectedConditions.not(ExpectedConditions.urlContains("panel.html")));
        navegador.porId("form-login");
    }

    @Test
    @DisplayName("El botón Ver muestra y oculta la contraseña")
    void verContrasena() {
        navegador.abrir("/");
        WebElement clave = navegador.porId("contrasena");
        navegador.porId("btn-ver-clave").click();
        assertEquals("text", clave.getAttribute("type"));
        navegador.porId("btn-ver-clave").click();
        assertEquals("password", clave.getAttribute("type"));
    }
}
