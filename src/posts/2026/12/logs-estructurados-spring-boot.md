---
titulo: "Logs estructurados en Spring Boot: logs en JSON con ECS, Logstash y GELF sin librerías externas"
seoTitulo: "Logs estructurados en Spring Boot: JSON con ECS y Logstash"
fecha: "2026-12-10"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Logs estructurados en Spring Boot 4: logs JSON con ECS o Logstash, traceId y MDC, enmascarado de datos sensibles, stack traces, tests y Kubernetes."
imagenPortada: "https://i.imgur.com/So95kfC.png"
etiquetas: ["Spring Boot", "Observability", "Java", "Backend", "Kubernetes", "Best Practices", "DevOps"]
categoria: "tech"
keywords: "logs estructurados spring boot, logging estructurado spring boot, structured logging spring boot, logs json spring boot, logging.structured.format.console, formato ecs spring boot, elastic common schema spring boot, logstash json spring boot, gelf spring boot, mdc spring boot, traceid en logs spring boot, addkeyvalue slf4j, enmascarar datos sensibles logs spring boot, structuredloggingjsonmemberscustomizer, structuredlogformatter, logstash-logback-encoder vs spring boot, logs json kubernetes loki, spring boot 4 logging"
---

# Logs estructurados en Spring Boot: logs en JSON con ECS, Logstash y GELF sin librerías externas

Son las tres de la madrugada y un cliente no puede pagar. Abres Kibana o Grafana, buscas el número de pedido y encuentras una línea que dice `Pedido 4812 confirmado`… y nada más. Para saber qué pasó después tienes que adivinar en qué pod corrió la petición, copiar la hora, filtrar por el nombre del hilo y rezar para que nadie haya cambiado el formato del mensaje desde la última vez que escribiste la expresión regular que lo parsea. Los logs están ahí, pero no son **consultables**.

Los **logs estructurados en Spring Boot** resuelven exactamente eso: en lugar de una frase pensada para humanos, cada evento se escribe como un objeto JSON con campos con nombre (`service.name`, `log.level`, `traceId`, `pedidoId`…) que cualquier plataforma de logs indexa sin configuración extra. Desde Spring Boot 3.4 no necesitas `logstash-logback-encoder` ni un `logback-spring.xml` de cuarenta líneas: basta una propiedad. En esta guía vamos más allá de esa propiedad: veremos qué formato elegir, cómo tener texto legible en local y JSON en producción, cómo añadir `traceId` y contexto de negocio con MDC, cómo enmascarar datos sensibles, cómo recortar los *stack traces*, cómo probarlo y cómo llevarlo a Kubernetes. Todo con **Spring Boot 4.2 y Java 25**.

## ¿Qué son los logs estructurados?

**Los logs estructurados son registros escritos en un formato legible por máquinas, normalmente una línea JSON por evento, en el que cada dato (marca de tiempo, nivel, servicio, mensaje, identificadores de negocio y de traza) va en su propio campo con nombre. Así se pueden filtrar, agregar y correlacionar sin parsear texto libre.**

Compara la misma línea en los dos mundos:

![Comparación entre un log de texto plano que hay que parsear con regex y un log estructurado en JSON con formato ECS en Spring Boot, con campos como service.name, traceId y pedidoId listos para filtrar](/diagrams/2026/12/logs-estructurados-spring-boot/log-texto-vs-json-ecs.webp)

Con el log de texto, para responder a "¿qué errores tuvo el pedido 4812?" necesitas un patrón que extraiga el número del mensaje, y ese patrón se rompe el día que alguien escribe `Pedido #4812 confirmado`. Con el log estructurado, la consulta es `pedidoId = 4812 AND log.level = ERROR` y funciona siempre, porque **el contrato es el nombre del campo, no la redacción del mensaje**. Ya contamos en [observabilidad en microservicios](/2026/07/observabilidad-microservicios) por qué los logs estructurados son el primer pilar de la observabilidad; aquí nos centramos en cómo implementarlos bien en Spring Boot.

## Logs en JSON con Spring Boot: una sola propiedad

Spring Boot incluye soporte nativo de **structured logging** para Logback y Log4j2 desde la versión 3.4, y en Spring Boot 4 es la forma recomendada de producir logs JSON. No hace falta añadir dependencias: `spring-boot-starter` ya trae Logback y los formateadores.

```yaml
# src/main/resources/application.yaml
spring:
  application:
    name: pedidos          # se usa como service.name en ECS y como host en GELF
    version: 1.8.0         # se usa como service.version

logging:
  structured:
    format:
      console: ecs         # ecs | logstash | gelf | nombre de una clase propia
```

Arranca la aplicación y la consola pasa de las líneas coloreadas de siempre a algo así (una sola línea por evento; aquí lo formateo para que se lea):

```json
{
  "@timestamp": "2026-12-09T15:02:11.482931Z",
  "log": { "level": "INFO", "logger": "com.ejemplo.pedidos.PedidoService" },
  "process": { "pid": 1, "thread": { "name": "tomcat-handler-12" } },
  "service": { "name": "pedidos", "version": "1.8.0" },
  "message": "Pedido confirmado",
  "ecs": { "version": "8.11" }
}
```

Las propiedades `logging.structured.format.console` y `logging.structured.format.file` son independientes, de modo que puedes tener JSON en la consola, en el fichero o en ambos. Para el fichero necesitas además `logging.file.name` (o `logging.file.path`):

```yaml
logging:
  file:
    name: /var/log/pedidos/app.json
  structured:
    format:
      file: ecs            # JSON solo en el fichero; la consola sigue en texto legible
```

## ECS vs Logstash vs GELF: ¿qué formato elegir?

Spring Boot trae tres formatos JSON listos para usar. Los tres incluyen marca de tiempo, nivel, logger, hilo, mensaje, el contenido del MDC y los pares clave-valor; cambian los nombres y la forma de los campos:

| Formato | Valor | Forma del JSON | Ideal para |
|---|---|---|---|
| **Elastic Common Schema** | `ecs` | Anidado: `log.level`, `service.name`, `process.thread.name` | Elasticsearch, Kibana, OpenSearch, y como esquema común entre equipos |
| **Logstash** | `logstash` | Plano: `level`, `logger_name`, `thread_name`, `@version` | Loki, Datadog, herramientas que ya esperan el formato de `logstash-logback-encoder` |
| **Graylog Extended Log Format** | `gelf` | GELF 1.1: `short_message`, `level` numérico syslog, campos extra con `_` | Graylog |

Mi recomendación por defecto es **ECS**: es un esquema documentado y versionado ([Elastic Common Schema](https://www.elastic.co/docs/reference/ecs)), separa bien los metadatos del servicio y tiene nombres que no chocan con tus campos de negocio. Elige **Logstash** si migras desde `logstash-logback-encoder` y tienes dashboards o alertas que dependen de `level` y `logger_name`, o si prefieres un JSON plano. Elige **GELF** solo si tu destino es Graylog.

ECS permite además describir el servicio, algo muy útil cuando varios entornos escriben en el mismo índice:

```yaml
logging:
  structured:
    format:
      console: ecs
    ecs:
      service:
        name: pedidos                      # por defecto, spring.application.name
        version: ${APP_VERSION:dev}        # por defecto, spring.application.version
        environment: ${APP_ENV:local}      # produccion, staging…
        node-name: ${HOSTNAME:local}       # en Kubernetes, el nombre del pod
```

## Texto legible en local y JSON en producción

Leer JSON en la terminal mientras desarrollas es incómodo, y nadie quiere renunciar a los colores del formato de siempre. La solución es activar el formato estructurado **solo donde lo consume una máquina**. Hay dos formas igual de válidas.

Con perfiles de Spring, dejando `application.yaml` sin formato estructurado y activándolo en el perfil de producción:

```yaml
# src/main/resources/application-prod.yaml
logging:
  structured:
    format:
      console: ecs
```

O, mejor aún en contenedores, con una variable de entorno gracias al *relaxed binding* de Spring Boot. La imagen es la misma en todos los entornos y es el despliegue el que decide el formato, como recomienda la metodología Twelve-Factor App:

```yaml
# Fragmento del Deployment de Kubernetes
env:
  - name: LOGGING_STRUCTURED_FORMAT_CONSOLE
    value: "ecs"
  - name: LOGGING_STRUCTURED_ECS_SERVICE_ENVIRONMENT
    value: "produccion"
```

Si usas Docker Compose en local y quieres probar exactamente lo que verá tu plataforma de logs, basta con poner esa misma variable en el servicio.

## Añadir contexto: MDC y pares clave-valor

Un JSON con nivel y mensaje ya es mejor que texto, pero el valor real aparece cuando cada línea lleva **el contexto que necesitas para buscarla**: quién, qué entidad, qué petición. Los tres formatos de Spring Boot añaden automáticamente al JSON todo lo que haya en el **MDC** (*Mapped Diagnostic Context*) y los pares clave-valor de la API fluida de SLF4J. La imagen resume de dónde sale cada campo:

![Diagrama de cómo se construye un log estructurado en Spring Boot: application.yaml aporta service.name, Micrometer Tracing aporta traceId y spanId, un filtro HTTP aporta requestId al MDC y el código añade addKeyValue; todo pasa por StructuredLogFormatter y un customizer que enmascara datos sensibles antes de salir por stdout](/diagrams/2026/12/logs-estructurados-spring-boot/origen-campos-log-estructurado-spring-boot.webp)

### Pares clave-valor con la API fluida de SLF4J

Para datos que pertenecen a **un evento concreto**, usa `addKeyValue`. Es más explícito que meterlo en el mensaje y no deja basura en el MDC:

```java
@Service
@RequiredArgsConstructor
public class PedidoService {

    private static final Logger log = LoggerFactory.getLogger(PedidoService.class);

    private final PedidoRepository pedidos;

    @Transactional
    public Pedido confirmar(long pedidoId) {
        Pedido pedido = pedidos.findById(pedidoId).orElseThrow();
        pedido.confirmar();

        // Cada addKeyValue se convierte en un campo del JSON: "pedidoId": 4812, "total": 129.90
        log.atInfo()
           .addKeyValue("pedidoId", pedido.getId())
           .addKeyValue("total", pedido.getTotal())
           .addKeyValue("lineas", pedido.getLineas().size())
           .log("Pedido confirmado");

        return pedido;
    }
}
```

Fíjate en que el mensaje es fijo (`"Pedido confirmado"`) y los datos variables van en campos. Eso permite agrupar por mensaje en tu plataforma de logs ("¿cuántos *Pedido confirmado* hubo por minuto?") sin que cada línea sea distinta.

### MDC para el contexto de toda la petición

Para datos que deben aparecer en **todas las líneas** de una petición (un identificador de petición, el cliente o el *tenant*), el sitio es el MDC. Un filtro de servlet lo rellena al entrar y lo limpia al salir:

```java
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ContextoLogFilter extends OncePerRequestFilter {

    private static final String CABECERA = "X-Request-Id";

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        // Reutiliza el id que manda el gateway o genera uno nuevo
        String requestId = Optional.ofNullable(request.getHeader(CABECERA))
                .filter(id -> !id.isBlank() && id.length() <= 64)
                .orElseGet(() -> UUID.randomUUID().toString());

        MDC.put("requestId", requestId);
        response.setHeader(CABECERA, requestId);
        try {
            chain.doFilter(request, response);
        } finally {
            // Imprescindible: los hilos del pool se reutilizan y el MDC "se filtraría" a otra petición
            MDC.remove("requestId");
        }
    }
}
```

A partir de ahí, cualquier `log.info(...)` de cualquier capa sale con `"requestId": "..."` sin que el código de negocio lo sepa. Es el mismo patrón que usamos para el `tenantId` en el artículo sobre multi-tenant con Spring Boot. Dos reglas para no equivocarse: limpia siempre en un `finally`, y valida lo que viene de cabeceras externas (longitud, formato) antes de meterlo en tus logs.

### El MDC no viaja solo a otros hilos

El MDC vive en un `ThreadLocal`. Con Virtual Threads no hay problema mientras la petición se ejecute en su propio hilo virtual, pero si delegas trabajo con `@Async` o un `Executor`, el hilo de destino no tiene tu MDC y esas líneas saldrán sin `requestId`. Spring Boot aplica automáticamente un bean `TaskDecorator` al ejecutor que autoconfigura, así que basta con uno que copie el contexto:

```java
@Configuration(proxyBeanMethods = false)
public class MdcAsyncConfig {

    @Bean
    TaskDecorator mdcTaskDecorator() {
        return tarea -> {
            // Se ejecuta en el hilo que lanza la tarea: capturamos su MDC
            Map<String, String> contexto = MDC.getCopyOfContextMap();
            return () -> {
                // Se ejecuta en el hilo del pool: restauramos el MDC y lo limpiamos al terminar
                if (contexto != null) {
                    MDC.setContextMap(contexto);
                }
                try {
                    tarea.run();
                } finally {
                    MDC.clear();
                }
            };
        };
    }
}
```

## traceId y spanId en los logs JSON

Si tu aplicación tiene trazas distribuidas con Micrometer Tracing (por ejemplo con `spring-boot-starter-opentelemetry`, como vimos en [OpenTelemetry con Spring Boot](/2026/10/opentelemetry-spring-boot)), Micrometer escribe el `traceId` y el `spanId` de la petición en el MDC. Y como los formatos estructurados vuelcan el MDC completo, **los logs JSON incluyen esos dos campos sin configuración adicional**:

```json
{
  "@timestamp": "2026-12-09T15:02:11.482931Z",
  "log": { "level": "ERROR", "logger": "com.ejemplo.pedidos.PagoClient" },
  "service": { "name": "pedidos", "version": "1.8.0", "environment": "produccion" },
  "message": "El servicio de pagos no respondió",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "spanId": "00f067aa0ba902b7",
  "requestId": "6f1c2a9e-3b0d-4a54-9c1e-2b8f0d5e7a11",
  "pedidoId": 4812,
  "ecs": { "version": "8.11" }
}
```

Esto es lo que convierte los logs en algo realmente útil: desde una traza lenta en Grafana Tempo o Jaeger saltas a todas las líneas de log con ese `traceId`, en todos los servicios que tocó la petición. Si tu plataforma espera otros nombres, la [documentación de tracing de Spring Boot](https://docs.spring.io/spring-boot/4.2/reference/actuator/tracing.html) permite cambiarlos con `management.tracing.mdc.trace-id-key` y `management.tracing.mdc.span-id-key`.

Un detalle frecuente en las preguntas de Stack Overflow: si ves `traceId` en los logs de las peticiones HTTP pero no en los de un `@Scheduled` o un consumidor de mensajes, no es un fallo del formato. Simplemente no hay una observación activa en ese hilo; envuelve ese trabajo con `@Observed` o con un `Observation` explícito para que exista una traza.

## Personalizar el JSON: incluir, excluir, renombrar y añadir campos

Para los ajustes habituales no hace falta código. Las propiedades `logging.structured.json.*` permiten quitar campos, renombrarlos y añadir campos fijos:

```yaml
logging:
  structured:
    format:
      console: ecs
    json:
      exclude: process.pid,ecs.version   # ruido que no aporta en Kubernetes
      rename:
        process.thread.name: hilo        # si tu plataforma ya usa otro nombre
      add:
        equipo: checkout                 # campo fijo en todas las líneas
        region: ${CLOUD_REGION:local}
```

Las rutas usan la notación con puntos del JSON resultante (`process.thread.name`), así que comprueba primero la salida real de tu formato antes de escribir los filtros. También existe `logging.structured.json.include`, que funciona como lista blanca: útil si quieres un JSON mínimo y controlado.

## Enmascarar datos sensibles en los logs

Tarde o temprano alguien escribirá `log.atInfo().addKeyValue("email", cliente.getEmail())` o meterá el número de tarjeta en el MDC "solo para depurar". Los logs se replican, se guardan meses y los leen más personas que tu base de datos, así que un dato personal en un log es una fuga de datos con otro nombre. La guía de [OWASP sobre logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) es clara: contraseñas, tokens, datos de tarjeta y datos personales no deben registrarse.

La primera defensa es no escribirlos. La segunda, una red de seguridad en el propio formateador: un `StructuredLoggingJsonMembersCustomizer` que reemplace el valor de ciertos campos antes de escribir el JSON, venga de donde venga (MDC, `addKeyValue` o un campo añadido):

```java
package com.ejemplo.logging;

import java.util.Set;

import org.springframework.boot.json.JsonWriter;
import org.springframework.boot.logging.structured.StructuredLoggingJsonMembersCustomizer;

public class EnmascararDatosSensibles implements StructuredLoggingJsonMembersCustomizer<Object> {

    // Nombres de campo que nunca deben salir en claro (en minúsculas)
    private static final Set<String> SENSIBLES = Set.of(
            "email", "password", "token", "authorization", "tarjeta", "documento");

    @Override
    public void customize(JsonWriter.Members<Object> members) {
        members.applyingValueProcessor(
                JsonWriter.ValueProcessor.<Object>of(valor -> "****")
                        .whenHasPath(ruta -> ruta.name() != null
                                && SENSIBLES.contains(ruta.name().toLowerCase())));
    }
}
```

Se registra con una propiedad (también se puede declarar en `META-INF/spring.factories`):

```yaml
logging:
  structured:
    json:
      customizer: com.ejemplo.logging.EnmascararDatosSensibles
```

Este enfoque tiene un límite importante: **enmascara campos, no texto libre**. Si alguien escribe `log.info("Login de {}", email)`, el correo queda dentro de `message` y ningún procesador por nombre de campo lo detecta. Por eso la regla de equipo debe ser "los datos variables van en `addKeyValue`, nunca interpolados en el mensaje": además de buscar mejor, así el enmascarado funciona. Para casos extremos puedes aplicar un `ValueProcessor` con expresiones regulares sobre `message`, pero hazlo con cuidado: se ejecuta en cada línea de log.

Un beneficio de seguridad que se suele pasar por alto: como cada evento se serializa como JSON con escapado correcto, un atacante que meta saltos de línea en un parámetro no puede **inyectar líneas falsas** en tus logs (*log injection*), algo que sí ocurre con los formatos de texto plano.

## Excepciones y stack traces en JSON

Cuando registras una excepción, el formato estructurado la incluye completa dentro del JSON (en ECS, en los campos `error.*`). Es justo lo que quieres, hasta que una excepción de Hibernate envuelta en tres capas de proxies genera una línea de 40 KB que tu agente de logs trunca o tu proveedor cobra a precio de oro. Spring Boot permite recortarla sin perder lo importante:

```yaml
logging:
  structured:
    json:
      stacktrace:
        root: first                  # la causa raíz primero: lo que de verdad te interesa
        max-length: 8192             # límite de caracteres del stack trace
        max-throwable-depth: 40      # marcos por stack trace
        include-common-frames: false # quita los marcos repetidos con la excepción envolvente
        include-hashes: true         # hash estable para agrupar errores iguales
```

`include-hashes` merece una mención: añade un *hash* del stack trace que es el mismo para el mismo error, así puedes contar cuántas veces ha ocurrido "este" fallo concreto y alertar sobre errores nuevos sin depender del texto del mensaje. Combínalo con un manejo de errores centralizado, como el de [manejo de excepciones en Spring Boot](/2026/06/spring-exception-handling), para que cada excepción se registre **una sola vez** y en el sitio correcto, no en cada capa que la relanza.

## Un formato propio con StructuredLogFormatter

Si tu plataforma exige un esquema que no es ECS, Logstash ni GELF, puedes escribir tu propio formateador implementando `StructuredLogFormatter`. Spring Boot incluye `JsonWriter`, un escritor JSON ligero sin dependencias, pensado justo para esto:

```java
package com.ejemplo.logging;

import ch.qos.logback.classic.spi.ILoggingEvent;
import org.springframework.boot.json.JsonWriter;
import org.springframework.boot.logging.structured.StructuredLogFormatter;

public class FormatoPlataforma implements StructuredLogFormatter<ILoggingEvent> {

    private final JsonWriter<ILoggingEvent> writer = JsonWriter.<ILoggingEvent>of(members -> {
        members.add("ts", ILoggingEvent::getInstant);
        members.add("severity", evento -> evento.getLevel().toString());
        members.add("logger", ILoggingEvent::getLoggerName);
        members.add("msg", ILoggingEvent::getFormattedMessage);
        members.addMapEntries(ILoggingEvent::getMDCPropertyMap); // traceId, requestId…
    }).withNewLineAtEnd();

    @Override
    public String format(ILoggingEvent evento) {
        return writer.writeToString(evento);
    }
}
```

```yaml
logging:
  structured:
    format:
      console: com.ejemplo.logging.FormatoPlataforma
```

Antes de escribir uno, pregúntate si no te basta con ECS más `rename` y `add`. Un formato propio es código que mantener, y lo más probable es que acabes reimplementando el manejo de excepciones y pares clave-valor que ya hacen bien los formatos incluidos.

## ¿Y si ya tengo un logback-spring.xml?

Si tu proyecto tiene una configuración de Logback personalizada, las propiedades `logging.structured.*` no se aplican solas: Spring Boot expone el formato elegido en las propiedades de sistema `CONSOLE_LOG_STRUCTURED_FORMAT` y `FILE_LOG_STRUCTURED_FORMAT`, y tienes que usarlas desde tu encoder:

```xml
<!-- src/main/resources/logback-spring.xml -->
<configuration>
    <include resource="org/springframework/boot/logging/logback/defaults.xml"/>

    <appender name="CONSOLE" class="ch.qos.logback.core.ConsoleAppender">
        <encoder class="org.springframework.boot.logging.logback.StructuredLogEncoder">
            <format>${CONSOLE_LOG_STRUCTURED_FORMAT}</format>
            <charset>${CONSOLE_LOG_CHARSET}</charset>
        </encoder>
    </appender>

    <root level="INFO">
        <appender-ref ref="CONSOLE"/>
    </root>
</configuration>
```

En muchos proyectos el `logback-spring.xml` existía solo para producir JSON con `logstash-logback-encoder`. En ese caso, lo más limpio es **borrarlo**, quitar la dependencia y usar `logging.structured.format.console=logstash`, que produce los mismos nombres de campo principales (`@timestamp`, `level`, `logger_name`, `thread_name`, `message`). Revisa antes tus dashboards: los campos avanzados del encoder (proveedores personalizados, argumentos estructurados con `StructuredArguments`) no tienen equivalente exacto.

## Logs estructurados en Kubernetes

En Kubernetes la regla es sencilla: **escribe JSON en la salida estándar y no en ficheros**. El *runtime* de contenedores guarda la salida de cada pod en el nodo, un agente desplegado como DaemonSet (Fluent Bit, Grafana Alloy o el OpenTelemetry Collector) la recoge y la envía a Loki, Elasticsearch o el servicio de tu proveedor. Con JSON, el agente no necesita expresiones regulares de parseo ni reglas multilínea para unir los stack traces, que es la fuente de problemas más común con los logs de texto.

![Arquitectura de logs JSON de Spring Boot en Kubernetes: pods que escriben JSON en stdout, ficheros del nodo en /var/log/containers, un agente DaemonSet como Fluent Bit, Alloy u OTel Collector, almacenamiento en Loki o Elasticsearch y búsqueda por traceId en Grafana o Kibana](/diagrams/2026/12/logs-estructurados-spring-boot/logs-json-kubernetes-pipeline.webp)

Con Loki, por ejemplo, el parser `json` de LogQL convierte los campos en etiquetas de consulta (los campos anidados de ECS se aplanan con guion bajo, así que `log.level` pasa a ser `log_level`):

```text
{namespace="tienda", app="pedidos"} | json | log_level="ERROR" | pedidoId="4812"
```

Dos detalles operativos. Primero, no actives a la vez el JSON en consola y en fichero dentro del contenedor: duplicas E/S y el fichero se pierde con el pod. Segundo, si el pod se reinicia en bucle, `kubectl logs --previous` sigue funcionando igual con JSON; para leerlo cómodamente en la terminal, pásalo por `jq`:

```bash
# Solo errores del último pod caído, con los campos que importan
kubectl logs deploy/pedidos --previous \
  | jq -r 'select(.log.level == "ERROR") | [."@timestamp", .traceId, .message] | @tsv'
```

Si vienes de [desplegar Spring Boot en Kubernetes](/2026/10/spring-boot-kubernetes), añade `LOGGING_STRUCTURED_FORMAT_CONSOLE` y el nombre del pod como `node-name` al mismo Deployment donde configuraste las *probes*.

## Probar que los logs salen como esperas

Los logs estructurados son un contrato con tu plataforma de observabilidad y con las alertas que dependen de ellos, así que merece la pena tener una prueba que falle si alguien cambia el formato o rompe el MDC. `OutputCaptureExtension`, de `spring-boot-test`, captura la salida de la consola:

```java
@SpringBootTest(properties = "logging.structured.format.console=logstash")
@ExtendWith(OutputCaptureExtension.class)
class PedidoServiceLogTest {

    @Autowired
    PedidoService pedidoService;

    @Test
    void registraLaConfirmacionComoJsonConElIdDelPedido(CapturedOutput salida) {
        pedidoService.confirmar(4812L); // pedido cargado con datos de prueba (Testcontainers, @Sql…)

        assertThat(salida.getOut())
                .contains("\"message\":\"Pedido confirmado\"")
                .contains("\"pedidoId\":")
                .doesNotContain("@ejemplo.com"); // ningún correo en claro
    }
}
```

Es un test barato que protege dos cosas que nadie revisa en un *code review*: que los campos de negocio siguen ahí y que el enmascarado funciona.

## Riesgos y trade-offs

- **Volumen y coste**: el JSON ocupa más que el texto, normalmente entre un 30 % y un 100 % más por línea según cuántos campos añadas. En plataformas que cobran por GB ingerido se nota. Compensa excluyendo campos inútiles y bajando el nivel de logs ruidosos, no renunciando a la estructura.
- **Legibilidad en local**: el JSON es incómodo para humanos. Por eso conviene limitarlo a los entornos donde lo consume una máquina.
- **Cardinalidad de campos**: cada clave nueva puede convertirse en un campo indexado. Meter en el MDC valores con claves dinámicas (`"pedido-4812": ...`) revienta el *mapping* de Elasticsearch. Las **claves** deben ser fijas; los **valores**, variables.
- **Datos sensibles**: más contexto significa más riesgo de registrar lo que no debes. El enmascarado es una red, no un permiso.
- **Formato propio**: flexibilidad total a cambio de mantener un código que corre en cada línea de log de tu sistema.

## ¿Cuándo usar logs estructurados y cuándo no?

Usa logs estructurados en cualquier servicio que se despliegue en contenedores o en la nube y cuyos logs acaben en una plataforma centralizada (Loki, Elasticsearch, Datadog, CloudWatch, Google Cloud Logging…). En arquitecturas de microservicios no es opcional: sin un `traceId` en un campo consultable, seguir una petición entre cinco servicios es inviable.

Puedes quedarte con el texto plano en herramientas de línea de comandos, scripts internos o aplicaciones de escritorio cuyos logs solo lee una persona en su terminal, y en tu entorno de desarrollo local. Incluso ahí, escribir los datos variables con `addKeyValue` en lugar de interpolarlos en el mensaje te deja preparado para activar el JSON el día que lo necesites cambiando una sola propiedad.

## Buenas prácticas

- **Activa el JSON por entorno**, con una variable de entorno en el despliegue, y deja texto legible en local.
- **ECS por defecto**; Logstash si migras desde `logstash-logback-encoder` o prefieres JSON plano.
- **Mensajes fijos, datos en campos**: `addKeyValue("pedidoId", id)` en lugar de `"Pedido " + id`.
- **MDC para el contexto de la petición** (`requestId`, `tenantId`), siempre limpiado en un `finally` y propagado a los hilos asíncronos.
- **traceId en todos los servicios** con Micrometer Tracing, para saltar de trazas a logs.
- **Claves fijas y en un solo idioma** acordado por todos los equipos (`pedidoId`, no `orderId` en un servicio y `idPedido` en otro).
- **Enmascara por nombre de campo** con un customizer y prohíbe interpolar datos personales en el mensaje.
- **Recorta los stack traces** con `root: first` e `include-hashes: true`, y registra cada excepción una sola vez.
- **JSON a stdout** en Kubernetes; nada de ficheros dentro del contenedor.
- **Un test de contrato** que compruebe los campos clave y la ausencia de datos sensibles.

## Preguntas frecuentes

### ¿Cómo activo los logs en formato JSON en Spring Boot?

Desde Spring Boot 3.4 basta con la propiedad `logging.structured.format.console` (o `logging.structured.format.file` para el fichero) con el valor `ecs`, `logstash` o `gelf`. No hace falta ninguna dependencia adicional ni un `logback-spring.xml`. Si ya tienes una configuración de Logback propia, debes usar el `StructuredLogEncoder` de Spring Boot leyendo la propiedad de sistema `CONSOLE_LOG_STRUCTURED_FORMAT`.

### ¿Qué diferencia hay entre los formatos ECS, Logstash y GELF?

Los tres son JSON y contienen la misma información básica, pero con distinto esquema. ECS (Elastic Common Schema) usa campos anidados como `log.level` y `service.name` y es el más completo; Logstash usa un JSON plano con `level` y `logger_name`, compatible con `logstash-logback-encoder`; GELF es el formato nativo de Graylog. Elige según la plataforma que recibe los logs; si no tienes una preferencia, ECS es una buena opción por defecto.

### ¿Cómo añado el traceId a los logs de Spring Boot?

Añade trazas distribuidas con Micrometer Tracing, por ejemplo con `spring-boot-starter-opentelemetry`. Micrometer coloca `traceId` y `spanId` en el MDC de cada petición y los formatos estructurados de Spring Boot vuelcan el MDC completo en el JSON, así que aparecen automáticamente como campos. Los nombres se pueden cambiar con `management.tracing.mdc.trace-id-key` y `management.tracing.mdc.span-id-key`.

### ¿Necesito logstash-logback-encoder en Spring Boot 4?

En la mayoría de los casos, no. El soporte nativo de logs estructurados cubre los formatos habituales, el MDC, los pares clave-valor, el recorte de stack traces y la personalización de campos. `logstash-logback-encoder` sigue teniendo sentido si dependes de funciones avanzadas suyas, como proveedores de campos personalizados, `StructuredArguments` o appenders TCP hacia Logstash.

### ¿Cómo oculto datos sensibles en los logs JSON?

Implementa un `StructuredLoggingJsonMembersCustomizer` que aplique un `JsonWriter.ValueProcessor` a los campos con nombres sensibles (email, token, tarjeta…) y regístralo con `logging.structured.json.customizer`. Funciona sobre campos del JSON, por lo que los datos deben ir en `addKeyValue` o en el MDC y no interpolados dentro del mensaje. Aun así, la mejor protección es no registrar esos datos.

### ¿Puedo tener logs legibles en la consola y JSON en un fichero?

Sí. Las propiedades de consola y de fichero son independientes: deja `logging.structured.format.console` sin definir y configura `logging.structured.format.file=ecs` junto con `logging.file.name`. En contenedores es preferible lo contrario, JSON en la consola y sin fichero, activándolo con una variable de entorno solo en los entornos desplegados.

## Conclusión

Los logs estructurados en Spring Boot han pasado de ser una configuración artesanal con librerías externas a una sola propiedad. Pero la propiedad es lo fácil: el valor está en lo que metes en cada línea. Un `service.name` y un entorno para saber de dónde viene, un `traceId` para unirla con las trazas, un `requestId` y los identificadores de negocio en campos con nombres fijos para poder buscarla, y la disciplina de no escribir nunca un dato personal en claro.

Si hoy tus logs son texto, el camino es corto: activa `ecs` con una variable de entorno en producción, añade un filtro que rellene el MDC, cambia los mensajes con datos interpolados por `addKeyValue` y recorta los stack traces. La próxima vez que algo falle a las tres de la madrugada, la pregunta "¿qué le pasó al pedido 4812?" se responderá con una consulta, no con una expresión regular.
