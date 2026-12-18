---
titulo: "Problema N+1 en JPA y Hibernate: cómo detectarlo, solucionarlo y evitar que vuelva en Spring Boot"
seoTitulo: "Problema N+1 en JPA y Hibernate: qué es y cómo solucionarlo"
fecha: "2026-12-19"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Problema N+1 en JPA y Hibernate: qué es, cómo detectarlo y cuándo usar JOIN FETCH, @EntityGraph, batch fetching o DTO, con paginación y tests en Spring Boot."
imagenPortada: "https://i.imgur.com/yqbFwks.png"
etiquetas: ["Spring Boot", "Spring Data JPA", "Hibernate", "Performance", "Base de datos", "Java", "Backend"]
categoria: "tech"
keywords: "problema n+1 jpa hibernate, problema n+1, problema n+1 hibernate, problema n+1 spring boot, qué es el problema n+1, cómo solucionar n+1 jpa, consultas n+1, join fetch jpa, join fetch vs entitygraph, @entitygraph spring data jpa, @batchsize hibernate, default_batch_fetch_size, fetchtype lazy vs eager, multiplebagfetchexception, join fetch con paginación, hhh90003004, hibernate 7.4 join fetch limit, detectar n+1 en tests, hibernate statistics, spring boot 4 jpa rendimiento"
---

# Problema N+1 en JPA y Hibernate: cómo detectarlo, solucionarlo y evitar que vuelva en Spring Boot

El endpoint `GET /api/pedidos` responde en 40 ms en tu máquina, con los doce pedidos de prueba. En producción, con páginas de cien pedidos, tarda más de medio segundo, y el registro de consultas lentas de PostgreSQL está vacío: ninguna sentencia pasa de 2 ms. No hay una consulta lenta, hay doscientas rápidas. Es el **problema N+1 en JPA y Hibernate**, seguramente el fallo de rendimiento más común en aplicaciones Spring Boot con base de datos relacional, y el más fácil de pasar por alto en una revisión de código, porque el código que lo provoca parece completamente normal.

La respuesta rápida ("pon un `JOIN FETCH`") es correcta a medias. Con dos colecciones lanza una excepción, con paginación se comporta de forma distinta según tu versión de Hibernate y, en una consulta con filtros, puede devolverte datos incompletos sin avisar. En esta guía veremos por qué ocurre, cómo detectarlo en desarrollo y en producción, qué estrategia elegir en cada caso (`JOIN FETCH`, `@EntityGraph`, *batch fetching* o proyecciones DTO), qué ha cambiado con la paginación en **Hibernate 7.4** y cómo escribir un test que falle si el N+1 vuelve. Todo con **Spring Boot 4.2, Spring Data JPA 4.2, Java 25 y PostgreSQL**.

## ¿Qué es el problema N+1?

**El problema N+1 ocurre cuando una aplicación ejecuta una consulta para obtener una lista de N registros y después una consulta adicional por cada registro para cargar sus datos relacionados. En total son N+1 viajes a la base de datos para algo que se podía resolver con una o dos consultas, y el número crece con los datos.**

![Comparación del problema N+1 en JPA: a la izquierda, PedidoService ejecuta findAll() y lanza a PostgreSQL un SELECT de pedidos más un SELECT de líneas por cada uno de los 100 pedidos, 101 consultas en total; a la derecha, con JOIN FETCH una sola consulta trae los pedidos con sus líneas](/diagrams/2026/12/problema-n-1-jpa-hibernate/problema-n-1-consultas-vs-join-fetch.webp)

El coste no está en ejecutar cada consulta, sino en repetirla. Cada una paga un viaje de red de ida y vuelta, el trabajo del driver y del servidor y la creación de objetos en Hibernate. Con 1 ms por viaje, 201 consultas son al menos 200 ms de espera pura; si la base de datos está en otra zona de disponibilidad, bastante más. Y durante todo ese tiempo la petición **retiene una conexión del pool**, así que un N+1 con tráfico suele manifestarse como un pool agotado, como vimos en la guía de [HikariCP en Spring Boot](/2026/12/hikaricp-spring-boot).

## Por qué ocurre: lazy loading y un bucle inocente

Partimos de un dominio habitual: un pedido pertenece a un cliente y tiene una lista de líneas y otra de pagos.

```java
@Entity
@Table(name = "pedidos")
public class Pedido {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    private EstadoPedido estado;

    private Instant creadoEn;

    // Por defecto @ManyToOne es EAGER: declaramos LAZY explícitamente
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Cliente cliente;

    // Las colecciones ya son LAZY por defecto
    @OneToMany(mappedBy = "pedido", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<LineaPedido> lineas = new ArrayList<>();

    @OneToMany(mappedBy = "pedido")
    private List<Pago> pagos = new ArrayList<>();

    // getters y setters
}
```

Y un servicio que construye la respuesta de la API:

```java
@Transactional(readOnly = true)
public List<PedidoResponse> listar() {
    return pedidos.findAll().stream()                       // 1 consulta: los pedidos
            .map(p -> new PedidoResponse(
                    p.getId(),
                    p.getCliente().getNombre(),             // +1 por cada cliente distinto
                    p.getLineas().size()))                  // +1 por cada pedido
            .toList();
}
```

`findAll()` solo lee la tabla `pedidos`. En `cliente`, Hibernate coloca un **proxy** que solo conoce el id; en `lineas`, una colección sin inicializar. La primera vez que tu código toca cualquiera de los dos, Hibernate lanza la consulta que falta. Dentro de un bucle, eso ocurre en cada vuelta:

```sql
select p.id, p.cliente_id, p.estado, p.creado_en from pedidos p;

select c.id, c.nombre from clientes c where c.id = 7;
select l.pedido_id, l.id, l.sku, l.cantidad from lineas_pedido l where l.pedido_id = 1;
select c.id, c.nombre from clientes c where c.id = 12;
select l.pedido_id, l.id, l.sku, l.cantidad from lineas_pedido l where l.pedido_id = 2;
-- ... y así hasta el pedido 100
```

Con cien pedidos de cien clientes distintos son **201 consultas**. Si los cien pedidos fueran del mismo cliente serían 102, porque el contexto de persistencia reutiliza la entidad ya cargada. Ese detalle explica por qué el problema se esconde en desarrollo: con pocos datos y siempre el mismo cliente de prueba, no se nota.

## ¿FetchType.EAGER soluciona el N+1? No, lo empeora

Es la primera idea de casi todo el mundo: si la carga perezosa causa el problema, carguemos todo de golpe. Pero `EAGER` decide **cuándo** se cargan los datos, no **con cuántas consultas**.

Con `findById`, Hibernate genera él mismo la consulta y suele resolver las relaciones `EAGER` con un `JOIN`. Con JPQL, que es lo que usan `findAll()`, los métodos derivados y `@Query`, ejecuta la consulta tal cual y después lanza un *select* secundario por cada relación `EAGER` que no estaba incluida. La [guía de usuario de Hibernate](https://docs.hibernate.org/orm/7.3/userguide/html_single/) lo advierte de forma expresa y recomienda preferir asociaciones `LAZY`.

El resultado es peor que el original: sigues teniendo N+1, ahora **también en los métodos que no usan la relación**, y no puedes desactivarlo por consulta. La regla es sencilla: **todas las relaciones `LAZY` en el mapeo, y cada consulta declara lo que necesita traer**. Vigila `@ManyToOne` y `@OneToOne`, que son `EAGER` si no dices lo contrario:

| Anotación | Carga por defecto | Qué hacer |
|---|---|---|
| `@ManyToOne` | `EAGER` | Declarar `fetch = FetchType.LAZY` |
| `@OneToOne` | `EAGER` | Declarar `LAZY` y cuidado con el lado inverso (lo vemos más abajo) |
| `@OneToMany` | `LAZY` | Dejarlo así |
| `@ManyToMany` | `LAZY` | Dejarlo así |

## Cómo detectar el problema N+1

### En desarrollo: el log de SQL

Es preferible el *logger* de Hibernate a `spring.jpa.show-sql`, que escribe en la salida estándar sin pasar por tu sistema de logs:

```yaml
# src/main/resources/application-dev.yaml
logging:
  level:
    org.hibernate.SQL: debug            # cada sentencia
    org.hibernate.orm.jdbc.bind: trace  # los valores de los parámetros
spring:
  jpa:
    open-in-view: false                 # los accesos lazy desde la capa web fallan en vez de esconderse
```

El patrón se reconoce a simple vista: la misma sentencia repetida, cambiando solo el parámetro. `open-in-view: false` también ayuda a detectarlo: con *Open Session in View* activado, que es el valor por defecto, Jackson puede disparar consultas al serializar una entidad, fuera de tu servicio y lejos de donde mirarías.

### En producción: muchas llamadas, poco tiempo por llamada

El registro de consultas lentas no sirve, porque ninguna es lenta. Lo que delata al N+1 es la **frecuencia**. En PostgreSQL, la extensión `pg_stat_statements` agrupa las sentencias iguales y cuenta sus ejecuciones:

```sql
-- Sentencias más repetidas: muchas llamadas con una media muy baja
SELECT calls,
       round(mean_exec_time::numeric, 2) AS ms_media,
       round(total_exec_time::numeric)   AS ms_total,
       rows,
       left(query, 100)                  AS consulta
FROM pg_stat_statements
ORDER BY calls DESC
LIMIT 10;
```

Si un `select ... from lineas_pedido where pedido_id = $1` tiene cien veces más llamadas que el `select ... from pedidos`, ya sabes dónde mirar. Las trazas distribuidas dan la misma información por petición: con los *spans* de JDBC activados, un N+1 se ve como una escalera de decenas de barras idénticas.

Para una señal continua, añade `org.hibernate.orm:hibernate-micrometer` y activa `hibernate.generate_statistics`: Spring Boot publica entonces métricas de Hibernate en Actuator. Las estadísticas tienen un coste, así que mídelo antes de dejarlas encendidas en un servicio con mucho tráfico.

## Solución 1: JOIN FETCH, todo en una consulta

`JOIN FETCH` le dice a Hibernate que traiga la relación en la misma consulta **y** la deje inicializada en la entidad:

```java
public interface PedidoRepository extends JpaRepository<Pedido, Long> {

    @Query("""
            select p
            from Pedido p
            join fetch p.cliente
            left join fetch p.lineas
            where p.estado = :estado
            """)
    List<Pedido> conClienteYLineas(EstadoPedido estado);
}
```

De 201 consultas pasamos a una. Hay cuatro detalles que conviene conocer:

- **`JOIN` normal no basta.** Un `join p.cliente c` sin `fetch` sirve para filtrar, pero la relación sigue sin cargarse y el N+1 permanece intacto. Es un error muy frecuente.
- **`join fetch` es un `INNER JOIN`.** Con una colección, los pedidos sin líneas desaparecen del resultado. Si quieres conservarlos, usa `left join fetch`.
- **Ya no hace falta `distinct`.** Desde Hibernate 6 las entidades raíz duplicadas por el *join* se eliminan automáticamente.
- **No filtres sobre la colección que estás cargando.** Con `left join fetch p.lineas l where l.sku = :sku`, cada pedido llega con **solo** las líneas que cumplen el filtro, pero Hibernate cree que la colección está completa. Para filtrar, usa un `exists` aparte:

```java
@Query("""
        select p
        from Pedido p
        left join fetch p.lineas
        where exists (select 1 from LineaPedido l where l.pedido = p and l.sku = :sku)
        """)
List<Pedido> quePidieron(String sku);
```

## Solución 2: @EntityGraph, el plan de carga fuera de la consulta

`@EntityGraph` consigue lo mismo de forma declarativa. Es ideal con métodos derivados, porque no te obliga a escribir JPQL:

```java
public interface PedidoRepository extends JpaRepository<Pedido, Long> {

    @EntityGraph(attributePaths = {"cliente", "lineas"})
    List<Pedido> findByEstado(EstadoPedido estado);

    // Las rutas con punto cargan niveles anidados
    @EntityGraph(attributePaths = {"cliente", "lineas.producto"})
    Optional<Pedido> findConDetalleById(Long id);
}
```

### JOIN FETCH vs @EntityGraph: ¿cuál elegir?

Ambos terminan en un `JOIN`, así que el rendimiento es equivalente y la decisión es de diseño:

| Criterio | `JOIN FETCH` | `@EntityGraph` |
|---|---|---|
| Dónde se declara | Dentro del JPQL | En una anotación del método |
| Métodos derivados (`findBy...`) | No | Sí |
| Tipo de *join* | Tú eliges `inner` o `left` | Lo decide Hibernate (normalmente `LEFT JOIN`) |
| Misma consulta con distintos planes | Repites el JPQL | Cambias solo la anotación |
| Control sobre la consulta | Total | Limitado |

En la práctica: `@EntityGraph` para consultas simples con distintos niveles de detalle, `JOIN FETCH` cuando ya estás escribiendo el JPQL. Los fundamentos de ambos están en la guía de [Spring Data JPA](/2026/06/spring-data-jpa).

## Dos colecciones a la vez: MultipleBagFetchException

Animado por el resultado, añades también los pagos, y la aplicación ni siquiera ejecuta la consulta:

```text
org.hibernate.loader.MultipleBagFetchException: cannot simultaneously fetch multiple bags
```

Hibernate llama *bag* a una `List` sin columna de orden, y se niega a cargar dos en la misma consulta. La respuesta más repetida en Internet es cambiar `List` por `Set`. La excepción desaparece, pero el problema de fondo no: las dos colecciones son independientes entre sí, de modo que la base de datos devuelve todas las combinaciones. Es un **producto cartesiano**.

![Comparación de filas leídas al cargar 100 pedidos con 10 líneas y 5 pagos cada uno: con dos JOIN FETCH a la vez se leen 5.000 filas en una consulta por el producto cartesiano, con una consulta por colección 1.500 filas en dos consultas y con batch fetching de 50 se leen 1.600 filas en cinco consultas](/diagrams/2026/12/problema-n-1-jpa-hibernate/producto-cartesiano-join-fetch-vs-batch.webp)

Con 100 pedidos, 10 líneas y 5 pagos por pedido son 5.000 filas en lugar de 1.500, y la diferencia se dispara en cuanto las colecciones crecen. La solución correcta es **una colección por consulta**, dentro de la misma transacción:

```java
// En PedidoRepository
@Query("select p from Pedido p left join fetch p.lineas where p.estado = :estado")
List<Pedido> conLineas(EstadoPedido estado);

@Query("select p from Pedido p left join fetch p.pagos where p in :pedidos")
List<Pedido> conPagos(List<Pedido> pedidos);
```

```java
@Transactional(readOnly = true)
public List<PedidoDetalle> detalle(EstadoPedido estado) {
    List<Pedido> lista = pedidos.conLineas(estado);   // consulta 1: pedidos + líneas
    if (!lista.isEmpty()) {
        pedidos.conPagos(lista);                      // consulta 2: completa los MISMOS objetos
    }
    return lista.stream().map(mapper::toDetalle).toList();
}
```

El resultado de la segunda consulta se ignora a propósito. Como ambas comparten el contexto de persistencia, Hibernate reconoce los pedidos ya cargados e inicializa en ellos la colección `pagos`. Sin `@Transactional` en el servicio esto no funciona: cada llamada usaría su propio contexto.

## Solución 3: batch fetching, la red de seguridad

No siempre sabes de antemano qué relaciones se van a usar. Con **batch fetching** la carga sigue siendo perezosa, pero cuando Hibernate necesita inicializar una relación aprovecha el viaje y carga también la de otras entidades pendientes:

```yaml
spring:
  jpa:
    properties:
      hibernate:
        default_batch_fetch_size: 50
```

Sin tocar una línea de código, el `listar()` del principio pasa de 201 consultas a **5**: una para los pedidos, dos para los clientes (100 / 50) y dos para las líneas. En PostgreSQL, Hibernate envía los identificadores como un *array*:

```sql
select l.pedido_id, l.id, l.sku, l.cantidad
from lineas_pedido l
where l.pedido_id = any (?)   -- hasta 50 ids por consulta
```

Si solo quieres aplicarlo a una relación concreta, usa `@BatchSize(size = 50)` sobre la colección, o sobre la clase de la entidad para las relaciones a uno. Los valores entre 25 y 100 son un buen punto de partida.

Pocas propiedades de Hibernate dan tanto por tan poco esfuerzo, y viene desactivada. No genera productos cartesianos y convierte cualquier N+1 que se te escape en N/50+1. Pero es una red, no un plan de carga: en las rutas calientes sigue siendo mejor declarar la consulta exacta.

Hibernate ofrece una variante, `@Fetch(FetchMode.SUBSELECT)`, que carga la colección de **todos** los padres en una única consulta adicional repitiendo la original como subconsulta. Funciona bien si siempre recorres la lista completa, y mal si la consulta original es costosa o solo miras unos pocos elementos.

## Solución 4: proyecciones DTO, no cargar entidades

Si la pantalla muestra cuatro columnas, la mejor forma de evitar el N+1 es no tener entidades que navegar. Una proyección con un *record* trae exactamente lo que se enseña:

```java
public record PedidoResumen(Long id, String cliente, Instant creadoEn, BigDecimal total) {
}
```

```java
@Query("""
        select new com.ejemplo.pedidos.PedidoResumen(
            p.id, c.nombre, p.creadoEn, sum(l.precioUnitario * l.cantidad))
        from Pedido p
        join p.cliente c
        join p.lineas l
        where p.estado = :estado
        group by p.id, c.nombre, p.creadoEn
        order by p.creadoEn desc, p.id desc
        """)
Slice<PedidoResumen> resumen(EstadoPedido estado, Pageable pageable);
```

Aquí los `join` van sin `fetch`, porque no hay ninguna entidad que inicializar. El total lo calcula la base de datos, no hay *dirty checking* ni proxies, y la paginación no tiene sorpresas porque cada pedido es una fila. Es la opción por defecto para **listados y consultas de solo lectura**; las entidades se reservan para cuando vas a modificar el agregado.

## JOIN FETCH con paginación: qué cambia en Hibernate 7.4

Durante años la regla fue tajante: nunca pagines un `JOIN FETCH` de colecciones. Un `LIMIT 20` cortaría filas, no pedidos, así que Hibernate prefería traer **toda** la tabla, recortar en memoria y dejar un aviso en el log:

```text
HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory
```

**Hibernate 7.4, la versión que incluye Spring Boot 4.2, cambia esto.** Según sus [notas de la versión](https://docs.hibernate.org/orm/7.4/whats-new/), ahora es seguro combinar un límite con un `join fetch` de colección en todas las bases de datos soportadas excepto Sybase ASE: el límite se aplica en una subconsulta sobre la entidad raíz y el `JOIN` se hace después.

![Diagrama de JOIN FETCH con paginación en una página de 20 pedidos: en Hibernate 7.3 y anteriores PostgreSQL envía todas las filas a la memoria de la JVM, que recorta a 20 pedidos con el aviso HHH90003004; en Hibernate 7.4 PostgreSQL aplica LIMIT 20 en una subconsulta, hace el JOIN con las líneas y solo devuelve 20 pedidos](/diagrams/2026/12/problema-n-1-jpa-hibernate/join-fetch-paginacion-hibernate-7-4.webp)

```java
@Query("select p from Pedido p left join fetch p.lineas where p.estado = :estado order by p.id")
Slice<Pedido> paginaConLineas(EstadoPedido estado, Pageable pageable);
```

El SQL resultante tiene, simplificado, esta forma:

```sql
select p.*, l.*
from (select id, estado, creado_en, cliente_id
      from pedidos
      where estado = ?
      order by id
      offset ? rows fetch first ? rows only) p     -- 20 pedidos, no 20 filas
left join lineas_pedido l on l.pedido_id = p.id
order by p.id;
```

Es una gran mejora, pero todavía reciente, y hay tres precauciones que merece la pena tomar:

- **Filtrar o agrupar por la colección que cargas puede fallar.** Hay [casos documentados](https://github.com/omnifaces/omnipersistence/issues/59), reproducidos con Hibernate 7.4.13, en los que una condición sobre la propia colección acaba dentro de la subconsulta, donde esa tabla no existe, y se produce un error de SQL. Es otra razón para filtrar con `exists`.
- **No reutilices la misma consulta con y sin paginación.** El error HHH-20943 describe que, si la consulta se ejecuta primero sin límite, su plan cacheado puede reutilizarse y la versión paginada devuelve todos los resultados. A principios de diciembre de 2026 [la corrección](https://github.com/hibernate/hibernate-orm/pull/13611) seguía pendiente. Evita llamar al mismo método con `Pageable.unpaged()`.
- **Comprueba tu versión real.** En Spring Boot 3 (Hibernate 6) el comportamiento sigue siendo el antiguo. Ahí activa `hibernate.query.fail_on_pagination_over_collection_fetch: true` para que falle en vez de avisar, y usa la técnica de dos pasos (primero los ids, luego las entidades) que explicamos en [paginación en Spring Boot](/2026/11/paginacion-spring-boot).

Si prefieres una solución que funcione igual en todas las versiones, pagina solo con relaciones a uno (`join fetch p.cliente` no multiplica filas) y deja las colecciones a `default_batch_fetch_size`.

## Los N+1 que no parecen N+1

Los casos de manual se arreglan rápido. Estos son los que sobreviven a las revisiones de código:

### El repositorio dentro de un bucle

Aquí no interviene el *lazy loading*, así que ningún ajuste de Hibernate lo resuelve: el bucle lo has escrito tú.

```java
// ❌ Una consulta por línea
for (LineaRequest linea : request.lineas()) {
    Producto producto = productos.findBySku(linea.sku()).orElseThrow();
    // ...
}

// ✅ Una consulta para todas y un Map para buscar en memoria
Set<String> skus = request.lineas().stream().map(LineaRequest::sku).collect(Collectors.toSet());
Map<String, Producto> porSku = productos.findBySkuIn(skus).stream()
        .collect(Collectors.toMap(Producto::getSku, Function.identity()));
```

Lo mismo ocurre con `existsBy...` o `countBy...` en un bucle, y con llamadas HTTP a otro servicio, donde cada viaje cuesta bastante más que uno a la base de datos.

### El lado inverso de un @OneToOne

En un `@OneToOne(mappedBy = "pedido")`, la tabla del pedido no contiene la clave foránea, así que Hibernate no puede saber si debe poner un proxy o un `null` sin consultar. Por eso lanza un `SELECT` por entidad **aunque declares `LAZY`**. Lo más limpio es eliminar el lado inverso: el hijo comparte la clave primaria del padre con `@MapsId`, y cuando lo necesitas lo buscas por ese mismo id. Si no puedes cambiar el modelo, inclúyelo siempre en el `JOIN FETCH` o activa la mejora de *bytecode* de Hibernate.

### Mappers, toString y equals

Un mapper generado llama a todos los getters que necesita el DTO, y cada getter *lazy* puede ser una consulta; lo detallamos en [MapStruct en Spring Boot](/2026/12/mapstruct-spring-boot). Un `@Data` de Lombok en una entidad es aún más traicionero: su `toString()` y su `hashCode()` recorren las colecciones, de modo que un simple `log.debug("{}", pedido)` puede disparar consultas. Usa `@Getter` y `@Setter`, y excluye las relaciones de los métodos generados.

## Un test que falla si vuelve el N+1

Arreglar un N+1 sirve de poco si dentro de tres meses alguien añade `clienteCiudad` al DTO y lo reintroduce. Las estadísticas de Hibernate permiten convertir el número de consultas en una aserción, sin librerías extra:

```java
@DataJpaTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@Import(PedidoConsultas.class)   // el servicio de lectura que queremos proteger
@Testcontainers
class PedidoConsultasTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    @Autowired EntityManager em;
    @Autowired EntityManagerFactory emf;
    @Autowired PedidoConsultas consultas;

    @ParameterizedTest
    @ValueSource(ints = {3, 10})
    void listarNoDependeDelNumeroDePedidos(int cantidad) {
        // Cada pedido con un cliente DISTINTO: con uno compartido, el N+1 no se vería
        for (int i = 0; i < cantidad; i++) {
            em.persist(PedidoFixtures.pedidoConClienteNuevo(em, "cliente-" + i));
        }
        em.flush();
        em.clear();   // sin esto, todo saldría del contexto de persistencia

        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.clear();

        List<PedidoResponse> respuesta = consultas.listar();

        assertThat(respuesta).hasSize(cantidad);
        assertThat(stats.getPrepareStatementCount()).isEqualTo(1);
    }
}
```

Aquí `listar()` ya usa la consulta con `JOIN FETCH`; con el `findAll()` del principio, el test falla con 7 y 21 sentencias. `PedidoFixtures` es un *helper* de test que persiste el cliente y devuelve el pedido con un par de líneas, y el esquema lo crean tus migraciones de Flyway al arrancar el contexto. Tres detalles hacen que este test sea fiable: **datos variados** (varios padres con hijos distintos), **`em.clear()`** antes de medir y ejecutar el **método completo del servicio, incluido el mapeo a DTO**, porque ahí es donde se disparan los accesos *lazy*. Probar solo el repositorio da una falsa tranquilidad.

Si tu estrategia es *batch fetching*, el número exacto depende del tamaño del lote, así que usa una cota (`isLessThanOrEqualTo(3)`). En Spring Boot 4, `@DataJpaTest` está en el módulo `spring-boot-data-jpa-test`, y la configuración del contenedor es la misma que en [Testcontainers con Spring Boot](/2026/07/spring-testcontainers). Reserva estos tests para los endpoints con más tráfico: contar consultas en todos los métodos acaba siendo ruido.

## Qué solución usar en cada caso

| Situación | Estrategia recomendada | Consultas (100 pedidos) |
|---|---|---|
| Listado de solo lectura | Proyección DTO | 1 |
| Relación a uno (`@ManyToOne`) | `JOIN FETCH` o `@EntityGraph` | 1 |
| Una colección | `LEFT JOIN FETCH` o `@EntityGraph` | 1 |
| Varias colecciones | Una consulta por colección, o *batch fetching* | 2 o más |
| Colección con paginación, Hibernate 7.4 | `LEFT JOIN FETCH` con límite, o *batch fetching* | 1 a 3 |
| Colección con paginación, Hibernate 6 | Dos pasos (ids y entidades), o *batch fetching* | 2 a 3 |
| Relación que solo se usa a veces | `LAZY` + `default_batch_fetch_size` | 1 + N/lote |

## Riesgos y trade-offs

- **Traer de más.** Un `JOIN FETCH` de seis relaciones elimina el N+1, pero mueve megabytes que nadie usa. Una consulta enorme puede ser más lenta que tres pequeñas.
- **Duplicación de datos del padre.** Con un *join* de colección, las columnas del pedido se repiten en cada línea. Si el padre tiene columnas grandes (`text`, `jsonb`), sale mejor una segunda consulta.
- **Explosión de métodos.** Un método de repositorio por cada combinación de relaciones es difícil de mantener. Si llegas a ese punto, probablemente necesitas proyecciones.
- **Lotes desmedidos.** Un `default_batch_fetch_size` de 1.000 carga cientos de colecciones que quizá no se usen y consume memoria.
- **Caché como parche.** La caché de segundo nivel puede ocultar el N+1, pero reaparece cuando se vacía, justo después de un despliegue o en un pico de tráfico.

## ¿Cuándo preocuparse por el N+1 y cuándo no?

Merece atención en cualquier consulta que devuelva **una lista cuyo tamaño depende de los datos**: listados, exportaciones, procesos *batch*, consumidores de mensajes que procesan lotes. Ahí el coste crece solo, y lo que hoy son 20 consultas mañana serán 2.000.

No hace falta perseguirlo en la carga de **un único agregado**: abrir el detalle de un pedido con tres consultas (pedido, líneas, pagos) es perfectamente razonable y a menudo mejor que un *join* triple. Tampoco cuando N es pequeño y fijo, como los cinco roles de un usuario. El objetivo no es tener siempre una sola consulta, sino que **el número de consultas no dependa del número de filas**.

## Buenas prácticas

- **`LAZY` en todas las relaciones**, declarándolo explícitamente en `@ManyToOne` y `@OneToOne`.
- **`default_batch_fetch_size` entre 25 y 100** desde el primer día, como red de seguridad.
- **`spring.jpa.open-in-view: false`**, para que los accesos fuera de la transacción fallen en lugar de esconderse.
- **Proyecciones DTO para leer, entidades para modificar.**
- **Una sola colección por `JOIN FETCH`**, y filtros con `exists` en lugar de sobre la colección cargada.
- **Nada de repositorios ni clientes HTTP dentro de bucles**: agrupa con `IN` y un `Map`.
- **Tests de número de consultas** en los endpoints críticos, con al menos tres padres distintos.
- **Revisa `pg_stat_statements` por número de llamadas**, no solo por duración.

## Preguntas frecuentes

### ¿Qué es el problema N+1 en Hibernate?

Es un problema de rendimiento en el que Hibernate ejecuta una consulta para obtener una lista de N entidades y otra más por cada una para cargar una relación. Listar 100 pedidos y leer sus líneas genera 101 consultas en lugar de una. Se soluciona cargando la relación en la consulta principal o por lotes.

### ¿Cómo solucionar el problema N+1 en Spring Data JPA?

Declara en la consulta lo que vas a usar, con `JOIN FETCH` en un `@Query` o con `@EntityGraph(attributePaths = ...)` en un método derivado. Para listados de solo lectura, usa una proyección DTO. Como red de seguridad, configura `hibernate.default_batch_fetch_size` para que las relaciones *lazy* restantes se carguen por lotes.

### ¿FetchType.EAGER evita el problema N+1?

No. Con JPQL, `findAll()` o métodos derivados, Hibernate ejecuta tu consulta y después lanza un *select* adicional por cada relación `EAGER` no incluida en ella. El N+1 sigue ahí y además afecta a todas las consultas de esa entidad. Lo recomendable es `LAZY` en el mapeo y carga explícita por consulta.

### ¿Qué diferencia hay entre JOIN y JOIN FETCH en JPQL?

`JOIN` permite filtrar u ordenar por una relación, pero no la carga en la entidad: al acceder a ella se lanzará otra consulta. `JOIN FETCH` hace el mismo *join* y además incluye las columnas de la relación y la deja inicializada. Para evitar el N+1 necesitas `JOIN FETCH`.

### ¿Se puede usar JOIN FETCH con paginación?

Con relaciones a uno, siempre. Con colecciones depende de la versión: desde Hibernate 7.4, incluido en Spring Boot 4.2, el límite se aplica en la base de datos mediante una subconsulta. En versiones anteriores, Hibernate carga todos los resultados y pagina en memoria con el aviso `HHH90003004`, así que conviene paginar primero los ids.

### ¿Cómo soluciono MultipleBagFetchException?

Aparece al hacer `JOIN FETCH` de dos `List` a la vez. Lo recomendable es lanzar una consulta por colección dentro de la misma transacción o dejar una de ellas a *batch fetching*. Cambiar `List` por `Set` elimina la excepción, pero mantiene el producto cartesiano y puede leer muchas más filas de las necesarias.

## Conclusión

El problema N+1 en JPA y Hibernate no es un defecto del ORM, sino la consecuencia de que navegar un objeto y consultar una base de datos se escriban igual. Cambiar a `EAGER` no lo arregla; lo arregla decidir, en cada caso de uso, qué datos hacen falta y traerlos de una vez: un DTO para los listados, `JOIN FETCH` o `@EntityGraph` para las relaciones que vas a usar, una consulta por colección cuando hay varias y *batch fetching* para todo lo que se te escape. Y si ya estás en Hibernate 7.4, la vieja prohibición de paginar colecciones se ha relajado, con las precauciones que hemos visto.

Si solo vas a hacer tres cosas hoy, que sean estas: configura `default_batch_fetch_size`, desactiva `open-in-view` y ordena `pg_stat_statements` por número de llamadas. Es probable que encuentres un N+1 que lleva meses ahí. Después, arréglalo con la estrategia que corresponda y protégelo con un test que cuente las consultas, para que el próximo campo que alguien añada al DTO rompa el *build* y no la página de pedidos.
