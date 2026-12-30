---
titulo: "Blood: qué es el lenguaje de programación de OpenCode y qué aporta frente a Rust"
seoTitulo: "Blood, el lenguaje de programación de OpenCode: guía"
fecha: "2026-12-31"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Blood, el lenguaje de programación de los creadores de OpenCode: memoria segura sin lifetimes, efectos tipados y tests que se reducen solos. Ejemplos y límites."
imagenPortada: "https://i.imgur.com/DZ0yHzA.png"
etiquetas: ["Inteligencia Artificial", "Open Source", "Testing", "Java", "Programming", "Noticias"]
categoria: "tech"
keywords: "blood lenguaje de programación, qué es blood, blood anomaly, blood opencode, lenguaje blood, blood vs rust, blood vs rattle, blood lenguaje ejemplos, cómo instalar blood, blood kit langton, efectos tipados, needs provide blood, property-based testing, pruebas basadas en propiedades, blood webassembly, lenguaje de programación para agentes de ia, blood-lang"
---

# Blood: qué es el lenguaje de programación de OpenCode y qué aporta frente a Rust

El 22 de diciembre de 2026, Kit Langton anunció **Blood, el lenguaje de programación de Anomaly**, la empresa que desarrolla el agente de código OpenCode. Llegó cinco días después de que Anthropic publicara Rattle, y la coincidencia no es casual: dos equipos que trabajan a diario con agentes de IA han concluido, cada uno por su lado, que los lenguajes actuales no están pensados para un mundo en el que una máquina escribe, compila y prueba código cientos de veces por hora. Blood se presenta como "un lenguaje estúpidamente rápido para construir cualquier cosa", compila a código nativo y a WebAssembly, y en dos días su repositorio superó las 7.900 estrellas.

Donde Rattle apuesta por la certeza matemática, Blood apuesta por la velocidad del ciclo editar-comprobar-probar. Y lo hace con ideas que a un desarrollador de Java y Spring Boot le van a sonar mucho: dependencias declaradas en la firma, implementaciones que se sustituyen en los tests, pruebas basadas en propiedades y concurrencia estructurada. En este artículo he instalado Blood 0.0.28 y he ejecutado todos los ejemplos propios que aparecen aquí. Veremos qué es Blood, cómo funcionan su modelo de memoria y sus efectos tipados, qué tal se comporta al probarlo, en qué se diferencia de Rust y de Rattle, y qué ideas se pueden aplicar ya en un proyecto de Java.

## ¿Qué es Blood?

**Blood es un lenguaje de programación de sistemas de código abierto (licencia MIT) creado por Anomaly, la empresa detrás de OpenCode. Compila a código nativo y a WebAssembly, garantiza la seguridad de memoria sin recolector de basura ni anotaciones de lifetimes, declara en cada firma los servicios que usa una función y trae de serie pruebas basadas en propiedades y verificación de modelos.**

Lo encontrarás en [blood-lang.org](https://blood-lang.org) y en el [repositorio anomalyco/blood](https://github.com/anomalyco/blood). Hay que tener en cuenta tres datos antes de seguir:

| Dato | Valor a 30 de diciembre de 2026 |
|---|---|
| Creador | Anomaly (Kit Langton y el equipo de OpenCode) |
| Primera versión pública | 0.0.19, el 22 de diciembre de 2026 |
| Versión actual | 0.0.28 |
| Plataformas | macOS 15+ en Apple Silicon, Linux x86-64 y arm64; Windows experimental |
| Destinos | Binarios nativos (LLVM) y WebAssembly |
| Estado | Pre-alfa, sin compatibilidad hacia atrás antes de la 1.0 |

Diez versiones en nueve días dan una idea del ritmo. Y un aviso por si buscas ejemplos en internet: existe otro proyecto llamado Blood en GitHub, `jkindrix/blood`, un compilador de investigación con manejadores de efectos al estilo Koka (`perform`, `resume`). No tiene relación con el de Anomaly y su código no compila en él.

## Por qué Anomaly creó un lenguaje de programación nuevo

La historia que cuenta el equipo es la de un cuello de botella. Según [IT-Connect](https://www.it-connect.tech/opencode-creators-launch-blood-a-programming-language-for-the-ai-agent-era/), Langton escribió un primer compilador en Rust en unas 12 horas. A medida que los agentes le añadían funciones, compilarlo y probarlo se volvió cada vez más lento, y los agentes pasaban más tiempo esperando que trabajando. La solución fue reescribir el compilador en el propio Blood y diseñar el lenguaje alrededor de una idea: **no volver a comprobar ni a probar lo que un cambio no puede haber afectado**.

Hoy el compilador es autoalojado y el repositorio reúne unos 3,6 millones de líneas de Blood: compilador, biblioteca estándar y paquetes para interfaces nativas, SQL, HTTP, gRPC o compresión. Anomaly afirma que comprobar un cambio de una línea en una función del compilador tarda unos 0,2 segundos en ese código. Es su medición, no una independiente, pero describe bien el objetivo del diseño.

![Diagrama de la compilación incremental de Blood: al editar main.blood, el almacén de definiciones detecta qué función cambió por su hash, blood check revisa solo lo afectado y blood test salta las pruebas que no pueden cambiar antes de generar un binario nativo con LLVM o WebAssembly](/diagrams/2026/12/blood-lenguaje-programacion/blood-compilacion-incremental-almacen.webp)

La pieza que lo hace posible es el **almacén de definiciones**. Blood no trata los archivos como unidad principal: sincroniza tus cambios en una base de datos local (desde la 0.0.23 vive en `~/.cache/blood`), identifica cada definición y guarda los resultados de comprobaciones y pruebas. Al editar una función, `blood check` revisa solo lo que depende de ella y `blood test` omite las pruebas cuyo resultado no puede haber cambiado. Para un agente que ejecuta tests después de cada edición, la diferencia entre esperar minutos y esperar fracciones de segundo es enorme.

## Cómo funciona Blood: memoria segura sin lifetimes

Blood comparte con Rust la idea de **propiedad**: cada valor tiene un único dueño que lo libera, no hay recolector de basura ni conteo de referencias oculto, y copiar es explícito con `.clone()`. La diferencia está en la sintaxis. En lugar de anotar lifetimes como `'a`, cada llamada indica qué hace con el argumento:

| Parámetro | Significado |
|---|---|
| `x: T` | Préstamo de solo lectura (el caso por defecto) |
| `mut x: T` | Préstamo exclusivo: la función puede modificarlo |
| `move x: T` | La función toma la propiedad del valor |

Para devolver algo prestado se usa el tipo `view`, y el compilador averigua de dónde viene esa vista. Esta función devuelve el dominio de un correo sin copiar el texto:

```blood
// Devuelve una vista sobre el texto recibido: no reserva memoria nueva
fn dominio(email: str) -> view str {
    let at = email.find("@") ?? email.len()
    if at < email.len() { email[at + 1..email.len()] } else { email[0..0] }
}

test "extrae el dominio sin copiar" {
    assert dominio("ada@ejemplo.com") == "ejemplo.com"
}
```

Si intentas devolver una vista de una variable local, que dejaría de existir al salir de la función, Blood lo rechaza al comprobar. Este es el mensaje real que obtuve:

```text
[access] rejected view_escapes: borrowed view (malo:malo.saludo_local) at main.blood:18:5
  hint: the view borrows local `s` past its scope: keep an owned copy
  (`.to_owned()` on a `view`, ...) or `move` `s` if it is owned
```

Blood añade **tipos lineales** para recursos que deben consumirse exactamente una vez, como descriptores de archivo, tareas o canales, y `defer`/`errdefer` para liberarlos en orden inverso al salir. Los bloques inseguros existen, pero solo los pueden usar la biblioteca estándar, el compilador y los paquetes locales que declaren FFI: un paquete descargado no puede crear punteros arbitrarios.

> La sintaxis de Blood recuerda a la de Rust, pero no es idéntica: en Blood no hay `;` al final de línea, las rutas usan `.` en lugar de `::`, `let` ya es mutable y no existen los `import`.

## Efectos tipados en Blood: needs y provide

Es la parte más interesante del lenguaje para quien viene de Spring. En Blood, una función que lee archivos, consulta el reloj o abre una conexión **lo declara en su firma** con `needs`. Si no lo declara, no compila:

```text
[check] rejected service_wiring: this call needs `std.sys.Fs`, which the enclosing
definition does not hold — write `needs { std.sys.Fs }` on it, or provide it at the root
```

Quien proporciona la implementación es la raíz del programa: `main` en producción o el propio test, con un bloque `provide`. Así se lee el tamaño de página de un archivo de configuración y se prueba con un sistema de archivos en memoria, sin mocks ni cambios en la función:

```blood
// La firma dice que esta función usa el sistema de archivos
fn tam_pagina() -> u64 needs { std.sys.Fs } {
    let texto = std.sys.Fs.read_text("tam_pagina.txt") ?? ""
    std.num.parse_u64(texto.trim()) ?? 20   // ?? da un valor por defecto si falla
}

test "lee el tamaño de página de la configuración" {
    provide { std.sys.MemFs } {             // sistema de archivos en memoria
        std.sys.write_text("tam_pagina.txt", "50\n")?
        assert tam_pagina() == 50
    }
}

test "usa 20 si no hay archivo" {
    provide { std.sys.MemFs } {
        assert tam_pagina() == 20
    }
}
```

Lo mismo vale para tus propios servicios. Un `service` define la interfaz y cada `layer` es una implementación:

```blood
service Tarifas {
    fn iva(pais: str) -> u64
}

// Implementación con valores fijos, útil en tests
layer Tarifas.Fijas: Tarifas {
    fn iva(pais: str) -> u64 {
        match pais {
            "CO" => 19
            "MX" => 16
            _ => 0
        }
    }
}

fn precio_final(base: u64, pais: str) -> u64 needs { Tarifas } {
    base + base * Tarifas.iva(pais) / 100
}

test "precio con IVA de Colombia" {
    provide { Tarifas.Fijas } {
        assert precio_final(1000, "CO") == 1190
    }
}
```

![Diagrama de los efectos tipados de Blood: la función precio_final declara needs Tarifas; en main se proporciona Tarifas.Live con la implementación real y en el test Tarifas.Fijas con valores fijos, el equivalente a @Service con @Bean y a @TestConfiguration en Spring, pero resuelto al compilar](/diagrams/2026/12/blood-lenguaje-programacion/blood-efectos-needs-provide.webp)

Si has trabajado con [testing en Spring Boot](/2026/06/testing-spring-boot), reconocerás el patrón: una interfaz, un bean de producción y otro de prueba. La diferencia es que Spring lo resuelve al arrancar el contexto y Blood al compilar. Una dependencia sin proveedor es un error de compilación, no una `NoSuchBeanDefinitionException` en el arranque. Y como la dependencia está en la firma, ni un agente ni una persona pueden añadir en silencio una llamada a la red en una función que parecía pura.

Los errores siguen la misma filosofía con `fails`. Una función declara los tipos de error que puede lanzar, `?` los propaga, `??` da un valor por defecto y `try { } catch { }` los maneja. Un error que nadie declara ni captura impide compilar.

## Tests en Blood: propiedades que se reducen solas

Blood incluye en el lenguaje las **pruebas basadas en propiedades**. En lugar de escribir casos concretos, describes algo que debe cumplirse siempre y el ejecutor genera entradas. Este es un error clásico de paginación, el mismo que comentamos en la guía de [paginación en Spring Boot](/2026/11/paginacion-spring-boot): redondear hacia abajo el número de páginas.

```blood
fn total_paginas(filas: u64, tam: u64) -> u64
    requires tam > 0
{
    filas / tam    // error: la última página incompleta se pierde
}

// (seed, azar): el ejecutor prueba las semillas 0-7 y genera valores con azar
test "todas las filas caben en las páginas" (seed: u64, mut azar: std.Tape) {
    let filas = azar.pick(1000)
    assert total_paginas(filas, 20) * 20 >= filas
}
```

Al ejecutar `blood test`, la prueba falla con 535 filas y Blood **reduce el caso** hasta el mínimo que sigue fallando, 1 fila, en 14 intentos. Además imprime un token para reproducirlo:

```text
fail cases=1 seed=0: assertion_failed: 0 < 1
  original: bt1_43_hello.todas las filas caben en las páginas_0_535
  shrink: 14/192 probes
  reduced: bt1_43_hello.todas las filas caben en las páginas_0_1
  rerun: blood test --replay 'bt1_43_..._0_1' --engine vm
```

Con `(filas + tam - 1) / tam` la propiedad pasa en las ocho semillas. Ese caso reducido es justo lo que un agente necesita: un ejemplo mínimo y reproducible en lugar de un fallo intermitente con datos aleatorios.

El paquete [`verify`](https://github.com/anomalyco/blood/tree/dev/pkg/verify) va más allá con **verificación de modelos**: defines un modelo finito con estados y acciones, y Blood comprueba una condición en todos los estados alcanzables, además de linealizabilidad y pruebas de mutación. Es lo más cercano a una demostración que ofrece Blood, y está limitado a modelos finitos.

### Contratos y tipos refinados: comprobados en ejecución

Blood admite `requires` y `ensures` en las funciones, y **tipos refinados** que restringen los valores de otro tipo:

```blood
type Porcentaje = u64 where self <= 100

fn aplicar_descuento(precio: u64, d: Porcentaje) -> u64 {
    precio - precio * d / 100
}

test "descuento del 15 por ciento" {
    assert aplicar_descuento(2000, 15) == 1700
}

test "check devuelve None fuera de rango" {
    assert Porcentaje.check(120) is .None
}
```

Aquí está el matiz más importante del lenguaje, y la política de seguridad del proyecto lo dice sin rodeos: **los contratos se comprueban mientras el programa se ejecuta; no son demostraciones**. Lo comprobé añadiendo `ensures { r => r * tam >= filas }` a la versión con el error. Compiló sin quejarse, y al ejecutar un test con 30 filas el programa se detuvo con `blood trap: ensures_violation`. Es útil, porque el fallo aparece donde está el error y no tres capas más arriba, pero solo salta si alguna ejecución pasa por ese caso. Lo mismo ocurre con los desbordamientos de enteros, las divisiones por cero y los accesos fuera de rango: Blood los comprueba y detiene el programa en lugar de envolver el valor en silencio.

## Concurrencia estructurada y pruebas deterministas

Las tareas en Blood viven dentro de un ámbito: `scope { }` espera a todas sus tareas antes de terminar, `all { }` cancela las hermanas si una falla, `race { }` se queda con la primera que responde y cancela el resto, y `with_timeout` pone un límite. Lo llamativo es que en los tests se puede proporcionar un planificador determinista con tiempo virtual:

```blood
test "responde primero la réplica más rápida" {
    provide { std.tasks.Tasks.Deterministic } {   // tiempo virtual: el test no espera de verdad
        let origen = race {
            { std.tasks.sleep(std.time.millis(40))?; "primaria" },
            { std.tasks.sleep(std.time.millis(10))?; "replica" },
        }
        assert origen == "replica"
    }
}
```

El planificador también es un servicio, así que el mismo código corre en hilos del sistema operativo en producción (`std.tasks.PoolTasks`) y en fibras deterministas en los tests. En Java, la idea equivalente es `StructuredTaskScope`, que tras siete versiones en preview [se publicará como estable en JDK 28](https://www.infoq.com/news/2026/10/jep-543-jdk-28/) y que combina muy bien con los [hilos virtuales en Spring Boot](/2026/09/spring-virtual-threads). Lo que Java no trae de serie es la ejecución determinista de esas tareas en un test.

## Cómo instalar Blood y probarlo

La instalación es un script y tres comandos. Yo lo hice descargando directamente el archivo de la versión 0.0.28 para Linux x86-64 y verificando su SHA-256 contra el `SHA256SUMS.txt` publicado, que es lo mismo que hace el instalador:

```bash
curl -fsSL https://blood-lang.org/install.sh | sh
export PATH="$HOME/.blood/bin:$PATH"

blood new hola && cd hola
blood test     # compila lo necesario y ejecuta las pruebas
blood run      # ejecuta main
```

En Linux necesitas glibc 2.27 o superior, Clang 16 o superior y una CPU Intel Haswell, AMD Zen o más reciente (`BLOOD_CPU=generic` para equipos más antiguos). En mi contenedor, con Clang 18, el primer `blood test` del proyecto de ejemplo tardó alrededor de un segundo y `blood run` unos 0,3 segundos. `blood new` crea también un `AGENTS.md`, y el repositorio incluye una *skill* para que Claude Code, OpenCode u otro agente aprenda el lenguaje. Es una señal clara de para quién está pensado.

Lo que más me gustó fueron los mensajes de error: cada rechazo trae un código (`view_escapes`, `service_wiring`), la línea exacta y una pista concreta para arreglarlo. Es lo que necesita un agente para corregirse sin ayuda, y también una persona que aprende el lenguaje.

## Rendimiento de Blood: lo que dicen las cifras

La web oficial presenta una lista de comparativas propias: búsqueda con expresiones regulares 2,37 veces más rápida que ripgrep, filtrado de JSON 15 veces más rápido que jq o descompresión 1,38 veces más rápida que libdeflate. Conviene leerlas con cuidado. En una [prueba independiente de Bitdoze](https://www.bitdoze.com/blood-programming-language/) con Blood 0.0.22, ripgrep 15.1 ganó en un registro de 50 MB (28 ms frente a 53 ms), mientras que bgrep, la herramienta de Anomaly, ganó en uno de 472 MB (106 ms frente a 209 ms). El autor atribuye la diferencia a los 37 ms que tarda bgrep en arrancar.

El dato más sólido es el de WebAssembly, porque el [método está documentado](https://github.com/anomalyco/blood/blob/dev/bench/wasm/README.md): seis cargas de trabajo idénticas compiladas con Blood 0.0.18 y Rust 1.100.1. Tras gzip, el módulo de Blood ocupa entre un 25 % y un 27 % menos que el de Rust compilado con su biblioteca estándar habitual. El propio documento aclara que compara esas seis cargas, no cualquier programa, y que las cifras de velocidad se han retirado hasta volver a medirlas.

## Blood vs Rust

| Aspecto | Rust | Blood |
|---|---|---|
| Seguridad de memoria | Propiedad y préstamos con lifetimes explícitos | Propiedad y préstamos sin lifetimes; `view` para lo prestado |
| Efectos | No forman parte de la firma | `needs` y `fails` obligatorios en la firma |
| Tests | `cargo test`; propiedades con crates como proptest | Propiedades, reducción y verificación de modelos de serie |
| Compilación incremental | Por crate, con caché del compilador | Por definición, con almacén y tests que se omiten |
| Ecosistema | Maduro, crates.io | Paquetes oficiales en el mismo repositorio |
| Estado | Producción | Pre-alfa |

Blood no pretende sustituir a Rust en un proyecto existente, sino resolver sus fricciones conocidas: la sintaxis de lifetimes, los tiempos de compilación y la dificultad de probar código con efectos. A cambio, todavía le faltan cosas que Rust da por hechas: no hay `import`, ni `dyn`, ni tipos asociados, las closures que capturan variables no se pueden guardar, y el comprobador de propiedad, según su propio aviso, todavía acepta algunos programas inseguros.

## Blood vs Rattle: dos respuestas al código escrito por IA

Hace diez días analizamos [Rattle, el lenguaje de programación de Anthropic](/2026/12/rattle-lenguaje-programacion-anthropic), y la comparación es inevitable porque ambos parten del mismo problema y llegan a soluciones opuestas.

![Comparación entre Blood y Rattle: Blood comprueba la propiedad de la memoria al compilar, los contratos al ejecutar y usa pruebas basadas en propiedades con reducción; Rattle demuestra la memoria y los contratos al compilar con demostraciones en AnTT](/diagrams/2026/12/blood-lenguaje-programacion/blood-vs-rattle-garantias.webp)

Rattle exige una **demostración** de que el código cumple su contrato; si no la hay, no compila, y la garantía llega hasta el ejecutable. Blood comprueba los contratos **al ejecutar** y confía en las pruebas para encontrar los casos que los violan. Rattle tarda entre cuatro y seis horas en compilarse a sí mismo; Blood mide su ciclo en décimas de segundo. Rattle es una vista previa de investigación que no acepta contribuciones; Blood tampoco acepta *pull requests* externos, pero incluye bibliotecas para hacer aplicaciones completas, de la interfaz gráfica a PostgreSQL.

No compiten en lo mismo. Rattle responde a la pregunta "¿cómo sé que este código es correcto?" y Blood a "¿cómo consigo que un agente itere rápido sin romper nada?". Para la mayoría del software de negocio, la segunda pregunta es la más urgente; para un compresor, un parser o una biblioteca criptográfica, la primera.

## Riesgos y limitaciones actuales de Blood

- **Pre-alfa de verdad.** Cada versión trae cambios incompatibles y no hay garantías antes de la 1.0. Existe `blood rewrite --to X.Y.Z` para migrar, todavía en vista previa.
- **Huecos conocidos en la seguridad de memoria.** La [política de seguridad](https://github.com/anomalyco/blood/blob/dev/.github/SECURITY.md) reconoce que el comprobador de propiedad acepta algunos programas inseguros.
- **Criptografía y TLS sin auditar.** Las implementaciones propias en Blood son solo para pruebas. Desde la 0.0.28 se pueden usar las de AWS-LC, que sí están auditadas, aunque su envoltorio es nuevo. Otra opción es terminar TLS en un proxy como nginx o Caddy.
- **Los contratos no son pruebas.** `requires`, `ensures` y los tipos refinados fallan en ejecución, no al compilar.
- **Un lenguaje joven.** Sin imports ni despacho dinámico, Windows experimental y un ecosistema que vive casi entero en el repositorio oficial.
- **Interfaces nativas con requisitos.** En Linux, `ui` pide Clang 19, Vulkan y `wgpu-native`; Bitdoze solo consiguió ejecutarlas dentro de un clon del repositorio.
- **Cifras propias.** Las comparativas de rendimiento las publica Anomaly, y alguna no se ha reproducido de forma independiente.

## Qué puede aplicar hoy un equipo de Java

No vas a reescribir tu API en Blood, pero tres de sus ideas se pueden aplicar mañana en un proyecto de Spring Boot.

**Haz explícitas las dependencias con efectos.** El reloj es el ejemplo clásico: si un servicio llama a `LocalDate.now()`, nada en su firma lo dice y probarlo depende del día. Inyectar `java.time.Clock` es el `needs { std.sys.Clock }` de Java:

```java
@Service
public class FacturacionService {

    private final Clock reloj;   // la dependencia del tiempo queda a la vista

    public FacturacionService(Clock reloj) {
        this.reloj = reloj;
    }

    public boolean esCierreDeMes() {
        LocalDate hoy = LocalDate.now(reloj);
        return hoy.getDayOfMonth() == hoy.lengthOfMonth();
    }
}

@Configuration
class RelojConfig {
    @Bean
    Clock reloj() {
        return Clock.systemDefaultZone();   // el "provide" de producción
    }
}

class FacturacionServiceTest {

    @Test
    void detectaElCierreDeMes() {
        // el "provide" del test: un reloj fijo, sin mocks
        Clock fijo = Clock.fixed(Instant.parse("2026-12-31T15:00:00Z"), ZoneOffset.UTC);
        assertTrue(new FacturacionService(fijo).esCierreDeMes());
    }
}
```

Lo que Java no te da es la garantía: nadie impide que otro método llame a `LocalDate.now()` directamente. Una regla de ArchUnit o de revisión de código puede cubrir parte de ese hueco.

**Escribe propiedades, no solo ejemplos.** [jqwik](https://jqwik.net/) lleva al ecosistema de JUnit las pruebas basadas en propiedades con reducción de casos, igual que Blood. La propiedad de la paginación queda así:

```java
class PaginacionPropertiesTest {

    static long totalPaginas(long filas, long tam) {
        return (filas + tam - 1) / tam;   // con filas / tam, jqwik encuentra el fallo y lo reduce
    }

    @Property
    void todasLasFilasCaben(@ForAll @LongRange(min = 0, max = 1_000) long filas) {
        assertTrue(totalPaginas(filas, 20) * 20 >= filas);
    }
}
```

**Valida en los bordes con tipos.** Un `type Porcentaje = u64 where self <= 100` se parece mucho a un `@Max(100)` de [Bean Validation](/2026/06/spring-boot-validation), o a un `record` cuyo constructor compacto rechaza valores fuera de rango. En ambos lenguajes la comprobación ocurre en ejecución, así que lo importante es hacerla lo antes posible.

## ¿Cuándo usar Blood y cuándo no?

Tiene sentido **experimentar** con Blood en herramientas de línea de comandos, módulos WebAssembly pequeños, prototipos con interfaz nativa o pruebas sobre cómo trabaja un agente con un lenguaje diseñado para él. Si te interesa el diseño de lenguajes, sus efectos tipados y su compilador basado en un almacén merecen una tarde de lectura aunque no escribas una línea.

No lo uses en producción, ni para nada que maneje secretos con su criptografía propia, ni en un equipo que necesite estabilidad de API o un ecosistema amplio. Para servicios de backend, Java con Spring Boot, Go o Rust siguen siendo opciones mucho más seguras, y las ideas que sí funcionan se pueden adoptar en ellos.

## Preguntas frecuentes

### ¿Qué es Blood, el lenguaje de programación de OpenCode?

Es un lenguaje de sistemas de código abierto creado por Anomaly, la empresa detrás del agente de código OpenCode, y publicado el 22 de diciembre de 2026. Compila a código nativo y a WebAssembly, gestiona la memoria por propiedad sin recolector de basura y declara en la firma de cada función los servicios que usa. Está en fase pre-alfa.

### ¿Blood es mejor que Rust?

No en general. Blood simplifica cosas que en Rust cuestan, como los lifetimes, el tiempo de compilación o probar código con efectos, pero no tiene la madurez, el ecosistema ni las garantías de estabilidad de Rust. Su comprobador de propiedad todavía acepta algunos programas inseguros, así que para software real Rust sigue siendo la opción sensata.

### ¿En qué se diferencia Blood de Rattle?

Rattle, de Anthropic, exige una demostración matemática de que el código cumple su contrato antes de compilar. Blood comprueba los contratos en ejecución y se apoya en pruebas basadas en propiedades y verificación de modelos para encontrar errores rápido. Rattle prioriza la certeza; Blood, la velocidad del ciclo de desarrollo.

### ¿Blood es gratis y de código abierto?

Sí. Tiene licencia MIT y se puede descargar, modificar y usar libremente. El equipo acepta informes de errores e ideas en GitHub, pero por ahora no acepta *pull requests* externos. Tampoco envía datos de uso ni busca actualizaciones por su cuenta.

### ¿Blood se puede usar en producción?

Todavía no. El proyecto se declara pre-alfa, cambia de forma incompatible en cada versión, reconoce huecos en la seguridad de memoria y sus bibliotecas de criptografía y TLS propias no están auditadas. El propio equipo recomienda usarlo para pruebas y experimentos.

### ¿Blood tiene recolector de basura?

No. Cada valor tiene un único dueño que lo libera cuando deja de usarse, como en Rust, y no hay conteo de referencias oculto. Para compartir datos entre hilos existen tipos explícitos como `Shared<T>`, `Mutex<T>` y `Atomic<T>`.

## Conclusión

Blood es el primer lenguaje que he visto diseñado alrededor del ciclo de trabajo de un agente: comprobaciones que tardan décimas de segundo, dependencias visibles en cada firma, tests que se omiten cuando no pueden cambiar y fallos que se reducen a un ejemplo mínimo. Al probarlo, esa promesa se nota: los errores son claros y los ejemplos funcionaron a la primera. También es un proyecto con poco más de una semana de vida pública, diez versiones, cifras de rendimiento propias y huecos de seguridad reconocidos por sus autores.

Lo más valioso, por ahora, son sus ideas. Declarar los efectos, sustituirlos en los tests sin mocks y escribir propiedades en lugar de ejemplos sueltos son prácticas que mejoran cualquier base de código, la escriba una persona o un agente. Empieza por inyectar el reloj en el servicio que más te cuesta probar y por escribir una propiedad para tu cálculo más delicado. Si dentro de unos meses Blood se estabiliza, ya tendrás medio camino hecho.

## Fuentes

- [Blood, sitio oficial](https://blood-lang.org)
- [Repositorio de Blood en GitHub (Anomaly)](https://github.com/anomalyco/blood)
- [Política de seguridad de Blood](https://github.com/anomalyco/blood/blob/dev/.github/SECURITY.md)
- [Benchmarks de WebAssembly de Blood](https://github.com/anomalyco/blood/blob/dev/bench/wasm/README.md)
- [Blood programming language: a first hands-on look, Bitdoze](https://www.bitdoze.com/blood-programming-language/)
- [OpenCode creators launch Blood, IT-Connect](https://www.it-connect.tech/opencode-creators-launch-blood-a-programming-language-for-the-ai-agent-era/)
- [A deep dive into the Blood programming language, Flavio Copes](https://flaviocopes.com/blood/)
- [JEP 543 finalizes Structured Concurrency in JDK 28, InfoQ](https://www.infoq.com/news/2026/10/jep-543-jdk-28/)
- [jqwik: Property-Based Testing on the JUnit Platform](https://jqwik.net/)
