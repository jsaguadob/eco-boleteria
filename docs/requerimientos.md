# Requerimientos · Eco, boletería de conciertos

Caso de estudio B: empresa de venta de boletas para conciertos que necesita una aplicación web para gestionar sus ventas.
Cada requerimiento también está registrado como *issue* en GitHub, con la etiqueta de su tipo (`funcional`, `no funcional`, `dominio`, `interfaz`).

La columna **Prueba** indica qué prueba automatizada en Java lo verifica (carpeta `test/src/test/java/co/eco/pruebas`).

## 1. Requerimientos funcionales

| ID | Requerimiento | Prueba |
|----|---------------|--------|
| RF-01 | El sistema muestra una ventana de login con usuario y contraseña. El usuario **Operario** con la contraseña **Caliventas** entra a la taquilla; los clientes entran con la cuenta que crearon (RF-14). | `LoginE2ETest`, `LoginApiTest` |
| RF-02 | Si los datos son correctos, se abre automáticamente la segunda ventana (panel de ventas) sin pasos adicionales. | `LoginE2ETest.credencialesCorrectasAbrenElPanel` |
| RF-03 | Si los datos son incorrectos, el sistema muestra «Usuario o contraseña incorrectos.» y permanece en el login. | `LoginE2ETest.credencialesIncorrectasNoIngresan` |
| RF-04 | El panel tiene tres pestañas en la parte superior: **Eventos**, **Compra** y **Cerrar sesión**. | `LoginE2ETest.credencialesCorrectasAbrenElPanel` |
| RF-05 | La pestaña Eventos muestra un carrusel de imágenes con mínimo 3 conciertos con fechas próximas. | `PanelE2ETest.carruselDeConciertos`, `EventosApiTest` |
| RF-06 | La pestaña Compra habilita un formulario donde se registra primer nombre, primer apellido, cédula, evento y cantidad de boletas. | `PanelE2ETest.compraCompletaLlegaAlArea` |
| RF-07 | Por cédula registrada solo se pueden comprar 3 boletas **por concierto** (para otro concierto tiene otras 3). | `CompraApiTest.topeDeTresPorCedula`, `topePorConcierto`, `PanelE2ETest.cedulaSinCupoNoAvanza` |
| RF-08 | Al terminar el registro se habilita una lista para escoger el medio de pago: tarjeta débito, tarjeta de crédito o punto de venta físico. | `PanelE2ETest.compraCompletaLlegaAlArea`, `CompraApiTest.mediosDePago` |
| RF-09 | La información de la compra confirmada pasa al **Área de compras** como comprobante: cliente, cédula enmascarada, evento, medio de pago, total y boletas. Solo se muestra la compra recién confirmada y se retira al empezar con el siguiente cliente. | `PanelE2ETest.compraCompletaLlegaAlArea`, `CompraApiTest.compraParaElArea` |
| RF-10 | La pestaña Cerrar sesión regresa al login y elimina la sesión. | `PanelE2ETest.cerrarSesion` |
| RF-11 | Cada boleta recibe un código único con dígito de control (`CV-XXXX-XXXX-C`) y una huella sonora que se puede escuchar desde el área de compras. | `CompraApiTest.compraValida`, `CodigoBoletaTest` |
| RF-12 | Desde el carrusel, el botón «Comprar boletas» abre la pestaña Compra con el concierto ya elegido. | `PanelE2ETest.comprarDesdeElCarrusel` |
| RF-13 | En el área de compras se pueden consultar todas las compras de un cliente escribiendo su cédula **y** su primer apellido; se muestran sus boletas y cuántas lleva de las 3 permitidas. | `PanelE2ETest.consultarComprasDeUnCliente`, `CompraApiTest.consultaDeUnCliente` |
| RF-14 | Cualquier persona puede **crear su propia cuenta** desde el login («Crea tu cuenta») con primer nombre, primer apellido, cédula, usuario y contraseña; al crearla entra directo al panel como cliente. Una cédula solo puede tener una cuenta y el usuario no se repite. | `CuentasApiTest`, `ClienteE2ETest.compraCompletaDelCliente` |
| RF-15 | El cliente compra a su propio nombre: sus datos salen de la cuenta, no los vuelve a escribir, y en el área ve **«Mis compras»** con todas sus boletas y cuántas lleva en cada concierto (también las que compró antes en taquilla con su cédula). | `ReservasApiTest.clienteNoSuplantaAOtro`, `CuentasApiTest.titularDeLaCedula` |
| RF-16 | Cada concierto se vende por **localidades** con precio distinto: **Palco** (4 × General por silla, 10 palcos de 4 sillas que se venden **completos**), **Premium** (2,5 ×, filas A–C), **Preferencial** (1,6 ×, filas D–H) y **General** (de pie, sin silla). El carrusel muestra los precios de cada una. | `EventosApiTest.localidadesConPrecios` |
| RF-17 | En las localidades numeradas el comprador elige sus sillas en un **mapa del escenario** (tarima, palcos a los lados, platea); las sillas vendidas o apartadas por otros se ven ocupadas y no se pueden elegir. | `ClienteE2ETest.sillaApartadaSeVeOcupada`, `ReservasApiTest.sillaApartadaNoSeRepite` |
| RF-18 | Al reservar, las boletas quedan **apartadas 15 minutos** con un reloj en pantalla; si se paga a tiempo se emite una boleta por silla; si se cancela o vence el tiempo, las sillas vuelven a quedar libres. | `ReservasApiTest.reservaPremiumDeQuinceMinutos`, `pagarLaReserva`, `cancelarLiberaSillas`, `VencimientoReservaTest` |

## 2. Requerimientos no funcionales

| ID | Requerimiento | Prueba / evidencia |
|----|---------------|--------------------|
| RNF-01 | **Arquitectura por capas**: HTML (`public/*.html`), CSS (`public/css`), JS del navegador (`public/js`), Node (`backend/` + `netlify/functions`) y pruebas (`test/`) en carpetas separadas. | Estructura del repositorio |
| RNF-02 | **Seguridad**: la contraseña se guarda con *scrypt* y sal aleatoria; la sesión es un token firmado con HMAC-SHA256 que vence a las 8 horas; toda la API, menos el login, exige sesión. | `LoginApiTest.sinSesion`, `sesionAlterada` |
| RNF-03 | **Integridad**: las reglas se validan en el servidor y también con restricciones `CHECK` en PostgreSQL; el navegador nunca es la última palabra. | `CompraApiTest.datosInvalidos` |
| RNF-04 | **Concurrencia**: dos taquillas que venden a la misma cédula al mismo tiempo no pueden superar el tope (bloqueo transaccional por cédula). | `CompraApiTest.comprasSimultaneas` |
| RNF-05 | **Disponibilidad**: publicado en Netlify (sitio estático + funciones Node) con base de datos PostgreSQL administrada (Neon / Netlify DB). | URL pública del sitio |
| RNF-06 | **Pruebas automatizadas**: JUnit 6 + Selenium; GitHub Actions las corre en cada *push* contra un PostgreSQL real. | `.github/workflows/pruebas.yml` |
| RNF-07 | **Rendimiento**: sin *frameworks* en el navegador (JS nativo en módulos); cada pantalla carga en menos de 2 s con una conexión 4G. | Herramientas del navegador |
| RNF-08 | **Accesibilidad**: pestañas con el patrón ARIA (`tablist`/`tab`/`tabpanel`), navegación con teclado, mensajes con `role="alert"` y respeto por «reducir movimiento». | Revisión manual / Lighthouse |
| RNF-09 | **Privacidad**: la sesión se guarda en `sessionStorage` (se borra al cerrar la pestaña); el error del login no revela si falló el usuario o la contraseña. | `LoginApiTest.credencialesIncorrectas` |
| RNF-10 | **Privacidad de los compradores**: la pantalla de taquilla puede estar a la vista del público, así que el área nunca lista compras de otros clientes, la cédula se muestra enmascarada (`••••••6677`) y la API no ofrece un listado de compras; la consulta de un cliente exige cédula + primer apellido y el error no revela si la cédula existe. | `PanelE2ETest.areaNoMuestraComprasAjenas`, `CompraApiTest.sinListadoDeCompras`, `consultaNoCoincide` |
| RNF-11 | **Concurrencia de sillas**: si dos personas piden la misma silla al mismo tiempo, solo una la consigue (clave primaria evento + silla dentro de la transacción). | `ReservasApiTest.mismaSillaEnParalelo` |
| RNF-12 | **Roles**: el operario vende en taquilla y consulta clientes; el cliente solo ve sus compras. Una reserva solo la puede pagar o cancelar quien la hizo. | `CuentasApiTest.permisosPorRol`, `ReservasApiTest.reservaAjena` |

## 3. Requerimientos de dominio

| ID | Requerimiento | Prueba |
|----|---------------|--------|
| RD-01 | Una cédula colombiana tiene entre 6 y 10 dígitos y no empieza por 0. | `CompraApiTest.datosInvalidos` |
| RD-02 | El tope de **3 boletas por cédula es por concierto**: suma las compras de esa cédula para el mismo evento; cada concierto tiene su propio cupo (política de la organización contra la reventa). La única excepción es el **palco completo** (4 boletas): solo lo compra una cédula que todavía no tiene boletas para ese concierto, y después del palco ya no compra más para él. | `CompraApiTest.topePorConcierto`, `ReservasApiTest.palcoCompleto`, `palcoSoloSinBoletasPrevias` |
| RD-03 | Una cédula queda asociada al titular de su primera compra; no se puede usar con otro nombre (sí se aceptan diferencias de tildes o mayúsculas). | `CompraApiTest.cedulaDeOtroTitular`, `mismoTitularConTildes` |
| RD-04 | Solo se venden boletas de conciertos con fecha futura y con aforo disponible. | `EventosApiTest.conciertosProximos` |
| RD-05 | El total de la compra es precio de la localidad × cantidad, en pesos colombianos (COP). | `CompraApiTest.compraValida` |
| RD-06 | Los medios de pago válidos son exactamente: tarjeta débito, tarjeta de crédito y punto de venta físico. | `CompraApiTest.mediosDePago` |
| RD-07 | Cada compra queda asociada al operario que la registró y a la hora de venta. | Área de compras («Vendida por…») |
| RD-08 | Una reserva dura **15 minutos**; mientras está vigente sus sillas no se le venden a nadie más. Una persona tiene una sola reserva activa: si reserva de nuevo, la anterior se libera. | `ReservasApiTest.nuevaReservaReemplazaLaAnterior` |
| RD-09 | El precio de cada localidad sale del precio base del concierto (General) por un factor, redondeado a miles: Palco ×4, Premium ×2,5, Preferencial ×1,6. | `EventosApiTest.localidadesConPrecios` |
| RD-10 | El tope de 3 boletas por cédula y concierto también aplica al reservar y se vuelve a revisar al pagar. Cada compra registra su canal: **web** (cliente con cuenta) o **taquilla** (operario). | `ReservasApiTest.topeEnReservas`, `operarioReservaParaCliente`, `palcoIncompleto` |

## 4. Requerimientos de interfaz

| ID | Requerimiento | Prueba |
|----|---------------|--------|
| RI-01 | El login tiene forma de boleta (talón perforado + cuerpo), campos Usuario y Contraseña, botón «Ver» para mostrar la contraseña y botón «Ingresar». Enter también envía. | `LoginE2ETest.verContrasena`, `enterEnviaElFormulario` |
| RI-02 | Las tres pestañas están en una barra fija en la parte superior; la activa se resalta en color coral. | `LoginE2ETest` |
| RI-03 | El carrusel tiene flechas, puntos indicadores, avance automático cada 6 s (pausa al pasar el mouse) y deslizamiento táctil. Cada concierto muestra afiche, fecha, lugar, precio y el **pulso de aforo** (porcentaje vendido). | `PanelE2ETest.carruselDeConciertos` |
| RI-04 | El formulario de compra tiene dos pasos numerados: (1) Registro del cliente y (2) Medio de pago; el paso 2 está deshabilitado hasta completar el paso 1. | `PanelE2ETest.compraCompletaLlegaAlArea` |
| RI-05 | Los errores se muestran junto al campo que los causa; los mensajes generales aparecen debajo del formulario. | `PanelE2ETest.validacionDelFormulario` |
| RI-06 | El Área de compras está al lado del formulario (debajo en móvil) y muestra la compra confirmada como un talonario de boletas con código, onda y botón ▶. | `PanelE2ETest.compraCompletaLlegaAlArea` |
| RI-07 | El diseño se adapta a celulares desde 360 px de ancho: logo y pestañas en una sola fila, formulario a una columna, palcos en dos filas de 5 bajo la platea y filas de sillas que se deslizan con el dedo (sillas de 20 px para tocarlas sin error). | Revisión manual en 360, 375 y 412 px |
| RI-08 | El registro de clientes tiene la misma forma de boleta que el login, con los errores junto a cada campo. | `ClienteE2ETest.registroInvalido` |
| RI-09 | La compra tiene tres pasos: (1) datos del comprador, (2) concierto, localidad y sillas en el mapa, (3) medio de pago con el reloj de la reserva, que se pone rojo en los últimos 2 minutos. | `ClienteE2ETest.compraCompletaDelCliente` |
| RI-10 | Cada boleta del área muestra su silla («Premium fila A, silla 08») o «General · de pie», con una insignia del color de la localidad. | `ClienteE2ETest.compraCompletaDelCliente` |
| RI-11 | En el mapa, tocar cualquier silla de un palco elige el palco entero (sus 4 sillas); un palco con alguna silla tomada se ve ocupado. | `ClienteE2ETest.palcoCompletoEnElMapa`, `sillaApartadaSeVeOcupada` |
