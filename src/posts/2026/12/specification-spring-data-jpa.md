---
titulo: "Specification en Spring Data JPA: consultas dinámicas y filtros opcionales en Spring Boot sin multiplicar métodos"
seoTitulo: "Specification en Spring Data JPA: consultas dinámicas"
fecha: "2026-12-24"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Specification en Spring Data JPA: filtros dinámicos con PredicateSpecification, paginación, joins sin duplicados, metamodelo y updates masivos en Spring Boot 4."
imagenPortada: "https://i.imgur.com/iuXowhI.jpeg"
etiquetas: ["Spring Boot", "Spring Data JPA", "Hibernate", "Base de datos", "APIs", "Java", "Backend"]
categoria: "tech"
keywords: "specification spring data jpa, specification jpa, consultas dinámicas spring boot, filtros dinámicos spring boot, filtros opcionales spring data jpa, jpaspecificationexecutor, predicatespecification, updatespecification, deletespecification, criteria api jpa, specification jpa ejemplo, specification con paginación, specification join fetch, specification distinct duplicados, jpa static metamodel, hibernate-processor, specification.where null unrestricted, spring data jpa 4 specification, specification vs querydsl, búsqueda avanzada api rest spring boot"
---

# Specification en Spring Data JPA: consultas dinámicas y filtros opcionales en Spring Boot sin multiplicar métodos

La pantalla de pedidos del backoffice empezó con un filtro por estado. Luego llegó el cliente, después un rango de fechas, un importe mínimo y la búsqueda por producto. Cada filtro es opcional, así que el repositorio ya tiene `findByEstado`, `findByEstadoAndClienteId`, `findByEstadoAndCreadoEnBetween`… y un `if` de quince ramas en el servicio para elegir cuál llamar. Con cuatro filtros opcionales hay **16 combinaciones**; con seis, 64. Es el momento de usar **Specification en Spring Data JPA**, la herramienta del framework para construir **consultas dinámicas** en las que el `WHERE` se arma en tiempo de ejecución con los filtros que realmente llegan.

Casi todos los tutoriales se quedan en el ejemplo de dos predicados y `findAll(spec)`. Lo que no suelen contar es qué pasa cuando combinas una Specification con paginación y `JOIN FETCH`, por qué aparecen filas duplicadas al filtrar por una colección, cómo escapar el `%` de una búsqueda con `LIKE`, o que **Spring Data JPA 4 cambió la API**: `Specification.where(null)` ya no funciona, apareció `PredicateSpecification` y ahora hay specifications para `UPDATE` y `DELETE` masivos. En esta guía lo vemos todo con **Spring Boot 4.2, Spring Data JPA 4.2, Hibernate 7.4, Java 25 y PostgreSQL**.

## ¿Qué es una Specification en Spring Data JPA?

**Una Specification es un predicado sobre una entidad expresado con la Criteria API de JPA. Cada una representa una condición reutilizable ("pedidos pagados", "del cliente 7"), y se pueden combinar con `and`, `or` y `not` para construir en tiempo de ejecución el `WHERE` de una consulta, incluyendo solo los filtros que el usuario ha enviado.**

El concepto viene del patrón *Specification* que Eric Evans describe en *Domain-Driven Design*, y Spring Data lo implementa sobre la Criteria API. La ventaja frente a escribir Criteria a mano es que no tienes que crear el `CriteriaQuery`, el `Root`, aplicar paginación ni lanzar la consulta de conteo: tú solo escribes la condición, y el repositorio hace el resto.

![Comparación entre métodos derivados y Specification en Spring Data JPA: a la izquierda, PedidoRepository acumula métodos como findByEstado, findByEstadoAndClienteId y findByEstadoAndCreadoEnBetween porque 4 filtros opcionales generan 16 combinaciones; a la derecha, FiltroPedidos pasa a PedidoSpecs con conEstado, deCliente, creadoEntre y totalMinimo, se combinan con Specification.allOf y un único findAll(spec, pageable) genera un WHERE solo con los filtros presentes](/diagrams/2026/12/specification-spring-data-jpa/metodos-derivados-vs-specification.webp)

## El problema: filtros opcionales y la explosión de métodos

Antes de llegar a las Specifications, casi todos los equipos prueban alguna de estas dos salidas, y conviene saber por qué se quedan cortas.

La primera es la de la introducción: **un método derivado por combinación**. Funciona con dos filtros y se vuelve inmanejable con cuatro. Además, la lógica de qué método llamar se reparte por el servicio y cada filtro nuevo obliga a duplicar todos los métodos existentes.

La segunda es el truco del `is null` en JPQL:

```java
@Query("""
        select p from Pedido p
        where (:estado is null or p.estado = :estado)
          and (:clienteId is null or p.cliente.id = :clienteId)
          and (:desde is null or p.creadoEn >= :desde)
        """)
Page<Pedido> buscar(EstadoPedido estado, Long clienteId, Instant desde, Pageable pageable);
```

Es un solo método, pero tiene tres problemas. El SQL siempre lleva todas las condiciones, de modo que la base de datos recibe la misma sentencia para búsquedas muy distintas y **puede elegir un plan que no aprovecha el índice adecuado**. Según el dialecto y el tipo del parámetro, un `null` puede necesitar *casts* explícitos para que la base de datos sepa de qué tipo es. Y no escala a filtros que cambian la forma de la consulta, como "pedidos que contienen el producto X", que requiere una subconsulta solo cuando el filtro está presente.

Con Specifications cada filtro es una pieza independiente que **solo entra en la consulta si tiene valor**, y el SQL que llega a PostgreSQL es exactamente el necesario.

## Configuración: JpaSpecificationExecutor y el metamodelo estático

Para que un repositorio acepte Specifications basta con extender `JpaSpecificationExecutor`:

```java
public interface PedidoRepository extends JpaRepository<Pedido, Long>, JpaSpecificationExecutor<Pedido> {
}
```

Con eso ganas `findAll(spec)`, `findAll(spec, pageable)`, `findOne`, `count`, `exists`, `delete`, `update` y la API fluida `findBy`. Partimos de un dominio sencillo:

```java
@Entity
@Table(name = "pedidos")
public class Pedido {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String referencia;

    @Enumerated(EnumType.STRING)
    private EstadoPedido estado;

    private Instant creadoEn;

    private BigDecimal total;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Cliente cliente;

    @OneToMany(mappedBy = "pedido")
    private List<LineaPedido> lineas = new ArrayList<>();

    // getters y setters
}
```

### Metamodelo estático: adiós a los strings

La mayoría de ejemplos escriben `root.get("estado")`. Funciona, pero un error tipográfico o un campo renombrado solo se descubre en tiempo de ejecución, y con una consulta dinámica quizá solo cuando alguien usa esa combinación concreta de filtros. El **metamodelo estático de JPA** genera, en compilación, una clase `Pedido_` con un atributo tipado por cada campo. Lo produce [Hibernate Processor](https://hibernate.org/orm/processor/), el antiguo `hibernate-jpamodelgen`, que ahora vive en `org.hibernate.orm:hibernate-processor`:

```xml
<!-- pom.xml: el parent de Spring Boot define ${hibernate.version} -->
<plugin>
    <groupId>org.apache.maven.plugins</groupId>
    <artifactId>maven-compiler-plugin</artifactId>
    <configuration>
        <annotationProcessorPaths>
            <path>
                <groupId>org.hibernate.orm</groupId>
                <artifactId>hibernate-processor</artifactId>
                <version>${hibernate.version}</version>
            </path>
            <!-- si usas Lombok o MapStruct, decláralos también aquí -->
        </annotationProcessorPaths>
    </configuration>
</plugin>
```

```groovy
// build.gradle: la versión la resuelve el plugin de dependencias de Spring Boot
annotationProcessor 'org.hibernate.orm:hibernate-processor'
```

Si ya declaras otros procesadores en `annotationProcessorPaths`, como vimos en [MapStruct en Spring Boot](/2026/12/mapstruct-spring-boot), añade este a la misma lista: en cuanto la declaras, Maven deja de buscar procesadores en el *classpath*. A partir de aquí escribimos `from.get(Pedido_.estado)` y el compilador comprueba nombres y tipos: comparar `Pedido_.total` con un `String` ni siquiera compila.

## Specification vs PredicateSpecification: qué cambió en Spring Data JPA 4

Hasta Spring Data JPA 3, había una única interfaz:

```java
public interface Specification<T> {
    Predicate toPredicate(Root<T> root, CriteriaQuery<?> query, CriteriaBuilder builder);
}
```

Spring Data JPA 4.0 añadió una interfaz más simple, `PredicateSpecification`, que no está ligada a ningún tipo de consulta, y separó las variantes para modificar datos. Según la [documentación oficial de Specifications](https://docs.spring.io/spring-data/jpa/reference/jpa/specifications.html), hoy conviven cuatro:

| Interfaz | Firma de `toPredicate` | Para qué sirve |
|---|---|---|
| `PredicateSpecification<T>` | `(From<?, T> from, CriteriaBuilder builder)` | Un predicado puro, reutilizable en lecturas, conteos y borrados |
| `Specification<T>` | `(Root<T> root, CriteriaQuery<?> query, CriteriaBuilder builder)` | Consultas `SELECT`: necesaria si tocas la consulta (subconsultas, `fetch`, `distinct`) |
| `UpdateSpecification<T>` | `(Root<T> root, CriteriaUpdate<T> update, CriteriaBuilder builder)` | `UPDATE` masivo con `repository.update(spec)` |
| `DeleteSpecification<T>` | `(Root<T> root, CriteriaDelete<T> delete, CriteriaBuilder builder)` | `DELETE` masivo con `repository.delete(spec)` |

![Tipos de Specification en Spring Data JPA 4: PredicateSpecification con la firma (from, builder) es solo el predicado, reutilizable en todo y nuevo en la versión 4.0; a partir de ella se construyen Specification con (root, query, builder) para SELECT, count, exists, fetch y distinct, UpdateSpecification con (root, update, builder) para update(spec) masivo y DeleteSpecification con (root, delete, builder) para delete(spec) masivo](/diagrams/2026/12/specification-spring-data-jpa/tipos-specification-spring-data-jpa-4.webp)

La regla práctica: **escribe los filtros como `PredicateSpecification`** y recurre a `Specification` solo cuando necesites el `CriteriaQuery`. Como `PredicateSpecification` no sabe si está en un `SELECT`, un `UPDATE` o un `DELETE`, el mismo filtro `creadoAntesDe(fecha)` sirve para listar pedidos antiguos y para borrarlos.

### Specification.where(null) ya no funciona

Si vienes de Spring Boot 3, este es el cambio que rompe código. El patrón más repetido en Internet era:

```java
// ❌ Spring Data JPA 3: funcionaba; en la 4.x lanza una excepción
Specification<Pedido> spec = Specification.where(null);
if (estado != null) {
    spec = spec.and(conEstado(estado));
}
```

`where(Specification)` quedó obsoleto en la 3.5 y, desde la 4.0, **ya no acepta `null`**. El sustituto es `Specification.unrestricted()`, una especificación que no filtra nada y desaparece al combinarse: `unrestricted().and(otra)` equivale a `otra`. La [javadoc de Specification](https://docs.spring.io/spring-data/jpa/reference/api/java/org/springframework/data/jpa/domain/Specification.html) también documenta `allOf(...)` y `anyOf(...)`, que combinan una lista y devuelven `unrestricted()` si está vacía. Son la forma más limpia de componer filtros opcionales, como veremos ahora.

## Cómo implementar filtros dinámicos con Specification

### 1. Un filtro por método, en una clase de specs

Cada condición es un método estático pequeño y sin `if`: recibe un valor no nulo y devuelve el predicado. Decidir si el filtro se aplica es trabajo del servicio, no de la spec.

```java
public final class PedidoSpecs {

    private PedidoSpecs() {
    }

    public static PredicateSpecification<Pedido> conEstados(Set<EstadoPedido> estados) {
        return (from, cb) -> from.get(Pedido_.estado).in(estados);
    }

    public static PredicateSpecification<Pedido> deCliente(Long clienteId) {
        // Acceder al id de un @ManyToOne usa la clave foránea: no genera JOIN
        return (from, cb) -> cb.equal(from.get(Pedido_.cliente).get(Cliente_.id), clienteId);
    }

    public static PredicateSpecification<Pedido> creadoDesde(Instant desde) {
        return (from, cb) -> cb.greaterThanOrEqualTo(from.get(Pedido_.creadoEn), desde);
    }

    public static PredicateSpecification<Pedido> creadoAntesDe(Instant hasta) {
        return (from, cb) -> cb.lessThan(from.get(Pedido_.creadoEn), hasta);
    }

    public static PredicateSpecification<Pedido> totalMinimo(BigDecimal minimo) {
        return (from, cb) -> cb.greaterThanOrEqualTo(from.get(Pedido_.total), minimo);
    }

    public static PredicateSpecification<Pedido> nombreClienteContiene(String texto) {
        return (from, cb) -> {
            Join<Pedido, Cliente> cliente = from.join(Pedido_.cliente);
            String patron = "%" + escaparLike(texto.toLowerCase(Locale.ROOT)) + "%";
            return cb.like(cb.lower(cliente.get(Cliente_.nombre)), patron, '\\');
        };
    }

    // Sin esto, buscar "100%" o "a_b" convierte la entrada del usuario en comodines
    private static String escaparLike(String valor) {
        return valor.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
```

El rango de fechas usa `>=` y `<` en lugar de `between`, que es inclusivo en los dos extremos y suele provocar errores de "un día de más" con *timestamps*. Y la búsqueda de texto escapa `%`, `_` y la barra invertida: es un detalle que casi ningún ejemplo incluye y que, sin él, deja que un usuario escriba `%` y obtenga todos los clientes. No es una inyección SQL, porque el valor va como parámetro, pero sí un filtro que no hace lo que dice y una consulta más cara de lo previsto.

### 2. El filtro de la API como record

Los parámetros de búsqueda llegan en un *record*. Spring MVC lo construye a partir de la *query string*, y Bean Validation pone límites a lo que se acepta:

```java
public record FiltroPedidos(
        Set<EstadoPedido> estado,                                // ?estado=PAGADO&estado=ENVIADO
        Long clienteId,
        @Size(max = 100) String cliente,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant desde,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant hasta,
        @PositiveOrZero BigDecimal totalMinimo,
        @Size(max = 40) String sku) {
}
```

### 3. Componer en el servicio con allOf

El servicio traduce el filtro a una lista de specs y las combina. No hay `null` en ninguna parte: si un filtro no tiene valor, simplemente no entra en la lista.

```java
@Service
@RequiredArgsConstructor
public class PedidoBusqueda {

    private final PedidoRepository pedidos;
    private final PedidoMapper mapper;

    @Transactional(readOnly = true)
    public Page<PedidoResponse> buscar(FiltroPedidos f, Pageable pageable) {
        return pedidos.findAll(aSpecification(f), pageable).map(mapper::toResponse);
    }

    static Specification<Pedido> aSpecification(FiltroPedidos f) {
        List<PredicateSpecification<Pedido>> filtros = new ArrayList<>();

        if (f.estado() != null && !f.estado().isEmpty()) filtros.add(PedidoSpecs.conEstados(f.estado()));
        if (f.clienteId() != null)                     filtros.add(PedidoSpecs.deCliente(f.clienteId()));
        if (StringUtils.hasText(f.cliente()))          filtros.add(PedidoSpecs.nombreClienteContiene(f.cliente()));
        if (f.desde() != null)                         filtros.add(PedidoSpecs.creadoDesde(f.desde()));
        if (f.hasta() != null)                         filtros.add(PedidoSpecs.creadoAntesDe(f.hasta()));
        if (f.totalMinimo() != null)                   filtros.add(PedidoSpecs.totalMinimo(f.totalMinimo()));

        // allOf de una lista vacía no filtra nada: sin parámetros, devuelve todos los pedidos
        Specification<Pedido> spec = Specification.where(PredicateSpecification.allOf(filtros));

        if (StringUtils.hasText(f.sku())) {
            spec = spec.and(PedidoSpecs.conProducto(f.sku()));   // necesita CriteriaQuery: es una Specification
        }
        return spec;
    }
}
```

`Specification.where(PredicateSpecification)` convierte el predicado en una `Specification` para poder usarlo con `findAll(spec, pageable)`, que solo acepta esta última. Con `estado=PAGADO` y `totalMinimo=100`, Hibernate genera solo lo necesario:

```sql
select p.id, p.cliente_id, p.creado_en, p.estado, p.referencia, p.total
from pedidos p
where p.estado in (?) and p.total >= ?
order by p.creado_en desc
offset ? rows fetch first ? rows only;
```

### 4. El controlador

```java
@RestController
@RequestMapping("/api/pedidos")
@RequiredArgsConstructor
public class PedidoController {

    private static final Set<String> ORDEN_PERMITIDO = Set.of("creadoEn", "total", "referencia");

    private final PedidoBusqueda busqueda;

    @GetMapping
    public PagedModel<PedidoResponse> buscar(
            @Valid FiltroPedidos filtro,
            @PageableDefault(size = 20, sort = "creadoEn", direction = Sort.Direction.DESC) Pageable pageable) {

        pageable.getSort().forEach(orden -> {
            if (!ORDEN_PERMITIDO.contains(orden.getProperty())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "No se puede ordenar por '" + orden.getProperty() + "'");
            }
        });
        return new PagedModel<>(busqueda.buscar(filtro, pageable));
    }
}
```

La lista blanca de ordenación no es opcional en una API de búsqueda: sin ella, `?sort=cliente.direccion.ciudad` obliga a hacer *joins* que nadie previó, y una propiedad inexistente acaba en un error 500. La razón de devolver `PagedModel` en lugar de `Page` está en la guía de [paginación en Spring Boot](/2026/11/paginacion-spring-boot).

## Filtrar por una colección sin duplicados: exists en lugar de join

El filtro por producto ("pedidos que contienen el SKU X") es el que más errores provoca. La primera versión que casi todos escriben hace un *join* con las líneas:

```java
// ❌ Un pedido con tres líneas de ese SKU aparece tres veces
return (from, cb) -> cb.equal(from.join(Pedido_.lineas).get(LineaPedido_.sku), sku);
```

El *join* con una colección multiplica filas, y la página de 20 pedidos llega con 14 distintos y repetidos. La solución habitual de Internet es `query.distinct(true)`, que obliga a usar una `Specification` y añade un `DISTINCT` sobre todas las columnas del pedido; con columnas de tipo `json` en PostgreSQL ni siquiera funciona, porque ese tipo no admite comparación de igualdad. Lo correcto es expresar lo que realmente preguntas, **"existe una línea con ese SKU"**, con una subconsulta:

```java
public static Specification<Pedido> conProducto(String sku) {
    return (root, query, cb) -> {
        Subquery<Long> sub = query.subquery(Long.class);
        Root<LineaPedido> linea = sub.from(LineaPedido.class);
        sub.select(cb.literal(1L))
           .where(cb.equal(linea.get(LineaPedido_.pedido), root),
                  cb.equal(linea.get(LineaPedido_.sku), sku));
        return cb.exists(sub);
    };
}
```

Aquí sí hace falta una `Specification`, porque la subconsulta se crea a partir del `CriteriaQuery`. `exists` no duplica filas, se pagina sin sorpresas y PostgreSQL lo resuelve como un *semi-join* que aprovecha el índice de `lineas_pedido(pedido_id, sku)`. Es la misma técnica que recomendamos en la guía del [problema N+1 en JPA y Hibernate](/2026/12/problema-n-1-jpa-hibernate) para no filtrar sobre una colección que estás cargando.

Hay un segundo efecto de los *joins* que conviene conocer: **cada spec que llama a `join` crea su propio join**. Si `nombreClienteContiene` y otra spec hacen `from.join(Pedido_.cliente)`, el SQL tendrá dos *joins* a `clientes`. Para relaciones a uno el resultado es correcto, solo menos eficiente; si lo ves en el log, agrupa esas condiciones en una sola spec.

## Specification con paginación: la consulta de conteo y el fetch

`findAll(spec, pageable)` devuelve un `Page`, y para calcular el total Spring Data **ejecuta tu Specification dos veces**: una para los datos y otra para un `select count(*)`. Esto tiene dos consecuencias que la mayoría de tutoriales ignoran.

![Flujo de una búsqueda paginada con Specification en Spring Boot: el cliente HTTP llama a GET /api/pedidos?estado=PAGADO&page=0, PedidoController recibe FiltroPedidos y Pageable, PedidoService compone la Specification y JpaSpecificationExecutor.findAll(spec, pageable) lanza dos consultas a PostgreSQL: la de datos con SELECT ... WHERE ... LIMIT 20, donde se permite el fetch, y la de conteo con SELECT count(*) WHERE ..., sin fetch joins](/diagrams/2026/12/specification-spring-data-jpa/flujo-findall-specification-paginacion.webp)

### Cargar relaciones sin romper el conteo

Si el `PedidoResponse` muestra el nombre del cliente, tienes un N+1 esperando. La tentación es añadir `root.fetch(Pedido_.cliente)` dentro de una spec, pero esa misma spec se ejecuta en la consulta de conteo, y un `fetch` en un `select count(*)` suele terminar en un error de Hibernate, porque la entidad dueña de la relación no está en el `select`. La opción más limpia es dejar el plan de carga fuera de las specs, con `@EntityGraph` sobre el método del repositorio:

```java
public interface PedidoRepository extends JpaRepository<Pedido, Long>, JpaSpecificationExecutor<Pedido> {

    @Override
    @EntityGraph(attributePaths = "cliente")
    Page<Pedido> findAll(Specification<Pedido> spec, Pageable pageable);
}
```

El grafo se aplica a la consulta de datos y la de conteo queda intacta. Si necesitas decidir el *fetch* por consulta, desde Spring Data JPA 3.5 existe `findAll(spec, countSpec, pageable)`, que acepta una spec distinta para el conteo:

```java
public static Specification<Pedido> cargarCliente() {
    return (root, query, cb) -> {
        root.fetch(Pedido_.cliente, JoinType.INNER);
        return null;   // no filtra: solo cambia cómo se cargan los datos
    };
}

Specification<Pedido> filtros = aSpecification(filtro);
Page<Pedido> pagina = pedidos.findAll(filtros.and(cargarCliente()), filtros, pageable);
```

Una spec que devuelve `null` se ignora al combinarse, así que `cargarCliente()` solo añade el *fetch*. Evita el truco antiguo de preguntar `query.getResultType() == Long.class` dentro de la spec para saber si estás en el conteo: funciona, pero acopla cada spec a un detalle interno de Spring Data. Y no hagas *fetch* de colecciones en una búsqueda paginada; para eso, *batch fetching* o una proyección.

### Cuándo no pagar el conteo: findBy, Slice y keyset

En tablas grandes con filtros poco selectivos, el `count(*)` puede costar más que la página. La API fluida `findBy` permite pedir un `Slice`, que no cuenta, y proyectar el resultado:

```java
public interface PedidoResumen {
    Long getId();
    String getReferencia();
    EstadoPedido getEstado();
    BigDecimal getTotal();
}

Slice<PedidoResumen> pagina = pedidos.findBy(spec,
        q -> q.as(PedidoResumen.class).slice(pageable));
```

Y si lo que tienes es un *scroll* infinito o una exportación, la misma API admite **keyset pagination** con `scroll(ScrollPosition)`, que no se degrada en páginas profundas:

```java
Window<Pedido> ventana = pedidos.findBy(spec,
        q -> q.sortBy(Sort.by("creadoEn", "id")).limit(50).scroll(posicion));
```

La API fluida también ofrece `first()`, `one()`, `count()` y `exists()`. Todos estos métodos deben invocarse **dentro** de la lambda: el objeto de consulta solo es válido durante la llamada.

## Updates y deletes masivos con UpdateSpecification y DeleteSpecification

Spring Data JPA 4 permite reutilizar los mismos filtros para modificar datos en bloque, sin cargar entidades:

```java
@Transactional
public long cancelarPendientesAntiguos(Instant limite) {
    UpdateSpecification<Pedido> cancelar = UpdateSpecification.<Pedido>update((root, update, cb) -> {
        update.set(root.get(Pedido_.estado), EstadoPedido.CANCELADO);
    }).where(PedidoSpecs.conEstados(Set.of(EstadoPedido.PENDIENTE))
                        .and(PedidoSpecs.creadoAntesDe(limite)));

    return pedidos.update(cancelar);   // UPDATE pedidos SET estado = ? WHERE estado IN (?) AND creado_en < ?
}

@Transactional
public long purgarBorradores(Instant limite) {
    return pedidos.delete(PedidoSpecs.conEstados(Set.of(EstadoPedido.BORRADOR))
                                     .and(PedidoSpecs.creadoAntesDe(limite)));
}
```

Una sola sentencia sustituye a miles de `save()`, pero con las mismas reglas que cualquier operación masiva de JPA. **El contexto de persistencia no se sincroniza**: las entidades que ya tuvieras cargadas siguen con el estado anterior. **No se ejecutan *callbacks* ni cascadas**: `@PreUpdate`, los *listeners* de auditoría y `CascadeType.REMOVE` no se enteran. Y **`@Version` no se incrementa solo**: si la entidad usa bloqueo optimista, suma uno a la versión en el propio `update.set(...)` o las transacciones concurrentes no detectarán el cambio, como explicamos en [bloqueo optimista y pesimista en JPA](/2026/11/bloqueo-optimista-pesimista-jpa).

## Probar las Specifications contra una base de datos real

Una spec es código que genera SQL, así que su test útil es contra PostgreSQL de verdad, no con *mocks*. Lo importante es probar **combinaciones** y casos límite, porque los errores aparecen al mezclar filtros:

```java
@DataJpaTest
@Testcontainers
class PedidoSpecsTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    @Autowired PedidoRepository pedidos;
    @Autowired EntityManager em;

    @BeforeEach
    void datos() {
        Cliente ana = PedidoFixtures.cliente(em, "Ana 100% Natural");
        Cliente luis = PedidoFixtures.cliente(em, "Luis 1000");
        PedidoFixtures.pedido(em, ana, EstadoPedido.PAGADO, "120.00", "SKU-1", "SKU-1", "SKU-2");
        PedidoFixtures.pedido(em, luis, EstadoPedido.PAGADO, "40.00", "SKU-1");
        PedidoFixtures.pedido(em, luis, EstadoPedido.PENDIENTE, "300.00", "SKU-3");
        em.flush();
        em.clear();
    }

    @Test
    void sinFiltrosDevuelveTodo() {
        var spec = PedidoBusqueda.aSpecification(new FiltroPedidos(null, null, null, null, null, null, null));
        assertThat(pedidos.count(spec)).isEqualTo(3);
    }

    @Test
    void combinaEstadoYProductoSinDuplicados() {
        var spec = PedidoBusqueda.aSpecification(
                new FiltroPedidos(Set.of(EstadoPedido.PAGADO), null, null, null, null, null, "SKU-1"));
        // El pedido de Ana tiene dos líneas SKU-1: debe aparecer una sola vez
        assertThat(pedidos.findAll(spec)).hasSize(2);
    }

    @Test
    void elPorcentajeSeBuscaLiteralmente() {
        var spec = PedidoBusqueda.aSpecification(
                new FiltroPedidos(null, null, "100%", null, null, null, null));
        assertThat(pedidos.findAll(spec))
                .extracting(p -> p.getCliente().getNombre())
                .containsOnly("Ana 100% Natural");   // sin escapar, también saldría "Luis 1000"
    }
}
```

`PedidoFixtures` es un *helper* de test que persiste clientes y pedidos con sus líneas. En Spring Boot 4, `@DataJpaTest` vive en el módulo `spring-boot-data-jpa-test`, y la configuración del contenedor es la de [Testcontainers con Spring Boot](/2026/07/spring-testcontainers). Si la búsqueda es crítica, añade un test que cuente sentencias con las estadísticas de Hibernate para asegurarte de que el `@EntityGraph` sigue evitando el N+1.

## Specification vs Querydsl, @Query y Query by Example

Las Specifications no son la única forma de hacer consultas dinámicas en Spring Data, y no siempre son la mejor:

| Enfoque | Filtros opcionales | Seguridad de tipos | Coste de adopción | Mejor para |
|---|---|---|---|---|
| Métodos derivados | No escalan | Media (nombres de métodos) | Ninguno | Consultas fijas y simples |
| `@Query` con `is null or` | Sí, con SQL fijo | Baja | Ninguno | 2 o 3 filtros, poco tráfico |
| Query by Example | Solo igualdad y `like` | Media | Ninguno | Formularios simples sobre una entidad |
| **Specification** | **Sí** | **Alta con metamodelo** | **Bajo (viene con Spring Data JPA)** | **Búsquedas con filtros combinables** |
| Querydsl | Sí | Alta | Plugin y clases `Q` generadas | Equipos que ya lo usan; consultas complejas |
| SQL con `JdbcClient` | Sí, armando SQL a mano | Ninguna | Bajo | Informes y consultas que JPQL no expresa |

**Querydsl** tiene una sintaxis más legible (`pedido.total.goe(minimo)`), pero añade una dependencia y un generador de código propio; el proyecto original pasó largos periodos sin mantenimiento y hoy muchos equipos usan un *fork* comunitario. Las Specifications vienen incluidas, usan el estándar de JPA y, con el metamodelo, ofrecen casi la misma seguridad de tipos. Si tu equipo no usa ya Querydsl, empieza por Specifications.

## Riesgos y trade-offs

- **Criteria es verboso.** Una spec con subconsultas es más difícil de leer que el JPQL equivalente. Mantén cada spec pequeña y con un nombre de negocio.
- **Índices para cada combinación.** Que el SQL sea dinámico no significa que cualquier combinación sea rápida. Revisa los filtros más usados y crea índices compuestos para ellos; para los demás, exige al menos un filtro selectivo o un rango de fechas acotado.
- **El conteo de `Page`.** Con filtros poco selectivos, el `count(*)` puede dominar el tiempo de respuesta. Usa `Slice` o keyset cuando el total no aporte.
- **APIs de búsqueda genéricas.** Construir specs a partir de cualquier campo y operador que mande el cliente (`?filtro=campo:operador:valor`) es tentador, pero expone el modelo interno y permite consultas que no puedes indexar. Prefiere un filtro explícito y versionado.
- **Rendimiento del plan de consultas.** Cada combinación de filtros es una sentencia distinta para la caché de planes de Hibernate y de PostgreSQL. Con decenas de combinaciones no es un problema; con miles generadas por una API genérica, sí.

## ¿Cuándo usar Specification y cuándo no?

Úsalas cuando tengas **tres o más filtros opcionales** sobre la misma entidad: pantallas de búsqueda de backoffice, listados de una API con parámetros combinables, exportaciones filtradas o procesos que aplican las mismas reglas para leer, actualizar y borrar. También cuando quieras dar nombre a reglas de negocio ("pedido vencido", "cliente moroso") y reutilizarlas en varios repositorios.

No las necesitas si la consulta es **fija**: un `@Query` o un método derivado es más legible y se valida al arrancar. Tampoco son la herramienta adecuada para **informes con agregaciones complejas**, funciones de ventana o CTEs; ahí, SQL nativo con `JdbcClient` o una vista. Y si el filtro es una búsqueda de texto libre sobre millones de filas, lo que necesitas es un índice de texto completo o un motor de búsqueda, no un `LIKE '%...%'` dinámico.

## Buenas prácticas

- **Filtros como `PredicateSpecification`**, `Specification` solo cuando necesites el `CriteriaQuery`.
- **Specs sin `null` ni `if`**: decide qué filtros aplican en el servicio y combínalos con `allOf`.
- **Metamodelo estático** (`Pedido_`) en lugar de nombres de campo en *strings*.
- **`exists` para filtrar por colecciones**, nunca un `join` con `distinct`.
- **Plan de carga fuera de las specs**: `@EntityGraph` o `findAll(spec, countSpec, pageable)`.
- **Lista blanca de ordenación** y límites de tamaño de página en el controlador.
- **Escapa los comodines de `LIKE`** en cualquier búsqueda de texto.
- **Tests con base de datos real** que combinen filtros y cubran los casos límite.
- **En los `update` y `delete` masivos**, recuerda que no hay *callbacks*, cascadas ni incremento de `@Version`.

## Preguntas frecuentes

### ¿Qué es Specification en Spring Data JPA?

Es una interfaz que representa una condición sobre una entidad construida con la Criteria API de JPA. Varias Specifications se combinan con `and`, `or` y `not` para generar el `WHERE` de una consulta en tiempo de ejecución. El repositorio las ejecuta extendiendo `JpaSpecificationExecutor`.

### ¿Cómo hacer filtros opcionales en Spring Boot con JPA?

Crea un método por filtro que devuelva una `PredicateSpecification`, añade a una lista solo los filtros que tengan valor y combínalos con `PredicateSpecification.allOf(lista)`. Después conviértela con `Specification.where(...)` y llama a `findAll(spec, pageable)`. Si la lista está vacía, la consulta devuelve todos los registros.

### ¿Qué diferencia hay entre Specification y PredicateSpecification?

`PredicateSpecification`, nueva en Spring Data JPA 4.0, solo recibe el `From` y el `CriteriaBuilder`, así que sirve para lecturas, conteos y borrados. `Specification` recibe además el `CriteriaQuery`, necesario para subconsultas, `fetch` o `distinct`, pero solo se usa en consultas `SELECT`. Lo recomendable es escribir los filtros como `PredicateSpecification`.

### ¿Por qué falla Specification.where(null) en Spring Boot 4?

Porque desde Spring Data JPA 4.0 `where(Specification)` no acepta `null`; ya estaba marcado como obsoleto en la 3.5. Sustitúyelo por `Specification.unrestricted()`, que no filtra nada y desaparece al combinarse, o construye una lista de filtros y combínala con `allOf`.

### ¿Cómo evito resultados duplicados al filtrar por una colección?

No hagas `join` con la colección para filtrar: un pedido con varias líneas coincidentes aparecerá varias veces. Usa una subconsulta con `cb.exists(...)` dentro de una `Specification`. No duplica filas, funciona con paginación y no requiere `distinct`.

### ¿Es mejor Specification o Querydsl?

Querydsl ofrece una sintaxis más compacta, pero requiere una dependencia y un generador de código adicionales. Specification viene incluida en Spring Data JPA, usa la Criteria API estándar y, con el metamodelo estático, también es segura en tipos. Para un proyecto nuevo, Specification suele ser suficiente.

## Conclusión

Specification en Spring Data JPA resuelve un problema muy concreto: consultas cuyo `WHERE` depende de lo que el usuario envía. Bien usada, sustituye decenas de métodos derivados y el frágil truco del `is null or` por piezas pequeñas, tipadas y reutilizables, y el SQL que llega a la base de datos contiene solo los filtros presentes. Spring Data JPA 4 la ha hecho más útil con `PredicateSpecification`, las variantes de `UPDATE` y `DELETE` y la API fluida, a cambio de un cambio incompatible que conviene conocer: `where(null)` ya no funciona.

Los problemas reales no están en el ejemplo de dos predicados, sino en los bordes: los duplicados al filtrar por colecciones, el *fetch* que rompe el conteo de `Page`, el `%` sin escapar o la ordenación por cualquier campo. Si empiezas hoy, genera el metamodelo, escribe tus filtros como `PredicateSpecification`, usa `exists` para las colecciones y deja el plan de carga en un `@EntityGraph`. Con un test que combine filtros contra PostgreSQL, tu próxima pantalla de búsqueda costará un método en el repositorio, y no dieciséis.
