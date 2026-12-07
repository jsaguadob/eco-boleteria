package co.eco.pruebas.soporte;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.chrome.ChromeOptions;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;

/** Envuelve Chrome (Selenium) con las acciones que usan las pruebas de interfaz. */
public final class Navegador implements AutoCloseable {

    private final WebDriver driver;
    private final WebDriverWait espera;
    private final String base;

    public Navegador() {
        ChromeOptions opciones = new ChromeOptions();
        if (Entorno.navegadorOculto()) {
            opciones.addArguments("--headless=new");
        }
        opciones.addArguments("--window-size=1366,900", "--lang=es-CO", "--no-sandbox", "--disable-dev-shm-usage",
                "--autoplay-policy=no-user-gesture-required");
        this.driver = new ChromeDriver(opciones); // Selenium Manager descarga el driver adecuado
        this.espera = new WebDriverWait(driver, Duration.ofSeconds(15));
        this.base = Entorno.baseUrl();
    }

    public WebDriver driver() {
        return driver;
    }

    public WebDriverWait espera() {
        return espera;
    }

    public void abrir(String ruta) {
        driver.get(base + ruta);
    }

    public WebElement visible(By selector) {
        return espera.until(ExpectedConditions.visibilityOfElementLocated(selector));
    }

    public WebElement porId(String id) {
        return visible(By.id(id));
    }

    public void escribir(String id, String texto) {
        WebElement campo = porId(id);
        campo.clear();
        if (!Entorno.modoLento()) {
            campo.sendKeys(texto);
            return;
        }
        for (char c : texto.toCharArray()) {
            campo.sendKeys(String.valueOf(c));
            pausa(90);
        }
        pausa(400);
    }

    public void ingresar(String usuario, String contrasena) {
        abrir("/");
        pausa(800);
        escribir("usuario", usuario);
        escribir("contrasena", contrasena);
        porId("btn-ingresar").click();
        pausa(1500); // en modo lento deja ver el resultado antes de seguir
    }

    /** Pausa solo en modo lento; en ejecución normal no cuesta nada. */
    public static void pausa(long milisegundos) {
        if (!Entorno.modoLento()) {
            return;
        }
        try {
            Thread.sleep(milisegundos);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /** Ingresa con la cuenta del operario y espera a que el panel abra solo. */
    public void ingresarComoOperario() {
        ingresar(ClienteApi.USUARIO, ClienteApi.CONTRASENA);
        espera.until(ExpectedConditions.urlContains("panel.html"));
        porId("tab-eventos");
    }

    public String ruta() {
        return driver.getCurrentUrl().replace(base, "");
    }

    @Override
    public void close() {
        pausa(1200);
        driver.quit();
    }
}
