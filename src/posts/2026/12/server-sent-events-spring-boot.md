---
titulo: "Server-Sent Events en Spring Boot: notificaciones en tiempo real con SseEmitter, reconexión y escalado con Redis"
seoTitulo: "Server-Sent Events en Spring Boot: SseEmitter paso a paso"
fecha: "2026-12-05"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Server-Sent Events en Spring Boot 4: SseEmitter y Flux, reconexión con Last-Event-ID, heartbeats, seguridad, Nginx y escalado a varias instancias con Redis."
imagenPortada: "https://i.imgur.com/6gANSBM.png"
etiquetas: ["Spring Boot", "Java", "Backend", "APIs", "Redis", "Spring Security", "Microservicios"]
categoria: "tech"
keywords: "server sent events spring boot, sse spring boot, sseemitter spring boot, qué es server-sent events, server sent events java, eventsource javascript, text/event-stream, notificaciones en tiempo real spring boot, last-event-id reconexión sse, sse heartbeat, flux serversentevent, sse vs websocket, sse nginx proxy_buffering, sse varias instancias redis pub/sub, sse spring security jwt, streaming llm spring ai sse, spring boot 4 sse"
---

# Server-Sent Events en Spring Boot: notificaciones en tiempo real con SseEmitter, reconexión y escalado con Redis

El usuario hace un pedido y la pantalla tiene que mostrar "pagado", "en preparación" y "enviado" sin que nadie pulse F5. La primera solución que aparece es el *polling*: el navegador pregunta cada dos segundos "¿hay algo nuevo?" y el servidor contesta "no" el 99 % de las veces. La segunda es montar WebSocket con STOMP, un broker y su seguridad, para un flujo de datos que solo va en una dirección. Entre ambas hay una opción más simple, estándar y que casi nadie usa bien: los **Server-Sent Events en Spring Boot**.

El problema es que los tutoriales se quedan en el `SseEmitter` que envía un mensaje cada segundo desde un bucle. En producción las preguntas son otras: qué pasa cuando se corta la conexión y el navegador reconecta, cómo no perder los eventos de ese intervalo, por qué el proxy se "traga" los mensajes, cómo autenticar si `EventSource` no deja enviar cabeceras, por qué Spring Security lanza `AccessDeniedException` al expirar el emisor y cómo entregar un evento a un usuario conectado a otra réplica. En esta guía lo resolvemos todo con **Spring Boot 4.1, Java 25 y Redis**, con código que puedes copiar.

## ¿Qué es Server-Sent Events (SSE)?

**Server-Sent Events (SSE) es un estándar web para que el servidor envíe eventos al navegador por una única conexión HTTP que se mantiene abierta. La respuesta usa el tipo `text/event-stream`, el cliente la consume con la API `EventSource` y, si la conexión se corta, el navegador reconecta solo e indica el último evento recibido.**

Está definido en la [especificación HTML de WHATWG](https://html.spec.whatwg.org/multipage/server-sent-events.html) y lo soportan todos los navegadores modernos. No es un protocolo nuevo sobre TCP como WebSocket: es una respuesta HTTP normal que nunca termina. Eso tiene consecuencias muy prácticas: pasa por los mismos balanceadores, proxies, cortafuegos y filtros de seguridad que el resto de tu API, y la autenticación funciona igual que en cualquier `GET`.

La contrapartida es que la comunicación es **unidireccional**: el servidor habla y el cliente escucha. Si el cliente necesita enviar algo, usa una petición HTTP normal (`POST`, `PUT`…). Para notificaciones, estados de un proceso, paneles en vivo, progreso de tareas o el streaming de tokens de un LLM, eso es exactamente lo que necesitas.

## SSE vs WebSocket vs polling: ¿cuándo usar cada uno?

En el artículo de [WebSocket en Spring Boot con STOMP](/2026/11/websocket-spring-boot) vimos la comparación completa; aquí la resumimos desde el punto de vista de SSE:

| Criterio | Polling | Server-Sent Events | WebSocket |
|---|---|---|---|
| Dirección | Cliente pregunta | Servidor → cliente | Bidireccional |
| Protocolo | HTTP | HTTP (`text/event-stream`) | `ws://` tras un *upgrade* |
| Reconexión | No aplica | Automática, con `Last-Event-ID` | Manual |
| Formato | Libre | Texto UTF-8 (JSON dentro de `data`) | Texto o binario |
| Pasa por proxies HTTP | Sí | Sí, desactivando el *buffering* | Requiere soporte de *upgrade* |
| Autenticación | Cabeceras normales | Cookie (EventSource no envía cabeceras) | En el *handshake* o en `CONNECT` |
| En Spring | `@GetMapping` | `SseEmitter` o `Flux<ServerSentEvent>` | `spring-boot-starter-websocket` |

La regla práctica: si el cliente solo **recibe**, empieza por SSE. Pasa a WebSocket cuando el cliente también envía mensajes con frecuencia (chat, juegos, edición colaborativa) o necesitas datos binarios.

## Cómo funciona SSE: el formato text/event-stream

![Diagrama del flujo de Server-Sent Events en Spring Boot: el navegador con EventSource abre un GET con Accept text/event-stream, el SseEmitter de Spring Boot envía eventos con id, event y data por una única conexión HTTP abierta, más comentarios de ping, y al cortarse la conexión el navegador reconecta automáticamente enviando la cabecera Last-Event-ID](/diagrams/2026/12/server-sent-events-spring-boot/sse-flujo-eventsource-sseemitter-reconexion.webp)

El cliente abre la conexión con un `GET` y el servidor responde con `Content-Type: text/event-stream`. A partir de ahí escribe bloques de texto separados por una línea en blanco. Cada bloque es un evento y cada línea es un campo:

```text
id: 42
event: pedido-actualizado
data: {"pedidoId":"A-1001","estado":"ENVIADO"}

: ping

retry: 5000
```

- **`data`**: el contenido. Puede repetirse en varias líneas; el navegador las une con saltos de línea. Lo habitual es enviar JSON en una sola línea.
- **`event`**: el nombre del evento. Si falta, el cliente lo recibe como `message`; si existe, hay que escucharlo con `addEventListener('pedido-actualizado', ...)`.
- **`id`**: el identificador del evento. El navegador lo recuerda y, al reconectar, lo envía en la cabecera **`Last-Event-ID`**. Es la clave para no perder eventos.
- **`retry`**: cuántos milisegundos espera el navegador antes de reconectar.
- Una línea que empieza por **`:`** es un **comentario**: el cliente lo ignora, pero mantiene viva la conexión. Es el *heartbeat* perfecto.

Dos detalles del comportamiento del navegador que conviene conocer: si la respuesta no es un `200` con `text/event-stream`, `EventSource` falla y **no** vuelve a intentarlo; y si el servidor quiere que el cliente deje de reconectar, puede responder `204 No Content`. El resto de cortes (red, timeout, reinicio del pod) provocan una reconexión automática.

## Server-Sent Events en Spring Boot con SseEmitter

En Spring MVC no necesitas ninguna dependencia extra: `SseEmitter` forma parte de `spring-boot-starter-web` (en Spring Boot 4, `spring-boot-starter-webmvc`). El controlador devuelve el emisor y Spring libera el hilo de la petición mientras la conexión sigue abierta, usando el procesamiento asíncrono de Servlet que describe la [documentación de Spring MVC](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-async.html).

El ejemplo mínimo, para entender la mecánica:

```java
@RestController
public class RelojController {

    @GetMapping(path = "/reloj", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter reloj() {
        SseEmitter emitter = new SseEmitter(Duration.ofMinutes(5).toMillis());

        // Un hilo virtual por conexión: barato en Java 21+ (solo para la demo)
        Thread.ofVirtual().start(() -> {
            try {
                for (int i = 0; i < 10; i++) {
                    emitter.send(SseEmitter.event()
                            .id(String.valueOf(i))
                            .name("tick")
                            .data(Instant.now().toString()));
                    Thread.sleep(1000);
                }
                emitter.complete();               // cierra la respuesta limpiamente
            } catch (Exception e) {
                emitter.completeWithError(e);     // el cliente se desconectó o algo falló
            }
        });
        return emitter;                           // el hilo de Tomcat queda libre
    }
}
```

En una aplicación real nadie genera eventos en un bucle dentro del controlador. Los eventos nacen en otro sitio (un servicio de pedidos, un listener de Kafka o RabbitMQ, un `@TransactionalEventListener`) y tienen que llegar a los emisores de los usuarios conectados. Para eso necesitamos un registro.

### Un registro de emisores por usuario

El registro guarda los emisores activos de cada usuario (puede tener varias pestañas abiertas) y, lo más importante, **los elimina** cuando la conexión termina por cualquier motivo. Un emisor que no se limpia es una fuga de memoria y un envío que fallará eternamente.

```java
@Component
public class RegistroSse {

    private static final Logger log = LoggerFactory.getLogger(RegistroSse.class);
    private static final long TIMEOUT = Duration.ofMinutes(30).toMillis();

    // usuario -> emisores activos (una entrada por pestaña o dispositivo)
    private final Map<String, Set<SseEmitter>> emisores = new ConcurrentHashMap<>();

    public SseEmitter conectar(String usuario) {
        SseEmitter emitter = new SseEmitter(TIMEOUT);
        emisores.computeIfAbsent(usuario, u -> ConcurrentHashMap.newKeySet()).add(emitter);

        // Limpieza en los tres finales posibles: completado, timeout o error
        Runnable quitar = () -> quitar(usuario, emitter);
        emitter.onCompletion(quitar);
        emitter.onTimeout(() -> { quitar.run(); emitter.complete(); });
        emitter.onError(e -> quitar.run());
        return emitter;
    }

    public void enviar(String usuario, EventoSse evento) {
        Set<SseEmitter> destino = emisores.getOrDefault(usuario, Set.of());
        for (SseEmitter emitter : destino) {
            try {
                emitter.send(SseEmitter.event()
                        .id(String.valueOf(evento.id()))
                        .name(evento.tipo())
                        .data(evento.datos(), MediaType.APPLICATION_JSON));
            } catch (IOException | IllegalStateException e) {
                // El cliente cerró la pestaña: lo sabremos al escribir, no antes
                log.debug("Emisor muerto para {}: {}", usuario, e.getMessage());
                quitar(usuario, emitter);
            }
        }
    }

    public void enviarATodos(String comentario) {
        emisores.forEach((usuario, set) -> set.forEach(emitter -> {
            try {
                emitter.send(SseEmitter.event().comment(comentario));
            } catch (IOException | IllegalStateException e) {
                quitar(usuario, emitter);
            }
        }));
    }

    public int conexionesActivas() {
        return emisores.values().stream().mapToInt(Set::size).sum();
    }

    private void quitar(String usuario, SseEmitter emitter) {
        emisores.computeIfPresent(usuario, (u, set) -> {
            set.remove(emitter);
            return set.isEmpty() ? null : set;    // borra la entrada si queda vacía
        });
    }
}
```

```java
// El evento que viaja por el sistema: id incremental, tipo y payload
public record EventoSse(long id, String usuario, String tipo, Object datos) {
}
```

Un matiz que sorprende la primera vez: **el servidor no se entera de que el cliente se fue** hasta que intenta escribir. Por eso el `catch` del envío también limpia, y por eso el *heartbeat* que veremos enseguida no es opcional.

### El endpoint SSE y la publicación de eventos

El controlador solo conecta al usuario autenticado. Fíjate en que envía un primer evento inmediatamente: así la respuesta se compromete (se envían las cabeceras) y el cliente sabe que la suscripción está activa.

```java
@RestController
@RequestMapping("/api/notificaciones")
public class NotificacionesController {

    private final RegistroSse registro;
    private final HistorialEventos historial;

    public NotificacionesController(RegistroSse registro, HistorialEventos historial) {
        this.registro = registro;
        this.historial = historial;
    }

    @GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream(
            Authentication auth,
            @RequestHeader(name = "Last-Event-ID", required = false) Long ultimoId)
            throws IOException {

        String usuario = auth.getName();
        SseEmitter emitter = registro.conectar(usuario);

        // 1. Indica al navegador cuánto esperar antes de reconectar
        emitter.send(SseEmitter.event().reconnectTime(5_000).comment("conectado"));

        // 2. Si es una reconexión, reenvía lo que se perdió mientras estaba desconectado
        if (ultimoId != null) {
            for (EventoSse perdido : historial.posteriores(usuario, ultimoId)) {
                emitter.send(SseEmitter.event()
                        .id(String.valueOf(perdido.id()))
                        .name(perdido.tipo())
                        .data(perdido.datos(), MediaType.APPLICATION_JSON));
            }
        }
        return emitter;
    }
}
```

Para publicar, cualquier componente llama al registro. Si el evento nace de una transacción (un pedido que cambia de estado), publícalo **después del commit**; de lo contrario podrías notificar algo que acaba en rollback. Lo vimos con detalle en [Spring Events](/2026/07/spring-events):

```java
@Component
public class NotificadorPedidos {

    private final RegistroSse registro;
    private final HistorialEventos historial;

    public NotificadorPedidos(RegistroSse registro, HistorialEventos historial) {
        this.registro = registro;
        this.historial = historial;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void alCambiarEstado(PedidoActualizado evento) {
        EventoSse sse = historial.guardar(evento.cliente(), "pedido-actualizado",
                Map.of("pedidoId", evento.pedidoId(), "estado", evento.estado()));
        registro.enviar(evento.cliente(), sse);
    }
}
```

### El cliente en el navegador con EventSource

Del lado del navegador no hace falta ninguna librería. `EventSource` gestiona la conexión, el parseo y la reconexión, tal como explica la [guía de MDN sobre Server-Sent Events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events):

```javascript
// withCredentials envía la cookie de sesión si la API está en otro origen
const fuente = new EventSource('/api/notificaciones/stream', { withCredentials: true });

fuente.addEventListener('pedido-actualizado', (e) => {
  const { pedidoId, estado } = JSON.parse(e.data);
  actualizarPedidoEnPantalla(pedidoId, estado);
  // e.lastEventId contiene el id: el navegador lo reenviará al reconectar
});

fuente.onopen = () => console.log('Conectado a notificaciones');

fuente.onerror = () => {
  // readyState CONNECTING (0): está reintentando solo, no hagas nada
  // readyState CLOSED (2): error definitivo (401, 404, content-type incorrecto)
  if (fuente.readyState === EventSource.CLOSED) {
    mostrarAviso('Sin conexión en tiempo real. Recarga la página.');
  }
};

// Cierra la conexión al salir para liberar el emisor en el servidor
window.addEventListener('beforeunload', () => fuente.close());
```

Un error frecuente: escuchar solo `onmessage`. Ese manejador recibe únicamente los eventos **sin** campo `event`. Si el servidor envía `name("pedido-actualizado")`, el cliente debe usar `addEventListener` con ese mismo nombre.

## Reconexión sin perder eventos: Last-Event-ID

La reconexión automática es la gran ventaja de SSE frente a WebSocket, pero solo es útil si el servidor sabe qué reenviar. El flujo completo es:

1. Cada evento sale con un `id` **monótono** por usuario (una secuencia de base de datos, un *offset* de Kafka, un `XADD` de Redis Streams).
2. El navegador guarda el último `id` recibido.
3. Se corta la conexión (despliegue, timeout del proxy, el móvil cambia de red).
4. El navegador espera `retry` milisegundos y vuelve a hacer el `GET` con la cabecera `Last-Event-ID: 42`.
5. El servidor consulta su historial y reenvía todo lo posterior al 42 antes de seguir con los eventos nuevos.

El historial no tiene que ser eterno: basta con cubrir la ventana razonable de una reconexión. Una tabla con los eventos de las últimas horas o una lista acotada en Redis sirven perfectamente:

```java
@Component
public class HistorialEventos {

    private static final int MAX_POR_USUARIO = 200;
    private final StringRedisTemplate redis;
    private final ObjectMapper json;

    public HistorialEventos(StringRedisTemplate redis, ObjectMapper json) {
        this.redis = redis;
        this.json = json;
    }

    public EventoSse guardar(String usuario, String tipo, Object datos) {
        long id = redis.opsForValue().increment("sse:seq:" + usuario);  // id monótono
        EventoSse evento = new EventoSse(id, usuario, tipo, datos);
        String clave = "sse:historial:" + usuario;
        redis.opsForList().rightPush(clave, json.writeValueAsString(evento));
        redis.opsForList().trim(clave, -MAX_POR_USUARIO, -1);           // ventana acotada
        redis.expire(clave, Duration.ofHours(6));
        return evento;
    }

    public List<EventoSse> posteriores(String usuario, long ultimoId) {
        List<String> crudos = redis.opsForList().range("sse:historial:" + usuario, 0, -1);
        return crudos == null ? List.of() : crudos.stream()
                .map(s -> json.readValue(s, EventoSse.class))
                .filter(e -> e.id() > ultimoId)
                .toList();
    }
}
```

> En Spring Boot 4 el `ObjectMapper` autoconfigurado es el de Jackson 3 (`tools.jackson.databind`), cuyas excepciones son no comprobadas; por eso el código no necesita `try/catch`. En Spring Boot 3 tendrías que capturar `JsonProcessingException`.

Si el `Last-Event-ID` es más antiguo que tu historial, envía un evento especial (por ejemplo `event: resincronizar`) para que el cliente recargue el estado completo con una petición normal. Es más honesto que fingir que no se perdió nada.

## Heartbeats y timeouts: que la conexión no muera en silencio

Una conexión SSE sin tráfico durante un minuto tiene muchas papeletas para ser cortada por algún intermediario: el balanceador de la nube, el Ingress de Kubernetes, un proxy corporativo. Y, como vimos, el servidor no detecta a los clientes que se fueron hasta que escribe. Ambos problemas se resuelven con un comentario periódico:

```java
@Component
public class LatidoSse {

    private final RegistroSse registro;

    public LatidoSse(RegistroSse registro) {
        this.registro = registro;
    }

    // Un comentario ": ping" cada 15 s: el navegador lo ignora, los proxies ven tráfico
    @Scheduled(fixedRate = 15_000)
    public void latido() {
        registro.enviarATodos("ping");
    }
}
```

Recuerda activar `@EnableScheduling` (repasa los detalles en [tareas programadas con @Scheduled](/2026/07/spring-scheduling)). En cuanto a los tiempos:

- **Timeout del emisor**: `new SseEmitter(timeout)` define cuánto vive la conexión. Si no lo pasas, Spring usa `spring.mvc.async.request-timeout` y, si tampoco existe, el valor por defecto del contenedor de Servlets: en Tomcat, 30 segundos. Es la causa número uno de "mi SSE se cierra a los 30 segundos".
- **No uses conexiones infinitas**: un timeout de 15 a 60 minutos fuerza reconexiones periódicas que reparten las conexiones entre réplicas después de un escalado y limpian emisores zombis. Con `Last-Event-ID`, el cliente no pierde nada.

```yaml
spring:
  mvc:
    async:
      request-timeout: 30m     # valor por defecto para SseEmitter sin timeout explícito
  threads:
    virtual:
      enabled: true            # hilos virtuales para el trabajo de los envíos
```

## SSE con Flux y ServerSentEvent: la alternativa reactiva

Si ya tienes Reactor en el classpath, Spring MVC también sabe devolver un `Flux` como *Server-Sent Events*, sin necesidad de pasarte a [Spring WebFlux](/2026/06/spring-webflux). Con `ServerSentEvent` controlas el `id`, el nombre y los comentarios:

```java
@GetMapping(path = "/api/precios", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
public Flux<ServerSentEvent<Precio>> precios() {
    Flux<ServerSentEvent<Precio>> datos = servicioPrecios.flujo()   // Flux<Precio> caliente
            .map(p -> ServerSentEvent.<Precio>builder()
                    .id(String.valueOf(p.secuencia()))
                    .event("precio")
                    .data(p)
                    .build());

    Flux<ServerSentEvent<Precio>> latidos = Flux.interval(Duration.ofSeconds(15))
            .map(i -> ServerSentEvent.<Precio>builder().comment("ping").build());

    return Flux.merge(datos, latidos);    // Spring cancela la suscripción si el cliente se va
}
```

La ventaja frente a `SseEmitter` es que la cancelación es automática: cuando el cliente se desconecta, Spring cancela la suscripción y los operadores liberan recursos. Es la forma más natural de exponer el **streaming de tokens de un LLM**, que es hoy uno de los usos más comunes de SSE. Con el `ChatClient` de [Spring AI](/2026/10/spring-ai-spring-boot) es una línea:

```java
@GetMapping(path = "/api/asistente", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
public Flux<String> preguntar(@RequestParam String pregunta) {
    return chatClient.prompt()
            .user(pregunta)
            .stream()
            .content();          // cada fragmento de texto sale como un evento "data:"
}
```

¿Cuál elegir? `SseEmitter` encaja mejor cuando los eventos llegan desde código imperativo (listeners, servicios, `@TransactionalEventListener`) y necesitas un registro por usuario. `Flux` es más limpio cuando la fuente ya es un flujo reactivo: un cliente de Redis reactivo, un `WebClient`, un modelo de IA.

## Seguridad: autenticar una conexión SSE

### EventSource no permite cabeceras: ¿y el JWT?

Esta es la duda más repetida en foros: `new EventSource(url)` no acepta cabeceras, así que no puedes enviar `Authorization: Bearer ...`. Tienes tres opciones, de mejor a peor:

1. **Cookie de sesión `HttpOnly`** (o el patrón BFF que vimos en [Backend for Frontend](/2026/09/backend-for-frontend-bff)). El navegador la envía sola, incluso en la reconexión, y el token nunca queda expuesto al JavaScript. Es la opción recomendada para aplicaciones web.
2. **Un cliente basado en `fetch`** con `ReadableStream`, o librerías como `@microsoft/fetch-event-source`, que sí permiten cabeceras. Pierdes parte de la reconexión nativa y tienes que reimplementarla.
3. **Un ticket de un solo uso en la URL**: el cliente pide con su JWT un token opaco de vida muy corta (`POST /api/notificaciones/ticket`) y abre `EventSource('/stream?ticket=...')`. Nunca pongas el JWT de acceso en la URL: acaba en los logs del proxy y en el historial del navegador.

Para APIs consumidas desde servidores o apps móviles no hay problema: envían la cabecera `Authorization` normal y Spring Security valida el JWT como en cualquier endpoint, igual que en [Spring Security con JWT](/2026/05/spring-security-jwt).

### El AccessDeniedException al cerrar el emisor

Si ves trazas como *"Unable to handle the Spring Security Exception because the response is already committed"* justo cuando un emisor completa o expira, no es un fallo de tu código. Al terminar, `SseEmitter` provoca un *dispatch* asíncrono de la petición y, desde Spring Security 6, la autorización se aplica a **todos** los tipos de *dispatch*. La solución habitual es permitir los *dispatch* `ASYNC` (y `ERROR`), que corresponden a una petición que ya fue autorizada al entrar:

```java
@Bean
SecurityFilterChain seguridad(HttpSecurity http) throws Exception {
    return http
            .authorizeHttpRequests(auth -> auth
                    .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                    .requestMatchers("/api/notificaciones/**").authenticated()
                    .anyRequest().authenticated())
            .oauth2ResourceServer(oauth -> oauth.jwt(Customizer.withDefaults()))
            .build();
}
```

Además, autoriza **qué** recibe cada usuario en el servidor: el registro indexado por `auth.getName()` garantiza que nadie puede suscribirse a los eventos de otro cambiando un parámetro.

## SSE detrás de Nginx, un Ingress o un balanceador

![Diagrama de Server-Sent Events detrás de un proxy: entre el navegador y Spring Boot, Nginx o un Ingress con proxy_buffering activado retiene los eventos y un proxy_read_timeout de 60 segundos corta la conexión; la configuración correcta usa proxy_buffering off, la cabecera X-Accel-Buffering no y un proxy_read_timeout largo, mientras Spring Boot envía un heartbeat cada 15 segundos y define el timeout del emisor](/diagrams/2026/12/server-sent-events-spring-boot/sse-proxy-nginx-buffering-heartbeat.webp)

El síntoma clásico: en local los eventos llegan al instante y en el entorno de pruebas llegan todos juntos al cabo de un rato, o la conexión muere exactamente a los 60 segundos. Es el proxy. Nginx acumula la respuesta en un búfer antes de reenviarla y corta las conexiones inactivas. Para la ruta de SSE:

```nginx
location /api/notificaciones/stream {
    proxy_pass http://backend;
    proxy_http_version 1.1;
    proxy_set_header Connection "";     # mantiene la conexión con el upstream
    proxy_buffering off;                # entrega cada evento en cuanto llega
    proxy_cache off;
    proxy_read_timeout 1h;              # más que el timeout del emisor
    chunked_transfer_encoding on;
}
```

Si no controlas la configuración del proxy, la aplicación puede pedir a Nginx que no use búfer para esa respuesta con la cabecera `X-Accel-Buffering: no`:

```java
@GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
public SseEmitter stream(Authentication auth, HttpServletResponse response) {
    response.setHeader("X-Accel-Buffering", "no");   // Nginx no almacena esta respuesta
    response.setHeader(HttpHeaders.CACHE_CONTROL, "no-cache");
    return registro.conectar(auth.getName());
}
```

En [Kubernetes con ingress-nginx](/2026/10/spring-boot-kubernetes), lo mismo se configura con anotaciones del Ingress (`nginx.ingress.kubernetes.io/proxy-buffering: "off"` y `proxy-read-timeout: "3600"`). Y comprueba la **compresión**: un filtro gzip que espera a llenar un bloque antes de comprimir produce el mismo efecto que el *buffering*. Excluye `text/event-stream` de la compresión o asegúrate de que vacía el búfer en cada evento.

Un último límite que conviene conocer: con **HTTP/1.1**, los navegadores permiten unas seis conexiones simultáneas por dominio. Cada pestaña con un `EventSource` consume una, y la séptima pestaña se queda colgada. Con **HTTP/2** (lo normal si terminas TLS en el proxy o el balanceador) todas viajan multiplexadas por una sola conexión y el problema desaparece.

## Escalar SSE a varias instancias con Redis Pub/Sub

![Diagrama para escalar Server-Sent Events con varias instancias de Spring Boot: los clientes A, B y C se conectan a través del balanceador a instancias distintas, cada una con sus propios emisores; el servicio de pedidos publica el evento en un canal de Redis Pub/Sub al que están suscritas las tres instancias, y cada instancia lo entrega solo a sus clientes conectados](/diagrams/2026/12/server-sent-events-spring-boot/sse-escalar-varias-instancias-redis-pubsub.webp)

El registro de emisores vive en memoria. Con una réplica, perfecto. Con tres, el evento del pedido de Ana lo procesa la instancia 1, pero Ana está conectada a la instancia 3: el `registro.enviar()` no encuentra a nadie y el evento se pierde. Las *sticky sessions* no lo arreglan, porque el problema no es a dónde va la petición HTTP sino dónde nace el evento.

La solución es un *fan-out*: cada evento se publica en un canal compartido al que están suscritas todas las instancias, y cada una lo entrega a los emisores que tiene en memoria. [Redis](/2026/06/spring-data-redis) Pub/Sub es la forma más sencilla, porque probablemente ya lo tienes para caché y sesiones:

```java
@Configuration
public class SseRedisConfig {

    public static final String CANAL = "sse:notificaciones";

    @Bean
    RedisMessageListenerContainer contenedorSse(RedisConnectionFactory factory,
                                                ReceptorSse receptor) {
        RedisMessageListenerContainer contenedor = new RedisMessageListenerContainer();
        contenedor.setConnectionFactory(factory);
        contenedor.addMessageListener(receptor, new ChannelTopic(CANAL));
        return contenedor;
    }
}
```

```java
// Se ejecuta en TODAS las instancias: cada una entrega a sus propios clientes
@Component
public class ReceptorSse implements MessageListener {

    private final RegistroSse registro;
    private final ObjectMapper json;

    public ReceptorSse(RegistroSse registro, ObjectMapper json) {
        this.registro = registro;
        this.json = json;
    }

    @Override
    public void onMessage(Message message, byte[] pattern) {
        EventoSse evento = json.readValue(message.getBody(), EventoSse.class);
        registro.enviar(evento.usuario(), evento);   // si no está conectado aquí, no hace nada
    }
}
```

```java
@Component
public class PublicadorSse {

    private final StringRedisTemplate redis;
    private final HistorialEventos historial;
    private final ObjectMapper json;

    public PublicadorSse(StringRedisTemplate redis, HistorialEventos historial, ObjectMapper json) {
        this.redis = redis;
        this.historial = historial;
        this.json = json;
    }

    public void publicar(String usuario, String tipo, Object datos) {
        EventoSse evento = historial.guardar(usuario, tipo, datos);   // primero el historial
        redis.convertAndSend(SseRedisConfig.CANAL, json.writeValueAsString(evento));
    }
}
```

El `NotificadorPedidos` de antes llama ahora a `publicador.publicar(...)` en lugar de al registro directamente. El orden importa: **primero se guarda en el historial y después se publica**. Redis Pub/Sub no persiste nada; si una instancia está reiniciándose justo en ese momento, el mensaje se pierde para ella, pero su cliente reconectará con `Last-Event-ID` y lo recuperará del historial. Las dos piezas se complementan: Pub/Sub da la inmediatez y el historial da la garantía.

Si ya usas RabbitMQ, un *exchange* `fanout` con una cola exclusiva por instancia hace el mismo papel; con Kafka, un grupo de consumidores distinto por instancia. Y si el evento nace en otro microservicio a partir de un cambio en base de datos, combínalo con el [patrón Outbox](/2026/07/outbox-pattern) para no notificar cambios que nunca se confirmaron.

## Cómo probar un endpoint SSE

Un endpoint SSE se prueba mejor con el servidor arrancado de verdad y un cliente que lea el flujo. `WebClient` sabe deserializar `text/event-stream` en `ServerSentEvent`, y `StepVerifier` (de `reactor-test`) comprueba la secuencia:

```java
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class NotificacionesSseTest {

    @LocalServerPort int puerto;
    @Autowired RegistroSse registro;

    @Test
    void entregaLosEventosDelUsuarioConectado() {
        WebClient cliente = WebClient.create("http://localhost:" + puerto);

        Flux<ServerSentEvent<String>> eventos = cliente.get()
                .uri("/api/notificaciones/stream")
                .headers(h -> h.setBearerAuth(jwtDePrueba("ana")))  // helper de tu suite de tests
                .accept(MediaType.TEXT_EVENT_STREAM)
                .retrieve()
                .bodyToFlux(new ParameterizedTypeReference<ServerSentEvent<String>>() {})
                .filter(e -> e.event() != null);            // ignora comentarios y pings

        StepVerifier.create(eventos.take(1))
                .then(() -> {
                    await().until(() -> registro.conexionesActivas() > 0);
                    registro.enviar("ana", new EventoSse(1, "ana", "pedido-actualizado",
                            Map.of("estado", "ENVIADO")));
                })
                .assertNext(e -> {
                    assertThat(e.id()).isEqualTo("1");
                    assertThat(e.event()).isEqualTo("pedido-actualizado");
                    assertThat(e.data()).contains("ENVIADO");
                })
                .verifyComplete();
    }
}
```

Para la parte de Redis, levanta un contenedor real con [Testcontainers](/2026/07/spring-testcontainers) y arranca dos contextos de Spring (o dos instancias de la aplicación) contra el mismo Redis: conecta el cliente a una y publica desde la otra. Es la única prueba que demuestra que el *fan-out* funciona.

## Riesgos y trade-offs de SSE

- **Una conexión abierta por cliente**: con 50.000 usuarios conectados tienes 50.000 sockets y descriptores de fichero. `SseEmitter` no bloquea hilos mientras espera, pero sí consume memoria por conexión. Dimensiona los límites del sistema operativo y del contenedor de Servlets (`server.tomcat.max-connections`).
- **Solo texto y en una dirección**: el binario hay que codificarlo (Base64) y cualquier acción del cliente va por otra petición HTTP.
- **Entrega "al menos una vez" como mucho**: la reconexión con historial puede reenviar un evento que el cliente ya procesó. Haz que el cliente sea idempotente con el `id`.
- **Los intermediarios son el punto débil**: *buffering*, compresión y timeouts de proxies que no controlas pueden degradar la experiencia sin errores visibles.
- **Despliegues**: cada *rolling update* corta todas las conexiones de los pods que se reemplazan. Con `retry` y `Last-Event-ID` el usuario no lo nota; sin ellos, pierde eventos.

## ¿Cuándo usar Server-Sent Events y cuándo no?

Usa **SSE** cuando el servidor tiene que avisar al cliente y el cliente no necesita responder por el mismo canal: notificaciones, estados de pedidos o pagos, progreso de procesos largos, paneles y métricas en vivo, cotizaciones, logs en tiempo real y streaming de respuestas de modelos de IA. Es la opción con menos piezas móviles: HTTP estándar, sin broker obligatorio y con reconexión incluida.

No lo uses cuando la comunicación es intensamente bidireccional (chat con indicadores de escritura, juegos, edición colaborativa), cuando necesitas binario de baja latencia o cuando el cliente no es un navegador y ya tienes un broker de mensajería: un microservicio que consume eventos de otro debería leer de Kafka o RabbitMQ, no de un endpoint SSE. Y si los datos cambian cada varios minutos y un retraso no importa, un *polling* con caché HTTP puede seguir siendo lo más simple.

## Buenas prácticas

- **Limpia los emisores en `onCompletion`, `onTimeout` y `onError`**, y también cuando falla un `send()`.
- **Envía un evento o comentario inicial** para comprometer la respuesta y confirmar la suscripción.
- **Heartbeat cada 15–30 segundos** con un comentario: detecta clientes muertos y evita cortes de los proxies.
- **Timeout explícito y finito** en cada `SseEmitter`; no dependas del valor por defecto del contenedor.
- **Usa `id` monótonos y un historial acotado** para atender `Last-Event-ID`; si el hueco es demasiado grande, pide una resincronización.
- **Nombra los eventos** (`event:`) y envía JSON en `data`; versiona el contrato como cualquier otra API.
- **Autentica con cookies `HttpOnly` o tickets de un solo uso**, nunca con el JWT en la URL.
- **Desactiva el *buffering* y la compresión** para `text/event-stream` en todos los intermediarios.
- **Con varias réplicas, haz *fan-out*** con Redis Pub/Sub, RabbitMQ o Kafka; no confíes en *sticky sessions*.
- **Mide**: expón el número de conexiones activas como métrica (por ejemplo, un `Gauge` de Micrometer sobre `registro.conexionesActivas()`) y alerta si crece sin control.

## Preguntas frecuentes

### ¿Qué es SseEmitter en Spring Boot?

`SseEmitter` es la clase de Spring MVC para enviar Server-Sent Events. El controlador la devuelve, Spring mantiene abierta la respuesta HTTP con `text/event-stream` y libera el hilo de la petición, y tu código envía eventos con `send()` desde cualquier otro hilo hasta llamar a `complete()`. Admite `id`, nombre de evento, tiempo de reconexión y comentarios.

### ¿Cuál es la diferencia entre SSE y WebSocket?

SSE es unidireccional (del servidor al cliente), funciona sobre HTTP estándar, solo envía texto e incluye reconexión automática con `Last-Event-ID`. WebSocket es bidireccional, usa su propio protocolo tras un *upgrade*, admite binario y exige gestionar la reconexión a mano. Si el cliente solo recibe datos, SSE es más simple; si también envía mensajes con frecuencia, conviene WebSocket.

### ¿Por qué mi conexión SSE se cierra a los 30 segundos en Spring Boot?

Casi siempre es el timeout asíncrono: si creas `new SseEmitter()` sin argumentos, se aplica `spring.mvc.async.request-timeout` o el valor por defecto del contenedor de Servlets. Pasa un timeout explícito al constructor. Si el corte ocurre a los 60 segundos, suele ser el `proxy_read_timeout` de Nginx o el timeout de inactividad del balanceador; añade un *heartbeat*.

### ¿Cómo enviar un JWT con EventSource?

La API `EventSource` no permite añadir cabeceras, así que no puedes enviar `Authorization: Bearer`. Las alternativas son autenticar con una cookie `HttpOnly`, usar un cliente basado en `fetch` que sí admite cabeceras, o canjear el JWT por un ticket de un solo uso y muy corta duración que viaje en la URL. Evita poner el JWT de acceso en la URL.

### ¿Cómo funciona SSE con varias instancias de Spring Boot?

Cada instancia solo conoce los emisores de los clientes conectados a ella. Para que un evento llegue al usuario esté donde esté, publícalo en un canal compartido (Redis Pub/Sub, un *exchange fanout* de RabbitMQ o Kafka) al que se suscriben todas las instancias, y que cada una lo entregue a sus clientes locales. Complementa con un historial para recuperar eventos tras una reconexión.

### ¿Se puede hacer streaming de respuestas de IA con SSE en Spring Boot?

Sí, y es uno de sus usos más habituales. Con Spring AI, `chatClient.prompt().user(...).stream().content()` devuelve un `Flux<String>`; si el endpoint produce `text/event-stream`, Spring MVC envía cada fragmento como un evento SSE y el cliente puede mostrar la respuesta mientras se genera.

## Conclusión

Los Server-Sent Events en Spring Boot cubren la mayoría de las necesidades de "tiempo real" de una aplicación de negocio con muy poco: un `SseEmitter` o un `Flux`, un `EventSource` en el navegador y HTTP de toda la vida. Sin protocolo nuevo, sin broker obligatorio y con la reconexión resuelta por el propio navegador. Por eso merece ser la primera opción antes de montar WebSocket para un flujo que solo va en una dirección.

Lo que separa la demo de producción son los detalles que hemos recorrido: limpiar los emisores, enviar *heartbeats*, fijar timeouts explícitos, dar a cada evento un `id` y atender `Last-Event-ID` con un historial, autenticar sin poner el token en la URL, desactivar el *buffering* de los proxies y hacer *fan-out* con Redis cuando hay más de una réplica. Con esas piezas, tus usuarios verán los cambios al instante y no perderán un evento aunque se corte la conexión en mitad de un despliegue.
