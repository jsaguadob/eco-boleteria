package co.eco.pruebas.dominio;

import co.eco.pruebas.soporte.CodigoBoleta;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.concurrent.ThreadLocalRandom;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Pruebas unitarias del verificador de códigos de boleta (no necesitan servidor). */
@DisplayName("Código de boleta · dígito de control")
class CodigoBoletaTest {

    private static String cuerpoAleatorio() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 8; i++) {
            sb.append(CodigoBoleta.ALFABETO.charAt(ThreadLocalRandom.current().nextInt(CodigoBoleta.ALFABETO.length())));
        }
        return sb.toString();
    }

    @RepeatedTest(50)
    @DisplayName("Cambiar cualquier carácter invalida el código")
    void detectaUnCaracterCambiado() {
        String cuerpo = cuerpoAleatorio();
        assertTrue(CodigoBoleta.esValido(CodigoBoleta.construir(cuerpo)));

        int pos = ThreadLocalRandom.current().nextInt(8);
        char original = cuerpo.charAt(pos);
        char otro = CodigoBoleta.ALFABETO.charAt((CodigoBoleta.ALFABETO.indexOf(original) + 1
                + ThreadLocalRandom.current().nextInt(CodigoBoleta.ALFABETO.length() - 1)) % CodigoBoleta.ALFABETO.length());
        String alterado = cuerpo.substring(0, pos) + otro + cuerpo.substring(pos + 1);
        String codigoAlterado = "CV-" + alterado.substring(0, 4) + "-" + alterado.substring(4) + "-" + CodigoBoleta.digitoControl(cuerpo);

        assertFalse(CodigoBoleta.esValido(codigoAlterado), cuerpo + " → " + alterado);
    }

    @Test
    @DisplayName("Intercambiar dos caracteres vecinos distintos se detecta")
    void detectaTransposicion() {
        String cuerpo = "ABCDEFGH";
        String transpuesto = "BACDEFGH";
        String codigo = "CV-" + transpuesto.substring(0, 4) + "-" + transpuesto.substring(4) + "-" + CodigoBoleta.digitoControl(cuerpo);
        assertFalse(CodigoBoleta.esValido(codigo));
    }

    @ParameterizedTest(name = "\"{0}\" no es un código")
    @ValueSource(strings = {"", "CV-ABCD-EFGH", "cv-abcd-efgh-2", "CV-AB0D-EFGH-2", "CV-ABCD-EFGI-2", "XX-ABCD-EFGH-2"})
    @DisplayName("Formatos inválidos se rechazan (sin 0, 1, I, O; prefijo CV)")
    void formatosInvalidos(String codigo) {
        assertFalse(CodigoBoleta.esValido(codigo));
    }
}
