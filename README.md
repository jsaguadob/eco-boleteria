# Eco · Boletería de conciertos

Aplicación web de **Eco** para vender boletas de conciertos en Cali: el operario vende en taquilla y cada persona puede crear su cuenta y comprar en línea. Lema: *tu boleta suena*.

> La contraseña del operario es **Caliventas** porque así lo exige el caso de estudio; la marca de la boletería es Eco.
Caso de estudio B del curso: login, panel con pestañas Eventos / Compra / Cerrar sesión, tope de 3 boletas por cédula en cada concierto y área de compras.

**Sitio publicado:** https://eco-taquilla.netlify.app

## Video para el cliente

[▶ Ver el video (11:52)](docs/video-entrega.mp4): cómo se crea el repositorio en GitHub, cómo se registran 2 requerimientos y cómo se carga el proyecto, más una demostración de la aplicación y de la prueba automática del login.

## La idea: boletas que se pueden escuchar

Además de lo que pide el caso, cada boleta vendida tiene una identidad propia:

- **Código verificable** `CV-XXXX-XXXX-C`: el último carácter es un dígito de control (Luhn mod 32). Un error al dictarlo o digitarlo se detecta al instante. El alfabeto no usa `0/O` ni `1/I` para que no se confundan por teléfono.
- **Huella sonora**: el código se convierte en una onda dibujada y en una melodía de 6 notas en escala pentatónica. En la puerta del concierto, el portero puede reconocer la boleta «de oído» y comparar la onda impresa con la del sistema. Botón ▶ en el área de compras.
- **Pulso de aforo**: cada afiche del carrusel late con una barra que muestra qué parte del aforo ya se vendió.
- **Afiches generativos**: las imágenes del carrusel no son fotos descargadas; cada concierto dibuja su afiche en SVG a partir de su paleta, así que siempre son originales y pesan casi nada.
- **Privacidad en la taquilla**: el área de compras muestra solo el comprobante de la compra recién hecha, con la cédula enmascarada; no hay listado de compras de otros clientes, ni en pantalla ni en la API. Para ver las compras de un cliente se consulta con su cédula **y** su primer apellido.
- **Cuentas de cliente**: cada persona crea su usuario con su cédula y compra a su nombre; ve «Mis compras» con todas sus boletas.
- **Reserva de 15 minutos**, como en una boletería real: al elegir, las sillas quedan apartadas con un reloj en pantalla; si no se paga a tiempo, vuelven a quedar libres.
- **Localidades y mapa de sillas**: Palco, Premium, Preferencial y General, cada una con su precio; el comprador escoge sus sillas en el mapa del escenario. El palco (4 sillas) se vende completo: es la única forma de pasar de 3 boletas en un concierto, y solo con una cédula sin compras para ese concierto.
- **Funciona en celular**: diseño responsivo desde 360 px; en el mapa las filas se deslizan con el dedo.
- **Anti suplantación**: una cédula queda ligada al titular de su primera compra; no se puede usar con otro nombre para saltarse el tope.

Los artistas son ficticios, creados para este proyecto.

## Arquitectura

```
public/                 Front (lo sirve Netlify tal cual)
  index.html            Login (ventana 1)
  registro.html         Crear cuenta de cliente
  panel.html            Panel de ventas (ventana 2)
  css/                  base.css · login.css · panel.css
  js/                   Módulos ES: api, sesion, login, registro, panel, carrusel, afiches, compra, mapa, plano, area, huella
backend/                Node: lógica del servidor (sin dependencias de Netlify)
  api/router.mjs        Rutas /api/* (Request → Response estándar)
  dominio/              Reglas de negocio, localidades y plano de sillas, códigos de boleta, catálogo
  servicio/ventas.mjs   Casos de uso: cuentas, reservas, pago, consultas (transacciones)
  datos/                Almacén PostgreSQL (producción) y en memoria (desarrollo)
  seguridad/            scrypt para la contraseña, sesiones firmadas con HMAC
netlify/functions/api.mjs   Publica el router como Netlify Function en /api/*
server/servidor-local.mjs   Servidor local: front + la misma API
test/                   Pruebas automatizadas en Java (Maven + JUnit 6 + Selenium)
docs/                   Requerimientos y guion del video
```

### Flujo de la arquitectura

```mermaid
flowchart TB
    subgraph U["Quién usa Eco"]
        direction LR
        OP(["Operario<br/>vende en taquilla"])
        CL(["Cliente<br/>compra con su cuenta"])
    end

    subgraph FE["Navegador · public/"]
        direction LR
        HTML["HTML<br/>login · registro · panel"]
        CSS["CSS<br/>base · login · panel"]
        JS["JS en módulos<br/>carrusel · compra · mapa<br/>área · huella · sesión"]
        APIJS["api.js<br/>fetch /api/*"]
        HTML --- CSS
        HTML --> JS --> APIJS
    end

    subgraph ENT["Puerta de entrada"]
        direction LR
        FN["Netlify Function<br/>netlify/functions/api.mjs<br/><i>producción</i>"]
        LOCAL["servidor-local.mjs<br/>npm run dev · :8888<br/><i>desarrollo y pruebas</i>"]
    end

    subgraph BE["Backend Node · backend/"]
        direction TB
        RT{{"api/router.mjs<br/>rutas /api/*"}}
        SEG["seguridad/<br/>scrypt + token HMAC"]
        SRV["servicio/ventas.mjs<br/>cuentas · reservas · pago"]
        DOM["dominio/<br/>tope de 3 · localidades<br/>códigos CV-XXXX-XXXX-C"]
        ALM{"datos/almacen.mjs<br/>¿hay DATABASE_URL?"}
        RT --> SEG
        RT --> SRV
        SRV --> DOM
        SRV --> ALM
    end

    subgraph DB["Datos"]
        direction LR
        PG[("PostgreSQL<br/>Neon / Netlify DB")]
        MEM[("Memoria<br/>sin instalar nada")]
    end

    subgraph QA["Calidad"]
        direction LR
        GHA["GitHub Actions<br/>cada push y PR"]
        TST["JUnit 6 + Selenium<br/>test/"]
        GHA --> TST
    end

    OP --> HTML
    CL --> HTML
    APIJS == "HTTPS + JSON · token" ==> FN
    APIJS -.-> LOCAL
    FN --> RT
    LOCAL --> RT
    ALM == "sí · SQL con transacción" ==> PG
    ALM -. "no" .-> MEM
    TST -. "prueba API y pantallas" .-> LOCAL

    classDef usuario fill:#ffe8d9,stroke:#ff7a59,stroke-width:2px,color:#4a1d00
    classDef front fill:#dbeafe,stroke:#3b82f6,stroke-width:1.5px,color:#0b2a5c
    classDef nube fill:#ccfbf1,stroke:#0d9488,stroke-width:1.5px,color:#013d36
    classDef back fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#0f3d17
    classDef dato fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#2e1065
    classDef qa fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#4a2c00
    class OP,CL usuario
    class HTML,CSS,JS,APIJS front
    class FN,LOCAL nube
    class RT,SEG,SRV,DOM,ALM back
    class PG,MEM dato
    class GHA,TST qa
    style U fill:#fff7f2,stroke:#ff7a59,color:#4a1d00
    style FE fill:#f0f6ff,stroke:#3b82f6,color:#0b2a5c
    style ENT fill:#effcf9,stroke:#0d9488,color:#013d36
    style BE fill:#f0fdf4,stroke:#16a34a,color:#0f3d17
    style DB fill:#f7f4ff,stroke:#7c3aed,color:#2e1065
    style QA fill:#fffbeb,stroke:#d97706,color:#4a2c00
```

El mismo `backend/` corre en los dos entornos: en producción lo publica la Netlify Function y en local lo atiende `servidor-local.mjs`, junto con el front. Sin `DATABASE_URL` los datos quedan en memoria.

### Recorrido de una compra

```mermaid
sequenceDiagram
    autonumber
    actor P as Comprador
    participant N as Navegador
    participant A as API (router)
    participant V as ventas.mjs
    participant D as PostgreSQL

    P->>N: Usuario y contraseña
    N->>A: POST /api/login
    A->>D: Busca la cuenta
    A-->>N: Token firmado (8 h)
    N->>A: GET /api/eventos
    A-->>N: Conciertos, localidades y precios
    P->>N: Elige concierto y sillas en el mapa
    N->>A: POST /api/reservas
    A->>V: Apartar sillas
    V->>D: BEGIN · bloqueo por cédula
    V->>D: ¿Lleva menos de 3 boletas en este concierto?<br/>¿Las sillas están libres?
    D-->>V: Sí
    V->>D: Guarda la reserva · COMMIT
    A-->>N: Reserva por 15 minutos
    Note over N: Reloj en pantalla<br/>(rojo en los últimos 2 min)
    P->>N: Elige el medio de pago
    N->>A: POST /api/reservas/confirmar
    A->>V: Pagar
    V->>D: Revisa el tope otra vez y emite las boletas
    A-->>N: Boletas CV-XXXX-XXXX-C
    N-->>P: Comprobante con la huella sonora
```

### Vida de una silla

```mermaid
flowchart LR
    I((inicio)) --> L["Libre"]
    L -- "reservar" --> A["Apartada<br/>15 minutos"]
    A -- "pagar a tiempo" --> V["Vendida"]
    A -. "cancelar · pasan 15 min ·<br/>la persona reserva otras" .-> L
    V --> B(["Boleta emitida<br/>CV-XXXX-XXXX-C"])

    classDef libre fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#0f3d17
    classDef apartada fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#4a2c00
    classDef vendida fill:#ffe8d9,stroke:#ff7a59,stroke-width:2px,color:#4a1d00
    classDef fin fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#2e1065
    class I,L libre
    class A apartada
    class V vendida
    class B fin
```

### API

| Método y ruta | Sesión | Qué hace |
|---|---|---|
| `POST /api/login` | no | Operario / Caliventas o la cuenta de un cliente; devuelve un token firmado con el rol |
| `POST /api/registro` | no | Crea la cuenta de un cliente con su cédula y entra |
| `GET /api/eventos` | sí | Conciertos próximos con sus localidades, precios y disponibles |
| `GET /api/sillas?evento=` | sí | Sillas vendidas o apartadas de un concierto |
| `POST /api/reservas` | sí | Aparta sillas (o boletas de General) por 15 minutos |
| `POST /api/reservas/confirmar` | sí | Paga la reserva con el medio de pago y emite las boletas |
| `POST /api/reservas/cancelar` | sí | Suelta la reserva y libera las sillas |
| `POST /api/compras` | sí | Reserva y paga en un solo paso |
| `GET /api/mis-compras` | cliente | Todas las compras de la cédula de la cuenta |
| `GET /api/cupo?cedula=&evento=` | operario | Cuántas boletas lleva y cuántas le quedan a una cédula en un concierto |
| `POST /api/consulta` | operario | Compras de un cliente: exige cédula + primer apellido |
| `GET /api/salud` | no | Estado y tipo de almacenamiento |

### Base de datos

Tablas `operadores`, `eventos`, `clientes`, `compras` y `boletas` (ver `backend/datos/esquema.mjs`). El esquema y los datos iniciales se crean solos la primera vez que arranca la función. Las reglas importantes también están como `CHECK` en la base, y cada compra toma un bloqueo transaccional por cédula para que dos taquillas a la vez no superen el tope.

## Ejecutar en local

Requisitos: Node 20+ (y para las pruebas: JDK 21, Maven 3.9 y Google Chrome).

```bash
npm install
npm run dev          # http://localhost:8888 · usuario Operario · contraseña Caliventas
```

Sin `DATABASE_URL` usa datos en memoria. Para usar PostgreSQL, copia `.env.example` como `.env` y pon la cadena de conexión.

## Pruebas automatizadas (Java)

No hace falta instalar Maven: el proyecto trae el *Maven Wrapper* (`test/mvnw`, `test/mvnw.cmd`). Solo se necesita un JDK 21 (variable `JAVA_HOME`), Node y Chrome.

```powershell
# Windows (PowerShell), desde la carpeta del proyecto
test\mvnw.cmd -f test\pom.xml test                                   # todas las pruebas (Chrome oculto)
test\mvnw.cmd -f test\pom.xml test "-Dtest=LoginE2ETest" "-Dheadless=false" "-Dlento=true"   # ver a Chrome intentar ingresar
test\mvnw.cmd -f test\pom.xml test "-DbaseUrl=https://eco-taquilla.netlify.app"             # probar el sitio publicado
```

```bash
# macOS / Linux
./test/mvnw -f test/pom.xml test -Dtest=LoginE2ETest -Dheadless=false -Dlento=true
```

| Opción | Efecto |
|---|---|
| `-Dtest=LoginE2ETest` | Corre solo la prueba automática del login (también `PanelE2ETest`, `CompraApiTest`…) |
| `-Dheadless=false` | Muestra la ventana de Chrome mientras prueba |
| `-Dlento=true` | Escribe letra por letra y hace pausas: ideal para el video |
| `-DbaseUrl=…` | Prueba el sitio publicado en lugar del servidor local |

Las pruebas arrancan solas el servidor Node si no se les da `baseUrl`. El reporte queda en `test/target/surefire-reports/`.

| Clase | Tipo | Qué verifica |
|---|---|---|
| `e2e/LoginE2ETest` | Interfaz (Selenium) | **Prueba automática del login**: credenciales correctas abren el panel con 3 pestañas; incorrectas muestran error; campos vacíos; Enter; acceso directo sin sesión |
| `e2e/PanelE2ETest` | Interfaz (Selenium) | Carrusel ≥ 3 conciertos, compra completa hasta el área, privacidad del área, tope en el formulario, validaciones, cerrar sesión |
| `e2e/ClienteE2ETest` | Interfaz (Selenium) | El cliente crea su cuenta, elige 2 sillas Premium en el mapa, ve el reloj de 15 min, paga, ve «Mis compras» y vuelve a entrar; sillas ajenas ocupadas; validación del registro |
| `api/LoginApiTest` | API | Login, sesión obligatoria, token alterado |
| `api/CuentasApiTest` | API + BD | Registro, login del cliente, usuario y cédula únicos, titular, datos inválidos, permisos por rol |
| `api/ReservasApiTest` | API + BD | Reserva de 15 min con precio por localidad, silla ocupada, misma silla en paralelo, pago, cancelación, reserva ajena, tope |
| `api/VencimientoReservaTest` | API (servidor aparte) | La reserva vence y libera las sillas (servidor local con reservas de 2 s) |
| `api/CompraApiTest` | API + BD | Tope de 3 por cédula en cada concierto (cupo separado por concierto, compras simultáneas), medios de pago, datos inválidos, titular, sin listado de compras |
| `api/EventosApiTest` | API + BD | Conciertos futuros y ordenados; Palco > Premium > Preferencial > General |
| `dominio/CodigoBoletaTest` | Unitaria | Dígito de control: detecta caracteres cambiados y transposiciones |

GitHub Actions (`.github/workflows/pruebas.yml`) corre todo en cada *push* contra un PostgreSQL 16 real.

## Publicar en Netlify

1. En Netlify: **Add new project → Import an existing project → GitHub** y elegir este repositorio. Netlify lee `netlify.toml` (publica `public/` y las funciones de `netlify/functions`).
2. Base de datos: **Extensions → Netlify DB** (crea un PostgreSQL en Neon y define `NETLIFY_DATABASE_URL`), o crear una base en [neon.tech](https://neon.tech) y definir `DATABASE_URL`.
3. En **Project configuration → Environment variables** agregar `SESSION_SECRET` con una cadena larga y aleatoria.
4. Desplegar. La primera solicitud crea las tablas y carga los conciertos.

## Requerimientos

Ver [docs/requerimientos.md](docs/requerimientos.md) (funcionales, no funcionales, de dominio y de interfaz, cada uno con la prueba que lo verifica) y los *issues* del repositorio.
