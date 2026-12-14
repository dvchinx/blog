---
titulo: "CORS en Spring Boot: cómo solucionar el error \"blocked by CORS policy\" con Spring MVC y Spring Security"
seoTitulo: "CORS en Spring Boot: soluciona \"blocked by CORS policy\""
fecha: "2026-12-15"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "CORS en Spring Boot 4: qué es el preflight, @CrossOrigin vs configuración global, Spring Security, credenciales, gateways, tests y cómo depurar cada error."
imagenPortada: "https://i.imgur.com/5XVsEc2.png"
etiquetas: ["Spring Boot", "Spring Security", "Java", "Backend", "APIs", "Seguridad", "Best Practices"]
categoria: "tech"
keywords: "cors spring boot, error cors spring boot, blocked by cors policy spring boot, configurar cors spring boot, cors spring security, qué es cors, petición preflight options, @crossorigin spring boot, corsconfigurationsource, addcorsmappings webmvcconfigurer, allowedoriginpatterns, allowcredentials cors, access-control-allow-origin spring boot, cors 401 preflight jwt, invalid cors request 403, cors spring cloud gateway cabeceras duplicadas, cors postman funciona navegador no, spring boot 4 cors"
---

# CORS en Spring Boot: cómo solucionar el error "blocked by CORS policy" con Spring MVC y Spring Security

El frontend en React corre en `localhost:5173`, la API en `localhost:8080`, el endpoint funciona perfecto en Postman y, aun así, la consola del navegador muestra en rojo: *"Access to fetch at 'http://localhost:8080/api/pedidos' from origin 'http://localhost:5173' has been blocked by CORS policy"*. Es probablemente el error más buscado por cualquiera que conecta un frontend con una API, y la causa casi nunca está en el frontend: **CORS en Spring Boot** se resuelve en el servidor, que es quien decide qué orígenes pueden leer sus respuestas.

El problema es que la mayoría de las respuestas que encuentras se limitan a "pon `@CrossOrigin("*")`", que funciona en local y falla (o abre un agujero) en cuanto añades Spring Security, cookies, un token JWT o un API Gateway. En esta guía vamos a entender qué hace el navegador y por qué, cómo funciona la petición *preflight*, las tres formas de configurar CORS en Spring y cuándo usar cada una, cómo integrarlo correctamente con Spring Security para no recibir un 401 en el `OPTIONS`, qué pasa con `allowCredentials`, por qué aparecen cabeceras duplicadas detrás de un gateway, cómo probarlo con MockMvc y cómo depurar cada mensaje de error. Todo con **Spring Boot 4.2, Spring Security 7 y Java 25**.

## ¿Qué es CORS?

**CORS (Cross-Origin Resource Sharing) es un mecanismo del navegador basado en cabeceras HTTP que permite a un servidor indicar qué orígenes distintos al suyo pueden leer sus respuestas. Relaja de forma controlada la política del mismo origen: si la respuesta no incluye las cabeceras `Access-Control-Allow-*` adecuadas, el navegador bloquea el acceso del JavaScript a esa respuesta.**

Un **origen** es la combinación de esquema, host y puerto. `https://app.ejemplo.com` y `https://api.ejemplo.com` son orígenes distintos (cambia el host), igual que `http://localhost:5173` y `http://localhost:8080` (cambia el puerto) o `http://` y `https://` del mismo dominio (cambia el esquema). La **política del mismo origen** (*Same-Origin Policy*) impide que un script cargado desde un origen lea respuestas de otro; sin ella, cualquier web que visitaras podría llamar a la API de tu banco con tus cookies y leer tu saldo.

Hay tres ideas que conviene tener claras desde el principio, porque explican la mayoría de las confusiones:

- **CORS lo aplica el navegador, no el servidor.** Por eso Postman, `curl` o una llamada entre microservicios funcionan sin configurar nada: no son navegadores y no aplican la política del mismo origen.
- **El servidor no "bloquea" nada.** Spring solo añade (o no) cabeceras a la respuesta. Es el navegador quien, al no ver las cabeceras correctas, oculta la respuesta al JavaScript.
- **CORS no es un mecanismo de autorización.** No protege tu API de un atacante con `curl`; solo controla qué páginas web pueden leer respuestas *desde el navegador de un usuario*. La autenticación y la autorización siguen siendo trabajo de Spring Security.

La especificación vigente está en el [estándar Fetch de WHATWG](https://fetch.spec.whatwg.org/#http-cors-protocol), y la [guía de CORS de MDN](https://developer.mozilla.org/es/docs/Web/HTTP/Guides/CORS) es la mejor referencia práctica en español.

## Cómo funciona CORS: peticiones simples y preflight

El navegador distingue dos tipos de peticiones de origen cruzado.

Una **petición simple** es un `GET`, `HEAD` o `POST` que solo usa cabeceras "seguras" (`Accept`, `Accept-Language`, `Content-Language` y `Content-Type`) y cuyo `Content-Type` es `application/x-www-form-urlencoded`, `multipart/form-data` o `text/plain`. El navegador la envía directamente con la cabecera `Origin` y, al recibir la respuesta, comprueba si trae `Access-Control-Allow-Origin` con su origen. Si no, la bloquea.

Todo lo demás dispara una **petición preflight**: un `OPTIONS` previo en el que el navegador "pregunta permiso" antes de enviar la petición real. En una API REST eso es casi siempre, porque basta con enviar `Content-Type: application/json`, una cabecera `Authorization` o usar `PUT`, `PATCH` o `DELETE`.

![Diagrama de una petición preflight CORS en Spring Boot: el navegador en https://app.ejemplo.com envía OPTIONS /api/pedidos con Origin y Access-Control-Request-Method PUT, la API Spring Boot responde 200 con Access-Control-Allow-Origin, Allow-Methods y Max-Age, después el navegador envía el PUT con el token Bearer y recibe la respuesta con Access-Control-Allow-Origin](/diagrams/2026/12/cors-spring-boot/cors-preflight-options-flujo.webp)

Así se ve el intercambio completo en HTTP:

```http
OPTIONS /api/pedidos/42 HTTP/1.1
Host: api.ejemplo.com
Origin: https://app.ejemplo.com
Access-Control-Request-Method: PUT
Access-Control-Request-Headers: authorization, content-type

HTTP/1.1 200 OK
Access-Control-Allow-Origin: https://app.ejemplo.com
Access-Control-Allow-Methods: GET,POST,PUT,DELETE
Access-Control-Allow-Headers: authorization, content-type
Access-Control-Max-Age: 3600
Vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers
```

Si el *preflight* es correcto, el navegador envía el `PUT` real, y su respuesta también debe incluir `Access-Control-Allow-Origin`. Si falla cualquiera de los dos pasos, verás el famoso *"blocked by CORS policy"*.

Las cabeceras que intervienen son pocas y conviene conocerlas por su nombre:

| Cabecera | Quién la envía | Para qué sirve |
|---|---|---|
| `Origin` | Navegador | Origen de la página que hace la petición |
| `Access-Control-Request-Method` | Navegador (preflight) | Método que usará la petición real |
| `Access-Control-Request-Headers` | Navegador (preflight) | Cabeceras no seguras que enviará |
| `Access-Control-Allow-Origin` | Servidor | Origen autorizado (uno solo, o `*`) |
| `Access-Control-Allow-Methods` | Servidor (preflight) | Métodos permitidos |
| `Access-Control-Allow-Headers` | Servidor (preflight) | Cabeceras de petición permitidas |
| `Access-Control-Allow-Credentials` | Servidor | Permite cookies y autenticación HTTP |
| `Access-Control-Expose-Headers` | Servidor | Cabeceras de respuesta que el JS puede leer |
| `Access-Control-Max-Age` | Servidor (preflight) | Segundos que el navegador cachea el preflight |

Un detalle que casi nadie menciona: por defecto, el JavaScript solo puede leer unas pocas cabeceras de respuesta (`Content-Type`, `Cache-Control`, `Expires`…). Si tu API devuelve `Location` tras un `POST`, un `ETag` para bloqueo optimista o `X-Total-Count` para paginación, el frontend verá `null` hasta que las incluyas en `Access-Control-Expose-Headers`.

## Las tres formas de configurar CORS en Spring Boot

Spring Boot no tiene propiedades `spring.mvc.cors.*` para la API (solo para Actuator, con `management.endpoints.web.cors.*`), así que la configuración se hace en código. Spring MVC ofrece tres niveles, de más local a más global.

### 1. @CrossOrigin en el controlador

La anotación `@CrossOrigin` habilita CORS en un método o en todo un controlador:

```java
@RestController
@RequestMapping("/api/pedidos")
@CrossOrigin(origins = "https://app.ejemplo.com", maxAge = 3600)
public class PedidoController {

    @GetMapping("/{id}")
    public PedidoDto obtener(@PathVariable Long id) {
        // ...
    }

    // La anotación de método se combina con la de clase
    @CrossOrigin(exposedHeaders = "Location")
    @PostMapping
    public ResponseEntity<PedidoDto> crear(@Valid @RequestBody CrearPedidoRequest request) {
        // ...
    }
}
```

Sin atributos, `@CrossOrigin` permite **todos los orígenes**, todas las cabeceras y los métodos a los que está mapeado el endpoint, con un `maxAge` de 30 minutos y sin credenciales. Es cómodo para una prueba, pero en un proyecto real tiene dos problemas: los orígenes quedan *hardcodeados* en el código (y cambian entre entornos) y la política acaba repartida por decenas de controladores. Úsala solo para excepciones puntuales, como un endpoint público que deba aceptar cualquier origen.

### 2. Configuración global con WebMvcConfigurer

La opción recomendada cuando **no** usas Spring Security es declarar las reglas en un único sitio con `addCorsMappings`:

```java
@Configuration
public class CorsWebConfig implements WebMvcConfigurer {

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins("https://app.ejemplo.com", "https://admin.ejemplo.com")
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
                .allowedHeaders("Authorization", "Content-Type", "X-Request-Id")
                .exposedHeaders("Location", "ETag", "X-Total-Count")
                .maxAge(3600);
    }
}
```

Ojo con los valores por defecto de la configuración global: si no indicas `allowedMethods`, solo se permiten `GET`, `HEAD` y `POST`. Es la causa número uno del error *"Method PUT is not allowed by Access-Control-Allow-Methods in preflight response"*.

### 3. Un bean CorsConfigurationSource

La tercera forma es declarar un `CorsConfigurationSource`, que es lo que consume Spring Security y lo que también puede alimentar un `CorsFilter` de Servlet. Es la opción que usaremos en el resto del artículo, porque funciona igual con o sin seguridad y permite inyectar la configuración desde propiedades:

```java
@Bean
UrlBasedCorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration api = new CorsConfiguration();
    api.setAllowedOrigins(List.of("https://app.ejemplo.com"));
    api.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
    api.setAllowedHeaders(List.of("Authorization", "Content-Type"));
    api.setExposedHeaders(List.of("Location", "ETag"));
    api.setMaxAge(Duration.ofHours(1));

    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/api/**", api);
    return source;
}
```

| Opción | Ámbito | Funciona con Spring Security | Cuándo usarla |
|---|---|---|---|
| `@CrossOrigin` | Método o controlador | Solo si Security delega en MVC | Excepciones puntuales |
| `WebMvcConfigurer#addCorsMappings` | Global, por patrón de URL | Sí, con `.cors(withDefaults())` | Apps sin seguridad o con reglas simples |
| `CorsConfigurationSource` | Global, por patrón de URL | Sí, de forma nativa | La opción por defecto en APIs reales |

Las configuraciones de MVC se **combinan**: la global y la de `@CrossOrigin` se suman, y en atributos de valor único como `maxAge` o `allowCredentials` gana la más local. Mezclar las tres formas sin criterio es la receta para no saber qué regla se está aplicando, así que elige una como fuente de verdad.

## CORS con Spring Security: el error 401 en el preflight

Este es el escenario que más tiempo hace perder. Configuras `addCorsMappings` perfectamente, añades Spring Security con [autenticación JWT](/2026/05/spring-security-jwt) y de repente todo vuelve a fallar, ahora con un `401 Unauthorized` en la petición `OPTIONS`.

La razón es el orden de ejecución. La configuración CORS de Spring MVC se aplica en el `DispatcherServlet`, es decir, **después** de toda la cadena de filtros de Spring Security. El *preflight* nunca lleva el token (el navegador no envía `Authorization` ni cookies en el `OPTIONS`), así que el filtro de autenticación lo rechaza antes de que MVC tenga ocasión de responder con las cabeceras CORS. Y como la respuesta 401 tampoco trae `Access-Control-Allow-Origin`, el navegador la reporta como error de CORS, no de autenticación.

![Diagrama del orden de filtros entre CORS y Spring Security: en el caso correcto la petición OPTIONS pasa por CorsFilter dentro de la cadena de seguridad y recibe 200 con cabeceras CORS, y la petición PUT con token pasa por CorsFilter, filtro JWT, autorización y controlador; en el caso incorrecto, con CORS solo en Spring MVC, la petición OPTIONS llega al filtro JWT y recibe 401 porque el preflight no lleva token](/diagrams/2026/12/cors-spring-boot/cors-spring-security-orden-filtros.webp)

La solución es que Spring Security procese CORS **al principio de su cadena**, con su propio `CorsFilter`. Se activa con `http.cors(...)`, como explica la [documentación de CORS de Spring Security](https://docs.spring.io/spring-security/reference/servlet/integrations/cors.html):

```java
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain apiSecurity(HttpSecurity http,
                                    CorsConfigurationSource corsConfigurationSource) throws Exception {
        http
            // 1. CORS primero: el CorsFilter responde al preflight sin pedir token
            .cors(cors -> cors.configurationSource(corsConfigurationSource))
            .csrf(csrf -> csrf.disable()) // API stateless con Bearer token
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                    .requestMatchers("/api/publico/**").permitAll()
                    .anyRequest().authenticated())
            .oauth2ResourceServer(oauth2 -> oauth2.jwt(Customizer.withDefaults()));
        return http.build();
    }
}
```

Con esto, el `CorsFilter` intercepta el `OPTIONS`, comprueba origen, método y cabeceras contra tu `CorsConfigurationSource` y responde directamente con 200 y las cabeceras, sin llegar al filtro JWT. Las peticiones reales sí siguen el recorrido completo: CORS añade `Access-Control-Allow-Origin` y después se valida el token.

Tres detalles importantes de esta integración:

- **`.cors(Customizer.withDefaults())`** sin indicar una fuente usa el único bean `CorsConfigurationSource` del contexto o, si no hay ninguno y Spring MVC está en el classpath, la configuración de `addCorsMappings` y `@CrossOrigin`. Si declaras **dos** beans `CorsConfigurationSource`, Spring Security no puede elegir y no configura CORS automáticamente: pásale la fuente explícitamente, como en el ejemplo.
- **No hagas `permitAll()` sobre `HttpMethod.OPTIONS` como "arreglo".** Deja pasar el *preflight*, sí, pero sin validar el origen: estás respondiendo a cualquiera y escondiendo el problema real. Que el `CorsFilter` haga su trabajo.
- **`cors(cors -> cors.disable())` no desactiva la protección del navegador.** Solo quita el soporte de CORS de Spring Security; el navegador seguirá bloqueando las peticiones de otros orígenes.

Si tienes varias cadenas de seguridad (por ejemplo, una para `/api/**` con JWT y otra para un panel con sesión), cada `SecurityFilterChain` puede usar su propia fuente con `cors.configurationSource(...)`. Es lo habitual cuando combinas un *resource server* con un login de [Keycloak y Spring Boot](/2026/10/keycloak-spring-boot).

## Orígenes por entorno: CORS desde application.yaml

Los orígenes permitidos cambian entre local, staging y producción, así que no deberían estar en el código. Con un *record* de `@ConfigurationProperties` los externalizas y los validas al arrancar:

```java
@ConfigurationProperties(prefix = "app.cors")
@Validated
public record CorsProperties(
        @NotEmpty List<String> allowedOrigins,
        List<String> allowedOriginPatterns,
        @DefaultValue({"GET", "POST", "PUT", "PATCH", "DELETE"}) List<String> allowedMethods,
        @DefaultValue({"Authorization", "Content-Type"}) List<String> allowedHeaders,
        @DefaultValue({"Location", "ETag"}) List<String> exposedHeaders,
        @DefaultValue("false") boolean allowCredentials,
        @DefaultValue("1h") Duration maxAge) {
}
```

```java
@Configuration
@EnableConfigurationProperties(CorsProperties.class)
public class CorsConfig {

    @Bean
    UrlBasedCorsConfigurationSource corsConfigurationSource(CorsProperties props) {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(props.allowedOrigins());
        if (props.allowedOriginPatterns() != null) {
            config.setAllowedOriginPatterns(props.allowedOriginPatterns());
        }
        config.setAllowedMethods(props.allowedMethods());
        config.setAllowedHeaders(props.allowedHeaders());
        config.setExposedHeaders(props.exposedHeaders());
        config.setAllowCredentials(props.allowCredentials());
        config.setMaxAge(props.maxAge());

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", config);
        return source;
    }
}
```

```yaml
# src/main/resources/application.yaml (valores para local)
app:
  cors:
    allowed-origins:
      - http://localhost:5173
      - http://localhost:4200
---
# src/main/resources/application-prod.yaml
app:
  cors:
    allowed-origins:
      - https://app.ejemplo.com
      - https://admin.ejemplo.com
    allowed-origin-patterns:
      - https://*.preview.ejemplo.com
```

En Kubernetes puedes sobrescribir la lista con variables de entorno (`APP_CORS_ALLOWEDORIGINS_0=https://app.ejemplo.com`) desde un ConfigMap, siguiendo el principio de configuración externa de la Twelve-Factor App. Y si falta la lista en un entorno, `@NotEmpty` hace que la aplicación no arranque, que es mucho mejor que descubrirlo con un usuario bloqueado.

## allowCredentials, cookies y el comodín "*"

Por defecto, las peticiones de origen cruzado **no envían cookies** ni cabeceras de autenticación HTTP gestionadas por el navegador. Si tu frontend usa sesión con cookie (por ejemplo, con un [Backend for Frontend](/2026/09/backend-for-frontend-bff)), tienen que coincidir dos cosas:

```javascript
// Frontend: pedir explícitamente que se envíen las cookies
const res = await fetch("https://api.ejemplo.com/api/perfil", {
  credentials: "include",
});
```

```java
// Backend: permitir credenciales para orígenes concretos
config.setAllowCredentials(true);
config.setAllowedOrigins(List.of("https://app.ejemplo.com"));
```

Con credenciales activadas, la especificación prohíbe responder `Access-Control-Allow-Origin: *`: el servidor debe devolver el origen exacto. Spring lo hace cumplir al arrancar o en la primera petición: si combinas `allowCredentials(true)` con `allowedOrigins("*")`, lanza un `IllegalArgumentException` que te sugiere usar `allowedOriginPatterns`.

Y aquí está la trampa: `allowedOriginPatterns("*")` **sí** funciona con credenciales, porque Spring refleja el origen de cada petición en la respuesta. Técnicamente válido, pero en la práctica significa que **cualquier web** puede hacer peticiones autenticadas con las cookies de tus usuarios y leer las respuestas. Es una de las configuraciones inseguras más comunes en auditorías. Usa patrones acotados a tus dominios:

```java
// Bien: subdominios propios, incluso con puertos concretos
config.setAllowedOriginPatterns(List.of(
        "https://*.ejemplo.com",
        "http://localhost:[5173,4200]"));

// Mal: equivale a confiar en todo Internet con las cookies del usuario
config.setAllowedOriginPatterns(List.of("*"));
config.setAllowCredentials(true);
```

Si tu API usa tokens Bearer enviados en la cabecera `Authorization` y no cookies, **no necesitas `allowCredentials`**: el token lo pone tu JavaScript, no el navegador. Activarlo sin necesidad solo amplía la superficie de ataque.

Recuerda también que CORS **no sustituye a la protección CSRF**. Una petición simple (un `POST` de formulario, por ejemplo) llega al servidor y se ejecuta aunque el navegador luego bloquee la lectura de la respuesta. Si autenticas con cookies, mantén CSRF activo y cookies `SameSite`.

## Caché del preflight y la cabecera Vary

Cada *preflight* es una petición extra, con su latencia. `Access-Control-Max-Age` le dice al navegador cuánto tiempo puede reutilizar la respuesta para el mismo origen, URL, método y cabeceras. Dos matices:

- Si **no** envías la cabecera, el navegador cachea el *preflight* solo **5 segundos**. Un `CorsConfiguration` creado con `new` no tiene `maxAge` por defecto (`@CrossOrigin` y `addCorsMappings` sí, 30 minutos), así que configúralo siempre.
- Los navegadores imponen un máximo propio: Chromium limita el valor a 2 horas y Firefox a 24 horas. Poner `maxAge(86400)` no te dará un día entero en Chrome.

La otra cabecera relevante es `Vary`. Como la respuesta cambia según el `Origin` de la petición, Spring añade `Vary: Origin, Access-Control-Request-Method, Access-Control-Request-Headers`. Es imprescindible si delante de la API hay un CDN o una caché HTTP compartida: sin `Vary: Origin`, la caché podría servir a `https://admin.ejemplo.com` una respuesta guardada con `Access-Control-Allow-Origin: https://app.ejemplo.com`, y el navegador la rechazaría. Si tu CDN ignora `Vary` o lo elimina, revisa su configuración antes de culpar a Spring.

## CORS en microservicios: un solo responsable

En una arquitectura con API Gateway aparece un error distinto: *"The 'Access-Control-Allow-Origin' header contains multiple values 'https://app.ejemplo.com, https://app.ejemplo.com', but only one is allowed"*. Ocurre cuando el gateway **y** el microservicio añaden las cabeceras CORS. El navegador exige un único valor y rechaza la respuesta.

![Diagrama de CORS en microservicios: a la izquierda, el problema de cabeceras duplicadas porque el API Gateway y el servicio de pedidos añaden Access-Control-Allow-Origin y el navegador recibe dos valores; a la derecha, la solución con CORS solo en el API Gateway y los servicios de pedidos, pagos y usuarios sin configuración CORS](/diagrams/2026/12/cors-spring-boot/cors-microservicios-cabeceras-duplicadas.webp)

La regla es sencilla: **CORS se configura en un solo sitio, en el borde**, que es el único punto que habla con el navegador. Si usas [Spring Cloud Gateway](/2026/07/spring-cloud-gateway), configura ahí la política global y elimina toda configuración CORS de los servicios internos, que solo reciben tráfico del gateway y no necesitan cabeceras CORS. En Spring Cloud Gateway 5 (WebFlux) las propiedades viven bajo el prefijo `spring.cloud.gateway.server.webflux`:

```yaml
spring:
  cloud:
    gateway:
      server:
        webflux:
          globalcors:
            cors-configurations:
              '[/api/**]':
                allowed-origins:
                  - https://app.ejemplo.com
                allowed-methods: [GET, POST, PUT, PATCH, DELETE]
                allowed-headers: [Authorization, Content-Type]
                max-age: 3600
          # Red de seguridad mientras migras servicios que aún añaden CORS
          default-filters:
            - DedupeResponseHeader=Access-Control-Allow-Origin Access-Control-Allow-Credentials Vary, RETAIN_FIRST
```

`DedupeResponseHeader` elimina los valores duplicados y es útil durante una migración, pero tómalo como un parche temporal: el arreglo correcto es que los servicios dejen de añadir las cabeceras. Lo mismo aplica si el borde es un Nginx, un Ingress o un balanceador que inyecta `add_header Access-Control-Allow-Origin`: o lo hace el proxy, o lo hace Spring, nunca los dos.

Un caso particular son los protocolos de larga duración. El *handshake* de WebSocket no usa CORS sino la comprobación del `Origin` que hace el propio endpoint, y en [WebSocket con Spring Boot](/2026/11/websocket-spring-boot) se configura con `setAllowedOriginPatterns()` en el registro de endpoints STOMP. Los Server-Sent Events, en cambio, son un `GET` normal y siguen las mismas reglas CORS que el resto de la API (incluido `withCredentials` en `EventSource` si usas cookies).

## Cómo probar la configuración CORS

CORS es exactamente el tipo de configuración que alguien "simplifica" en un refactor y que nadie nota hasta producción. Un par de tests con MockMvc lo blindan. En Spring Boot 4, `@AutoConfigureMockMvc` está en el módulo `spring-boot-webmvc-test` (paquete `org.springframework.boot.webmvc.test.autoconfigure`):

```java
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CorsConfigTest {

    @Autowired
    MockMvc mockMvc;

    @Test
    void preflightDeOrigenPermitidoDevuelveCabecerasCors() throws Exception {
        mockMvc.perform(options("/api/pedidos/42")
                        .header(HttpHeaders.ORIGIN, "https://app.ejemplo.com")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "PUT")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization,content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN,
                        "https://app.ejemplo.com"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS,
                        containsString("PUT")));
    }

    @Test
    void preflightDeOrigenDesconocidoSeRechaza() throws Exception {
        mockMvc.perform(options("/api/pedidos/42")
                        .header(HttpHeaders.ORIGIN, "https://atacante.example")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "PUT"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    @Test
    void peticionRealSinTokenDevuelve401ConCabeceraCors() throws Exception {
        // El 401 debe llegar al navegador como 401, no como "error de CORS"
        mockMvc.perform(get("/api/pedidos/42")
                        .header(HttpHeaders.ORIGIN, "https://app.ejemplo.com"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN,
                        "https://app.ejemplo.com"));
    }
}
```

El tercer test es el más valioso: garantiza que los errores de autenticación también llevan las cabeceras CORS, de modo que el frontend puede leer el 401 y redirigir al login en lugar de mostrar un error genérico de red. Para el perfil `test`, define en `application-test.yaml` los mismos orígenes que validas.

## Cómo depurar un error de CORS paso a paso

Cuando aparece el error, no toques código a ciegas. Reproduce el *preflight* con `curl`, que te enseña exactamente qué responde el servidor:

```bash
curl -i -X OPTIONS https://api.ejemplo.com/api/pedidos/42 \
  -H "Origin: https://app.ejemplo.com" \
  -H "Access-Control-Request-Method: PUT" \
  -H "Access-Control-Request-Headers: authorization,content-type"
```

Y después interpreta el mensaje de la consola, que suele decir con bastante precisión qué falta:

| Mensaje en el navegador | Causa probable | Solución |
|---|---|---|
| *No 'Access-Control-Allow-Origin' header is present* | Origen no permitido, o un error (401, 500) devuelto antes de pasar por CORS | Revisa la lista de orígenes y que `.cors()` esté en Spring Security |
| *Response to preflight request doesn't pass access control check: It does not have HTTP ok status* | El `OPTIONS` devuelve 401/403/404 | Activa `http.cors(...)`; no exijas autenticación en el preflight |
| *Method PUT is not allowed by Access-Control-Allow-Methods* | Valores por defecto (`GET`, `HEAD`, `POST`) | Declara `allowedMethods` explícitamente |
| *Request header field authorization is not allowed* | Cabecera no incluida en `allowedHeaders` | Añádela a `allowedHeaders` |
| *The 'Access-Control-Allow-Origin' header contains multiple values* | Gateway/proxy y servicio añaden la cabecera | Configura CORS solo en el borde |
| `The value of the 'Access-Control-Allow-Origin' header must not be the wildcard '*' when the request's credentials mode is 'include'` | `credentials: "include"` con origen `*` | Orígenes explícitos o patrones acotados |
| Respuesta `403` con cuerpo *Invalid CORS request* | Spring rechazó el origen, método o cabecera | El `CorsFilter` está activo: ajusta la configuración, no lo quites |

Tres comprobaciones rápidas resuelven la mayoría de los casos: que el origen coincide **exactamente** (sin barra final, con el mismo esquema y puerto: `http://localhost:5173/` no es lo mismo que `http://localhost:5173`), que el *preflight* devuelve 2xx y que solo hay una cabecera `Access-Control-Allow-Origin`.

## ¿Y si evito CORS con un proxy?

En desarrollo hay una alternativa legítima: que el servidor de desarrollo del frontend haga de proxy. Con Vite, por ejemplo, el navegador llama a `localhost:5173/api` (mismo origen) y Vite reenvía la petición a `localhost:8080`:

```javascript
// vite.config.js
export default {
  server: {
    proxy: {
      "/api": "http://localhost:8080",
    },
  },
};
```

En producción, servir frontend y API bajo el **mismo dominio** (`ejemplo.com` para la SPA y `ejemplo.com/api` enrutado por el Ingress a Spring Boot) elimina CORS por completo, junto con la latencia de los *preflight*. Es una decisión de arquitectura perfectamente válida, sobre todo si ya tienes un gateway o un BFF. CORS sigue siendo necesario cuando la API la consumen frontends en otros dominios: varias aplicaciones, clientes de terceros o entornos de *preview* con subdominios dinámicos.

## Riesgos y trade-offs

- **Comodines con credenciales.** `allowedOriginPatterns("*")` + `allowCredentials(true)` permite que cualquier web lea datos autenticados de tus usuarios. Es el riesgo más grave y el más fácil de introducir copiando un snippet.
- **Patrones demasiado amplios.** `https://*.ejemplo.com` confía en todos tus subdominios; si uno de ellos aloja contenido de terceros o es vulnerable a XSS, hereda acceso a tu API. Y una expresión mal escrita en un filtro propio (`endsWith("ejemplo.com")`) acepta `https://atacanteejemplo.com`.
- **Falsa sensación de seguridad.** CORS no impide que un script o un bot llame a tu API. Si un endpoint no debe ser público, protégelo con autenticación, autorización y rate limiting.
- **Latencia del preflight.** Cada petición no simple puede costar un viaje de ida y vuelta extra. Un `maxAge` razonable o servir todo bajo el mismo origen lo mitiga.
- **Configuración duplicada.** CORS en el gateway, en Nginx y en el servicio a la vez produce cabeceras duplicadas y comportamientos distintos por ruta, difíciles de depurar.

## ¿Cuándo configurar CORS y cuándo no?

Configura CORS en Spring Boot cuando una aplicación que corre en el navegador, servida desde **otro origen**, necesita leer respuestas de tu API: una SPA en otro dominio o puerto, varios frontends que comparten backend, o un widget embebido en webs de clientes. En ese caso, define orígenes concretos por entorno, métodos y cabeceras explícitos y un `maxAge` razonable.

No lo configures en los **servicios internos** que solo reciben tráfico de otros servicios o de un gateway: no hay navegador de por medio y solo añades superficie y riesgo de duplicados. Tampoco lo necesitas si frontend y API comparten origen, ni para clientes que no son navegadores (apps móviles nativas, integraciones servidor a servidor, CLI). Y nunca lo uses como sustituto de la autenticación.

## Buenas prácticas

- **Una sola fuente de verdad**: un bean `CorsConfigurationSource` y `http.cors(...)` en Spring Security; evita mezclarlo con `@CrossOrigin` y `addCorsMappings`.
- **Orígenes explícitos por entorno** en `application-*.yaml`, validados con `@ConfigurationProperties`, nunca `*` en producción.
- **Métodos y cabeceras explícitos**, sin olvidar `PUT`, `PATCH` y `DELETE`, y `Access-Control-Expose-Headers` para `Location`, `ETag` o cabeceras de paginación.
- **`allowCredentials` solo si usas cookies**, y siempre con orígenes concretos o patrones acotados a tus dominios.
- **`maxAge` configurado** (1 hora es un buen punto de partida) para no pagar un *preflight* cada pocos segundos.
- **CORS en el borde**: en el gateway o en la propia API, nunca en las dos capas.
- **Tests de preflight** para orígenes permitidos y rechazados, y para que los 401 lleguen con cabeceras CORS.
- **No silencies el problema** con `permitAll()` sobre `OPTIONS` o con extensiones del navegador que desactivan CORS: arreglas tu máquina, no la de tus usuarios.

## Preguntas frecuentes

### ¿Cómo habilitar CORS en Spring Boot?

Declara un bean `CorsConfigurationSource` con los orígenes, métodos y cabeceras permitidos, y regístralo para tus rutas (por ejemplo `/api/**`). Si usas Spring Security, actívalo en la cadena con `http.cors(cors -> cors.configurationSource(source))`. Sin Spring Security, también puedes usar `WebMvcConfigurer#addCorsMappings` o `@CrossOrigin` en los controladores.

### ¿Por qué mi API funciona en Postman pero falla en el navegador por CORS?

Porque CORS lo aplica el navegador, no el servidor. Postman y `curl` no implementan la política del mismo origen y muestran la respuesta tal cual. El navegador, en cambio, exige que la respuesta incluya `Access-Control-Allow-Origin` con el origen de tu página y bloquea el acceso del JavaScript si no la encuentra.

### ¿Qué es una petición preflight OPTIONS?

Es una petición `OPTIONS` que el navegador envía automáticamente antes de una petición de origen cruzado "no simple", por ejemplo con `Content-Type: application/json`, una cabecera `Authorization` o métodos como `PUT` y `DELETE`. Pregunta al servidor si permite ese origen, método y cabeceras; si la respuesta no es 2xx con las cabeceras CORS correctas, la petición real no se envía.

### ¿Por qué recibo 401 en el preflight con Spring Security y JWT?

Porque la configuración CORS de Spring MVC se aplica después de los filtros de Spring Security, y el *preflight* no lleva token. El filtro de autenticación lo rechaza antes de que se añadan las cabeceras CORS. Se soluciona activando `http.cors(...)` en el `SecurityFilterChain`, que procesa CORS al principio de la cadena y responde al `OPTIONS` sin exigir autenticación.

### ¿Puedo usar allowedOrigins("*") con allowCredentials(true)?

No. La especificación prohíbe el comodín cuando se envían credenciales, y Spring lanza un `IllegalArgumentException` si combinas ambos. Usa orígenes explícitos o `allowedOriginPatterns` con patrones acotados a tus dominios, como `https://*.ejemplo.com`. Evita `allowedOriginPatterns("*")` con credenciales: es válido técnicamente, pero confía en cualquier web.

### ¿Dónde configuro CORS en una arquitectura de microservicios?

En un único punto: el borde que habla con el navegador, normalmente el API Gateway. Los servicios internos no deben añadir cabeceras CORS; si lo hacen, el navegador recibe `Access-Control-Allow-Origin` duplicado y rechaza la respuesta. Durante una migración, el filtro `DedupeResponseHeader` de Spring Cloud Gateway elimina los duplicados.

## Conclusión

CORS en Spring Boot deja de ser un misterio en cuanto se entiende el reparto de papeles: el navegador aplica la política del mismo origen, el servidor solo declara qué orígenes, métodos y cabeceras acepta, y la petición *preflight* es la conversación previa en la que se negocia todo. Con esa imagen en la cabeza, cada mensaje de la consola apunta directamente a su causa: una cabecera que falta, un método no declarado, un `OPTIONS` que no devuelve 2xx o una cabecera duplicada.

En la práctica, la receta es corta: un único `CorsConfigurationSource` alimentado desde `application.yaml`, `http.cors(...)` en Spring Security para que el *preflight* no choque con la autenticación, orígenes explícitos en producción, credenciales solo cuando usas cookies, un `maxAge` razonable, CORS solo en el borde y un par de tests que lo protejan de futuros refactors. Con eso, el *"blocked by CORS policy"* pasa de ser una tarde perdida a un error que diagnosticas en dos minutos con `curl`.
