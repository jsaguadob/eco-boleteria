package co.eco.pruebas.soporte;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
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

    /** Datos de registro de un cliente; el usuario se deriva de la cédula para que sea único. */
    public static Map<String, Object> cuenta(String cedula) {
        Map<String, Object> c = new HashMap<>();
        c.put("nombre", "Valentina");
        c.put("apellido", "Ospina");
        c.put("cedula", cedula);
        c.put("usuario", "vale" + cedula);
        c.put("contrasena", "Concierto2027");
        return c;
    }

    /** Reserva de sillas numeradas (palco, premium, preferencial). */
    public static Map<String, Object> reserva(String evento, String zona, List<String> sillas) {
        Map<String, Object> r = new HashMap<>();
        r.put("eventoId", evento);
        r.put("zona", zona);
        r.put("sillas", sillas);
        return r;
    }

    /** Reserva en General (de pie, sin silla). */
    public static Map<String, Object> reservaGeneral(String evento, int cantidad) {
        Map<String, Object> r = new HashMap<>();
        r.put("eventoId", evento);
        r.put("zona", "general");
        r.put("cantidad", cantidad);
        return r;
    }

    /** Las 4 sillas de un palco (PAL-03-1 … PAL-03-4). */
    public static List<String> sillasDelPalco(int palco) {
        List<String> ids = new ArrayList<>();
        for (int s = 1; s <= 4; s++) {
            ids.add(String.format("PAL-%02d-%d", palco, s));
        }
        return ids;
    }

    /** Mismo plano que backend/dominio/localidades.mjs. */
    public static List<String> sillasDeZona(String zona) {
        List<String> ids = new ArrayList<>();
        switch (zona) {
            case "palco" -> {
                for (int p = 1; p <= 10; p++) {
                    for (int s = 1; s <= 4; s++) {
                        ids.add(String.format("PAL-%02d-%d", p, s));
                    }
                }
            }
            case "premium" -> filas(ids, "PRE", "ABC", 16);
            case "preferencial" -> filas(ids, "PRF", "DEFGH", 20);
            default -> throw new IllegalArgumentException("Localidad sin sillas: " + zona);
        }
        return ids;
    }

    private static void filas(List<String> ids, String prefijo, String filas, int porFila) {
        for (char f : filas.toCharArray()) {
            for (int s = 1; s <= porFila; s++) {
                ids.add(String.format("%s-%c-%02d", prefijo, f, s));
            }
        }
    }

    public static Map<String, Object> compra(String cedula, int cantidad) {
        return compra(cedula, EVENTO_A, cantidad, "debito");
    }
}
