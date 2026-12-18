---
titulo: "MapStruct en Spring Boot: cómo convertir entidades JPA a DTO sin escribir mappers a mano"
seoTitulo: "MapStruct en Spring Boot: de entidad a DTO con ejemplos"
fecha: "2026-12-17"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "MapStruct en Spring Boot 4: configura Maven con Lombok, mapea entidades JPA a DTO con records, actualiza con PATCH, evita N+1 y compáralo con ModelMapper."
imagenPortada: "https://i.imgur.com/CrJ4Gts.png"
etiquetas: ["Spring Boot", "Spring Data JPA", "Java", "Backend", "APIs", "Best Practices", "Hibernate"]
categoria: "tech"
keywords: "mapstruct spring boot, mapstruct, convertir entidad a dto spring boot, mapstruct dto, mapstruct ejemplo, mapstruct records java, mapstruct lombok, lombok-mapstruct-binding, mapstruct vs modelmapper, @mapping mapstruct, @mappingtarget actualizar entidad, mapstruct patch actualización parcial, mapstruct componentmodel spring, unmappedtargetpolicy error, mapstruct jpa lazy loading, mapper dto spring boot 4, mapstruct java 25"
---

# MapStruct en Spring Boot: cómo convertir entidades JPA a DTO sin escribir mappers a mano

Toda API REST seria acaba con el mismo código repetitivo: un `PedidoController` que recibe un `CrearPedidoRequest`, un servicio que lo convierte en la entidad `Pedido`, y otra conversión de vuelta a `PedidoResponse` para no devolver la entidad JPA al cliente. Al principio son tres líneas con `new` y unos cuantos `getX()`; seis meses después son decenas de clases `*Converter` con cientos de líneas, campos que alguien olvidó copiar al añadir una columna y un `NullPointerException` cada vez que una relación viene vacía. **MapStruct en Spring Boot** resuelve exactamente ese problema: tú declaras *qué* se mapea en una interfaz y la librería genera *cómo*, en tiempo de compilación.

El problema es que casi todos los tutoriales se quedan en el `@Mapper` con dos campos y una versión de Spring Boot 2 de hace años. En la práctica aparecen las dudas reales: por qué MapStruct deja de generar código al añadir Lombok, cómo mapear a *records*, cómo hacer un `PATCH` sin pisar campos con `null`, qué pasa con las relaciones *lazy* y el problema N+1, cómo convertir un `clienteId` en una entidad sin un `SELECT` extra o cómo convertir los olvidos de campos en errores de compilación. En esta guía vemos todo eso con **Spring Boot 4.2, Java 25 y MapStruct 1.6.3**, con código completo y comentado.

## ¿Qué es MapStruct?

**MapStruct es un procesador de anotaciones para Java que genera, durante la compilación, el código que copia datos entre dos objetos, como una entidad JPA y un DTO. Defines una interfaz con `@Mapper` y MapStruct escribe la implementación con llamadas directas a getters, setters y constructores: sin reflexión, con tipos comprobados por el compilador y tan rápida como el código escrito a mano.**

La idea clave es *convención sobre configuración*: si dos propiedades se llaman igual y tienen tipos compatibles, MapStruct las copia sin que digas nada. Solo anotas las diferencias (un nombre distinto, un campo anidado, un valor calculado). Y como la implementación es un fichero `.java` normal que puedes abrir en `target/generated-sources`, no hay magia en tiempo de ejecución: si algo falla, lo depuras como cualquier otra clase. La referencia completa está en la [guía oficial de MapStruct](https://mapstruct.org/documentation/stable/reference/html/).

## Por qué necesitas DTO y no exponer la entidad JPA

Devolver directamente la entidad `@Entity` desde el controlador parece cómodo, pero acopla tu contrato HTTP al esquema de base de datos y trae varios problemas conocidos:

- **Fuga de datos**: cualquier columna nueva (un hash de contraseña, un campo interno de auditoría) se publica automáticamente en el JSON.
- **Asignación masiva**: si deserializas el cuerpo de la petición directamente en la entidad, un cliente puede enviar `"estado": "PAGADO"` o `"id": 1` y modificar campos que nunca debió tocar.
- **Lazy loading fuera de la transacción**: Jackson recorre las relaciones al serializar y dispara consultas (o un `LazyInitializationException` si tienes `spring.jpa.open-in-view=false`, como deberías).
- **Ciclos y proxies**: relaciones bidireccionales que generan recursión infinita y proxies de Hibernate que no se serializan bien.
- **Versionado imposible**: no puedes cambiar la tabla sin romper a los clientes de la API.

La solución estándar es tener **DTO de entrada y de salida** (en Java moderno, *records*) y una capa de mapeo entre ellos y las entidades, que es lo que vimos de pasada en la guía de [Spring Data JPA](/2026/06/spring-data-jpa) con las proyecciones. MapStruct se encarga de esa capa.

![Diagrama de MapStruct en Spring Boot mapeando entre capas: el cliente HTTP llama a PedidoController, que recibe un CrearPedidoRequest (record); PedidoService usa PedidoMapper (@Mapper) para convertirlo con toEntity() en la entidad Pedido (@Entity) que guarda PedidoRepository en PostgreSQL, y para convertir la entidad de vuelta con toResponse() en un PedidoResponse (record); el controlador nunca expone la entidad JPA](/diagrams/2026/12/mapstruct-spring-boot/mapstruct-mapeo-entre-capas.webp)

En una [arquitectura hexagonal](/2026/06/arquitectura-hexagonal) el patrón se repite en cada frontera: DTO ↔ modelo de dominio en el adaptador de entrada y modelo de dominio ↔ entidad JPA en el adaptador de persistencia. Cuantas más fronteras, más código de mapeo y más valor aporta generarlo.

## MapStruct vs ModelMapper vs mapeo manual

Antes de añadir una dependencia conviene saber qué alternativas hay. Las tres opciones habituales en el ecosistema Spring son:

| Criterio | Mapeo manual | ModelMapper | MapStruct |
|---|---|---|---|
| Cuándo se resuelve el mapeo | Compilación (lo escribes tú) | Ejecución, por reflexión | Compilación, código generado |
| Rendimiento | Máximo | El más lento: reflexión y emparejamiento por nombre en cada llamada | Prácticamente igual al manual |
| Errores por campos olvidados | Silenciosos | Silenciosos o en ejecución | Aviso o error de compilación |
| Renombrar un campo en el IDE | Seguro | Se rompe en ejecución | Error de compilación inmediato |
| Depuración | Trivial | Difícil (emparejamiento "inteligente") | Trivial: el código generado es legible |
| Configuración | Ninguna | Mínima | Procesador de anotaciones en el build |
| Soporte de *records* e inmutables | Sí | Limitado | Sí, por constructor |

**ModelMapper** gana en los primeros cinco minutos: `modelMapper.map(pedido, PedidoResponse.class)` y listo. Pero su emparejamiento por nombres "parecidos" hace que los errores aparezcan en producción, y la reflexión tiene un coste en cada llamada que se nota en listados grandes. Los benchmarks JMH públicos sitúan sistemáticamente a MapStruct junto al mapeo manual y a ModelMapper entre los más lentos.

El **mapeo manual** sigue siendo perfectamente válido en proyectos pequeños o para un par de DTO: no añade dependencias y cualquiera lo entiende. El punto de inflexión llega cuando tienes muchas entidades, DTO con decenas de campos o varias capas que mapear. Ahí MapStruct te da la velocidad del código manual con la comodidad de una librería y, sobre todo, **convierte los olvidos en errores de compilación**.

## Cómo funciona MapStruct: código generado en compilación

MapStruct no es una librería que se ejecute en tu aplicación: es un **procesador de anotaciones** (`mapstruct-processor`) que `javac` ejecuta durante la compilación. Lee tus interfaces `@Mapper`, analiza los tipos de origen y destino, y escribe una clase `PedidoMapperImpl` que el compilador compila junto al resto. En ejecución solo queda una dependencia mínima con las anotaciones y una clase normal registrada como *bean* de Spring.

![Diagrama de cómo MapStruct genera el código en compilación: en tiempo de compilación PedidoMapper.java (interfaz @Mapper) pasa por javac con mapstruct-processor y produce PedidoMapperImpl.java en target/generated-sources, que se registra como bean de Spring inyectado en PedidoService, y si falta un campo con unmappedTargetPolicy = ERROR la compilación falla; en tiempo de ejecución MapStruct solo hace llamadas a getters y setters sin reflexión, mientras ModelMapper usa reflexión en cada mapeo](/diagrams/2026/12/mapstruct-spring-boot/mapstruct-generacion-codigo-compilacion.webp)

Para un mapper sencillo, el código generado se parece mucho a lo que escribirías tú:

```java
// target/generated-sources/annotations/.../PedidoMapperImpl.java (simplificado)
@Generated(value = "org.mapstruct.ap.MappingProcessor")
@Component
public class PedidoMapperImpl implements PedidoMapper {

    @Override
    public PedidoResponse toResponse(Pedido pedido) {
        if (pedido == null) {
            return null;
        }
        String clienteNombre = pedidoClienteNombre(pedido); // null-safe sobre la relación
        Long id = pedido.getId();
        String estado = pedido.getEstado() != null ? pedido.getEstado().name() : null;
        // ... resto de campos
        return new PedidoResponse(id, clienteNombre, estado, /* ... */);
    }
}
```

Fíjate en dos detalles que se suelen pasar por alto: MapStruct añade las comprobaciones de `null` de las propiedades anidadas por ti (adiós a los `NullPointerException` en `pedido.getCliente().getNombre()`), y convierte tipos habituales automáticamente: enum ↔ `String`, números entre sí, fechas de `java.time` a `String` con formato, colecciones y `Stream`.

## Configurar MapStruct en Spring Boot 4 con Maven

Spring Boot no gestiona la versión de MapStruct en su BOM, así que la declaras tú. Necesitas dos artefactos: `mapstruct` (las anotaciones, en el *classpath*) y `mapstruct-processor` (el generador, **solo** en la ruta de procesadores del compilador):

```xml
<properties>
    <java.version>25</java.version>
    <mapstruct.version>1.6.3</mapstruct.version>
    <lombok-mapstruct-binding.version>0.2.0</lombok-mapstruct-binding.version>
</properties>

<dependencies>
    <dependency>
        <groupId>org.mapstruct</groupId>
        <artifactId>mapstruct</artifactId>
        <version>${mapstruct.version}</version>
    </dependency>
    <!-- Solo si tu proyecto usa Lombok -->
    <dependency>
        <groupId>org.projectlombok</groupId>
        <artifactId>lombok</artifactId>
        <optional>true</optional>
    </dependency>
</dependencies>

<build>
    <plugins>
        <plugin>
            <groupId>org.apache.maven.plugins</groupId>
            <artifactId>maven-compiler-plugin</artifactId>
            <configuration>
                <annotationProcessorPaths>
                    <path>
                        <groupId>org.mapstruct</groupId>
                        <artifactId>mapstruct-processor</artifactId>
                        <version>${mapstruct.version}</version>
                    </path>
                    <!-- Lombok primero genera getters/setters; el binding hace que
                         MapStruct espere a Lombok antes de analizar las clases -->
                    <path>
                        <groupId>org.projectlombok</groupId>
                        <artifactId>lombok</artifactId>
                        <version>${lombok.version}</version>
                    </path>
                    <path>
                        <groupId>org.projectlombok</groupId>
                        <artifactId>lombok-mapstruct-binding</artifactId>
                        <version>${lombok-mapstruct-binding.version}</version>
                    </path>
                </annotationProcessorPaths>
                <compilerArgs>
                    <!-- Valores por defecto para todos los mappers del módulo -->
                    <arg>-Amapstruct.defaultComponentModel=spring</arg>
                    <arg>-Amapstruct.defaultInjectionStrategy=constructor</arg>
                    <arg>-Amapstruct.unmappedTargetPolicy=ERROR</arg>
                </compilerArgs>
            </configuration>
        </plugin>
    </plugins>
</build>
```

Tres trampas que explican la mayoría de los "MapStruct no genera nada":

1. **En cuanto declaras `annotationProcessorPaths`, Maven deja de descubrir procesadores en el *classpath*.** Si usas Lombok o `spring-boot-configuration-processor`, tienes que listarlos también ahí; si no, tus clases se quedan sin getters o sin metadatos de configuración.
2. **Lombok necesita `lombok-mapstruct-binding`.** Sin él, MapStruct puede analizar las entidades antes de que Lombok genere los accesores y concluye que no hay propiedades: verás *"Unknown property"* o avisos de *unmapped target properties* en campos que sí existen.
3. **Desde JDK 23 el procesamiento implícito de anotaciones está desactivado** ([JDK-8321314](https://bugs.openjdk.org/browse/JDK-8321314)). Con `annotationProcessorPaths` no te afecta, porque el procesador se declara explícitamente, pero si solo añades `mapstruct-processor` como dependencia normal, en Java 25 no se ejecutará y obtendrás un `NoSuchBeanDefinitionException` al arrancar porque `PedidoMapperImpl` nunca se generó.

Con Gradle la configuración es más corta, porque los procesadores ya van en su propia configuración:

```groovy
dependencies {
    implementation "org.mapstruct:mapstruct:1.6.3"
    annotationProcessor "org.mapstruct:mapstruct-processor:1.6.3"

    compileOnly "org.projectlombok:lombok"
    annotationProcessor "org.projectlombok:lombok"
    annotationProcessor "org.projectlombok:lombok-mapstruct-binding:0.2.0"
}

tasks.withType(JavaCompile).configureEach {
    options.compilerArgs += [
        "-Amapstruct.defaultComponentModel=spring",
        "-Amapstruct.unmappedTargetPolicy=ERROR"
    ]
}
```

Si trabajas en IntelliJ IDEA, activa *Annotation Processing* en la configuración del compilador (o delega el build en Maven/Gradle) e instala el plugin de MapStruct, que añade autocompletado y navegación en los atributos `source` y `target` de `@Mapping`.

## Ejemplo completo: de entidad JPA a DTO con records

Partimos de un dominio de pedidos con una relación `@ManyToOne` *lazy* hacia el cliente y una colección de líneas:

```java
@Entity
@Table(name = "pedidos")
public class Pedido {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Cliente cliente;

    @OneToMany(mappedBy = "pedido", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<LineaPedido> lineas = new ArrayList<>();

    @Enumerated(EnumType.STRING)
    private EstadoPedido estado = EstadoPedido.CREADO;

    private String direccion;
    private String notas;
    private Instant creadoEn;

    @Version
    private Long version;

    // getters y setters (o @Getter/@Setter de Lombok)
}

@Entity
public class LineaPedido {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    private Pedido pedido;

    private String sku;
    private int cantidad;
    private BigDecimal precioUnitario;

    // Método de negocio: MapStruct lo trata como la propiedad de lectura "subtotal"
    public BigDecimal getSubtotal() {
        return precioUnitario.multiply(BigDecimal.valueOf(cantidad));
    }

    // getters y setters
}
```

Los DTO son *records*: inmutables, sin setters y con la validación de entrada declarada en los propios componentes (como vimos con Bean Validation):

```java
public record CrearPedidoRequest(
        @NotNull Long clienteId,
        @NotBlank String direccion,
        String notas,
        @NotEmpty List<@Valid LineaRequest> lineas) {
}

public record LineaRequest(@NotBlank String sku, @Positive int cantidad, @NotNull BigDecimal precioUnitario) {
}

public record ActualizarPedidoRequest(String direccion, String notas) {
}

public record PedidoResponse(
        Long id,
        String clienteNombre,
        String estado,
        String direccion,
        List<LineaResponse> lineas,
        BigDecimal total,
        Instant creadoEn) {
}

public record LineaResponse(String sku, int cantidad, BigDecimal precioUnitario, BigDecimal subtotal) {
}
```

### Una configuración compartida con @MapperConfig

En lugar de repetir opciones en cada `@Mapper` (o depender solo de argumentos del compilador que nadie ve al leer el código), centraliza la política en una interfaz `@MapperConfig`:

```java
@MapperConfig(
        componentModel = MappingConstants.ComponentModel.SPRING,  // genera un @Component
        injectionStrategy = InjectionStrategy.CONSTRUCTOR,        // dependencias por constructor
        unmappedTargetPolicy = ReportingPolicy.ERROR)             // campo destino sin origen = error
public interface MapStructConfig {
}
```

`unmappedTargetPolicy = ReportingPolicy.ERROR` es la opción más valiosa de MapStruct y casi ningún tutorial la activa. Por defecto, si un campo del destino no tiene origen, MapStruct solo emite un *warning* que se pierde en el log del build. Con `ERROR`, el día que alguien añade `descuento` a `PedidoResponse` y olvida mapearlo, **el proyecto no compila** y el mensaje dice exactamente qué propiedad falta. Lo que antes era un bug silencioso en producción pasa a ser un error en tu máquina.

### El mapper de pedidos

```java
@Mapper(config = MapStructConfig.class, uses = ClienteReferenceMapper.class)
public interface PedidoMapper {

    // ---------- Entidad -> DTO de salida ----------

    @Mapping(target = "clienteNombre", source = "cliente.nombre")             // propiedad anidada
    @Mapping(target = "total", source = "lineas", qualifiedByName = "total")  // valor calculado
    PedidoResponse toResponse(Pedido pedido);

    // sku, cantidad, precioUnitario y subtotal coinciden por nombre: no hace falta anotar nada
    LineaResponse toResponse(LineaPedido linea);

    List<PedidoResponse> toResponses(List<Pedido> pedidos);

    @Named("total")
    default BigDecimal total(List<LineaPedido> lineas) {
        return lineas.stream()
                .map(LineaPedido::getSubtotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    // ---------- DTO de entrada -> entidad ----------

    @Mapping(target = "id", ignore = true)        // lo genera la base de datos
    @Mapping(target = "version", ignore = true)   // lo gestiona Hibernate
    @Mapping(target = "estado", ignore = true)    // el valor inicial lo decide la entidad
    @Mapping(target = "creadoEn", ignore = true)  // auditoría / @PrePersist
    @Mapping(target = "cliente", source = "clienteId") // Long -> Cliente vía ClienteReferenceMapper
    Pedido toEntity(CrearPedidoRequest request);

    @Mapping(target = "id", ignore = true)
    @Mapping(target = "pedido", ignore = true)    // se enlaza en @AfterMapping
    LineaPedido toEntity(LineaRequest request);

    // Las relaciones bidireccionales necesitan el lado "dueño" enlazado
    @AfterMapping
    default void enlazarLineas(@MappingTarget Pedido pedido) {
        pedido.getLineas().forEach(linea -> linea.setPedido(pedido));
    }
}
```

Hay varias técnicas en pocas líneas:

- **Propiedades anidadas** con notación de punto (`cliente.nombre`), con comprobación de `null` generada.
- **Métodos con `@Named` y `qualifiedByName`** para valores calculados. Es preferible a `expression = "java(...)"`: el código queda en Java real, con autocompletado y comprobación de tipos, en lugar de en un `String`.
- **Reutilización automática**: para mapear `List<LineaPedido>` a `List<LineaResponse>`, MapStruct encuentra el método `toResponse(LineaPedido)` y lo usa en el bucle. No hace falta declarar nada para las colecciones internas.
- **`ignore = true` explícito** en los campos que el cliente nunca debe controlar. Con la política `ERROR` es obligatorio decidir campo a campo, y eso documenta en el propio código que `estado` o `version` no vienen de la petición.
- **`@AfterMapping`** para lógica que no es una copia de campos, como enlazar el lado inverso de la relación `@OneToMany`.

Como `PedidoResponse` es un *record*, MapStruct no busca setters: detecta el constructor canónico y pasa cada argumento por nombre de componente. Lo mismo vale para clases inmutables con un único constructor público o con *builder* (incluido el `@Builder` de Lombok).

### De un id a una entidad sin SELECT extra

El campo `clienteId` de la petición hay que convertirlo en una entidad `Cliente`. MapStruct no sabe hacerlo solo, pero sí sabe usar cualquier método de las clases indicadas en `uses` cuya firma encaje (`Long` → `Cliente`):

```java
@Component
public class ClienteReferenceMapper {

    private final ClienteRepository clientes;

    public ClienteReferenceMapper(ClienteRepository clientes) {
        this.clientes = clientes;
    }

    public Cliente desdeId(Long id) {
        // getReferenceById devuelve un proxy de Hibernate sin consultar la base de datos:
        // para fijar la clave foránea basta con conocer el id.
        return id == null ? null : clientes.getReferenceById(id);
    }
}
```

`getReferenceById` evita un `SELECT` por petición, pero no valida que el cliente exista: si el id es falso, el error llega como violación de clave foránea al hacer *flush*. Si necesitas devolver un 404 claro, usa `findById(id).orElseThrow(...)` en este método y deja que tu manejo global de excepciones con `@ControllerAdvice` lo traduzca. Y una regla importante: **un mapper no debe contener lógica de negocio**. Buscar una referencia está bien; decidir si el cliente puede comprar, no.

### Usarlo desde el servicio

```java
@Service
public class PedidoService {

    private final PedidoRepository pedidos;
    private final PedidoMapper mapper;

    public PedidoService(PedidoRepository pedidos, PedidoMapper mapper) {
        this.pedidos = pedidos;
        this.mapper = mapper;
    }

    @Transactional
    public PedidoResponse crear(CrearPedidoRequest request) {
        Pedido pedido = mapper.toEntity(request);
        return mapper.toResponse(pedidos.save(pedido));
    }

    @Transactional(readOnly = true)
    public Page<PedidoResponse> listar(Pageable pageable) {
        // Page.map conserva los metadatos de paginación y mapea solo el contenido
        return pedidos.findAll(pageable).map(mapper::toResponse);
    }
}
```

El mapeo se hace **dentro** del método transaccional. Es deliberado, y lo explicamos en la sección de JPA más abajo. Para listados, `Page.map(mapper::toResponse)` encaja directamente con la [paginación en Spring Boot](/2026/11/paginacion-spring-boot) sin convertir a lista y reconstruir la página.

## Actualizaciones parciales (PATCH) con @MappingTarget

Crear objetos nuevos es la mitad del trabajo. La otra mitad es actualizar una entidad que ya existe, y ahí es donde el mapeo manual suele llenarse de `if (request.getX() != null)`. MapStruct lo resuelve con un método `void` que recibe el objeto destino anotado con `@MappingTarget`:

```java
// Dentro de PedidoMapper
@BeanMapping(
        ignoreByDefault = true,  // lista blanca: solo se copian los campos declarados
        nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
@Mapping(target = "direccion", source = "direccion")
@Mapping(target = "notas", source = "notas")
void actualizar(ActualizarPedidoRequest request, @MappingTarget Pedido pedido);
```

![Diagrama de una actualización parcial PATCH con MapStruct y @MappingTarget: la petición PATCH trae direccion "Calle 10 #20-30" y notas null; el pedido en base de datos tiene direccion Carrera 7 #45-12, notas Entregar en portería y estado CREADO; PedidoMapper.actualizar con NullValuePropertyMappingStrategy.IGNORE produce el pedido actualizado con la nueva dirección, conserva las notas porque venían a null e ignora el estado](/diagrams/2026/12/mapstruct-spring-boot/mapstruct-patch-mappingtarget.webp)

Dos decisiones hacen que este método sea seguro:

- **`NullValuePropertyMappingStrategy.IGNORE`**: si la propiedad de origen es `null`, no se toca la de destino. Es la semántica habitual de un `PATCH` ("solo cambia lo que envío"). Esta estrategia solo aplica a métodos de actualización con `@MappingTarget`.
- **`ignoreByDefault = true`**: convierte el mapeo en una **lista blanca**. Aunque mañana alguien añada `estado` a `ActualizarPedidoRequest`, no se copiará hasta que se declare explícitamente. Es la defensa contra la asignación masiva aplicada en la capa de mapeo.

El servicio queda así, y como la entidad está gestionada por Hibernate, no hace falta llamar a `save()`: el *dirty checking* genera el `UPDATE` al confirmar la transacción. Si la entidad lleva `@Version`, el [bloqueo optimista en JPA](/2026/11/bloqueo-optimista-pesimista-jpa) sigue funcionando igual, siempre que el mapper ignore `version` (aquí lo hace `ignoreByDefault`):

```java
@Transactional
public PedidoResponse actualizar(Long id, ActualizarPedidoRequest request) {
    Pedido pedido = pedidos.findById(id)
            .orElseThrow(() -> new PedidoNoEncontradoException(id));
    mapper.actualizar(request, pedido);   // modifica la entidad gestionada in situ
    return mapper.toResponse(pedido);
}
```

La limitación de este enfoque es que no distingue entre "no enviado" y "enviado como `null`": con `IGNORE` no hay forma de borrar las notas. Si tu API necesita esa diferencia, tienes dos caminos: usar JSON Merge Patch (RFC 7396) con un `JsonNode`, o envolver los campos en `Optional` y comprobar su presencia. MapStruct 1.7, todavía en beta, añade [soporte nativo de `Optional` y anotaciones JSpecify](https://mapstruct.org/news/), que encajan con la adopción de JSpecify en Spring Boot 4.

## MapStruct y JPA: lazy loading, N+1 y transacciones

Este es el hueco más grande de casi todos los tutoriales de MapStruct con Spring Boot, y el que más problemas da en producción. MapStruct llama a los getters, y en una entidad JPA un getter de una relación *lazy* **puede lanzar una consulta**. El mapper no sabe nada de Hibernate: simplemente recorre lo que le pides.

En nuestro `toResponse`, leer `cliente.nombre` y recorrer `lineas` toca dos relaciones *lazy*. Con un listado de 20 pedidos obtenidos con `findAll`, eso son 1 consulta para los pedidos + 20 para los clientes + 20 para las líneas: el clásico **problema N+1**, solo que ahora escondido dentro de un mapper que parece inofensivo. Y si mapeas fuera de la transacción con `spring.jpa.open-in-view=false`, en lugar de consultas extra obtienes un `LazyInitializationException`.

La regla práctica es: **la consulta debe traer exactamente lo que el DTO necesita, y el mapeo se hace dentro de la transacción**. Para el detalle de un pedido basta con un `@EntityGraph`:

```java
public interface PedidoRepository extends JpaRepository<Pedido, Long> {

    // Una sola consulta con JOIN a cliente y líneas para el detalle
    @EntityGraph(attributePaths = {"cliente", "lineas"})
    Optional<Pedido> findWithDetalleById(Long id);

    // Para listados paginados: cliente con JOIN (relación a uno, no multiplica filas)
    @EntityGraph(attributePaths = "cliente")
    Page<Pedido> findAllBy(Pageable pageable);
}
```

En listados paginados, el *fetch join* de colecciones (`lineas`) depende de tu versión de Hibernate: desde la 7.4, incluida en Spring Boot 4.2, [el límite se aplica en la base de datos](https://docs.hibernate.org/orm/7.4/whats-new/); en las anteriores, Hibernate carga todo en memoria con el aviso `HHH90003004`. Una alternativa que funciona igual en todas las versiones es dejar las colecciones *lazy* y configurar `spring.jpa.properties.hibernate.default_batch_fetch_size: 50`: Hibernate cargará las líneas de toda la página en una o dos consultas con `IN (...)`. Y para listados que solo muestran unas columnas, considera saltarte la entidad: una proyección con `record` en la consulta JPQL evita cargar entidades gestionadas, y MapStruct se reserva para los casos en que sí trabajas con el modelo completo.

Otro detalle sutil: **evita mapear la relación inversa**. Si `LineaResponse` tuviera un campo `pedido` y `PedidoResponse` tuviera `lineas`, MapStruct generaría una recursión infinita (o tendrías que romperla con `@Context` y un registro de objetos visitados). Diseña los DTO como árboles, no como grafos: el hijo no necesita apuntar al padre.

## Enums, valores por defecto y otros mapeos frecuentes

Algunas situaciones aparecen en cualquier proyecto real y conviene conocer cómo se resuelven en MapStruct:

```java
@Mapper(config = MapStructConfig.class)
public interface CatalogoMapper {

    // Enum interno -> enum público de la API, con nombres distintos
    @ValueMapping(source = "PAGO_PENDIENTE", target = "PENDIENTE")
    @ValueMapping(source = "EN_PREPARACION", target = "PROCESANDO")
    @ValueMapping(source = MappingConstants.ANY_REMAINING, target = "OTRO") // el resto por nombre o a OTRO
    EstadoPublico toPublico(EstadoPedido estado);

    // Valores por defecto, constantes y formato de fechas
    @Mapping(target = "moneda", constant = "COP")
    @Mapping(target = "descripcion", source = "descripcion", defaultValue = "Sin descripción")
    @Mapping(target = "fechaAlta", source = "fechaAlta", dateFormat = "dd/MM/yyyy") // LocalDate -> String
    ProductoResponse toResponse(Producto producto);
}
```

- **`@ValueMapping`** traduce entre enums con constantes distintas. Si una constante del origen no tiene destino y no usas `ANY_REMAINING` o `ANY_UNMAPPED`, la compilación falla: añadir un estado nuevo al dominio te obliga a decidir cómo se publica.
- **`constant` y `defaultValue`** fijan un valor literal o uno de respaldo cuando el origen es `null`.
- **`dateFormat` y `numberFormat`** generan conversiones a `String` con formato, aunque en una API REST normalmente es mejor dejar fechas como `Instant` o `LocalDate` y que Jackson las serialice en ISO-8601.
- **`@InheritConfiguration` e `@InheritInverseConfiguration`** reutilizan las anotaciones de otro método, útiles cuando el mapeo de ida y vuelta es simétrico.
- **`@SubclassMapping`** resuelve jerarquías (por ejemplo, `PagoTarjeta` y `PagoTransferencia` hacia sus DTO) sin `instanceof` manuales.

## Cómo probar un mapper de MapStruct

El código generado es determinista, pero los mapeos son lógica de negocio disfrazada: un `qualifiedByName` mal apuntado o un `ignore` de más rompen el contrato de la API. Un test unitario por mapper es barato y muy rentable. Como usamos inyección por constructor, se instancia la implementación generada directamente, sin levantar Spring:

```java
// PedidoFixtures y linea(...) son helpers de test que construyen entidades en memoria
class PedidoMapperTest {

    private final ClienteRepository clientes = mock(ClienteRepository.class);
    private final PedidoMapper mapper = new PedidoMapperImpl(new ClienteReferenceMapper(clientes));

    @Test
    void mapeaEntidadAResponseConTotalCalculado() {
        Cliente cliente = new Cliente(7L, "Ana Gómez");
        Pedido pedido = PedidoFixtures.pedido(cliente,
                linea("SKU-1", 2, "10000"),
                linea("SKU-2", 1, "5500"));

        PedidoResponse response = mapper.toResponse(pedido);

        assertThat(response.clienteNombre()).isEqualTo("Ana Gómez");
        assertThat(response.estado()).isEqualTo("CREADO");
        assertThat(response.lineas()).extracting(LineaResponse::subtotal)
                .containsExactly(new BigDecimal("20000"), new BigDecimal("5500"));
        assertThat(response.total()).isEqualByComparingTo("25500");
    }

    @Test
    void patchConNullConservaElValorActual() {
        Pedido pedido = PedidoFixtures.pedidoConNotas("Entregar en portería");

        mapper.actualizar(new ActualizarPedidoRequest("Calle 10 #20-30", null), pedido);

        assertThat(pedido.getDireccion()).isEqualTo("Calle 10 #20-30");
        assertThat(pedido.getNotas()).isEqualTo("Entregar en portería");
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.CREADO);
    }

    @Test
    void toEntityEnlazaLasLineasConSuPedido() {
        when(clientes.getReferenceById(7L)).thenReturn(new Cliente(7L, "Ana Gómez"));
        var request = new CrearPedidoRequest(7L, "Carrera 7 #45-12", null,
                List.of(new LineaRequest("SKU-1", 1, new BigDecimal("10000"))));

        Pedido pedido = mapper.toEntity(request);

        assertThat(pedido.getId()).isNull();
        assertThat(pedido.getLineas()).allSatisfy(l -> assertThat(l.getPedido()).isSameAs(pedido));
    }
}
```

Si prefieres probarlo dentro del contexto de Spring (por ejemplo, porque el mapper usa varios *beans*), carga solo lo necesario con `@SpringJUnitConfig(classes = {PedidoMapperImpl.class, ClienteReferenceMapper.class})` y sustituye el repositorio con `@MockitoBean`. Es mucho más rápido que un `@SpringBootTest` completo, como vimos en la guía de [testing en Spring Boot](/2026/06/testing-spring-boot).

## Riesgos y trade-offs de MapStruct

- **Una dependencia más en el build.** El procesador de anotaciones añade unos segundos a la compilación y una pieza más que puede chocar con otros procesadores (Lombok, Immutables, Spring configuration processor). Una vez configurado, rara vez da problemas, pero el primer día puede costar.
- **La "magia" por nombre también es un riesgo.** Si dos propiedades se llaman igual pero significan cosas distintas (`estado` del pedido frente a `estado` del pago), MapStruct las copia sin preguntar. `unmappedTargetPolicy = ERROR` detecta lo que falta, no lo que sobra.
- **Lógica escondida en anotaciones.** Abusar de `expression = "java(...)"` convierte el mapper en código dentro de *strings*, sin refactorización segura. Si un mapeo necesita más de una línea, escribe un método `default` o una clase en `uses`.
- **Consultas ocultas.** Como vimos, un mapper sobre entidades JPA puede disparar *lazy loading*. El mapper parece puro, pero no lo es si recibe proxies de Hibernate.
- **Curva de aprendizaje de las opciones avanzadas.** Estrategias de `null`, `@Context`, `@ObjectFactory`, *builders*… La documentación es buena, pero no todo el equipo las domina, y un mapper muy sofisticado puede ser más difícil de leer que su equivalente manual.

## ¿Cuándo usar MapStruct y cuándo no?

Usa MapStruct en Spring Boot cuando tengas **varias entidades con sus DTO de entrada y salida**, DTO con muchos campos, varias capas de mapeo (API, dominio, persistencia, mensajes de Kafka o RabbitMQ) o equipos donde los olvidos de campos ya han causado incidencias. También brilla en microservicios con contratos versionados (`PedidoResponseV1`, `PedidoResponseV2`), donde cada versión es un método más en el mismo mapper.

No lo necesitas en un servicio pequeño con tres DTO triviales: un método estático `from(Pedido)` en el *record* es más simple y no añade nada al build. Tampoco es la herramienta adecuada para transformaciones con mucha lógica condicional o que dependen de llamadas externas: eso es un servicio, no un mapper. Y si tu consulta puede devolver directamente un *record* con las columnas exactas (proyección DTO en JPQL), no hay nada que mapear.

## Buenas prácticas con MapStruct

- **`unmappedTargetPolicy = ReportingPolicy.ERROR`** en un `@MapperConfig` compartido: los campos olvidados deben romper la compilación, no la API.
- **`componentModel = SPRING` con inyección por constructor**, para que los mappers sean *beans* inmutables y fáciles de instanciar en tests.
- **Records para los DTO**, separando petición y respuesta (`CrearPedidoRequest`, `PedidoResponse`); nunca reutilices el mismo DTO para entrada y salida.
- **Ignora explícitamente `id`, `version` y campos de auditoría** en los mapeos hacia la entidad, y usa `@BeanMapping(ignoreByDefault = true)` en las actualizaciones.
- **`NullValuePropertyMappingStrategy.IGNORE` solo en métodos de `PATCH`**, no como política global: en un `PUT` sí quieres que un `null` sobrescriba.
- **Mapea dentro de la transacción** y diseña la consulta (`@EntityGraph`, *batch fetching*, proyecciones) para lo que el DTO necesita.
- **Métodos `default` con `@Named` en lugar de expresiones en `String`**, y nada de lógica de negocio en los mappers.
- **Un mapper por agregado o por frontera**, no un `GlobalMapper` con doscientos métodos.
- **Revisa de vez en cuando el código generado** en `target/generated-sources`: es la mejor documentación de lo que realmente hace tu mapeo.

## Preguntas frecuentes

### ¿Qué es MapStruct y para qué sirve en Spring Boot?

MapStruct es un generador de código que crea, en tiempo de compilación, las clases que copian datos entre objetos Java, típicamente entre entidades JPA y DTO. En Spring Boot, con `componentModel = "spring"`, cada mapper se registra como un *bean* que inyectas en tus servicios. Sirve para eliminar el código repetitivo de conversión sin perder rendimiento ni seguridad de tipos.

### ¿Es mejor MapStruct o ModelMapper?

Para la mayoría de proyectos Spring Boot, MapStruct. Genera código en compilación, así que es tan rápido como el mapeo manual y los errores de nombres o tipos aparecen al compilar. ModelMapper usa reflexión en tiempo de ejecución: es más rápido de configurar, pero más lento en cada llamada y sus errores aparecen en producción. ModelMapper solo tiene sentido en prototipos o mapeos muy dinámicos.

### ¿Por qué MapStruct no funciona con Lombok?

Porque ambos son procesadores de anotaciones y MapStruct puede analizar tus clases antes de que Lombok genere los getters y setters. La solución es añadir `lombok` y `lombok-mapstruct-binding` a `annotationProcessorPaths` en Maven (o a `annotationProcessor` en Gradle) junto a `mapstruct-processor`. Si declaras `annotationProcessorPaths` y olvidas Lombok ahí, Lombok tampoco se ejecutará.

### ¿MapStruct funciona con records de Java?

Sí. Cuando el destino es un *record*, MapStruct usa su constructor canónico y empareja cada componente por nombre con las propiedades del origen. Cuando el origen es un *record*, lee sus métodos de acceso (`nombre()` en lugar de `getNombre()`). Es la combinación recomendada para DTO inmutables en Spring Boot 4 con Java 25.

### ¿Cómo actualizar una entidad existente con MapStruct sin sobrescribir con null?

Declara un método `void` con el destino anotado con `@MappingTarget` y añade `@BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)`. Así, las propiedades que lleguen a `null` en la petición no modifican la entidad. Combínalo con `ignoreByDefault = true` y mapeos explícitos para que solo se puedan cambiar los campos permitidos.

### ¿MapStruct provoca el problema N+1 en JPA?

MapStruct no lanza consultas por sí mismo, pero llama a los getters, y en una relación *lazy* un getter puede disparar una consulta por cada elemento. Si mapeas una lista de entidades con relaciones *lazy*, tendrás N+1. Se evita cargando lo necesario en la consulta con `@EntityGraph` o `JOIN FETCH`, usando `default_batch_fetch_size` para colecciones y mapeando siempre dentro de la transacción.

## Conclusión

MapStruct en Spring Boot es una de esas herramientas que parecen un lujo hasta que las usas: declaras en una interfaz qué se mapea, el compilador genera el cómo y la conversión entre entidades JPA y DTO deja de ser código repetitivo que nadie revisa. A diferencia de ModelMapper, no hay reflexión ni sorpresas en ejecución; el resultado es una clase Java normal, igual de rápida que la que escribirías a mano, que puedes abrir, depurar y probar.

La diferencia entre un uso básico y uno profesional está en los detalles que hemos visto: configurar bien el procesador junto a Lombok en Java 25, centralizar la política en un `@MapperConfig` con `unmappedTargetPolicy = ERROR`, usar *records* para los DTO, hacer los `PATCH` con `@MappingTarget` y lista blanca, resolver referencias con `getReferenceById`, mapear dentro de la transacción con consultas que traen exactamente lo que el DTO necesita y cubrir cada mapper con un test unitario. Con eso, tus capas quedan desacopladas, tu API no filtra el esquema de la base de datos y los campos olvidados se convierten en errores de compilación en lugar de incidencias en producción.
