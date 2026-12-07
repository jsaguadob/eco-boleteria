package co.eco.pruebas.soporte;

/**
 * Resuelve contra qué sitio corren las pruebas.
 * <ul>
 *   <li>{@code -DbaseUrl=https://mi-sitio.netlify.app}: prueba el sitio publicado.</li>
 *   <li>Sin baseUrl: arranca el servidor local de Node (una sola vez para toda la ejecución).</li>
 * </ul>
 */
public final class Entorno {

    private static String baseUrl;

    private Entorno() {
    }

    public static synchronized String baseUrl() {
        if (baseUrl == null) {
            String configurada = primeraNoVacia(System.getProperty("baseUrl"), System.getenv("BASE_URL"));
            baseUrl = configurada != null ? configurada.replaceAll("/+$", "") : ServidorLocal.iniciar();
        }
        return baseUrl;
    }

    public static boolean navegadorOculto() {
        return !"false".equalsIgnoreCase(System.getProperty("headless", "true"));
    }

    /** {@code -Dlento=true}: escribe letra por letra y hace pausas, para ver (o grabar) la prueba. */
    public static boolean modoLento() {
        return "true".equalsIgnoreCase(System.getProperty("lento", "false"));
    }

    private static String primeraNoVacia(String... valores) {
        for (String v : valores) {
            if (v != null && !v.isBlank()) {
                return v.trim();
            }
        }
        return null;
    }
}
