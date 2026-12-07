package co.eco.pruebas.soporte;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Implementación en Java, independiente del backend Node, del dígito de control de las boletas
 * (Luhn mod 32). Si el servidor genera un código que esta clase no valida, la prueba de contrato falla.
 */
public final class CodigoBoleta {

    public static final String ALFABETO = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final Pattern FORMATO = Pattern.compile("^CV-([2-9A-HJ-NP-Z]{4})-([2-9A-HJ-NP-Z]{4})-([2-9A-HJ-NP-Z])$");

    private CodigoBoleta() {
    }

    public static char digitoControl(String cuerpo) {
        int n = ALFABETO.length();
        int factor = 2;
        int suma = 0;
        for (int i = cuerpo.length() - 1; i >= 0; i--) {
            int valor = ALFABETO.indexOf(cuerpo.charAt(i));
            if (valor < 0) {
                throw new IllegalArgumentException("Carácter fuera del alfabeto: " + cuerpo.charAt(i));
            }
            int sumando = factor * valor;
            factor = factor == 2 ? 1 : 2;
            suma += sumando / n + sumando % n;
        }
        return ALFABETO.charAt((n - suma % n) % n);
    }

    public static boolean esValido(String codigo) {
        Matcher m = FORMATO.matcher(codigo == null ? "" : codigo);
        return m.matches() && digitoControl(m.group(1) + m.group(2)) == m.group(3).charAt(0);
    }

    public static String construir(String cuerpo8) {
        return "CV-" + cuerpo8.substring(0, 4) + "-" + cuerpo8.substring(4) + "-" + digitoControl(cuerpo8);
    }
}
