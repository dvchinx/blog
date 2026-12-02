---
titulo: "Arquitectura por Capas"
seoTitulo: "Arquitectura en capas: qué es, capas y ejemplo en Java"
fecha: "2026-04-29"
fechaActualizacion: "2026-12-02"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Qué es la arquitectura por capas, qué hace cada capa, un ejemplo completo con Spring Boot y en qué se diferencia de MVC y de la arquitectura hexagonal."
imagenPortada: "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&h=500&fit=crop"
etiquetas: ["Programming", "Architecture", "Software"]
categoria: "tech"
keywords: "arquitectura por capas, arquitectura en capas, arquitectura de capas, arquitectura multicapas, arquitectura en capas ejemplos, capas presentación negocio datos, n capas"
---

# Arquitectura por Capas

La **arquitectura por capas** (también llamada arquitectura en capas, multicapa o de *n* capas) organiza una aplicación en niveles horizontales, cada uno con una responsabilidad concreta: presentación, lógica de negocio y acceso a datos. Cada capa solo se comunica con la que tiene inmediatamente debajo, de modo que un cambio en una de ellas afecta lo menos posible a las demás.

Este enfoque ayuda a reducir el acoplamiento, mejora la mantenibilidad y facilita el trabajo en equipo, especialmente en proyectos que crecen con el tiempo. En este artículo verás qué hace cada capa, un ejemplo completo con Java y Spring Boot, los errores más habituales y en qué se diferencia de MVC y de la arquitectura hexagonal.

## ¿Qué es la arquitectura por capas?

En este modelo, la aplicación se divide en capas con responsabilidades distintas. Cada capa puede depender de la capa inmediatamente inferior, pero no debería conocer detalles internos de las capas que están más abajo o más arriba.

La versión clásica tiene **tres capas**:

1. **Presentación**: lo que ve o llama el usuario (pantallas, endpoints de una API).
2. **Negocio**: las reglas que definen qué puede y qué no puede pasar.
3. **Datos**: cómo se guardan y recuperan las cosas.

En aplicaciones más grandes es habitual separar la capa de negocio en dos, lo que da la organización de **cuatro capas** más usada hoy:

- **Capa de presentación**: interfaz de usuario, controladores o endpoints.
- **Capa de aplicación**: casos de uso, coordinación de procesos y lógica de orquestación.
- **Capa de dominio**: reglas de negocio, entidades y validaciones centrales.
- **Capa de infraestructura**: acceso a base de datos, servicios externos, colas y almacenamiento.

No todas las aplicaciones necesitan exactamente las mismas capas, pero esta división sirve como guía para mantener orden y claridad.

## Las capas una por una

| Capa | Responsabilidad | Qué contiene (en Spring Boot) | Qué no debería contener |
| --- | --- | --- | --- |
| Presentación | Recibir peticiones y devolver respuestas | `@RestController`, DTOs de entrada y salida, validación de formato | Reglas de negocio, SQL |
| Aplicación | Orquestar un caso de uso de principio a fin | `@Service`, transacciones, llamadas a varios repositorios | Detalles HTTP, consultas SQL escritas a mano |
| Dominio | Reglas que siempre deben cumplirse | Entidades, value objects, excepciones de negocio | Anotaciones web, dependencias de frameworks externos |
| Infraestructura | Hablar con el mundo exterior | Repositorios JPA, clientes HTTP, productores de mensajes | Decisiones de negocio |

Una pista práctica: si para entender una regla de negocio tienes que leer un controlador o una consulta SQL, esa regla está en la capa equivocada.

## Objetivo principal

El propósito de esta arquitectura es separar preocupaciones. En vez de mezclar lógica de negocio, persistencia y presentación en el mismo lugar, cada responsabilidad vive en su propia capa.

Eso permite:

- cambiar una parte sin afectar tanto a las demás,
- escribir pruebas más enfocadas,
- reutilizar lógica de negocio,
- y entender mejor el sistema completo.

## Ejemplo de flujo

Imagina una API para crear pedidos:

1. La **capa de presentación** recibe la solicitud HTTP.
2. La **capa de aplicación** valida la intención del caso de uso y coordina el proceso.
3. La **capa de dominio** aplica reglas como stock disponible o límites de compra.
4. La **capa de infraestructura** guarda el pedido en la base de datos.
5. La respuesta vuelve hacia arriba hasta el cliente.

Cada capa cumple su rol sin asumir responsabilidades ajenas.

## Ejemplo completo en Java con Spring Boot

Veamos ese mismo flujo en código. La estructura de paquetes deja ver las capas de un vistazo:

```text
com.tienda.pedidos
├── presentacion
│   ├── PedidoController.java
│   └── dto
│       ├── CrearPedidoRequest.java
│       └── PedidoResponse.java
├── aplicacion
│   └── PedidoService.java
├── dominio
│   ├── Pedido.java
│   ├── Producto.java
│   ├── ProductoNoEncontradoException.java
│   └── StockInsuficienteException.java
└── infraestructura
    ├── PedidoRepository.java
    └── ProductoRepository.java
```

**Presentación.** El controlador solo traduce HTTP a una llamada al caso de uso y el resultado a una respuesta. No decide nada:

```java
@RestController
@RequestMapping("/pedidos")
public class PedidoController {

    private final PedidoService pedidoService;

    public PedidoController(PedidoService pedidoService) {
        this.pedidoService = pedidoService;
    }

    @PostMapping
    public ResponseEntity<PedidoResponse> crear(@Valid @RequestBody CrearPedidoRequest request) {
        Pedido pedido = pedidoService.crearPedido(request.productoId(), request.cantidad());
        return ResponseEntity.status(HttpStatus.CREATED).body(PedidoResponse.desde(pedido));
    }
}
```

```java
public record CrearPedidoRequest(@NotNull Long productoId, @Positive int cantidad) {}

public record PedidoResponse(Long id, Long productoId, int cantidad) {
    static PedidoResponse desde(Pedido pedido) {
        return new PedidoResponse(pedido.getId(), pedido.getProductoId(), pedido.getCantidad());
    }
}
```

La validación de formato (que la cantidad sea positiva) se queda en la frontera, con [Bean Validation](/2026/06/spring-boot-validation). Las reglas de negocio van más abajo.

**Aplicación.** El servicio coordina el caso de uso: busca lo que necesita, delega la regla en el dominio y guarda el resultado dentro de una transacción:

```java
@Service
public class PedidoService {

    private final ProductoRepository productoRepository;
    private final PedidoRepository pedidoRepository;

    public PedidoService(ProductoRepository productoRepository, PedidoRepository pedidoRepository) {
        this.productoRepository = productoRepository;
        this.pedidoRepository = pedidoRepository;
    }

    @Transactional
    public Pedido crearPedido(Long productoId, int cantidad) {
        Producto producto = productoRepository.findById(productoId)
                .orElseThrow(() -> new ProductoNoEncontradoException(productoId));

        Pedido pedido = Pedido.crear(producto, cantidad);
        return pedidoRepository.save(pedido);
    }
}
```

El `@Transactional` garantiza que descontar el stock y guardar el pedido ocurren juntos o no ocurren. Si quieres entender bien sus reglas, mira la guía de [@Transactional en Spring Boot](/2026/06/spring-transaction-management).

**Dominio.** La regla "no se puede pedir más de lo que hay en stock" vive en la entidad, no en el controlador ni en el servicio:

```java
@Entity
public class Pedido {

    @Id
    @GeneratedValue
    private Long id;
    private Long productoId;
    private int cantidad;

    protected Pedido() {}

    private Pedido(Long productoId, int cantidad) {
        this.productoId = productoId;
        this.cantidad = cantidad;
    }

    public static Pedido crear(Producto producto, int cantidad) {
        if (cantidad > producto.getStock()) {
            throw new StockInsuficienteException(producto.getId(), cantidad);
        }
        producto.descontarStock(cantidad);
        return new Pedido(producto.getId(), cantidad);
    }

    // getters
}
```

`Producto` es otra entidad con su `stock` y un método `descontarStock`. Como está gestionada por JPA dentro de la transacción del servicio, el stock descontado se guarda al hacer commit sin una llamada explícita a `save`.

**Infraestructura.** Con [Spring Data JPA](/2026/06/spring-data-jpa), el acceso a datos se reduce a declarar interfaces:

```java
public interface PedidoRepository extends JpaRepository<Pedido, Long> {}

public interface ProductoRepository extends JpaRepository<Producto, Long> {}
```

Si mañana cambias la base de datos o el ORM, el controlador y la regla de stock no se enteran. Y la regla se puede probar con un test unitario normal, sin levantar Spring ni una base de datos.

## Capas estrictas y capas relajadas

Hay dos formas de aplicar la regla de dependencias:

- **Capas estrictas (closed layers)**: cada capa solo puede llamar a la inmediatamente inferior. El controlador nunca toca un repositorio directamente.
- **Capas relajadas (open layers)**: una capa puede saltarse alguna intermedia. Por ejemplo, un endpoint de solo lectura que consulta un repositorio sin pasar por un servicio.

Las capas estrictas dan más orden; las relajadas evitan servicios que solo reenvían llamadas. Una regla razonable: estrictas para todo lo que modifica datos y relajadas, con cuidado, para consultas simples.

## Capas (layers) frente a niveles (tiers)

Se confunden a menudo, pero no son lo mismo:

- Las **capas** (*layers*) son una separación **lógica** del código. Las cuatro capas del ejemplo viven en el mismo proceso y el mismo despliegue.
- Los **niveles** (*tiers*) son una separación **física**: navegador, servidor de aplicaciones y servidor de base de datos, cada uno en su máquina.

Una "arquitectura de tres niveles" suele tener, dentro del servidor de aplicaciones, varias capas. Y una [arquitectura cliente-servidor](/2026/04/arquitectura-cliente-servidor) describe niveles, no capas.

## Ventajas de esta arquitectura

- **Separación clara de responsabilidades**: cada capa tiene un propósito definido.
- **Mantenibilidad**: resulta más fácil localizar y modificar comportamientos.
- **Pruebas más simples**: puedes probar reglas de negocio sin depender de la UI o la base de datos.
- **Escalabilidad del código**: el proyecto puede crecer de forma más organizada.
- **Trabajo en equipo**: distintos desarrolladores pueden enfocarse en capas diferentes.

## Desventajas y límites

Aunque es muy útil, también tiene retos:

- **Puede volverse rígida** si las capas se diseñan con demasiada burocracia.
- **Añade complejidad** en proyectos pequeños donde no hace falta tanta separación.
- **Riesgo de sobreabstracción**: crear demasiadas interfaces y clases sin valor real.
- **Dependencias mal gestionadas**: si no se respeta la dirección de dependencias, el diseño pierde sentido.

Por eso conviene usarla con criterio y no como una regla absoluta.

## Errores comunes

1. **Lógica de negocio en el controlador.** Si el controlador comprueba el stock o calcula precios, esa regla no se puede reutilizar desde otro punto de entrada (un job, un consumidor de mensajes) y es difícil de probar.
2. **Exponer entidades JPA en la API.** Devolver la entidad directamente acopla el contrato público al modelo de base de datos y provoca problemas de carga perezosa. Usa DTOs en la capa de presentación.
3. **Servicios que solo reenvían llamadas.** Un servicio cuyo único código es `return repository.findById(id)` no aporta nada. O tiene una razón de ser (transacción, reglas, orquestación) o sobra.
4. **El dominio depende de la infraestructura.** Si una entidad importa un cliente HTTP o un repositorio, la dirección de dependencias está al revés.
5. **Dependencias circulares entre capas.** Que un repositorio llame a un servicio es una señal clara de que las responsabilidades están mezcladas.

## Cuándo conviene usarla

La arquitectura por capas funciona bien cuando:

- la aplicación tiene varios procesos de negocio,
- el equipo necesita una estructura fácil de entender,
- hay una vida útil larga del producto,
- y se espera que el sistema evolucione con frecuencia.

Es especialmente útil en aplicaciones empresariales, APIs, sistemas internos y productos donde la claridad del dominio importa mucho.

## Buenas prácticas

1. **Define responsabilidades sin ambigüedad**. Evita que una capa haga trabajo de otra.
2. **Haz que las dependencias apunten hacia el núcleo**. La infraestructura debería adaptarse al dominio, no al revés.
3. **Mantén la lógica de negocio fuera de la UI**. La presentación solo debe mostrar y capturar datos.
4. **Usa casos de uso para coordinar procesos**. Así la capa de aplicación no se convierte en un bloque caótico.
5. **Evita duplicar validaciones innecesarias**. Aplica validaciones en el lugar correcto.
6. **Prueba el dominio de forma aislada**. Las reglas importantes deben poder validarse sin dependencias externas.

## Arquitectura por capas vs MVC

Es una de las dudas más frecuentes, y la respuesta es que resuelven problemas distintos:

- **[MVC](/2026/05/arquitectura-mvc)** (Modelo-Vista-Controlador) organiza la **capa de presentación**: separa cómo se muestran los datos (vista) de cómo se recibe la interacción (controlador).
- **La arquitectura por capas** organiza **toda la aplicación**: presentación, negocio y datos.

Por eso conviven sin problema: en una aplicación Spring con capas, la capa de presentación suele seguir el patrón MVC, y el "modelo" de MVC delega en las capas de aplicación y dominio.

## Arquitectura por capas vs hexagonal

La [arquitectura hexagonal](/2026/06/arquitectura-hexagonal) (y Clean Architecture, que parte de la misma idea) cambia la dirección de las dependencias:

- En las **capas clásicas**, la lógica de negocio depende de la capa de datos que tiene debajo.
- En la **hexagonal**, el dominio está en el centro y no depende de nada: la base de datos es un adaptador que implementa una interfaz definida por el dominio.

La hexagonal protege mejor el dominio y facilita cambiar la infraestructura, a cambio de más interfaces y más estructura. Para muchas APIs CRUD con reglas moderadas, unas capas bien respetadas son suficientes.

## Relación con otras arquitecturas

La arquitectura por capas no compite necesariamente con otros estilos. De hecho, puede convivir con varios de ellos.

- En un **[monolito](/2026/04/arquitectura-monolitica)**, la aplicación puede estar organizada por capas.
- En una solución de **[microservicios](/2026/01/microservicios-spring-boot)**, cada servicio puede internamente seguir una estructura por capas.
- En algunos casos, puede combinarse con enfoques como **Clean Architecture** o **Hexagonal Architecture**.

La diferencia principal está en cuánto separas el dominio de los detalles técnicos y cómo controlas el flujo de dependencias.

## ¿Es una arquitectura obsoleta?

No. Aunque existen enfoques más modernos o más estrictos, la arquitectura por capas sigue siendo muy válida. Muchas aplicaciones exitosas continúan usándola porque ofrece un equilibrio razonable entre orden, simplicidad y productividad.

El problema no es el patrón, sino su implementación. Una arquitectura por capas mal aplicada puede volverse rígida y confusa; bien aplicada, sigue siendo una base sólida para software mantenible.

## Preguntas frecuentes

**¿Cuántas capas debe tener una aplicación?**
No hay un número correcto. Tres (presentación, negocio y datos) bastan para la mayoría de aplicaciones; cuatro, separando aplicación y dominio, ayudan cuando las reglas de negocio crecen. Añadir capas sin una responsabilidad clara solo suma código.

**¿Qué es una arquitectura de n capas o multicapa?**
Es el mismo concepto generalizado: la aplicación se divide en *n* capas, cada una apoyada en la inferior. Tres y cuatro capas son los casos más comunes.

**¿La arquitectura por capas sirve para microservicios?**
Sí. Cada microservicio suele organizarse internamente por capas. La arquitectura por capas describe cómo se ordena el código dentro de un servicio; los microservicios, cómo se reparte el sistema entre servicios.

**¿Dónde van las validaciones?**
Las de formato (campos obligatorios, rangos) en la frontera, en la capa de presentación. Las de negocio (stock, permisos, límites) en el dominio o la capa de aplicación, para que se cumplan venga de donde venga la petición.

## Conclusión

La arquitectura por capas es una forma práctica de construir aplicaciones con responsabilidades claras y evolución controlada. Su valor está en ordenar el código, reducir el acoplamiento y facilitar el mantenimiento a largo plazo.

Si el proyecto requiere crecer sin perder claridad, este enfoque sigue siendo una de las mejores decisiones para empezar con una base sólida.
