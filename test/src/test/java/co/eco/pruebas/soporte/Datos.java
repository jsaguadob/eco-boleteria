package co.eco.pruebas.soporte;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

/** Datos de prueba: cada prueba usa una cédula nueva para no depender de lo que ya hay en la base. */
public final class Datos {

    public static final String EVENTO_A = "nebula-synth-2027";
    public static final String EVENTO_B = "marimba-puerto-2027";

    private Datos() {
    }

    /** Cédula de 10 dígitos que empieza por 9 (rango que no usan los datos reales de ejemplo). */
    public static String cedulaNueva() {
        return "9" + String.format("%09d", ThreadLocalRandom.current().nextLong(1_000_000_000L));
    }

    public static Map<String, Object> compra(String cedula, String evento, int cantidad, String metodoPago) {
        Map<String, Object> c = new HashMap<>();
        c.put("nombre", "Valentina");
        c.put("apellido", "Ospina");
        c.put("cedula", cedula);
        c.put("eventoId", evento);
        c.put("cantidad", cantidad);
        c.put("metodoPago", metodoPago);
        return c;
    }

    public static Map<String, Object> compra(String cedula, int cantidad) {
        return compra(cedula, EVENTO_A, cantidad, "debito");
    }
}
