---
titulo: "Soft delete en Spring Boot: borrado lógico con Hibernate @SoftDelete, papelera, restauración y purga"
seoTitulo: "Soft delete en Spring Boot con Hibernate @SoftDelete"
fecha: "2026-12-29"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Soft delete en Spring Boot con @SoftDelete de Hibernate 7: estrategias, papelera, restauración, índices únicos parciales, purga y trampas de rendimiento."
imagenPortada: "https://i.imgur.com/lAhI59H.png"
etiquetas: ["Spring Boot", "Spring Data JPA", "Hibernate", "Base de datos", "Java", "Backend", "Best Practices"]
categoria: "tech"
keywords: "soft delete spring boot, soft delete hibernate, @softdelete hibernate, borrado lógico spring boot, borrado lógico jpa, eliminación lógica spring boot, soft delete jpa, soft delete vs hard delete, softdeletetype timestamp, @sqldelete @sqlrestriction, @where deprecated hibernate 7, restaurar registros soft delete, soft delete unique constraint, índice único parcial postgresql, papelera de reciclaje spring boot, purgar registros eliminados, soft delete spring data jpa, soft delete lazy loading"
---

# Soft delete en Spring Boot: borrado lógico con Hibernate @SoftDelete, papelera, restauración y purga

El ticket llega un lunes: "un usuario borró por error 300 productos del catálogo, ¿los pueden recuperar?". El endpoint llamaba a `productoRepository.deleteById(id)`, Hibernate ejecutó un `DELETE` y la única salida es restaurar un *backup* de la madrugada y reconciliar a mano lo que pasó después. Es el momento en que casi todos los equipos descubren el **soft delete en Spring Boot**, o **borrado lógico**: en lugar de eliminar la fila, se marca como eliminada y la aplicación deja de verla, de modo que deshacer el error es un `UPDATE`.

El problema es que el soft delete parece trivial y no lo es. Durante años la receta fue `@SQLDelete` + `@Where`, pero **`@Where` ya no existe en Hibernate 7**, y Hibernate tiene desde la versión 6.4 una anotación propia, `@SoftDelete`, que casi ningún tutorial en español explica a fondo. Los que sí lo hacen se quedan en el ejemplo feliz y no cuentan que una restricción `UNIQUE` deja de funcionar, que las relaciones `LAZY` hacia una entidad con soft delete se cargan siempre, o que no hay ninguna API para restaurar. En esta guía lo vemos todo con **Spring Boot 4.2, Hibernate 7.4, Java 25 y PostgreSQL**: desde la anotación hasta la papelera, la restauración, los índices parciales y la purga programada.

## ¿Qué es el soft delete?

**El soft delete (borrado lógico) es una técnica en la que, al eliminar un registro, no se ejecuta un `DELETE` sino un `UPDATE` que lo marca como eliminado mediante una columna indicadora, como un booleano o una fecha. Las consultas de la aplicación excluyen esos registros, pero siguen en la tabla y pueden restaurarse o purgarse después.**

Su opuesto es el **hard delete** o borrado físico, el `DELETE` de toda la vida: la fila desaparece y solo un *backup* la puede traer de vuelta. Ninguno de los dos es "el correcto": el soft delete compra recuperabilidad y trazabilidad a cambio de complejidad en consultas, índices y cumplimiento normativo, y conviene saber exactamente qué estás comprando.

![Comparación entre hard delete y soft delete en Spring Boot: productoRepository.deleteById(7) sin @SoftDelete ejecuta DELETE FROM productos WHERE id = 7 y la fila desaparece; con @SoftDelete ejecuta UPDATE productos SET eliminado = true WHERE id = 7, la fila se conserva y Hibernate añade WHERE eliminado = false a las consultas JPQL y Criteria](/diagrams/2026/12/soft-delete-spring-boot/soft-delete-vs-hard-delete.webp)

## Soft delete vs hard delete: cuándo compensa cada uno

Antes de tocar código, la pregunta importante es si lo necesitas. Estos son los motivos legítimos para el borrado lógico:

- **Deshacer errores humanos.** Una papelera de reciclaje con un plazo de 30 días evita la mayoría de las restauraciones desde *backup*.
- **Integridad referencial con el histórico.** Un cliente que se da de baja sigue apareciendo en sus facturas antiguas; borrarlo físicamente rompería las claves foráneas o te obligaría a `ON DELETE SET NULL`.
- **Trazabilidad.** Saber que algo existió y cuándo dejó de existir.

Y estos los motivos para **no** usarlo:

- **Datos personales con derecho de supresión.** El RGPD en Europa o la Ley 1581 de 2012 en Colombia reconocen el derecho a que se supriman los datos personales. Un registro marcado como eliminado sigue almacenado, así que el soft delete no cumple por sí solo con ese derecho: necesitas un borrado físico o una anonimización, como veremos en la sección de purga.
- **Tablas de alto volumen y poco valor**, como sesiones, tokens o colas internas: acumular filas muertas solo engorda índices.
- **Cuando lo que quieres es el historial completo.** Si necesitas saber cada cambio y no solo el borrado, eso es auditoría (Hibernate Envers o, desde Hibernate 7.4, el soporte de auditoría en el núcleo), no soft delete.

| Criterio | Hard delete | Soft delete |
|---|---|---|
| Recuperar un borrado por error | Solo desde *backup* | Un `UPDATE` |
| Tamaño de tablas e índices | Estable | Crece con las filas eliminadas |
| Restricciones `UNIQUE` | Funcionan sin más | Requieren índices parciales |
| Consultas | Sin filtros extra | Filtro en cada consulta (automático con Hibernate) |
| Datos personales | Cumple supresión | Necesita purga o anonimización |
| Claves foráneas hacia el registro | Bloquean o se propagan | Se mantienen |

## Las tres formas de implementar borrado lógico en Hibernate

En un proyecto con Spring Data JPA tienes tres caminos:

1. **`@SoftDelete` (Hibernate 6.4+)**: una anotación sobre la entidad. Hibernate convierte cada borrado en `UPDATE` y añade el filtro a todas las consultas JPQL y Criteria. Es la opción recomendada hoy.
2. **`@SQLDelete` + `@SQLRestriction`**: la receta clásica. Sobrescribes el SQL del borrado y añades una condición fija a las consultas. `@SQLRestriction` existe desde Hibernate 6.3 y sustituye a `@Where`, que según la [guía de migración de Hibernate 7.0](https://docs.hibernate.org/orm/7.0/migration-guide/) fue eliminada junto con `@WhereJoinTable` y `@Loader`.
3. **Estado explícito en el dominio**: un campo `estado` (`ACTIVO`, `ARCHIVADO`) que el código cambia con un método de negocio, sin `remove()`. Es la más verbosa, pero la única en la que el "borrado" es visible y consultable como cualquier otro dato.

Si vienes de un tutorial de 2022 con `@Where(clause = "deleted = false")`, ese código **no compila con Spring Boot 4**, que trae Hibernate 7. Lo veremos en la sección de migración.

## Cómo implementar soft delete en Spring Boot con @SoftDelete

### 1. La entidad

Partimos de un catálogo de productos con PostgreSQL. Con Spring Boot 4.2 no hace falta ninguna dependencia extra: `@SoftDelete` vive en `org.hibernate.annotations` y viene con `spring-boot-starter-data-jpa`.

```java
import org.hibernate.annotations.SoftDelete;
import org.hibernate.annotations.SoftDeleteType;

@Entity
@Table(name = "productos")
@SoftDelete(columnName = "eliminado", strategy = SoftDeleteType.DELETED)
public class Producto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 40)
    private String sku;

    @Column(nullable = false)
    private String nombre;

    private BigDecimal precio;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Categoria categoria;

    // getters y setters
}
```

Fíjate en lo que **no** hay: ningún campo `eliminado` en la clase. La columna indicadora la gestiona Hibernate y **no se mapea como atributo**; de hecho, no deberías intentarlo, porque la entidad que tienes en memoria siempre es una entidad activa. Si omites `columnName`, la columna se llama `deleted` con la estrategia por defecto, y `active` con la estrategia `ACTIVE`.

La migración que crea la columna, con [Flyway en Spring Boot](/2026/08/spring-flyway):

```sql
-- V12__soft_delete_productos.sql
ALTER TABLE productos ADD COLUMN eliminado boolean NOT NULL DEFAULT false;
```

### 2. El repositorio no cambia

Esta es la gran ventaja: el repositorio de Spring Data JPA sigue siendo el mismo, y todos sus métodos respetan el borrado lógico.

```java
public interface ProductoRepository extends JpaRepository<Producto, Long> {

    List<Producto> findByCategoriaId(Long categoriaId);

    @Query("select p from Producto p where p.precio > :minimo")
    List<Producto> caros(BigDecimal minimo);
}
```

Con `deleteById(7L)`, Spring Data busca la entidad y llama a `EntityManager.remove()`. Hibernate, en lugar del `DELETE`, ejecuta:

```sql
update productos set eliminado = true where id = ? and eliminado = false
```

Y cualquier lectura posterior, ya sea `findById`, un método derivado, un `@Query` en JPQL o una [Specification de Spring Data JPA](/2026/12/specification-spring-data-jpa), lleva el filtro:

```sql
select p.id, p.categoria_id, p.nombre, p.precio, p.sku
from productos p
where p.precio > ? and p.eliminado = false
```

`findById(7L)` devuelve `Optional.empty()`, `existsById(7L)` devuelve `false` y `count()` no lo cuenta. Incluso un borrado masivo en JPQL, como `deleteAllInBatch()` o un `delete from Producto p where ...`, se traduce a un `UPDATE` del indicador.

### 3. Elegir la estrategia: DELETED, ACTIVE o TIMESTAMP

`SoftDeleteType` define tres estrategias. Según la [javadoc de @SoftDelete](https://docs.hibernate.org/orm/7.3/javadocs/org/hibernate/annotations/SoftDelete.html), la anotación existe desde la 6.4 y sigue marcada como `@Incubating`, así que su API todavía puede cambiar entre versiones menores:

| Estrategia | Valor si está activo | Valor si está eliminado | Desde |
|---|---|---|---|
| `DELETED` (por defecto) | `false` | `true` | Hibernate 6.4 |
| `ACTIVE` | `true` | `false` | Hibernate 6.4 |
| `TIMESTAMP` | `null` | Fecha y hora del borrado | Hibernate 7.0 |

`ACTIVE` encaja cuando la tabla ya tenía una columna `activo` y no quieres migrarla. Si tu esquema guarda el indicador como `'S'/'N'` o `1/0`, el atributo `converter` acepta un `AttributeConverter<Boolean, ?>`, como `YesNoConverter` o `NumericBooleanConverter`, aunque solo con `DELETED` y `ACTIVE`: combinarlo con `TIMESTAMP` lanza una `UnsupportedMappingException` al arrancar.

La estrategia **`TIMESTAMP`**, que llegó con [Hibernate 7.0](https://docs.hibernate.org/orm/7.0/whats-new/), es la más útil en la práctica, porque responde a la pregunta que siempre llega después: "¿cuándo se borró?". Sin esa fecha no puedes construir una papelera con caducidad:

```java
@Entity
@Table(name = "productos")
@SoftDelete(columnName = "eliminado_en", strategy = SoftDeleteType.TIMESTAMP)
public class Producto {
    // ...
}
```

```sql
-- V12__soft_delete_productos.sql (variante con fecha)
ALTER TABLE productos ADD COLUMN eliminado_en timestamptz;
```

Ahora `deleteById` escribe la marca de tiempo actual de la base de datos y el filtro pasa a ser `eliminado_en is null`. Usamos `timestamptz` para que la fecha no dependa de la zona horaria del servidor; como el esquema lo gestiona Flyway, si usas `ddl-auto=validate` comprueba al arrancar que Hibernate acepta ese tipo para la columna. El resto del artículo usa esta variante.

## La trampa del rendimiento: relaciones LAZY que dejan de serlo

Este es el punto que casi ningún tutorial menciona, y el que más sorpresas da en producción. Imagina que `LineaPedido` apunta a `Producto`:

```java
@Entity
public class LineaPedido {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Producto producto;   // Producto tiene @SoftDelete
}
```

Con una entidad normal, la clave foránea `producto_id` basta para saber que el producto existe, y Hibernate crea un *proxy* sin consultar nada. Con `@SoftDelete` eso ya no es cierto: la fila puede existir pero estar eliminada. El equipo de Hibernate lo explica en su [foro oficial](https://discourse.hibernate.org/t/soft-delete-issue/9839): igual que con `@NotFound`, **Hibernate tiene que consultar la tabla para saber si la asociación es válida, y `FetchType.LAZY` deja de respetarse**. Cada `LineaPedido` cargada arrastra su `Producto`, y si cargas cien líneas con una consulta, tienes un problema N+1 que no estaba ahí antes de añadir la anotación. Si eso te suena, en la guía del [problema N+1 en JPA y Hibernate](/2026/12/problema-n-1-jpa-hibernate) están las herramientas para detectarlo.

Y hay una segunda consecuencia, más grave a nivel de negocio: **si el producto está eliminado, `linea.getProducto()` devuelve `null`**, aunque la clave foránea siga en la tabla. Un pedido de 2025 de repente tiene una línea sin producto, y el código que hacía `linea.getProducto().getNombre()` lanza un `NullPointerException`.

De aquí sale la regla de diseño más importante del artículo:

- **Pon `@SoftDelete` en entidades "hoja"** o que solo se referencian desde su agregado: comentarios, direcciones, archivos adjuntos, borradores.
- **No lo pongas en entidades maestras referenciadas por el histórico** (productos de pedidos, clientes de facturas). Para ellas, usa un estado explícito (`descatalogado = true`) que las consultas del catálogo filtren y que los pedidos antiguos sigan viendo.

## Restricciones UNIQUE y soft delete: índices parciales

El segundo problema aparece la primera vez que alguien elimina el producto `ABC-1` y lo vuelve a crear con el mismo SKU. Si la tabla tiene `UNIQUE (sku)`, el `INSERT` falla: la fila eliminada sigue ahí, ocupando el valor.

![Soft delete y restricciones únicas: la tabla productos tiene una fila id 7 con sku ABC-1 y eliminado = true; un nuevo INSERT con sku ABC-1 es rechazado por UNIQUE (sku) porque la fila borrada sigue ocupando el valor, mientras que un índice parcial CREATE UNIQUE INDEX sobre sku WHERE eliminado = false solo exige unicidad entre las filas activas](/diagrams/2026/12/soft-delete-spring-boot/indice-unico-parcial-soft-delete.webp)

La solución en PostgreSQL es un **índice único parcial**, que solo exige unicidad entre las filas que cumplen una condición. La [documentación de PostgreSQL sobre índices parciales](https://www.postgresql.org/docs/18/indexes-partial.html) lo describe precisamente para este caso:

```sql
-- V13__sku_unico_solo_activos.sql
ALTER TABLE productos DROP CONSTRAINT productos_sku_key;

CREATE UNIQUE INDEX ux_productos_sku_activos
    ON productos (sku)
    WHERE eliminado_en IS NULL;   -- con la estrategia DELETED: WHERE eliminado = false
```

Ahora puede haber varios `ABC-1` eliminados y como máximo uno activo. Ten en cuenta tres detalles:

- **Hibernate no genera este índice**: `@Table(uniqueConstraints = ...)` produce un `UNIQUE` normal. Gestiona el esquema con migraciones y deja `spring.jpa.hibernate.ddl-auto=validate`.
- **Restaurar puede fallar**: si eliminaste `ABC-1`, creaste otro `ABC-1` y luego intentas restaurar el primero, el índice lo impedirá. Es el comportamiento correcto, pero tu endpoint de restauración debe traducir esa violación a un `409 Conflict` comprensible.
- **MySQL no tiene índices parciales.** La alternativa habitual es una columna generada que valga el SKU si está activo y `NULL` si está eliminado, con un `UNIQUE` sobre ella, ya que `UNIQUE` admite varios `NULL`.

Los índices parciales también ayudan al rendimiento: si el 30 % de la tabla son filas eliminadas, `CREATE INDEX ... ON productos (categoria_id) WHERE eliminado_en IS NULL` es más pequeño que el índice completo y cubre exactamente las consultas de la aplicación.

## La papelera: listar y restaurar registros eliminados

Hibernate filtra los registros eliminados en **todas** las consultas JPQL y Criteria, y no hay forma de desactivarlo para una consulta concreta. Tampoco existe una API para restaurar. Lo que sí respeta el filtro es el SQL nativo, que Hibernate envía tal cual: es la vía para la papelera.

![Ciclo de vida de un registro con soft delete: un registro Activo con eliminado = false pasa a En la papelera con deleteById(), que ejecuta un UPDATE y lo oculta en JPQL y Criteria; desde la papelera puede volver a Activo con un UPDATE nativo de restauración o pasar a Borrado físico con un DELETE nativo de purga tras 30 días ejecutado con @Scheduled](/diagrams/2026/12/soft-delete-spring-boot/ciclo-vida-soft-delete.webp)

```java
public interface ProductoRepository extends JpaRepository<Producto, Long> {

    interface ProductoEliminado {
        Long getId();
        String getSku();
        String getNombre();
        Instant getEliminadoEn();
    }

    @Query(value = """
            select id, sku, nombre, eliminado_en as "eliminadoEn"
            from productos
            where eliminado_en is not null
            order by eliminado_en desc
            """,
           countQuery = "select count(*) from productos where eliminado_en is not null",
           nativeQuery = true)
    Page<ProductoEliminado> papelera(Pageable pageable);

    @Modifying
    @Query(value = "update productos set eliminado_en = null where id = :id and eliminado_en is not null",
           nativeQuery = true)
    int restaurar(Long id);
}
```

Devolvemos una proyección y no la entidad: una entidad `Producto` "eliminada" en memoria sería un estado que Hibernate no sabe manejar, porque para él no existe. El alias entre comillas (`"eliminadoEn"`) es necesario en PostgreSQL, que pasa a minúsculas los identificadores sin comillas. El servicio que orquesta la papelera:

```java
@Service
@RequiredArgsConstructor
public class PapeleraProductos {

    private final ProductoRepository productos;

    @Transactional
    public void eliminar(Long id) {
        if (!productos.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        productos.deleteById(id);   // UPDATE productos SET eliminado_en = ... WHERE id = ?
    }

    @Transactional
    public Producto restaurar(Long id) {
        try {
            if (productos.restaurar(id) == 0) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No está en la papelera");
            }
            productos.flush();      // fuerza la violación del índice único aquí, si la hay
        } catch (DataIntegrityViolationException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Ya existe un producto activo con el mismo SKU");
        }
        return productos.findById(id).orElseThrow();
    }
}
```

Dos detalles sobre `@Modifying`. El primero: una consulta modificadora no sincroniza el contexto de persistencia, así que si ya habías cargado la entidad en la misma transacción, Hibernate no se enterará; aquí no es el caso, porque una entidad eliminada nunca está en el contexto. El segundo: el método debe ejecutarse dentro de una transacción, como cualquier otra escritura.

### ¿Quién lo borró?

`@SoftDelete` guarda, como mucho, **cuándo** se borró, no **quién**. Los *listeners* de auditoría de Spring Data, como `@LastModifiedBy`, tampoco ayudan, porque solo reaccionan a inserciones y actualizaciones de la entidad, y para JPA esto es un borrado. Si necesitas el usuario, regístralo explícitamente en la misma transacción, por ejemplo en una tabla `eliminaciones (entidad, entidad_id, usuario, fecha)` desde el método `eliminar` del servicio. Si el requisito es más amplio que "quién borró", lo que necesitas es auditoría completa con Envers.

## Purga programada: el soft delete también necesita un hard delete

Una papelera sin caducidad es un vertedero: la tabla crece para siempre y los datos personales nunca se suprimen. La pieza que cierra el ciclo es una tarea que borra físicamente lo que lleva más de N días eliminado, con las [tareas programadas de Spring Boot](/2026/07/spring-scheduling):

```java
public interface ProductoRepository extends JpaRepository<Producto, Long> {

    // ...

    @Modifying
    @Query(value = """
            delete from productos
            where id in (
                select id from productos
                where eliminado_en < :limite
                order by id
                limit :lote
            )
            """, nativeQuery = true)
    int purgarLote(Instant limite, int lote);
}
```

```java
@Component
@RequiredArgsConstructor
@Slf4j
public class PurgaPapelera {

    private static final int LOTE = 500;

    private final ProductoRepository productos;
    private final TransactionTemplate tx;

    @Value("${catalogo.papelera.retencion:30d}")
    private Duration retencion;

    @Scheduled(cron = "0 30 3 * * *", zone = "America/Bogota")
    public void purgar() {
        Instant limite = Instant.now().minus(retencion);
        int total = 0;
        int borrados;
        do {
            // Una transacción corta por lote: no bloquea la tabla durante minutos
            borrados = tx.execute(status -> productos.purgarLote(limite, LOTE));
            total += borrados;
        } while (borrados == LOTE);
        log.info("Purga de papelera: {} productos eliminados definitivamente", total);
    }
}
```

Borrar por lotes evita una transacción gigante que retenga *locks* y genere un pico de WAL en PostgreSQL. Si la aplicación corre con varias réplicas, recuerda que `@Scheduled` se ejecutará en todas: el borrado es idempotente, pero conviene un bloqueo distribuido con ShedLock como se explica en la guía de tareas programadas.

Al ser SQL nativo, la purga **no pasa por Hibernate**: no hay cascadas ni *callbacks*. Si otras tablas tienen claves foráneas hacia `productos`, decide en el esquema qué pasa con ellas (`ON DELETE CASCADE`, purgar primero los hijos o anonimizar en lugar de borrar).

## Relaciones, cascadas y colecciones con @SoftDelete

Algunas reglas que conviene tener claras antes de anotar medio modelo:

- **Cascadas.** Si `Producto` tiene `@OneToMany(cascade = CascadeType.REMOVE)` hacia `ImagenProducto` y la imagen **no** tiene `@SoftDelete`, eliminar el producto borra físicamente sus imágenes: restaurarás un producto sin fotos. Pon `@SoftDelete` en las dos entidades o quita la cascada.
- **Colecciones `@OneToMany` filtradas.** Las entidades hijas con `@SoftDelete` desaparecen de las colecciones del padre automáticamente.
- **`@ElementCollection` y `@ManyToMany`.** `@SoftDelete` sobre el atributo marca como eliminadas las filas de la tabla de colección o de unión en lugar de borrarlas. Sobre un `@OneToMany` no está soportado: la anotación va en la clase hija.
- **Herencia.** En una jerarquía, la anotación va en la entidad raíz y la columna vive en su tabla.
- **Consultas nativas y JDBC.** Cualquier SQL que no pase por JPQL o Criteria, sea un `nativeQuery = true`, `JdbcClient`, una vista o un informe de BI, ve todas las filas. Cada una de esas consultas debe añadir el filtro a mano; una vista `productos_activos` en la base de datos ayuda a no olvidarlo.

## Alternativa: @SQLDelete y @SQLRestriction (y cómo migrar desde @Where)

Si tu proyecto usa la receta clásica, en Hibernate 7 la versión que compila es esta:

```java
@Entity
@Table(name = "productos")
@SQLDelete(sql = "update productos set eliminado_en = now() where id = ?")
@SQLRestriction("eliminado_en is null")
public class Producto {

    @Column(name = "eliminado_en", insertable = false, updatable = false)
    private Instant eliminadoEn;   // aquí sí puede mapearse, solo para lectura
    // ...
}
```

`@SQLRestriction` es el reemplazo directo de `@Where`: mismo comportamiento, nombre nuevo. Frente a `@SoftDelete` tiene una ventaja y varias desventajas:

| Aspecto | `@SoftDelete` | `@SQLDelete` + `@SQLRestriction` |
|---|---|---|
| Configuración | Una anotación | Dos anotaciones con SQL a mano |
| Borrado masivo JPQL (`delete from ...`) | Se convierte en `UPDATE` | Ejecuta un `DELETE` real |
| Columnas extra en el borrado | No | Sí, en el SQL (aunque solo recibe el id y, si existe, la versión) |
| Portabilidad del SQL | La genera Hibernate | La escribes tú, por dialecto |
| Columna indicadora en la entidad | No mapeable | Mapeable como solo lectura |
| Estado de la API | `@Incubating` | Estable |

El punto del borrado masivo es el que más duele: con la receta clásica, un `deleteAllInBatch()` o un `@Modifying @Query("delete from Producto ...")` **borra físicamente**, porque `@SQLDelete` solo intercepta el borrado de entidades individuales. Para un proyecto nuevo, empieza con `@SoftDelete`; si migras, cambiar `@Where` por `@SQLRestriction` es mecánico, y pasar a `@SoftDelete` es un buen momento para revisar los borrados masivos.

## Probar el soft delete contra una base de datos real

El test que importa no es "`findById` devuelve vacío", sino "la fila sigue en la tabla", y eso solo se comprueba mirando por debajo de Hibernate:

```java
@DataJpaTest
@Testcontainers
@Import(PapeleraProductos.class)
class SoftDeleteProductoTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:18-alpine");

    @Autowired ProductoRepository productos;
    @Autowired PapeleraProductos papelera;
    @Autowired EntityManager em;

    @Test
    void eliminarConservaLaFilaYLaOculta() {
        Long id = productos.saveAndFlush(ProductoFixtures.producto("ABC-1")).getId();

        productos.deleteById(id);
        productos.flush();
        em.clear();

        assertThat(productos.findById(id)).isEmpty();
        // Por debajo de Hibernate: SQL nativo, que no aplica el filtro de soft delete
        Object eliminadoEn = em.createNativeQuery("select eliminado_en from productos where id = ?1")
                .setParameter(1, id)
                .getSingleResult();
        assertThat(eliminadoEn).isNotNull();
    }

    @Test
    void permiteReutilizarElSkuYBloqueaLaRestauracionDuplicada() {
        Long viejo = productos.saveAndFlush(ProductoFixtures.producto("ABC-1")).getId();
        productos.deleteById(viejo);
        productos.flush();

        productos.saveAndFlush(ProductoFixtures.producto("ABC-1"));   // índice parcial: OK

        assertThatThrownBy(() -> papelera.restaurar(viejo))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("CONFLICT");
    }
}
```

`ProductoFixtures` crea productos con su categoría, y la comprobación de la fila usa SQL nativo precisamente porque es lo único que ve los registros eliminados. Ejecuta las migraciones de Flyway en el test, no `ddl-auto=create`: el índice parcial solo existe en las migraciones, y es justamente lo que quieres probar. El montaje del contenedor es el de [Testcontainers con Spring Boot](/2026/07/spring-testcontainers).

## Riesgos y trade-offs

- **Filtro invisible.** Que Hibernate añada el filtro es cómodo hasta que alguien escribe un informe en SQL nativo y cuenta productos eliminados. Documenta qué tablas usan soft delete.
- **Relaciones `LAZY` hacia entidades con soft delete**: carga ansiosa forzada y referencias que pasan a `null`. Es el motivo principal para no aplicarlo a entidades maestras.
- **Crecimiento de tablas.** Sin purga, cada borrado es para siempre; los índices crecen y las consultas pagan por filas que nadie ve.
- **API `@Incubating`.** Ha sido estable en la práctica desde la 6.4, pero revisa las notas de cada versión menor de Hibernate al actualizar Spring Boot.
- **Cumplimiento normativo.** El soft delete no es una supresión. Si la tabla contiene datos personales, la purga o la anonimización no son opcionales.
- **Falsa sensación de seguridad.** No sustituye a los *backups*: un `UPDATE` masivo erróneo o una purga mal configurada siguen siendo irreversibles.

## ¿Cuándo usar soft delete y cuándo no?

Úsalo cuando **los usuarios esperan poder deshacer** un borrado (documentos, proyectos, mensajes, borradores), cuando el borrado es una acción de negocio poco frecuente y valiosa, y en entidades cuyo borrado no deja huérfano al histórico. Combínalo siempre con una política de retención y purga.

No lo uses para **entidades maestras referenciadas por datos históricos**, donde un estado explícito (`descatalogado`, `inactivo`) es más honesto y no rompe relaciones; para **tablas técnicas de alto volumen**; ni como sustituto de la **auditoría** cuando lo que necesitas es el historial de cambios. Y si el requisito es legal ("borra mis datos"), el soft delete es, como mucho, el paso previo a un hard delete.

## Buenas prácticas

- **Prefiere `@SoftDelete` con `TIMESTAMP`** en proyectos nuevos con Hibernate 7: una sola anotación y la fecha del borrado gratis.
- **Aplícalo a entidades hoja**, no a las referenciadas por el histórico.
- **Índices únicos parciales** (`WHERE eliminado_en IS NULL`) para toda restricción de unicidad, creados con migraciones.
- **Papelera y restauración con SQL nativo** y proyecciones, nunca cargando entidades eliminadas.
- **Purga programada por lotes** con una retención configurable y bloqueo distribuido si hay varias réplicas.
- **Revisa las cascadas**: hijos con `@SoftDelete` o sin `CascadeType.REMOVE`.
- **Filtra a mano en todo SQL nativo**, o expón vistas de filas activas para informes.
- **Registra quién borró** si te lo van a preguntar; `@SoftDelete` no lo hace.
- **Prueba con la base de datos real** que la fila se conserva y que el índice parcial funciona.

## Preguntas frecuentes

### ¿Qué es el soft delete en Spring Boot?

Es una forma de eliminar registros marcándolos como borrados en lugar de ejecutar un `DELETE`. En Spring Boot con Hibernate 6.4 o superior basta con anotar la entidad con `@SoftDelete`: los métodos de borrado del repositorio generan un `UPDATE` y todas las consultas JPQL y Criteria excluyen los registros eliminados.

### ¿Cuál es la diferencia entre soft delete y hard delete?

El hard delete ejecuta un `DELETE` y la fila desaparece de la tabla; solo un *backup* puede recuperarla. El soft delete ejecuta un `UPDATE` sobre una columna indicadora, de modo que la fila se conserva, queda oculta para la aplicación y puede restaurarse. A cambio, exige filtrar las consultas, adaptar las restricciones únicas y purgar periódicamente.

### ¿Cómo recupero un registro eliminado con @SoftDelete?

Hibernate no ofrece una API de restauración ni permite desactivar el filtro en JPQL. La forma de hacerlo es una consulta nativa con `@Modifying`, como `update productos set eliminado_en = null where id = :id`. Para listar la papelera, usa también SQL nativo con una proyección en lugar de la entidad.

### ¿Por qué @Where no funciona en Hibernate 7?

Porque `@Where` y `@WhereJoinTable` se eliminaron en Hibernate 7.0, la versión que usa Spring Boot 4. Sus reemplazos directos son `@SQLRestriction` y `@SQLJoinTableRestriction`, disponibles desde Hibernate 6.3. Si vas a tocar ese código, considera pasar directamente a `@SoftDelete`.

### ¿Cómo evito errores de clave única con soft delete?

Sustituye la restricción `UNIQUE` por un índice único parcial que solo cubra las filas activas, por ejemplo `CREATE UNIQUE INDEX ... ON productos (sku) WHERE eliminado_en IS NULL` en PostgreSQL. Así puedes reutilizar el valor tras un borrado lógico. Hibernate no genera ese índice: créalo con una migración de Flyway o Liquibase.

### ¿El soft delete afecta al rendimiento?

Sí, de dos maneras. Las tablas crecen con filas eliminadas, lo que se mitiga con índices parciales y una purga periódica. Y las asociaciones `@ManyToOne` o `@OneToOne` hacia una entidad con `@SoftDelete` ya no pueden ser `LAZY`, porque Hibernate necesita comprobar si el destino está eliminado, lo que puede provocar consultas N+1.

## Conclusión

El soft delete en Spring Boot es hoy mucho más sencillo que hace unos años: con Hibernate 7 y `@SoftDelete`, una anotación convierte los borrados en `UPDATE`, filtra todas las consultas JPQL y Criteria e, incluso, intercepta los borrados masivos, y la estrategia `TIMESTAMP` te da la fecha del borrado sin escribir una línea más. Si vienes de `@SQLDelete` + `@Where`, Spring Boot 4 te obliga a cambiar al menos a `@SQLRestriction`, y es un buen momento para dar el salto completo.

Lo difícil no está en la anotación, sino en todo lo que la rodea: las relaciones `LAZY` que dejan de serlo, las restricciones únicas que hay que convertir en índices parciales, la papelera y la restauración en SQL nativo y la purga que devuelve el soft delete a un hard delete cuando toca. Si empiezas hoy, aplica `@SoftDelete` con `TIMESTAMP` solo a las entidades que los usuarios necesitan recuperar, crea los índices parciales en la misma migración, programa la purga desde el primer día y deja las entidades maestras con un estado explícito. Así, el próximo "¿lo pueden recuperar?" se resuelve con un clic en la papelera y no con un *backup* de la madrugada.
