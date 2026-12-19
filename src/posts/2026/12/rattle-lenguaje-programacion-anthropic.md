---
titulo: "Rattle: qué es el lenguaje de programación de Anthropic que exige demostrar el código"
seoTitulo: "Rattle: el lenguaje de programación de Anthropic, explicado"
fecha: "2026-12-20"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Rattle es el lenguaje de programación de Anthropic: parecido a Rust, con contratos demostrados hasta el ejecutable. Cómo funciona, ejemplos, límites y usos."
imagenPortada: "https://i.imgur.com/WBOYU3p.png"
etiquetas: ["Anthropic", "Inteligencia Artificial", "LLM", "Open Source", "Testing", "Java", "Noticias"]
categoria: "tech"
keywords: "rattle anthropic, lenguaje de programación de anthropic, rattle lenguaje de programación, qué es rattle, nuevo lenguaje de anthropic, rattle vs rust, rattle vs verus, rattle ejemplo, antt anthropic, verificación formal de software, verificación formal código ia, requires ensures contratos, tipos dependientes, código generado por ia seguro, cómo instalar rattle, anthropic rattle github, rattle java"
---

# Rattle: qué es el lenguaje de programación de Anthropic que exige demostrar el código

El 17 de diciembre de 2026 apareció en GitHub un repositorio con un único commit, titulado "Initial release". Dentro había un compilador, un asistente de demostración y un modelo matemático de un procesador x86 capaz de arrancar Linux. Es **Rattle, el lenguaje de programación de Anthropic**: se parece mucho a Rust, pero donde Rust confía en ti o comprueba algo en ejecución, Rattle te pide una demostración. Si no la hay, el programa no compila. Dos días después, el repositorio superaba las 11.000 estrellas.

La motivación cabe en una frase del README: la verificación formal será crítica para desarrollar software correcto y seguro cuando los modelos de lenguaje escriban la mayor parte del código. Es una idea potente y fácil de exagerar, así que en este artículo he ido al repositorio en lugar de a los titulares. Veremos qué es Rattle, cómo se lee un contrato, qué parte está demostrada y cuál no, en qué se diferencia de Rust, Verus o Dafny, y qué puede aprovechar hoy alguien que trabaja con Java y Spring Boot. Un aviso previo: no he compilado Rattle, porque construirlo lleva entre cuatro y seis horas. Los ejemplos en Rattle proceden de su documentación.

## ¿Qué es Rattle?

**Rattle es un lenguaje de programación de sistemas creado por Anthropic, con sintaxis similar a Rust y tipos dependientes. Cada función puede declarar un contrato matemático, y el compilador exige una demostración de que el código lo cumple. Se publicó el 17 de diciembre de 2026 como vista previa de investigación, con licencia Apache 2.0.**

El [repositorio oficial](https://github.com/anthropics/rattle) contiene tres piezas:

| Pieza | Qué es |
|---|---|
| **Rattle** | El lenguaje: compilador, biblioteca estándar, lógica de programas y ejemplos |
| **AnTT** | El asistente de demostración, parecido a Agda o Lean, en el que se escriben contratos y pruebas |
| **x86-model** | Un modelo formal de procesadores x86 y de procesos Linux, en Lean y en AnTT |

Anthropic fija tres objetivos: corrección verificable hasta los bytes del ejecutable, compilaciones de depuración diez veces más rápidas que las de Rust y binarios que compitan con LLVM en `-O3`. Conviene leer el verbo con cuidado. El README dice que Rattle *aspira* a esa velocidad de compilación; no publica ahí una medición que la respalde, aunque algunos titulares la presentan como un resultado.

## Por qué Anthropic crea un lenguaje de programación

Cuando los agentes producen más código del que un equipo puede leer, revisar cada línea deja de ser viable. Anthropic ya vive ese problema: lo vimos con [Scion, el control de versiones con el que sustituyó a Git](/2026/10/scion-anthropic-source-control), diseñado para más de 30.000 merges al día. Allí la red de seguridad eran pruebas, simulaciones y revisión adversarial. Rattle explora otra posibilidad: **que una máquina compruebe una demostración y la persona solo revise qué se ha demostrado**.

Una prueba unitaria dice que el código funciona con los casos que se te ocurrieron. Una demostración formal habla de *todas* las entradas posibles. Su problema siempre ha sido el precio: escribir la prueba puede costar mucho más que el programa. Y aquí los modelos cambian las cuentas. En octubre, Anthropic [publicó un experimento](https://www.anthropic.com/research/formal-verification) en el que Claude demostró propiedades de ausencia de fallos en 123 bibliotecas de código abierto, con unos 180 millones de líneas de pruebas. Nadie va a leer eso, y ahí está la gracia: no hace falta, porque lo valida un programa.

## Cómo funciona Rattle: contratos con requires y ensures

Un contrato tiene dos partes. `requires` es lo que debe demostrar quien llama; `ensures`, lo que la función garantiza al terminar. Este es el método de acceso a un elemento de un `Vec`, tal como aparece en el README:

```rattle
#[total]
pub fn at(&self, index: usize) -> &T
    requires { index < length self.now }
    ensures { specs.IsAt self.now index result.now }
{
    unsafe { &*self.buffer.as_ptr().add(index) }
}
```

Lo importante es lo que falta: **no hay comprobación de límites**. No se omite por imprudencia, sino porque cada llamada tiene que demostrar que el índice es válido. El bloque `unsafe` tampoco queda fuera del sistema, ya que se verifica como el resto. Y `#[total]` añade que la función termina y no entra en pánico.

![Comparación de quién comprueba el índice de un vector en cada lenguaje: Java y Rust lo comprueban en ejecución y fallan con IndexOutOfBoundsException o panic, mientras que Rattle exige al compilar una prueba de que el índice es menor que la longitud](/diagrams/2026/12/rattle-lenguaje-programacion-anthropic/rattle-vs-rust-java-comprobacion-indices.webp)

La misma regla se aplica a otros operadores. Sumar exige demostrar que no hay desbordamiento; dividir, que el divisor no es cero; operar con `f64`, que el resultado no es `NaN`. Si quieres aritmética circular, tienes que pedirla con métodos como `wrapping_add`.

### Un ejemplo completo: código, especificación y prueba

La [guía de Rattle](https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md) usa una función mínima, el máximo de dos números. El código, en `src/`:

```rattle
#[total]
pub fn max(x: u8, y: u8) -> u8
    ensures { result ≡ specs.larger x y }
{
    if x < y { y } else { x }
}
```

El contrato dice que el resultado equivale a `specs.larger x y`. Esa definición vive en `specs/`, está escrita en AnTT y nunca se ejecuta:

```text
abbrev pub larger : ℕ → ℕ → ℕ
larger x y = cond (ltb x y) y x
```

Y la prueba, en `proofs/`, cubre las dos ramas del `if`:

```text
pub max {𝓁} : needs.max-needs {𝓁}
max = record { returns = λ known. elim known.if-x-y.branch
  [ inl way ↦ grind_qf | inr way ↦ grind_qf ] }
```

No hace falta entender la sintaxis para ver el reparto. `grind_qf` es una táctica que busca la demostración por su cuenta con igualdades y aritmética. En código seguro y sencillo, el compilador resuelve lo rutinario; en código con punteros, la prueba hay que escribirla en lógica de separación, y la propia guía avisa de que es mucho más trabajo.

### El dialecto Rust: empezar sin contratos

También se puede empezar sin escribir pruebas. Con `#![dialect(Rust)]`, o usando archivos `.rs`, los desbordamientos y los índices inválidos provocan un pánico, como en un programa Rust de depuración, y Rattle demuestra a menudo la **seguridad de memoria** sin ayuda. Eso no dice nada sobre la lógica: el programa puede seguir fallando, no terminar o devolver un resultado incorrecto.

## Qué está demostrado y qué no, del código al procesador

"Verificado hasta los bytes" es la frase más repetida sobre Rattle, y necesita matices. Esta es la cadena completa:

![Cadena de verificación de Rattle: el paso del código fuente a MIR depende de un front end en el que se confía, AnTT comprueba las pruebas sobre MIR, el backend verificado llega al ejecutable x86-64 y la correspondencia entre el modelo y la CPU real se prueba con tests, no se demuestra](/diagrams/2026/12/rattle-lenguaje-programacion-anthropic/rattle-verificacion-mir-ejecutable-x86.webp)

Las pruebas se hacen sobre **MIR**, la representación intermedia del compilador, que sí tiene una semántica formal. De ahí al ejecutable, el backend demuestra que conserva el significado del programa. Es un avance serio: la mayoría de herramientas verifican el código fuente y luego confían en un compilador convencional.

Quedan dos tramos en los que hay que confiar. El primero es el **front end**, que traduce tu código a MIR. El lenguaje fuente todavía no tiene una semántica definida, así que un error ahí significa verificar un programa distinto del que crees haber escrito. El [modelo de amenazas](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md) reconoce que hoy compila mal algunos programas sin avisar. El segundo es la correspondencia entre el modelo de x86 y Linux y las máquinas reales, que se ha probado con tests pero no demostrado.

También hay que confiar en AnTT, cuyo núcleo es muy reciente. Según la documentación, lo escribieron agentes de IA en diciembre de 2026 y ninguna persona lo ha leído línea por línea. Que el propio proyecto lo cuente dice mucho a favor de su transparencia, y también explica por qué insiste en que no se use en producción.

## Las demos: zlib, un compilador y un trazador de rayos

El caso más interesante para un desarrollador de backend es el [zlib verificado](https://github.com/anthropics/rattle/tree/main/rattle/examples/zlib). La especificación es un decodificador lento y legible de unas 500 líneas que sigue los RFC. A partir de ella se demuestran tres implementaciones, incluida una con ensamblador **AVX-512** en línea. Las tres cumplen el mismo contrato, de modo que cambiar una por otra no afecta a quien las usa. La propiedad de ida y vuelta queda así:

```rattle
fn round_trip(data: &[u8], level: u8) -> Option<Vec<u8>>
    ensures { result ≡ Some data.now }
{
    let mut stream = Vec::zeroed(compress_bound(data.len()));
    let len = compress(data, level, &mut stream);
    let mut back = Vec::zeroed(data.len());
    let len = decompress(&stream[..len], &mut back).ok()?;
    back.truncate(len);
    Some(back)
}
```

Para cualquier entrada y nivel de compresión, si la función termina, descomprimir devuelve los datos originales. Anthropic dice que descomprime archivos completos unas 1,5 veces más rápido que libdeflate. El dato es **preliminar y propio**, medido en un solo procesador (AMD EPYC Zen 5) con 42 archivos, y la implementación no admite *streaming* ni diccionarios predefinidos.

¿Por qué importa verificar el ensamblador? Porque es donde las revisiones humanas fallan más fácilmente. Hace un mes contamos el caso de [Java4Shell](/2026/11/cve-criticos-noviembre-2026): una escritura fuera de límites en el decodificador Base64 de OpenJDK, precisamente en código máquina optimizado para AVX-512. Es el tipo de error que un contrato sobre los límites del búfer obliga a descartar antes de compilar.

Las otras demos siguen la misma lógica. Un compilador de expresiones demuestra que el ejecutable generado imprime lo mismo que un intérprete, y un trazador de rayos parte de la ecuación física de renderizado. Con AnTT, además, se tradujeron más de 230.000 teoremas de Mathlib, la gran biblioteca matemática de Lean.

## Rattle vs Rust, Verus y Dafny

Rattle no inventa la verificación formal. Su documentación reconoce la deuda con Rust, RustBelt, CompCert o Lean. Lo que cambia es dónde termina la garantía:

| Aspecto | Rust | Verus | Dafny | Rattle |
|---|---|---|---|---|
| Seguridad de memoria | Sí, salvo `unsafe` mal usado | Sí, con pruebas para `unsafe` | Sí, lenguaje de alto nivel | Sí, incluido `unsafe` |
| Corrección funcional | Con tests | Con contratos | Con contratos | Con contratos |
| Quién busca la prueba | No aplica | Solucionador SMT | Solucionador SMT | Tácticas y pruebas en AnTT |
| Compilador | `rustc` y LLVM | Se confía en `rustc` | Traduce a Java, C#, Go y otros | Backend propio verificado |
| Madurez | Producción | Usado en proyectos reales | Usado en proyectos reales | Vista previa de investigación |

**Verus** añade contratos a Rust y compila con su compilador habitual, así que encaja mejor en un proyecto existente; a cambio, [su base de confianza](https://www.andrew.cmu.edu/user/chanheec/verus-sys.pdf) incluye el verificador, los solucionadores y el compilador de Rust. [**Dafny**](https://dafny.org/) es la puerta de entrada más amable y puede generar Java. Rattle es el más ambicioso de los tres y, con diferencia, el menos maduro.

## Un contrato equivocado también se demuestra

Este es el límite que ninguna herramienta elimina. Menos de dos días después de la publicación, Modestas Valauskas mostró [tres errores en el parser verificado de Rattle](https://modulovalue.com/blog/bugs-in-a-verified-parser/). Uno de ellos: rechaza una anotación como `#[allow(...)]` delante de un literal de carácter en un `match`, pero acepta la misma anotación delante de un número. La demostración no falla. **El parser cumple su gramática; es la gramática la que no dice lo que sus autores querían.**

El modelo de amenazas incluye trampas aún más sutiles. Si escribes `Some LIMIT` en un patrón pensando en una constante, AnTT entiende `LIMIT` como una variable nueva y el contrato acepta *cualquier* `Some`. Compila, se verifica y garantiza mucho menos de lo que parece.

![Reparto de la revisión en Rattle: la persona revisa los contratos, la carpeta specs y los supuestos, mientras que AnTT comprueba la implementación, las pruebas y los bloques unsafe que escribe el agente de IA; si el contrato está mal, la prueba demuestra lo equivocado](/diagrams/2026/12/rattle-lenguaje-programacion-anthropic/verificacion-formal-codigo-ia-persona-vs-antt.webp)

El trabajo humano no desaparece, sino que se concentra en la especificación. Es una buena noticia si la especificación son 500 líneas frente a miles de código optimizado. Lo es menos si el contrato resulta tan difícil de leer como el código, y Anthropic admite que hacerlos comprensibles para quien no conoce AnTT sigue siendo una pregunta abierta.

## Riesgos y limitaciones actuales de Rattle

- **No es apto para producción.** No tiene auditoría de seguridad, no se mantiene y no acepta contribuciones.
- **Una sola plataforma.** Solo genera programas para Linux x86-64, sin glibc.
- **Un programa verificado puede abortar.** Quedarse sin pila o sin memoria está fuera de las garantías.
- **No cubre el tiempo.** No demuestra rendimiento, consumo de memoria ni ausencia de canales laterales.
- **Llamar a C rompe la cadena.** El contrato de una función externa se acepta como axioma, y uno falso invalida todas las garantías.
- **Sin ecosistema.** No hay gestor de paquetes y el flujo de trabajo gira en torno a Bazel.
- **Sin pruebas no hay red.** Con `--unproved` se compila más rápido, pero hasta el código seguro puede corromper memoria.

## Cómo probar Rattle

No hay instalador ni binarios: hay que compilarlo. La [documentación](https://github.com/anthropics/rattle/blob/main/rattle/README.md) pide Linux x86-64 con AVX2, 32 GB de memoria, gcc, rustup y Bazelisk, y calcula entre cuatro y seis horas con 12 núcleos. Hazlo en una máquina o contenedor aislado:

```bash
git clone https://github.com/anthropics/rattle.git
cd rattle/rattle

# Compila AnTT y el compilador de Rattle (4-6 horas; puede pasar una hora sin imprimir nada)
(cd ../antt && rustup target add x86_64-unknown-linux-musl)
./bootstrap.sh

# Verifica y ejecuta un programa que copia su entrada
echo hola | bazel run //tests/programs/cat
```

Si solo tienes curiosidad, saldrás ganando con la guía y el código de `examples/zlib`, que se leen sin instalar nada. El repositorio incluye también dos *skills* para que un agente aprenda a escribir Rattle y AnTT. Una de sus reglas merece copiarse en cualquier proyecto: nunca debilitar un contrato para que la prueba pase.

## Qué puede aplicar hoy un equipo de Java

No vas a reescribir tu API en Rattle. Pero la pregunta que plantea, *qué promete exactamente esta función*, sirve en cualquier lenguaje, sobre todo si parte del código lo escribe un agente.

**Haz explícitas las precondiciones.** En Java, `a + b` con enteros desborda en silencio. `Math.addExact` y `Objects.checkIndex` convierten ese fallo silencioso en un error inmediato, y en los bordes de la API ese papel lo cumple [Bean Validation](/2026/06/spring-boot-validation). No es una demostración, pero deja escrito el supuesto.

**Prueba propiedades, no solo ejemplos.** El contrato de ida y vuelta de zlib se puede expresar como un test de JUnit con entradas aleatorias:

```java
class CompresorTest {

    static LongStream semillas() {
        return LongStream.range(0, 1_000);
    }

    // Propiedad: para cualquier entrada, descomprimir(comprimir(x)) == x
    @ParameterizedTest
    @MethodSource("semillas")
    void descomprimirDeshaceComprimir(long semilla) throws IOException {
        Random azar = new Random(semilla);   // semilla fija: si falla, se reproduce
        byte[] datos = new byte[azar.nextInt(10_000)];
        azar.nextBytes(datos);

        assertArrayEquals(datos, descomprimir(comprimir(datos)));
    }

    static byte[] comprimir(byte[] datos) throws IOException {
        var salida = new ByteArrayOutputStream();
        try (var zlib = new DeflaterOutputStream(salida)) {
            zlib.write(datos);
        }
        return salida.toByteArray();
    }

    static byte[] descomprimir(byte[] comprimido) throws IOException {
        try (var zlib = new InflaterInputStream(new ByteArrayInputStream(comprimido))) {
            return zlib.readAllBytes();
        }
    }
}
```

La diferencia con Rattle es clara: aquí compruebas mil casos; allí, todos. Aun así, una propiedad detecta errores que tres ejemplos elegidos a mano no ven, y complementa las técnicas de [testing en Spring Boot](/2026/06/testing-spring-boot).

**Separa la especificación de la implementación.** Pide al agente que escriba primero las propiedades y los contratos, revísalos tú y solo después deja que implemente. Entre servicios, la idea equivalente son las [pruebas de contrato](/2026/09/contract-testing-spring-boot). Y vigila los diffs que relajan un test a la vez que cambian el código, porque son la versión cotidiana de debilitar un contrato.

## ¿Cuándo usar Rattle y cuándo no?

Tiene sentido **experimentar** con Rattle si investigas en verificación formal, si trabajas en compresión, criptografía, parsers o compiladores y quieres ver hasta dónde llega la técnica, o si te interesa medir qué tal escriben demostraciones los agentes.

No lo uses para nada que vaya a producción ni para verificar código no confiable: lo pide el propio proyecto. Tampoco encaja en aplicaciones de negocio típicas, donde los fallos suelen venir de requisitos ambiguos, integraciones y concurrencia entre servicios. Si necesitas verificación formal hoy, Verus o Dafny son opciones más realistas.

## Preguntas frecuentes

### ¿Qué es Rattle de Anthropic?

Es un lenguaje de programación de sistemas parecido a Rust en el que las funciones llevan contratos matemáticos y el compilador exige demostrar que se cumplen. Anthropic lo publicó en GitHub el 17 de diciembre de 2026 como vista previa de investigación, junto al asistente de demostración AnTT y un modelo formal de x86 y Linux.

### ¿Rattle reemplaza a Rust?

No. Toma de Rust la sintaxis, el sistema de tipos y el modelo de propiedad, pero no tiene su ecosistema, su estabilidad ni su soporte de plataformas. Su aportación es exigir pruebas donde Rust hace comprobaciones en ejecución o confía en el programador. Para software real, Rust sigue siendo la opción lógica.

### ¿Rattle es gratis y de código abierto?

Sí. El código tiene licencia Apache 2.0, salvo las carpetas con avisos propios, y se puede descargar, estudiar y modificar. Eso no equivale a un proyecto comunitario: Anthropic indica que no lo mantiene y que no acepta contribuciones.

### ¿Rattle es más rápido que Rust?

No está demostrado en general. Anthropic plantea como objetivo compilaciones de depuración diez veces más rápidas que las de Rust y afirma que su backend compite con LLVM en `-O3`. La cifra concreta más citada, 1,5 veces la velocidad de libdeflate al descomprimir, procede de una prueba preliminar propia en un único procesador.

### ¿Un programa verificado con Rattle no tiene errores?

No necesariamente. La verificación demuestra que el programa cumple su contrato, no que el contrato exprese lo que querías. Además hay que confiar en el front end, en AnTT y en el modelo de la máquina, y un programa verificado todavía puede quedarse sin pila o sin memoria.

### ¿Necesito saber matemáticas para usar Rattle?

Para empezar con el dialecto Rust, no: muchas pruebas de seguridad de memoria se generan solas. Para demostrar que un algoritmo es correcto sí necesitas lógica, invariantes de bucle y la sintaxis de AnTT. La apuesta de Anthropic es que los modelos de IA escriban buena parte de esas pruebas y las personas se concentren en los contratos.

## Conclusión

Rattle no es el lenguaje en el que vas a programar el próximo año, y Anthropic no pretende que lo sea. Es una demostración de que se puede llevar una garantía matemática desde un contrato legible hasta un ejecutable rápido, ensamblador incluido. También es un proyecto con huecos conocidos, un núcleo escrito hace semanas y cifras que nadie externo ha confirmado. Las dos cosas son ciertas a la vez, y su documentación lo explica mejor que la mayoría de los titulares.

Lo que sí puedes llevarte hoy es el cambio de enfoque. Si el código se vuelve barato de producir, lo valioso es saber qué debe cumplir y tener una forma automática de comprobarlo. Empieza por escribir una propiedad para tu función más delicada, antes de pedirle a un agente que la toque. Y revisa esa propiedad con calma, porque será lo único que nadie comprobará por ti.

## Fuentes

- [Repositorio de Rattle en GitHub (Anthropic)](https://github.com/anthropics/rattle)
- [Guía del lenguaje Rattle](https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md)
- [Modelo de amenazas de Rattle](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md)
- [Investigación de Anthropic sobre verificación formal con Claude](https://www.anthropic.com/research/formal-verification)
- [Three bugs in Anthropic's verified Rattle parser, Modestas Valauskas](https://modulovalue.com/blog/bugs-in-a-verified-parser/)
- [Verus: A Practical Foundation for Systems Verification](https://www.andrew.cmu.edu/user/chanheec/verus-sys.pdf)
- [Verified VCG and Verified Compiler for Dafny](https://arxiv.org/abs/2512.05262)
