---
titulo: "Claude Duet: qué es el agente proactivo de Anthropic, cómo funciona y qué cambia ahora que sale de la vista previa"
seoTitulo: "Claude Duet: qué es, cómo funciona y cómo usarlo"
fecha: "2026-12-12"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Claude Duet, el agente proactivo de Anthropic: qué es, cómo funciona por dentro, seguridad, precio, disponibilidad en 150 países y comparativa con Dots y Muse."
imagenPortada: "https://i.imgur.com/yDKEaoX.png"
etiquetas: ["Anthropic", "Claude", "Inteligencia Artificial", "Seguridad IA", "LLM", "Noticias"]
categoria: "tech"
keywords: "claude duet, qué es claude duet, claude duet anthropic, agente proactivo de anthropic, agente de ia proactivo, claude duet cómo funciona, claude duet precio, claude duet disponibilidad, claude duet latinoamérica, claude duet españa, claude duet vs dots, claude duet vs openai dots vs meta muse, claude duet seguridad, claude duet claude code, claude duet vs claude cowork, claude opus 5.5 agente, claude code headless cron"
---

# Claude Duet: qué es el agente proactivo de Anthropic, cómo funciona y qué cambia ahora que sale de la vista previa

Llevamos tres años hablando con la IA de la misma forma: abres una ventana, escribes, esperas la respuesta y cierras. **Claude Duet** rompe ese patrón. Es la app de Anthropic en la que Claude funciona como **agente proactivo**: te escribe él primero con lo que necesita tu atención, trabaja en segundo plano en su propio computador en la nube mientras tú haces otra cosa y te pide permiso antes de enviar, pagar, firmar o borrar algo en tu nombre. Se presentó el 21 de octubre como *research preview* con lista de espera, solo en EE. UU., y el **10 de diciembre de 2026** Anthropic la sacó de la vista previa, quitó la lista de espera y la abrió en **más de 150 países**, incluida Latinoamérica.

Para un desarrollador, Duet es interesante por dos motivos. El primero es práctico: ahora puede lanzar **sesiones de Claude Code** y proyectos de Claude desde el móvil, así que se convierte en una especie de "jefe de gabinete" que también delega código. El segundo es de arquitectura: Duet es uno de los primeros agentes masivos que muestran en público **cómo se aísla un agente que actúa por ti**, con un navegador en una máquina virtual separada, credenciales que el modelo nunca ve y un clasificador de acciones que corre fuera del modelo. En este artículo explico qué es Claude Duet, cómo funciona por dentro, qué cambió con el lanzamiento general, cuánto cuesta, cómo se compara con Dots de OpenAI y Muse de Meta, y cómo montar una versión casera con Claude Code si lo que quieres es control total.

## ¿Qué es Claude Duet?

**Claude Duet es una app independiente de Anthropic (iOS, Android, Mac y web) en la que Claude, sobre el modelo Claude Opus 5.5, actúa como agente proactivo: vigila tus apps conectadas, te envía un resumen cada mañana, ejecuta tareas en segundo plano en un computador en la nube y pide tu aprobación antes de cualquier acción con consecuencias.**

La diferencia con el Claude de siempre es quién empieza la conversación. En la app de Claude, tú abres un chat y trabajas junto al modelo. En Duet, en palabras de la propia Anthropic, *"Claude Duet comes to you"*: el agente se acerca a ti cuando hay algo que decidir. Se le habla como a una persona, por mensajes, en un único hilo continuo, y reutiliza lo que ya tienes en tu cuenta de Claude: memoria, skills y conectores.

Anthropic lo diseñó para **profesionales y dueños de pequeñas empresas**. Los ejemplos que acompañaron el lanzamiento lo dejan claro: revisar facturas impagadas en QuickBooks o Stripe y redactar recordatorios, preparar nóminas en Gusto, redactar seguimientos en HubSpot a partir del historial de cada cliente, publicar una oferta de empleo en LinkedIn tras tu revisión o preparar acuerdos en Docusign. En el extremo más técnico, también crea paneles con datos de decenas de herramientas, previsiones financieras, prototipos y aplicaciones web.

Duet no salió de la nada. Es la evolución de **Claude Cowork**, el agente de escritorio que en septiembre se integró en la app principal de Claude, y llega como respuesta directa a **Dots**, los agentes siempre activos que OpenAI presentó en su DevDay de septiembre, y a **Muse**, el agente personal de Meta. Ya lo adelantamos en el [cierre de octubre en IA](/2026/10/noticias-ia-cierre-octubre-2026); ahora que cualquiera con un plan de pago puede usarlo, toca verlo en detalle.

## Cómo funciona Claude Duet por dentro

La idea central es sencilla: **cada usuario tiene su propio computador en la nube**. Ahí vive el agente, ahí guarda su memoria y su lista de tareas, y desde ahí trabaja aunque tu portátil esté apagado y el móvil en el bolsillo. Tú solo ves la app: mensajes, tarjetas de aprobación y resultados.

![Arquitectura de Claude Duet: la app en iOS, Android, Mac y web se comunica con un agente Claude Opus 5.5 que vive en un computador en la nube, con un navegador aislado en su propia máquina virtual, un proxy de credenciales y un clasificador de acciones que se interpone antes de los conectores como Gmail, Slack, Calendar, Stripe y Shopify](/diagrams/2026/12/claude-duet/arquitectura-claude-duet-agente-proactivo.webp)

Las piezas, según la documentación de seguridad que Anthropic publicó el 23 de octubre:

- **El agente**: Claude Opus 5.5 por defecto. No se puede elegir otro modelo. Anthropic justifica la elección por el **criterio**: decidir qué te necesita, qué puede esperar y cuándo consultarte primero es lo más difícil del producto.
- **Las máquinas de trabajo**: donde el agente ejecuta pasos, genera documentos, hojas de cálculo o presentaciones y guarda el estado de las tareas.
- **Los conectores**: más de **15.000 conectores y plugins** del Claude Marketplace (eran unos 6.000 en octubre), basados en el ecosistema de **Model Context Protocol (MCP)**. Gmail, Google Calendar, Slack, Google Docs, Stripe, Shopify, HubSpot, Canva... Si una app tiene conector, Duet la usa por API, que es más rápido y fiable que un navegador.
- **El navegador aislado**: cuando no hay conector, Duet usa un navegador que corre en **su propia máquina virtual**, separada del modelo y de las máquinas de trabajo. El agente solo lo controla con un conjunto fijo de comandos (abrir página, hacer clic, escribir). El código de las webs y las cookies se quedan en esa máquina; al agente solo le llega el texto de la página y las descargas.
- **El proxy de credenciales**: el modelo **nunca ve tus contraseñas, cookies ni tokens**. Las contraseñas se escriben en un formulario seguro de la app que las cifra con una clave de un solo uso que solo existe en la máquina del navegador; los tokens de las apps se guardan como marcadores de posición y un proxy fuera de la máquina del agente inserta el valor real en cada petición.
- **El clasificador de acciones**: una comprobación automática que corre **fuera del modelo** —la misma familia de clasificadores del *auto mode* de Claude Code— y verifica que cada acción importante coincide con lo que pediste. Como no está dentro del modelo, una instrucción escondida en una web no puede convencerlo.

Si este diseño te suena, es porque es la versión de producto de lo que defendíamos para agentes empresariales en el artículo sobre [guardrails para agentes de Spring AI con Countersign](/2026/11/countersign-guardrails-spring-ai): políticas fuera del LLM, aprobación humana para lo irreversible y separación estricta entre el modelo y los secretos.

### El ciclo proactivo: resumen, revisiones y tareas

Lo que hace "proactivo" a Duet no es magia, sino un bucle bien calibrado. Cada mañana envía un **resumen breve** con prioridades, conflictos de calendario y conversaciones pendientes. Durante el día **revisa tus cuentas conectadas cada pocas horas** —no en tiempo real, porque vigilar sin pausa agotaría los límites del plan— y solo te escribe cuando algo lo merece: una petición urgente en un canal de Slack donde ni siquiera te mencionaron, una visita agendada en el día equivocado o una llamada que choca con tu vuelo.

![Ciclo proactivo de Claude Duet: resumen matutino, revisión de las apps cada pocas horas, detección de lo urgente, preparación del trabajo y aprobación o informe, con la lista de tareas activas, guardadas y completadas en el centro y la posibilidad de abrir una sesión de Claude Code](/diagrams/2026/12/claude-duet/ciclo-proactivo-claude-duet.webp)

Cuando le encargas algo, basta un mensaje corto. Duet decide en segundo plano qué apps usar y qué pasos seguir, y te avisa cuando termina o cuando necesita tu revisión. Con el lanzamiento general apareció la pestaña **Tasks**, que reúne tareas activas, guardadas y completadas en un mismo sitio y funciona como una lista de pendientes compartida entre tú y el agente. Cada tarea tiene su propia página y puedes corregir el rumbo a mitad de camino.

Un detalle de la versión de diciembre que mejora mucho la convivencia: Duet **espera a una pausa en la conversación** para notificarte, en lugar de interrumpir mientras le estás escribiendo.

## Qué cambió el 10 de diciembre: Claude Duet sale de la vista previa

El anuncio del 10 de diciembre es más que un "ya no hay lista de espera". Estos son los cambios, según el [anuncio oficial de Anthropic](https://claude.com/resources/articles/claude-duet-waitlist-lifted):

| Aspecto | Research preview (21 de octubre) | Lanzamiento general (10 de diciembre) |
|---|---|---|
| Acceso | Lista de espera | Sin lista de espera |
| Países | Solo EE. UU. | Más de 150 países (sin EEE, Reino Unido ni Suiza) |
| Planes | Pro y Max | Pro, Max, Ultra y Team; beta privada para Enterprise |
| Plataformas | iOS, Android y web | iOS, Android, **Mac** y web |
| Conectores | Más de 6.000 | Más de 15.000 |
| Navegador | Oculto para el usuario | Visible, con **traspaso de control** |
| Aprobaciones | Para todo lo sensible | Un tercio menos de consultas en correo, calendario y documentos, con recomendación incluida |
| Reglas | — | **Reglas permanentes** ("publica en este canal sin preguntar") |
| Inicio de sesión | Formulario seguro | Formulario seguro + **1Password** en países elegibles |
| Desarrolladores | — | Lanza **proyectos y sesiones de Claude Code** |
| Mac | — | **Uso del computador** opcional en macOS |

Tres de estos cambios responden a las críticas más repetidas de la vista previa:

1. **El navegador ya no es una caja negra.** En octubre no podías ver lo que hacía el agente en la web, y las reseñas que compararon Duet con Dots lo señalaban como la gran desventaja. Ahora puedes **mirar su navegador en vivo, tomar el control** —por ejemplo, para iniciar sesión o completar un pago— y devolvérselo a Claude, que continúa desde ese punto. El navegador y el formulario seguro están diseñados para no ver tus credenciales.
2. **Menos tarjetas de aprobación.** Pedir permiso para todo es seguro, pero agota. Duet pregunta aproximadamente **un tercio menos** antes de trabajar con correo, calendario y documentos, y cuando pregunta incluye su recomendación. Las acciones de mayor riesgo, como pagos y borrados, **siguen requiriendo aprobación siempre**.
3. **Reglas permanentes.** Puedes decirle, por ejemplo, que publique actualizaciones en un canal concreto de Slack sin consultarte. Hay pasos que Anthropic excluye explícitamente de las reglas de "no vuelvas a preguntar": pagar, enviar dinero, borrar un pedido o crear una cuenta.

Anthropic prometió publicar más detalles sobre sus salvaguardas "en los próximos días" y tiene programado un webinar para el **17 de diciembre**. También anunció lo que viene: soporte para el EEE, Reino Unido y Suiza, la posibilidad de escribirle a Duet por correo y otras plataformas de mensajería, y un gestor de contraseñas integrado.

## Seguridad de Claude Duet: tres niveles de permiso y un clasificador fuera del modelo

Darle a un agente acceso a tu correo, tu calendario y tu tarjeta no es poca cosa, y es justo la pregunta que más se repite en foros y en Hacker News: ¿qué pasa si malinterpreta un correo o una web maliciosa le da instrucciones? La respuesta de Anthropic se organiza en **tres niveles**.

![Niveles de permiso en Claude Duet: lo que hace solo, como leer correo y calendario, redactar borradores y preparar informes; lo que requiere aprobación, como enviar mensajes, pagar, firmar documentos y borrar archivos; y lo que nunca hace, como operar en bolsa, mover dinero entre cuentas o entrar en cuentas ajenas, con reglas permanentes que convierten acciones aprobables en automáticas](/diagrams/2026/12/claude-duet/niveles-permiso-claude-duet-seguridad.webp)

- **Lo hace solo**: leer, investigar, redactar y preparar trabajo.
- **Pide aprobación**: antes de enviar un mensaje sensible, pagar, firmar o borrar, Duet te muestra la acción exacta, el destino y el contenido —incluidos **todos los destinatarios**— y espera.
- **Nunca, ni con tu aprobación**: operar con valores bursátiles, mover dinero entre cuentas o acceder a la cuenta de otra persona.

A eso se suman dos capas que me parecen lo más valioso del diseño:

**Un clasificador de información saliente.** Cada mensaje que Duet envía pasa por un clasificador con dos categorías. En la de "nunca compartir" están credenciales, números completos de tarjeta o cuenta bancaria e identificaciones oficiales. En la de "requiere consentimiento" están la información de salud y de finanzas personales, que solo sale si lo indicaste explícitamente. Si un mensaje se bloquea, Duet puede reescribirlo sin el dato sensible y mostrártelo para que lo apruebes. Anthropic reconoce que el clasificador a veces fallará en ambos sentidos.

**Pagos con tarjetas de un solo uso.** Las compras pasan por **Link**, la billetera de Stripe, o por Shop Pay de Shopify. Duet confirma el artículo contigo, Link pide tu aprobación del gasto y paga con una **tarjeta virtual limitada a un comercio y a un importe**. Ni Duet ni el comercio ven tu número real.

Para la inyección de prompts, la defensa principal es arquitectónica: como la comprobación de aprobación corre **fuera del modelo**, una instrucción escondida en una página no puede cambiar su resultado. Duet además se identifica con un **User-Agent propio** y publica sus direcciones IP, de modo que cualquier web puede bloquearlo; algunos sitios grandes ya lo hacen. Hubo *red teaming*, una prueba de penetración externa con acceso al código fuente y el producto está cubierto por el programa de *bug bounty* de Anthropic en HackerOne.

En cuanto a la memoria: el historial y lo aprendido persisten entre tareas hasta que lo borras o reinicias la memoria. Desconectar una app corta el acceso nuevo, pero lo ya aprendido se queda hasta que reinicies la memoria desde los ajustes. Duet **pide permiso antes de aprender tu estilo de escritura**, y borrar la cuenta elimina todo lo que tiene guardado. Lo que Anthropic no publica es un plazo concreto de retención ni las tasas de error del clasificador: si tu empresa tiene requisitos de cumplimiento, es lo primero que deberías preguntar.

## Claude Duet para desarrolladores: sesiones de Claude Code desde el móvil

La novedad de diciembre que más afecta a quien escribe código es que Duet puede **iniciar proyectos de Claude y sesiones de Claude Code** desde la app. Tú eliges qué puede leer y sobre qué puede actuar cada sesión; a partir de ahí, Duet les envía mensajes sin mostrarte una tarjeta de permiso cada vez, y el **auto mode** de Claude Code revisa cada acción.

En la práctica, esto cambia el flujo de trabajo de un *tech lead*. Un ejemplo realista:

1. El resumen matutino te avisa de que un cliente reportó en Slack un error al exportar facturas y que hay un issue abierto sin responder.
2. Le dices a Duet: "Abre una sesión de Claude Code en el repo de facturación, reproduce el error con un test y propón un arreglo".
3. Duet lanza la sesión, la sigue y te escribe cuando hay un *pull request* listo para revisar o cuando la sesión necesita una decisión.
4. Mientras tanto, redacta la respuesta al cliente en Slack y la deja pendiente de tu aprobación.

El equipo de Karan Ahuja en Anthropic contó que usa Duet para agendar entrevistas con usuarios, prototipar y enviar código, y Boris Cherny —creador de Claude Code— lo usa para repasar su lista de tareas mientras camina. No es un IDE ni pretende serlo: es la capa que **coordina** el trabajo y te trae las decisiones, mientras Claude Code hace el trabajo pesado en el repositorio.

## Precio, límites y disponibilidad de Claude Duet

**Claude Duet no tiene precio propio**: está incluido en los planes de pago de Claude y consume **los mismos límites** que Claude y Claude Code (las ventanas de cinco horas y los límites semanales). Al momento del lanzamiento de octubre, Pro costaba 20 dólares al mes (17 con pago anual) y Max partía de 100 dólares al mes.

Ese "incluido" tiene letra pequeña. Las revisiones en segundo plano consumen límites, y las tareas grandes —un modelo financiero, una presentación completa— necesitan muchos más turnos del modelo que un chat normal. Si usas Claude Code de forma intensiva con un plan Pro, es probable que Duet compita con tus sesiones por el mismo presupuesto. Ajusta con qué frecuencia y sobre qué quieres que te avise.

Sobre la disponibilidad:

- **Planes**: Pro, Max, Ultra y Team. Enterprise puede pedir acceso a una beta privada a través de su equipo de cuenta.
- **Plataformas**: iOS, Android, Mac y web (claude.ai/duet).
- **Países**: más de 150, lo que incluye la mayoría de Latinoamérica. **No está disponible** en el Espacio Económico Europeo, el Reino Unido ni Suiza; Anthropic dice que son los siguientes, sin fecha.
- **Lo que no hace todavía**: no se conecta a Microsoft 365, no accede a tus archivos locales (salvo acceso de solo lectura a archivos que elijas y el uso del computador opcional en Mac), no mantiene conversaciones de voz en vivo y no llama ni envía SMS a otras personas.

## Claude Duet vs Dots vs Muse: comparativa de agentes proactivos

Diciembre ha sido el mes en que los tres grandes agentes personales se expandieron casi a la vez: OpenAI llevó **Dots** a ChatGPT Plus en todo el mundo el 2 de diciembre, incluida Europa; Meta abrió **Muse** en la Unión Europea el 7 de diciembre, tras su llegada a Reino Unido en noviembre que contamos en el [cierre de noviembre en IA](/2026/11/noticias-ia-cierre-noviembre-2026); y Anthropic sacó Duet de la vista previa el 10.

| | Claude Duet | Dots (OpenAI) | Muse (Meta) |
|---|---|---|---|
| Lanzamiento | 21 de octubre de 2026 | 29 de septiembre de 2026 (DevDay) | 8 de septiembre de 2026 |
| Modelo | Claude Opus 5.5 | GPT-6 Astra | Muse Spark |
| Enfoque | Trabajo: profesionales y pymes | Trabajo y vida personal, también equipos | Vida personal: recados, compras, viajes |
| Precio de entrada | Plan Pro (sin coste extra) | ChatGPT Plus, 20 USD/mes (un dot incluido) | Gratis, con suscripciones opcionales |
| Europa | No (EEE, Reino Unido y Suiza pendientes) | Sí, desde el 2 de diciembre | Sí, desde el 7 de diciembre |
| Dónde vive | App propia (iOS, Android, Mac, web) | Dentro de ChatGPT, con Slack y Teams | App propia y WhatsApp |
| Computador propio | Sí, con navegador en VM aislada | Sí, con navegador | Sí, Muse Secure VM |
| Integraciones | Más de 15.000 conectores y plugins | Más de 4.000 apps | Conectores y comercios locales |

Los tres convergen en la misma arquitectura —**una VM por usuario, navegador propio, credenciales fuera del modelo y aprobación humana para lo irreversible**—, lo que indica que la industria ya tiene un patrón para agentes que actúan en tu nombre. Las diferencias están en el foco y en el precio. **Duet** es el más orientado al trabajo y el único que se integra con Claude Code; **Dots** tiene la ventaja de vivir dentro de ChatGPT, con más de mil millones de usuarios semanales, y de estar ya en Europa; **Muse** es el más barato y el más personal, pero arrastra dudas de privacidad: el regulador irlandés ya puso el foco en él y empleados de la propia Meta se quejaron de recordatorios sobre chats de Signal que nunca conectaron. Para el contexto de Dots, puedes leer nuestro [arranque de octubre en IA](/2026/10/noticias-ia-octubre-2026).

## Claude Duet vs construir tu propio agente con Claude Code

Una pregunta frecuente entre desarrolladores es si Duet aporta algo frente a un *cron* que ejecute Claude Code en modo no interactivo. La respuesta corta: aporta precisamente lo que es difícil construir bien —aislamiento del navegador, gestión de credenciales, clasificadores y una app móvil con aprobaciones—, pero a cambio no eliges el modelo, ni la frecuencia exacta de las revisiones, ni puedes inspeccionar sus reglas internas.

Si necesitas lo segundo, la base es la CLI de Claude Code con `-p`, documentada en la [guía de ejecución programática de Claude Code](https://code.claude.com/docs/es/headless). Un resumen matutino casero en *crontab* queda así:

```bash
# crontab -e
# De lunes a viernes a las 7:30: resumen del repo y de los issues abiertos.
# --allowedTools limita lo que puede hacer sin pedir permiso (aquí, solo leer
# y usar la CLI de GitHub en modo lectura); --output-format json devuelve
# el texto en el campo "result" junto con el session_id y metadatos.
30 7 * * 1-5 cd ~/proyectos/facturacion && \
  claude -p "$(cat ~/agentes/resumen-matutino.md)" \
    --allowedTools "Read,Grep,Bash(gh issue list:*),Bash(gh pr list:*)" \
    --output-format json > ~/resumenes/$(date +\%F).json 2>> ~/resumenes/errores.log
```

Y si tu equipo vive en Spring Boot, puedes llevar la misma idea a un servicio con `@Scheduled` —lo explicamos a fondo en [tareas programadas en Spring Boot con @Scheduled](/2026/07/spring-scheduling)— que ejecute la CLI, lea el JSON y deje la decisión en manos de una persona:

```java
@Component
@RequiredArgsConstructor
@Slf4j
public class ResumenMatutinoJob {

    private final ObjectMapper objectMapper;
    private final NotificadorSlack notificador; // tu propio adaptador

    // De lunes a viernes a las 7:30, hora de Bogotá
    @Scheduled(cron = "0 30 7 * * MON-FRI", zone = "America/Bogota")
    public void generarResumen() {
        try {
            Process proceso = new ProcessBuilder(
                    "claude", "-p", Files.readString(Path.of("prompts/resumen-matutino.md")),
                    // Solo lectura: el agente no puede modificar nada sin aprobación humana
                    "--allowedTools", "Read,Grep,Bash(gh issue list:*),Bash(gh pr list:*)",
                    "--output-format", "json")
                .directory(new File("/srv/repos/facturacion"))
                .redirectErrorStream(false)
                .start();

            if (!proceso.waitFor(10, TimeUnit.MINUTES)) {
                proceso.destroyForcibly();
                log.warn("El resumen matutino superó el tiempo máximo");
                return;
            }

            JsonNode salida = objectMapper.readTree(proceso.getInputStream());
            if (salida.path("is_error").asBoolean(false)) {
                log.error("Claude Code devolvió un error: {}", salida.path("result").asText());
                return;
            }

            // El resumen se envía como propuesta: cualquier acción posterior
            // (responder a un cliente, cerrar un issue) la aprueba una persona.
            notificador.enviar("#equipo-facturacion", salida.path("result").asText());
        } catch (IOException e) {
            log.error("No se pudo ejecutar Claude Code", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
```

Este enfoque te da visibilidad total del prompt, permisos explícitos por herramienta y el modelo que elijas, pero ojo con lo que **no** incluye: no hay navegador aislado, no hay proxy de credenciales, no hay clasificador de salida y el agente corre con los permisos del usuario del sistema. Por eso, en una versión casera, la regla de oro es **empezar en solo lectura** y pasar cualquier escritura por una aprobación humana, como haría Duet.

## ¿Cuándo usar Claude Duet y cuándo no?

Duet encaja bien cuando:

- Pasas buena parte del día **triando correo, calendario y Slack**, y lo que necesitas es que alguien filtre y prepare.
- Llevas una **pequeña empresa** con herramientas SaaS conectables (Stripe, QuickBooks, Shopify, HubSpot, Gusto) y tareas administrativas repetitivas.
- Eres *tech lead* o desarrollador independiente y quieres **coordinar sesiones de Claude Code** desde el móvil sin perder el hilo de lo que pasa fuera del repo.
- Valoras más un modelo de seguridad ya probado que el control fino sobre cada paso.

Mejor espera o usa otra opción cuando:

- Vives en el **EEE, Reino Unido o Suiza**: hoy no puedes usarlo.
- Tu empresa trabaja sobre **Microsoft 365**: no hay conector todavía.
- Necesitas **trazabilidad y retención documentadas** para auditorías; los plazos de retención no están publicados.
- Ya vas justo de límites con Claude Code: Duet comparte el mismo presupuesto.
- Quieres elegir modelo, frecuencia o reglas exactas: un agente propio con Claude Code o con Spring AI te dará ese control.

## Buenas prácticas para trabajar con un agente proactivo

- **Conecta lo mínimo.** Empieza con correo y calendario; añade pagos o firmas solo cuando confíes en su criterio. Cada conector es superficie de ataque.
- **Usa las reglas permanentes con moderación.** Una regla para publicar en un canal interno de estado es razonable; una para responder a clientes sin revisar, no.
- **Dile qué te importa.** Duet permite indicar sobre qué quieres que te avise y con qué frecuencia. Sin esa calibración, la propia Anthropic reconoce que puede malinterpretar un hilo o exagerar la urgencia; la reseña de The Verge lo describió como "un poco neurótico" pero sorprendentemente útil.
- **Revisa las tarjetas de aprobación como si fueran *pull requests*.** Mira destinatarios, importes y adjuntos, no solo el texto.
- **Haz limpieza de memoria.** Si desconectas una app, reinicia la memoria si no quieres que conserve lo que aprendió de ella.
- **Separa trabajo y vida personal.** Duet está pensado para trabajo; Anthropic misma reconoce que las tareas personales, como reservar entradas, son su punto débil.

## Preguntas frecuentes

### ¿Qué es Claude Duet?

Claude Duet es la app de Anthropic en la que Claude trabaja como agente proactivo. Vigila tus apps conectadas, te envía un resumen cada mañana, ejecuta tareas en segundo plano en su propio computador en la nube y te pide aprobación antes de enviar mensajes, pagar, firmar o borrar. Funciona con Claude Opus 5.5.

### ¿Cuánto cuesta Claude Duet?

No tiene precio aparte: está incluido en los planes Pro, Max, Ultra y Team de Claude, y Enterprise puede pedir acceso a una beta privada. Su uso consume los mismos límites que Claude y Claude Code, y las tareas grandes gastan bastante más que una conversación normal.

### ¿Claude Duet está disponible en España y Latinoamérica?

Desde el 10 de diciembre de 2026 está disponible en más de 150 países, lo que incluye la mayor parte de Latinoamérica. No está disponible en el Espacio Económico Europeo (y por tanto en España), en el Reino Unido ni en Suiza; Anthropic dice que serán los siguientes, sin fecha confirmada.

### ¿En qué se diferencia Claude Duet de Claude Cowork y de Claude Code?

En la app de Claude (con las capacidades de Cowork) tú inicias o programas el trabajo; en Duet, el agente vigila tus cuentas y empieza la conversación. Claude Code es el agente de programación que trabaja sobre repositorios. Duet puede lanzar y coordinar sesiones de Claude Code, pero no las sustituye.

### ¿Es seguro darle a Claude Duet acceso a mi correo y mis pagos?

Anthropic aisló el navegador en su propia máquina virtual, el modelo nunca ve contraseñas ni tokens, un clasificador fuera del modelo revisa las acciones importantes y otro bloquea datos sensibles en los mensajes salientes. Los pagos usan tarjetas virtuales de un solo uso. Aun así, el clasificador puede fallar y no hay plazos de retención publicados, así que conviene conectar lo mínimo.

### ¿Claude Duet tiene API para desarrolladores?

Anthropic no ha anunciado una API pública para Duet. La vía para desarrolladores es indirecta: Duet puede lanzar sesiones de Claude Code, y si necesitas un agente programable puedes construirlo con la CLI de Claude Code en modo no interactivo, el Claude Agent SDK o Spring AI.

## Conclusión

Claude Duet es la apuesta de Anthropic por un cambio de paradigma que ya comparten OpenAI y Meta: pasar de un asistente que responde a un agente que **toma la iniciativa**. Lo que lo distingue no es tanto lo que hace —resúmenes, triaje, tareas en segundo plano— como el cuidado en el *cómo*: una VM por usuario, un navegador aislado, credenciales que el modelo nunca toca, un clasificador fuera del LLM y tres niveles de permiso muy claros. El lanzamiento del 10 de diciembre corrige las quejas principales de la vista previa (navegador invisible, exceso de aprobaciones) y añade la pieza que más interesa a los desarrolladores: lanzar y coordinar sesiones de Claude Code desde el móvil.

Las sombras también son claras: sigue fuera de Europa, comparte límites con Claude Code, no permite elegir modelo y deja sin respuesta preguntas de cumplimiento como la retención de datos. Mi recomendación, si estás en uno de los 150 países disponibles: pruébalo con correo y calendario durante una semana, ajusta qué quieres que te avise y no actives reglas permanentes ni pagos hasta confiar en su criterio. Y si lo que necesitas es control total, el patrón que Duet hace público —solo lectura por defecto, aprobación humana para lo irreversible y secretos fuera del modelo— es exactamente el que deberías copiar en tu propio agente.

## Fuentes

- [Presentamos Claude Duet — Anthropic](https://claude.com/es/resources/articles/claude-duet)
- [Claude Duet: waitlist lifted — Anthropic](https://claude.com/resources/articles/claude-duet-waitlist-lifted)
- [Claude Duet: safety, privacy and security — Anthropic](https://claude.com/resources/articles/claude-duet-safety-privacy-and-security)
- [Claude Duet — página de producto](https://claude.com/product/claude-duet)
- [Ejecutar Claude Code de forma programática — documentación de Claude Code](https://code.claude.com/docs/es/headless)
- [Anthropic officially launches Claude Duet in more than 150 countries without a waitlist — The Decoder](https://the-decoder.com/anthropic-officially-launches-claude-duet-in-more-than-150-countries-without-a-waitlist/)
- [Anthropic’s Claude Duet leaves preview as AI work agent expands — Dataconomy](https://dataconomy.com/2026/12/11/anthropics-claude-duet-leaves-preview-as-ai-work-agent/)
- [Anthropic announces preview of Claude Duet, a personal AI agent to take on Muse, Dots — CNBC](https://www.cnbc.com/2026/10/21/anthropic-preview-of-claude-duet-personal-ai-agent-take-on-muse-dots.html)
- [Claude Duet app is Anthropic's bet on agents — TechCrunch](https://techcrunch.com/2026/10/22/claude-duet-app-is-anthropics-bet-on-agents/)
- [Claude Duet: Features, How It Works, and Pricing — DataCamp](https://www.datacamp.com/blog/claude-duet)
- [What Is Claude Duet? Inside Anthropic's Always-On AI Assistant — HackerNoon](https://hackernoon.com/what-is-claude-duet-inside-anthropics-always-on-ai-assistant)
- [Bringing dots to more people in ChatGPT — OpenAI](https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/)
- [Meta rolls out its Muse personal AI agent in the European Union — Online Tech Tips](https://www.online-tech-tips.com/meta-muse-personal-ai-agent-eu-launch/)
