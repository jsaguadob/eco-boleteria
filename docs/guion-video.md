# Guion del video para el cliente (≈ 6 minutos)

Objetivo: mostrar cómo se crea el repositorio en GitHub, cómo se registran al menos 2 requerimientos y cómo se carga el proyecto.
Grabar la pantalla (por ejemplo con la Barra de juegos de Windows, `Win + Alt + R`, u OBS) y narrar en voz alta.

## 1. Presentación (30 s)
- «Este es el sistema de taquilla de Eco para vender boletas de conciertos. Les voy a mostrar cómo queda en GitHub.»

## 2. Crear el repositorio (1 min)
1. Entrar a github.com con la cuenta personal → botón **New** (o `+` → *New repository*).
2. Nombre: `eco-boleteria`. Descripción: «Taquilla web de Eco: venta de boletas para conciertos».
3. Público, **sin** README (el proyecto ya trae uno) → **Create repository**.
4. Explicar la pantalla vacía con las instrucciones de `git remote add` y `git push`.

## 3. Crear 2 requerimientos como issues (2 min)
1. Pestaña **Issues** → **Labels** → crear las etiquetas `funcional`, `no funcional`, `dominio`, `interfaz` (si no existen).
2. **New issue**:
   - Título: `RF-01 Login del operario`
   - Descripción: «La ventana de login solo permite ingresar al usuario **Operario** con la contraseña **Caliventas**. Si los datos son correctos se abre automáticamente el panel de ventas. Criterio de aceptación: prueba `LoginE2ETest`.»
   - Etiqueta `funcional` → **Submit new issue**.
3. **New issue**:
   - Título: `RD-02 Tope de 3 boletas por cédula en cada concierto`
   - Descripción: «Por cédula registrada solo se pueden comprar 3 boletas por concierto; para otro concierto tiene otras 3. La excepción es el palco completo (4). Criterio de aceptación: prueba `CompraApiTest.topeDeTresPorCedula`.»
   - Etiqueta `dominio` → **Submit new issue**.
4. Mostrar que el resto de requerimientos están en `docs/requerimientos.md` (funcionales, no funcionales, de dominio y de interfaz).

## 4. Cargar el proyecto (1 min 30 s)
En una terminal, dentro de la carpeta del proyecto:

```bash
git status
git remote add origin https://github.com/<usuario>/eco-boleteria.git
git push -u origin main
```

Recargar GitHub y recorrer las carpetas: `public/` (HTML, CSS, JS), `backend/` (Node), `test/` (pruebas Java), `docs/`.
Abrir la pestaña **Actions** y mostrar que las pruebas automatizadas corren solas.

## 5. Demo rápida (1 min)
- Abrir el sitio en Netlify → login con un error (muestra el mensaje) → login correcto (abre el panel).
- Eventos: carrusel. Compra: registrar un cliente, elegir medio de pago, confirmar → aparece en el área de compras; pulsar ▶ para escuchar la huella sonora.
- Intentar una cuarta boleta para el mismo concierto con la misma cédula → el sistema la bloquea (para otro concierto sí deja).
- Cerrar sesión → «Crea tu cuenta»: registrar un cliente con su cédula → entra directo. Elegir 2 sillas **Premium** en el mapa (mostrar que los Palcos cuestan más) → «Reservar por 15 minutos» → señalar el reloj → pagar → aparecen en «Mis compras» con su silla.
- Cerrar sesión → vuelve al login.

## 6. Cierre (15 s)
- Mostrar la prueba automática del login: `test\mvnw.cmd -f test\pom.xml test "-Dtest=LoginE2ETest" "-Dheadless=false" "-Dlento=true"`. Chrome se abre solo, intenta ingresar con datos equivocados (sale el error) y luego con Operario / Caliventas (abre el panel). Al final Maven muestra `Tests run: 9, Failures: 0`.
