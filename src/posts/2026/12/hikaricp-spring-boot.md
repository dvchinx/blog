---
titulo: "HikariCP en Spring Boot: cómo configurar y dimensionar el pool de conexiones sin quedarte sin conexiones"
seoTitulo: "HikariCP en Spring Boot: configurar el pool de conexiones"
fecha: "2026-12-08"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "HikariCP en Spring Boot 4: tamaño del pool, timeouts, fugas de conexiones, métricas con Actuator, réplicas en Kubernetes y el error Connection is not available."
imagenPortada: "https://i.imgur.com/5PE9fgn.png"
etiquetas: ["Spring Boot", "Base de datos", "Performance", "Java", "Backend", "Kubernetes", "Hibernate"]
categoria: "tech"
keywords: "hikaricp spring boot, pool de conexiones spring boot, configurar hikaricp, maximum-pool-size hikari, tamaño del pool de conexiones, connection is not available request timed out after 30000ms, sqltransientconnectionexception hikari, leak-detection-threshold, hikaricp max-lifetime, hikaricp keepalive-time, hikaricp métricas actuator, hikaricp prometheus, hikaricp virtual threads, spring.jpa.open-in-view, hikaricp kubernetes réplicas, too many clients postgresql, spring boot 4 datasource"
---

# HikariCP en Spring Boot: cómo configurar y dimensionar el pool de conexiones sin quedarte sin conexiones

La aplicación funciona perfecto en desarrollo y aguanta las pruebas de QA. Un lunes a las nueve de la mañana, con el pico de tráfico, empiezan los errores 500 y en los logs aparece una línea que casi todo desarrollador Java ha visto alguna vez: `HikariPool-1 - Connection is not available, request timed out after 30000ms`. La base de datos está tranquila, la CPU de los pods también, y sin embargo nadie consigue una conexión. La reacción instintiva es subir `maximum-pool-size` a 100… y una semana después PostgreSQL empieza a rechazar clientes con `too many clients already`.

**HikariCP en Spring Boot** es el pool de conexiones por defecto desde hace años, y precisamente porque "viene configurado" casi nadie lo configura. En esta guía vamos más allá de copiar propiedades: veremos cómo funciona el pool, qué tamaño elegir con una fórmula razonada, cómo encajan `max-lifetime` y `keepalive-time` con los timeouts de tu infraestructura, cómo detectar fugas de conexiones, qué métricas vigilar con Actuator y Prometheus, cómo hacer las cuentas cuando tienes varias réplicas en Kubernetes y qué cambia con los Virtual Threads. Todo con **Spring Boot 4.2, Java 25 y PostgreSQL**.

## ¿Qué es HikariCP y por qué Spring Boot lo usa por defecto?

**HikariCP es un pool de conexiones JDBC para Java: mantiene abiertas un número acotado de conexiones a la base de datos y las presta a los hilos que las piden, para no pagar el coste de abrir una conexión TCP, autenticarse y negociar la sesión en cada consulta. Spring Boot lo elige automáticamente cuando está en el classpath.**

Abrir una conexión a PostgreSQL o MySQL cuesta varios milisegundos (handshake TCP, TLS, autenticación, creación de un proceso o hilo en el servidor). Si cada petición HTTP abriera y cerrara la suya, ese coste dominaría la latencia y la base de datos se ahogaría creando y destruyendo sesiones. Un pool resuelve las dos cosas: reutiliza conexiones ya abiertas y, sobre todo, **limita cuántas conexiones concurrentes recibe la base de datos**.

Con `spring-boot-starter-data-jpa` o `spring-boot-starter-jdbc` no tienes que añadir ninguna dependencia: el starter trae HikariCP y la autoconfiguración crea un `HikariDataSource` a partir de `spring.datasource.*`. Solo necesitas el driver:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-jpa</artifactId>
</dependency>
<dependency>
    <groupId>org.postgresql</groupId>
    <artifactId>postgresql</artifactId>
    <scope>runtime</scope>
</dependency>
```

Spring Boot prioriza HikariCP por rendimiento y estabilidad; si no lo encuentra, prueba con Tomcat JDBC, Commons DBCP2 y Oracle UCP, en ese orden. En la práctica, si usas los starters, estás usando HikariCP aunque nunca lo hayas mencionado en tu código.

## Cómo funciona el pool de conexiones de HikariCP

El modelo mental correcto es el de un aparcamiento con un número fijo de plazas. Cada hilo que ejecuta una transacción llama a `getConnection()`, ocupa una plaza mientras dura la transacción y la devuelve al terminar. Si todas las plazas están ocupadas, el hilo **espera en una cola** hasta que se libere una o hasta que se agote `connection-timeout` (30 segundos por defecto); en ese momento HikariCP lanza una `SQLTransientConnectionException` y tu petición falla.

![Diagrama del pool de conexiones HikariCP en Spring Boot: peticiones HTTP, hilos, pool con conexiones en uso y libres, cola de espera con connection-timeout y PostgreSQL](/diagrams/2026/12/hikaricp-spring-boot/hikaricp-pool-conexiones-flujo.webp)

De esta imagen salen las tres ideas que guían todo el artículo:

- **El cuello de botella casi nunca es el tamaño del pool, sino cuánto tiempo retiene cada hilo su conexión.** Un pool de 10 conexiones con transacciones de 5 ms atiende unas 2.000 transacciones por segundo; el mismo pool con transacciones de 500 ms, apenas 20.
- **La cola de espera es una característica, no un fallo.** Que haya hilos esperando unos milisegundos es normal y sano; lo que no es normal es que esperen segundos.
- **El pool protege a la base de datos.** Su tamaño máximo es la cantidad de trabajo concurrente que tu aplicación puede lanzar contra ella. Subirlo a ciegas traslada el problema al servidor de base de datos.

## Configurar HikariCP en Spring Boot: las propiedades que importan

Todas las propiedades de HikariCP se configuran con el prefijo `spring.datasource.hikari.*`. Esta es una configuración de partida razonable para un microservicio con PostgreSQL:

```yaml
spring:
  datasource:
    url: jdbc:postgresql://db:5432/pedidos
    username: ${DB_USER}
    password: ${DB_PASSWORD}
    hikari:
      pool-name: pedidos-pool          # aparece en logs y como etiqueta de las métricas
      maximum-pool-size: 10            # techo de conexiones simultáneas (por defecto, 10)
      # minimum-idle: no lo definas -> pool de tamaño fijo, como recomienda HikariCP
      connection-timeout: 5000         # ms que un hilo espera una conexión antes de fallar (defecto 30000)
      max-lifetime: 1500000            # 25 min: unos segundos/minutos menos que el límite de la infraestructura
      keepalive-time: 120000           # ping a conexiones ociosas cada 2 min (defecto 120000)
      leak-detection-threshold: 20000  # avisa si una conexión lleva >20 s prestada
      auto-commit: false               # Spring gestiona las transacciones
  jpa:
    open-in-view: false                # no retener la conexión durante toda la petición
    properties:
      hibernate:
        connection:
          provider_disables_autocommit: true  # Hibernate no comprueba ni cambia autocommit en cada transacción
```

Veamos qué hace cada una y por qué elegimos esos valores. Los valores por defecto proceden del [README oficial de HikariCP](https://github.com/brettwooldridge/HikariCP):

| Propiedad (`spring.datasource.hikari.`) | Defecto | Qué controla |
|---|---|---|
| `maximum-pool-size` | 10 | Número máximo de conexiones (en uso + ociosas) |
| `minimum-idle` | igual a `maximum-pool-size` | Conexiones ociosas mínimas; sin definir, el pool es fijo |
| `connection-timeout` | 30000 ms | Cuánto espera un hilo antes de recibir una excepción |
| `idle-timeout` | 600000 ms | Cuándo se cierra una conexión ociosa (solo si `minimum-idle` < máximo) |
| `max-lifetime` | 1800000 ms | Vida máxima de una conexión antes de retirarla |
| `keepalive-time` | 120000 ms | Cada cuánto se "despierta" una conexión ociosa (mínimo 30000) |
| `leak-detection-threshold` | 0 (desactivado) | Tiempo prestada a partir del cual se registra una posible fuga |

### maximum-pool-size y minimum-idle: un pool de tamaño fijo

La propia documentación de HikariCP recomienda **no definir `minimum-idle`** y dejar que el pool sea de tamaño fijo. Un pool elástico ahorra unas pocas conexiones de madrugada, pero cuando llega el pico tiene que crear conexiones justo en el peor momento, añadiendo latencia cuando más duele. Si te preocupa el consumo en la base de datos, reduce `maximum-pool-size`; no hagas el pool elástico.

### connection-timeout: falla rápido

Treinta segundos es una eternidad para una API REST: el cliente, el balanceador o el *gateway* habrán abandonado mucho antes. Un valor entre 2 y 5 segundos hace que, ante un pool agotado, la aplicación falle rápido, libere hilos y deje que actúen los mecanismos de resiliencia (reintentos con *backoff*, Circuit Breaker con Resilience4J, respuestas 503). Esperar 30 segundos solo acumula peticiones en cola y convierte una degradación en una caída.

### max-lifetime y keepalive-time: el pacto con tu infraestructura

Entre tu aplicación y la base de datos suele haber cortafuegos, NAT, balanceadores o proxies como PgBouncer o RDS Proxy, y muchos **cortan en silencio las conexiones TCP** que superan cierta vida o inactividad. Si HikariCP no se entera, presta una conexión muerta y la consulta falla con errores como `Connection reset` o `This connection has been closed`.

Por eso el README de HikariCP insiste en que `max-lifetime` debe ser **varios segundos más corto que cualquier límite de conexión impuesto por la base de datos o la infraestructura**. Si tu balanceador corta a los 30 minutos, deja `max-lifetime` en 25 o 29 minutos. HikariCP retira cada conexión al llegar a ese límite (con una pequeña variación aleatoria para no retirarlas todas a la vez) y la reemplaza por otra nueva, sin interrumpir ninguna transacción en curso.

`keepalive-time` resuelve el caso del corte por **inactividad**: cada 2 minutos por defecto, HikariCP comprueba las conexiones ociosas, lo que mantiene vivo el flujo TCP y detecta las que ya están rotas. Debe ser menor que `max-lifetime` y no puede bajar de 30 segundos.

![Ciclo de vida de una conexión en HikariCP: maxLifetime, keepaliveTime, timeout del firewall o balanceador y leakDetectionThreshold](/diagrams/2026/12/hikaricp-spring-boot/hikaricp-ciclo-vida-conexion-timeouts.webp)

### auto-commit y provider_disables_autocommit: una optimización poco conocida

Por defecto, las conexiones de HikariCP salen con `autoCommit=true`. Cuando Hibernate inicia una transacción tiene que comprobarlo y desactivarlo con `setAutoCommit(false)`, y reactivarlo al terminar: viajes extra al driver en cada transacción. Si configuras `auto-commit: false` en el pool y le dices a Hibernate que el proveedor ya lo desactiva (`hibernate.connection.provider_disables_autocommit=true`), Hibernate puede **retrasar la adquisición de la conexión** hasta la primera sentencia SQL real. En servicios con mucha lógica antes de la primera consulta, eso significa que cada transacción retiene la conexión menos tiempo.

Úsalo solo si **todo** el acceso a datos pasa por transacciones gestionadas por Spring. Un `JdbcTemplate` usado fuera de una transacción con `auto-commit: false` no confirmaría sus cambios.

## ¿Qué tamaño de pool de conexiones necesito?

Es la pregunta más buscada sobre HikariCP y la respuesta contraintuitiva es: **probablemente menos del que crees**. La página [About Pool Sizing](https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing) del wiki de HikariCP cita una demostración de Oracle en la que reducir el pool de 2.048 a 96 conexiones bajó los tiempos de respuesta de unos 100 ms a unos 2 ms. La razón es física: un servidor de base de datos con 8 núcleos solo ejecuta 8 cosas a la vez. Con más conexiones activas que núcleos, el servidor dedica tiempo a cambiar de contexto y a pelear por bloqueos, cachés y disco.

### La fórmula de partida

El wiki propone como punto de partida esta fórmula, procedente de la comunidad de PostgreSQL:

```text
conexiones = (núcleos_del_servidor_de_BD * 2) + discos_efectivos
```

Los núcleos son físicos (sin contar *hyper-threading*) y los "discos efectivos" son cero si el conjunto de datos activo cabe en memoria. Para una base de datos con 4 núcleos y datos mayormente en caché, `(4 * 2) + 1 ≈ 10`. No por casualidad es el valor por defecto de HikariCP.

Esta cifra es el **total de conexiones activas útiles para la base de datos**, no el tamaño del pool de cada instancia. Sobre eso volveremos en la sección de Kubernetes.

### Ley de Little: comprobar con tus datos

La fórmula dice cuánto aguanta la base de datos; la **ley de Little** te dice cuánto necesita tu aplicación:

```text
conexiones_necesarias = transacciones_por_segundo * duración_media_de_la_transacción_en_segundos
```

Si un servicio recibe 400 transacciones por segundo en el pico y cada una retiene la conexión 15 ms de media, necesita `400 * 0,015 = 6` conexiones ocupadas de media. Con un margen para picos, un pool de 10 sobra. Si las cuentas te dan 80, el problema no es el pool: son transacciones demasiado largas, y subir el pool solo trasladará la cola a la base de datos.

### Evitar el interbloqueo del propio pool

Hay un caso en el que un pool demasiado pequeño se bloquea solo: cuando **un mismo hilo necesita varias conexiones a la vez**, por ejemplo un método `@Transactional` que llama a otro con `Propagation.REQUIRES_NEW` (lo vimos en [Spring Transaction Management](/2026/06/spring-transaction-management)). Si 10 hilos tienen su primera conexión y todos piden la segunda, nadie avanza hasta que salta el timeout. El wiki da la fórmula del tamaño mínimo para evitarlo:

```text
tamaño_del_pool = Tn * (Cm - 1) + 1
```

Donde `Tn` es el número máximo de hilos concurrentes y `Cm` el máximo de conexiones que un hilo retiene a la vez. Con 8 hilos que pueden tener 2 conexiones cada uno: `8 * (2 - 1) + 1 = 9`. Mejor aún: evita `REQUIRES_NEW` en rutas calientes siempre que puedas.

## "Connection is not available, request timed out after 30000ms": causas y solución

Este mensaje significa exactamente lo que dice: un hilo esperó `connection-timeout` y no se liberó ninguna conexión. Es un **síntoma**, no una causa. En mi experiencia, las causas reales aparecen en este orden de frecuencia:

1. **Transacciones que hacen cosas lentas que no son SQL**: llamadas HTTP a otro servicio, envío de correos, subida de ficheros o procesamiento pesado dentro de un método `@Transactional`.
2. **Open Session in View activo** (`spring.jpa.open-in-view`, que en Spring Boot sigue activado por defecto): la conexión se retiene durante toda la petición, incluida la serialización JSON.
3. **Consultas lentas o bloqueadas**: falta de índices, *N+1*, o filas bloqueadas por otra transacción (por ejemplo, un `SELECT ... FOR UPDATE`, como vimos en [bloqueo optimista y pesimista en JPA](/2026/11/bloqueo-optimista-pesimista-jpa)).
4. **Fugas de conexiones**: código que obtiene una conexión de JDBC y no la cierra en todos los caminos.
5. **Más concurrencia de la que el sistema puede absorber**, típicamente tras activar Virtual Threads o escalar a muchas réplicas.

### Causa 1: la llamada HTTP dentro de la transacción

Este es el patrón que más pools agota en producción:

```java
@Service
@RequiredArgsConstructor
public class PedidoService {

    private final PedidoRepository pedidos;
    private final PagoClient pagoClient; // cliente HTTP a otro microservicio

    // ❌ La conexión queda retenida mientras esperamos al servicio de pagos
    @Transactional
    public Pedido confirmar(Long pedidoId) {
        Pedido pedido = pedidos.findById(pedidoId).orElseThrow();   // aquí se toma la conexión
        ResultadoPago pago = pagoClient.cobrar(pedido.getTotal());  // 800 ms… o 30 s si el servicio va lento
        pedido.marcarPagado(pago.referencia());
        return pedido;                                              // la conexión se devuelve aquí
    }
}
```

Si el servicio de pagos tarda 800 ms, cada confirmación retiene una conexión 800 ms aunque la base de datos solo trabaje 5 ms. Con 10 conexiones, el techo es de unas 12 confirmaciones por segundo. Si pagos se degrada, tu servicio cae con él.

La solución es **acortar la transacción**: leer, llamar fuera de la transacción y escribir en una transacción corta.

```java
@Service
@RequiredArgsConstructor
public class ConfirmarPedidoUseCase {

    private final PedidoTxService tx;    // operaciones transaccionales cortas
    private final PagoClient pagoClient;

    // ✅ Sin @Transactional: orquesta, pero no retiene conexiones
    public Pedido confirmar(Long pedidoId) {
        BigDecimal total = tx.totalPendiente(pedidoId);       // transacción de lectura: ~3 ms
        ResultadoPago pago = pagoClient.cobrar(total);         // sin conexión prestada
        return tx.marcarPagado(pedidoId, pago.referencia());  // transacción de escritura: ~5 ms
    }
}

@Service
@RequiredArgsConstructor
class PedidoTxService {

    private final PedidoRepository pedidos;

    @Transactional(readOnly = true)
    public BigDecimal totalPendiente(Long pedidoId) {
        return pedidos.findById(pedidoId).orElseThrow().getTotal();
    }

    @Transactional
    public Pedido marcarPagado(Long pedidoId, String referencia) {
        Pedido pedido = pedidos.findById(pedidoId).orElseThrow();
        pedido.marcarPagado(referencia); // usa @Version para detectar cambios concurrentes
        return pedido;
    }
}
```

Separar en dos beans no es capricho: `@Transactional` funciona con proxies y una llamada interna dentro del mismo bean no pasaría por él. Ten en cuenta que ahora la operación ya no es atómica: si el cobro funciona y la escritura falla, necesitas un mecanismo de compensación o reintentos idempotentes (por ejemplo, con una clave de idempotencia en el cobro). Es el precio de no acoplar la disponibilidad de tu base de datos a la latencia de otro servicio, y casi siempre compensa.

### Causa 2: spring.jpa.open-in-view

Al arrancar, Spring Boot avisa con un `WARN` de que `spring.jpa.open-in-view` está activado por defecto. Con *Open Session in View*, el `EntityManager` vive durante toda la petición HTTP para que las relaciones *lazy* se puedan cargar al serializar la respuesta. El efecto secundario es que, una vez Hibernate obtiene una conexión, **no la devuelve al pool hasta que termina la petición**, incluido el tiempo de serializar JSON, llamar a otros servicios desde el controlador o escribir la respuesta en una red lenta.

Desactívalo (`spring.jpa.open-in-view: false`) en cualquier API nueva. Si al hacerlo aparecen `LazyInitializationException`, es la señal de que estabas haciendo consultas desde la capa web: cárgalas explícitamente en el servicio con `JOIN FETCH`, `@EntityGraph` o proyecciones DTO.

### Causa 4: detectar fugas con leak-detection-threshold

Con Spring Data y `JdbcTemplate` las fugas son raras porque Spring cierra las conexiones por ti. Aparecen cuando alguien usa `DataSource.getConnection()` a mano, una librería mal integrada o un `Stream` de Spring Data que nunca se cierra:

```java
// ❌ Si mapear() lanza una excepción, la conexión nunca vuelve al pool
public List<Factura> exportar() throws SQLException {
    Connection con = dataSource.getConnection();
    PreparedStatement ps = con.prepareStatement("SELECT * FROM factura WHERE exportada = false");
    ResultSet rs = ps.executeQuery();
    List<Factura> facturas = mapear(rs);
    con.close();
    return facturas;
}

// ✅ try-with-resources cierra ResultSet, PreparedStatement y Connection en cualquier caso
public List<Factura> exportar() throws SQLException {
    try (Connection con = dataSource.getConnection();
         PreparedStatement ps = con.prepareStatement("SELECT * FROM factura WHERE exportada = false");
         ResultSet rs = ps.executeQuery()) {
        return mapear(rs);
    }
}
```

Con `leak-detection-threshold: 20000`, si una conexión lleva más de 20 segundos fuera del pool, HikariCP registra un `WARN` con el *stack trace* del lugar donde se pidió:

```text
WARN  com.zaxxer.hikari.pool.ProxyLeakTask : Connection leak detection triggered for
org.postgresql.jdbc.PgConnection@6f1de4c7 on thread http-nio-8080-exec-7, stack trace follows
java.lang.Exception: Apparent connection leak detected
    at com.zaxxer.hikari.HikariDataSource.getConnection(HikariDataSource.java:...)
    at com.ejemplo.facturas.ExportadorFacturas.exportar(ExportadorFacturas.java:31)
```

Dos matices importantes. Primero, el umbral debe ser **mayor que tu transacción legítima más larga**; si no, tendrás falsos positivos en cada informe pesado. Segundo, un aviso de fuga no prueba una fuga: si poco después aparece `Previously reported leaked connection ... was returned to the pool (unleaked)`, era una transacción lenta, no una fuga. Igualmente merece investigación, porque es la causa 1 o la 3.

### Diagnóstico rápido desde la base de datos

Cuando el pool está agotado, pregunta a PostgreSQL qué hacen las conexiones de tu aplicación:

```sql
-- ¿Qué están haciendo las conexiones del pool y desde cuándo?
SELECT pid,
       state,                                   -- active, idle, idle in transaction…
       now() - xact_start  AS duracion_tx,
       now() - query_start AS duracion_query,
       wait_event_type,
       left(query, 80)     AS query
FROM pg_stat_activity
WHERE application_name = 'pedidos'              -- ver ApplicationName más abajo
ORDER BY xact_start NULLS LAST;
```

Muchas filas en `idle in transaction` con duraciones de segundos delatan la causa 1 o 2: la transacción está abierta pero la aplicación está haciendo otra cosa. Muchas filas `active` con `wait_event_type = 'Lock'` apuntan a contención de bloqueos. Para que el filtro funcione, identifica tu aplicación en la URL JDBC: `jdbc:postgresql://db:5432/pedidos?ApplicationName=pedidos`. Y antes de reiniciar un pod atascado, captura un volcado de hilos con `jcmd <pid> Thread.print`: te dirá exactamente qué código retiene las conexiones.

## Métricas de HikariCP con Actuator, Micrometer y Prometheus

No puedes dimensionar lo que no mides. Si tienes [Spring Boot Actuator](/2026/06/spring-boot-actuator) y Micrometer, Spring Boot registra automáticamente las métricas de cada pool HikariCP, etiquetadas con el `pool-name`:

```yaml
management:
  endpoints:
    web:
      exposure:
        include: health, metrics, prometheus
```

| Métrica (Micrometer) | En Prometheus | Qué te dice |
|---|---|---|
| `hikaricp.connections.active` | `hikaricp_connections_active` | Conexiones prestadas ahora mismo |
| `hikaricp.connections.idle` | `hikaricp_connections_idle` | Conexiones libres |
| `hikaricp.connections.pending` | `hikaricp_connections_pending` | **Hilos esperando una conexión** |
| `hikaricp.connections.max` | `hikaricp_connections_max` | Tamaño máximo configurado |
| `hikaricp.connections.timeout` | `hikaricp_connections_timeout_total` | Peticiones que agotaron `connection-timeout` |
| `hikaricp.connections.acquire` | `hikaricp_connections_acquire_seconds_*` | Tiempo para obtener una conexión |
| `hikaricp.connections.usage` | `hikaricp_connections_usage_seconds_*` | Tiempo que se retiene cada conexión |

Las tres que más dicen son `pending`, `acquire` y `usage`. Un `pending` sostenido por encima de cero significa que el pool es el cuello de botella; un `usage` alto con `active` al máximo indica transacciones largas (causas 1 a 3); un `acquire` alto con `usage` bajo apunta a falta de conexiones de verdad. Dos alertas que recomiendo en todos los servicios:

```yaml
groups:
  - name: hikaricp
    rules:
      - alert: HikariPoolSaturado
        # hilos esperando conexión de forma sostenida
        expr: max by (application, pool) (hikaricp_connections_pending) > 0
        for: 2m
        labels:
          severity: warning
        annotations:
          summary: "Pool {{ $labels.pool }} con hilos esperando conexión"
      - alert: HikariTimeouts
        # cualquier timeout de adquisición es un error visible para el usuario
        expr: sum by (application, pool) (increase(hikaricp_connections_timeout_total[5m])) > 0
        labels:
          severity: critical
        annotations:
          summary: "Timeouts al obtener conexión en {{ $labels.pool }}"
```

Si además instrumentas tus servicios con OpenTelemetry, las trazas te mostrarán el hueco entre el inicio de la petición y la primera consulta SQL: ese hueco es tiempo esperando conexión.

## HikariCP en Kubernetes: las réplicas multiplican las conexiones

Aquí es donde la mayoría de configuraciones fallan. `maximum-pool-size` es **por instancia**. La base de datos ve la suma de todos los pools:

```text
conexiones_totales = réplicas_máximas * maximum-pool-size  (+ jobs, migraciones, herramientas de administración…)
```

PostgreSQL acepta 100 conexiones por defecto (`max_connections`, ver la [documentación de PostgreSQL](https://www.postgresql.org/docs/current/runtime-config-connection.html)), y reserva unas cuantas para superusuarios. Con 3 réplicas de un pool de 20 usas 60 y todo va bien. Pero el día del pico, el *HorizontalPodAutoscaler* escala a 8 réplicas: `8 * 20 = 160`. Las réplicas nuevas no consiguen conexiones, PostgreSQL responde `FATAL: sorry, too many clients already`, los *readiness probes* fallan y el escalado que debía salvarte empeora la situación.

![Conexiones totales en Kubernetes: réplicas multiplicadas por maximum-pool-size frente a max_connections de PostgreSQL al escalar con HPA](/diagrams/2026/12/hikaricp-spring-boot/hikaricp-kubernetes-replicas-max-connections.webp)

La forma correcta de calcularlo es al revés, partiendo del presupuesto de la base de datos:

```text
maximum-pool-size = (max_connections - reservadas - otros_clientes) / réplicas_máximas_del_HPA
```

Con `max_connections = 100`, 10 reservadas para superusuarios, monitorización y migraciones, otro servicio que usa 30 y un HPA con `maxReplicas: 6`, cada pod puede tener `(100 - 10 - 30) / 6 = 10` conexiones. Si ese número sale demasiado pequeño para tu carga, tienes tres opciones honestas: acortar las transacciones, poner un **pooler externo** como PgBouncer en modo transacción delante de PostgreSQL, o escalar la base de datos. Lo que no funciona es subir los pools y cruzar los dedos.

En el despliegue, alinea también los tiempos de parada. Durante un *rolling update*, el pod viejo y el nuevo conviven con sus pools completos, así que deja margen para `maxSurge`. Y con el *graceful shutdown* que vimos en [Spring Boot en Kubernetes](/2026/10/spring-boot-kubernetes), las transacciones en curso terminan antes de que el `HikariDataSource` se cierre.

## HikariCP y Virtual Threads: miles de hilos, las mismas conexiones

Con `spring.threads.virtual.enabled=true`, Tomcat deja de tener un techo de 200 hilos: cada petición obtiene su propio hilo virtual. Como explicamos en [Virtual Threads en Spring Boot](/2026/09/spring-virtual-threads), eso no crea conexiones nuevas. El pool de HikariCP pasa a ser **el único limitador de concurrencia** frente a la base de datos.

Antes, el pool de Tomcat actuaba como un amortiguador: como mucho 200 hilos competían por 10 conexiones. Ahora pueden ser 5.000. Todos esperan en la cola de HikariCP y, si el pico dura más que `connection-timeout`, empiezan a fallar en bloque. Dos consecuencias prácticas:

- **`connection-timeout` corto y métricas de `pending`** son todavía más importantes: la cola puede crecer mucho más rápido.
- **Limita la concurrencia antes de llegar al pool** en las operaciones pesadas, con un *bulkhead* de Resilience4J o un `Semaphore`, para rechazar pronto con un 503 en lugar de dejar miles de hilos esperando:

```java
@Component
public class LimitadorInformes {

    // Como mucho 4 informes pesados a la vez, para dejar conexiones al tráfico normal
    private final Semaphore permisos = new Semaphore(4);

    public <T> T ejecutar(Supplier<T> informe) {
        if (!permisos.tryAcquire()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Demasiados informes en curso");
        }
        try {
            return informe.get();
        } finally {
            permisos.release();
        }
    }
}
```

Las versiones antiguas de algunos drivers JDBC usaban bloques `synchronized` que "anclaban" el hilo virtual a su hilo portador mientras esperaban la red. Desde Java 24 ([JEP 491](https://openjdk.org/jeps/491)) eso ya no ocurre, así que con Java 25 y drivers actuales puedes combinar Virtual Threads y HikariCP sin ese problema.

## Dos pools en la misma aplicación: OLTP e informes

El wiki de HikariCP sugiere otra técnica útil cuando conviven transacciones muy cortas y consultas largas (informes, exportaciones, procesos *batch*): **usar dos pools separados**. Así, un informe de 40 segundos nunca ocupa las conexiones que necesitan las peticiones de los usuarios, y puedes apuntar el segundo pool a una réplica de lectura.

```java
@Configuration(proxyBeanMethods = false)
public class InformesDataSourceConfig {

    // defaultCandidate = false: no sustituye al DataSource principal autoconfigurado,
    // que sigue usándose para JPA y las transacciones normales
    @Bean(defaultCandidate = false)
    @Qualifier("informes")
    @ConfigurationProperties("app.datasource.informes")
    public HikariDataSource informesDataSource() {
        return DataSourceBuilder.create().type(HikariDataSource.class).build();
    }

    @Bean
    @Qualifier("informes")
    public JdbcClient informesJdbcClient(@Qualifier("informes") DataSource dataSource) {
        return JdbcClient.create(dataSource);
    }
}
```

```yaml
app:
  datasource:
    informes:
      jdbc-url: jdbc:postgresql://db-replica:5432/pedidos?ApplicationName=pedidos-informes
      username: ${DB_REPORTS_USER}
      password: ${DB_REPORTS_PASSWORD}
      pool-name: informes-pool
      maximum-pool-size: 3          # pocas conexiones: los informes esperan, los usuarios no
      connection-timeout: 60000     # aquí sí podemos esperar más
      read-only: true
```

Fíjate en que, al enlazar las propiedades directamente sobre `HikariDataSource`, la URL se llama `jdbc-url` (el nombre de la propiedad de HikariCP) y no `url`. Es el error más común al configurar un segundo *datasource*. Si en lugar de separar por tipo de carga necesitas un pool por cliente, el problema es otro: las estrategias de multi-tenant (base de datos, esquema o columna por cliente).

## Riesgos y trade-offs

- **Pool grande**: más conexiones no significan más rendimiento. Más allá de unas pocas veces los núcleos de la base de datos, aumentan la contención y la latencia de todas las consultas, y consumes memoria en el servidor (en PostgreSQL, cada conexión es un proceso).
- **Pool pequeño**: protege la base de datos pero convierte cualquier transacción lenta en cola. Solo es seguro con transacciones cortas y métricas de `pending` vigiladas.
- **`connection-timeout` corto**: falla rápido y protege los hilos, pero convierte picos breves en errores visibles; combínalo con reintentos con *backoff* en el cliente.
- **`leak-detection-threshold` bajo**: da visibilidad, pero un umbral por debajo de tus transacciones legítimas genera ruido en los logs.
- **Pooler externo (PgBouncer)**: permite muchas más réplicas, pero en modo transacción limita funciones de sesión (variables `SET`, *advisory locks* de sesión, algunos usos de sentencias preparadas). Pruébalo antes de adoptarlo.

## ¿Cuándo ajustar HikariCP y cuándo dejar los valores por defecto?

Los valores por defecto de HikariCP son buenos para un servicio pequeño con una sola instancia y transacciones cortas. Revisa la configuración **siempre** que vayas a desplegar varias réplicas o un autoescalado, actives Virtual Threads, pongas un balanceador, proxy o cortafuegos con timeouts entre la aplicación y la base de datos, o mezcles tráfico interactivo con informes y procesos *batch*.

No lo toques "por si acaso" ni como primera reacción a un pico de latencia: antes de cambiar el tamaño del pool, mira `hikaricp.connections.usage` y `pg_stat_activity`. En nueve de cada diez casos el problema está en la duración de las transacciones, y subir el pool solo lo esconde un tiempo.

## Buenas prácticas

- **Pool fijo**: define `maximum-pool-size` y deja `minimum-idle` sin configurar.
- **Calcula el tamaño desde la base de datos**: presupuesto de `max_connections` dividido entre las réplicas máximas, no "lo que parezca".
- **Transacciones cortas**: nada de HTTP, correo ni ficheros dentro de `@Transactional`.
- **`spring.jpa.open-in-view: false`** en todas las APIs.
- **`connection-timeout` de pocos segundos** para fallar rápido.
- **`max-lifetime` por debajo del límite de la infraestructura** y `keepalive-time` activo.
- **`leak-detection-threshold`** por encima de tu transacción legítima más larga.
- **Nombra el pool** (`pool-name`) y la aplicación (`ApplicationName` en la URL) para leer métricas y `pg_stat_activity` sin adivinar.
- **Alertas sobre `pending` y `timeout`**, no solo sobre errores HTTP.
- **Separa pools** para cargas largas y, con Virtual Threads, limita la concurrencia antes del pool.

## Preguntas frecuentes

### ¿Qué es HikariCP en Spring Boot?

HikariCP es el pool de conexiones JDBC que Spring Boot usa por defecto. Mantiene un conjunto acotado de conexiones abiertas a la base de datos y las presta a cada transacción, evitando el coste de abrir una conexión por consulta y limitando la concurrencia contra la base de datos. Viene incluido en `spring-boot-starter-data-jpa` y `spring-boot-starter-jdbc`, y se configura con `spring.datasource.hikari.*`.

### ¿Cuál es el tamaño ideal de maximum-pool-size?

No hay un número universal, pero suele ser menor de lo que se piensa. Como punto de partida, el total de conexiones activas útiles es aproximadamente `(núcleos de la BD * 2) + discos efectivos`, y ese total se reparte entre todas las réplicas de tu aplicación. Ajusta después con la ley de Little (transacciones por segundo por duración media) y con la métrica `hikaricp.connections.pending`.

### ¿Cómo soluciono "Connection is not available, request timed out after 30000ms"?

El error indica que ningún hilo devolvió una conexión en 30 segundos. Antes de subir el pool, busca transacciones largas: llamadas HTTP dentro de `@Transactional`, `open-in-view` activado, consultas lentas o bloqueadas y fugas de conexiones. Activa `leak-detection-threshold`, revisa `pg_stat_activity` y las métricas `usage` y `pending`. Solo si las transacciones ya son cortas y la base de datos tiene margen, aumenta `maximum-pool-size`.

### ¿Qué valor debo poner en max-lifetime?

Unos segundos o minutos menos que cualquier límite de vida o de inactividad que impongan la base de datos, el balanceador, el cortafuegos o el proxy que hay entre medias. El valor por defecto es 30 minutos; si tu infraestructura corta conexiones a los 30 minutos, usa por ejemplo 25. Complementa con `keepalive-time` para las conexiones que pasan mucho tiempo ociosas.

### ¿Cómo veo las métricas de HikariCP en Spring Boot?

Añade Spring Boot Actuator y Micrometer: Spring Boot registra automáticamente métricas como `hikaricp.connections.active`, `idle`, `pending`, `timeout`, `acquire` y `usage`, etiquetadas con el nombre del pool. Puedes consultarlas en `/actuator/metrics` o exponerlas a Prometheus con `micrometer-registry-prometheus` y el endpoint `/actuator/prometheus`.

### ¿Los Virtual Threads hacen innecesario el pool de conexiones?

No. Los Virtual Threads eliminan el límite de hilos del servidor, pero la base de datos sigue aceptando un número limitado de conexiones, y HikariCP sigue siendo quien las reparte. De hecho, con Virtual Threads el pool pasa a ser el único limitador de concurrencia, así que conviene un `connection-timeout` corto, vigilar las conexiones pendientes y limitar las operaciones pesadas antes de que lleguen al pool.

## Conclusión

HikariCP en Spring Boot funciona tan bien de serie que es fácil olvidar que existe, hasta que el pool se agota en producción. Lo importante no es memorizar propiedades, sino entender el modelo: un número pequeño y fijo de conexiones que se prestan durante cada transacción, una cola de espera con un timeout y una base de datos que solo puede hacer bien unas pocas cosas a la vez. Con eso en mente, la mayoría de los problemas se resuelven acortando transacciones y desactivando `open-in-view`, no subiendo `maximum-pool-size`.

El resto es hacer las cuentas y medir: calcular el tamaño de cada pool a partir del presupuesto de `max_connections` y las réplicas máximas, alinear `max-lifetime` y `keepalive-time` con los timeouts de tu infraestructura, activar la detección de fugas y alertar sobre conexiones pendientes y timeouts. Con esa configuración, el próximo lunes a las nueve tu aplicación seguirá respondiendo, y si algo se tuerce, las métricas te dirán exactamente dónde.
