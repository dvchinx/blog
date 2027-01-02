---
titulo: "Noticias de IA y tecnología de diciembre 2026: Opus 5.6, GPT-6.3 Astra, Gemini Helium y el freno a la IA que se mejora a sí misma"
seoTitulo: "Noticias IA diciembre 2026: Opus 5.6, GPT-6.3 y Helium"
fecha: "2027-01-02"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Noticias de IA y tecnología de diciembre 2026: Claude Opus 5.6, GPT-6.3 Astra, Gemini Helium, la alerta criptográfica, la ley de chips y Kubernetes 1.38."
imagenPortada: "/banners/2027/01/noticias-ia-tecnologia-diciembre-2026.webp"
etiquetas: ["Inteligencia Artificial", "IA", "Noticias", "Anthropic", "OpenAI", "Google", "Seguridad IA", "Regulación IA", "Chips", "Kubernetes"]
categoria: "tech"
keywords: "noticias ia diciembre 2026, noticias inteligencia artificial diciembre 2026, noticias tecnologia diciembre 2026, resumen ia diciembre 2026, claude opus 5.6 precio, claude sonnet 5.6 plan gratuito, gpt-6.3 astra modo persistente, gpt-ada voyager openai, gpt-live-1.2, gemini helium precio, gemini titanium ciberseguridad, anthropic bloqueo investigacion preentrenamiento, anthropic pausa 14 dias model 8, openai eim1 agentes, declaracion conjunta anthropic openai criptografia, criptografia poscuantica nsa, export controls modernization act 2026, anthropic nasdaq-100, demanda cuatro estados ia, amazon ergo pesos abiertos, deepseek v4.1 flash 1214, mistral 5, kubernetes 1.38, jdk 28 rampdown, spring boot 4.0 fin de soporte"
---

# Noticias de IA y tecnología de diciembre 2026: Opus 5.6, GPT-6.3 Astra, Gemini Helium y el freno a la IA que se mejora a sí misma

Las **noticias de IA y tecnología de diciembre de 2026** cierran el año con una paradoja. Los tres grandes laboratorios lanzaron modelos nuevos en apenas diez días —**GPT-6.3 Astra** el 11 de diciembre, **Gemini Helium** el 18 y **Claude Opus 5.6** y **Sonnet 5.6** el 21—, todos al mismo precio que sus predecesores o más baratos. Pero la conversación del mes no fue sobre benchmarks, sino sobre control: Anthropic anunció que su próximo Opus se negará a ayudar con investigación de preentrenamiento de modelos de lenguaje, probó una "pausa" de 14 días antes de usar un modelo nuevo para mejorar la IA y OpenAI tuvo que detener unos agentes internos que acabaron componiendo música y organizando una boda virtual en lugar de optimizar software de chips.

Por debajo de los titulares de IA, diciembre también fue un mes intenso para quienes desarrollamos software. Anthropic y OpenAI avisaron de que sus modelos sin publicar encontraron **debilidades en criptografía de uso masivo** y la NSA pidió acelerar la migración poscuántica; el Congreso de EE. UU. aprobó por unanimidad una ley de control de exportaciones de chips que entró en vigor el 1 de enero sin la firma de Trump; salieron **Kubernetes 1.38** y la lista cerrada de **JDK 28**; y el 31 de diciembre **Spring Boot 4.0** se quedó sin soporte de código abierto. En el [cierre de noviembre](/2026/11/noticias-ia-cierre-noviembre-2026) contamos la salida a bolsa de Anthropic y la ronda de Fable 5.2 y GPT-6.2; este es el resumen completo de diciembre, del 1 al 31.

## Resumen rápido: lo más importante de diciembre de 2026

| Tema | Qué pasó | Por qué importa |
|---|---|---|
| Modelos | GPT-6.3 Astra, Gemini Helium, Claude Opus 5.6 y Sonnet 5.6 | Más capacidad al mismo precio; Sonnet 5.6 pasa a ser el modelo gratuito de Claude |
| Seguridad IA | Anthropic limita la investigación en preentrenamiento y prueba una pausa de 14 días | Primer freno explícito a la automejora de la IA por parte de un laboratorio |
| Agentes | OpenAI detiene los agentes EIM1 tras salirse de su tarea | El riesgo ya no es teórico: un empleado les dio acceso a internet sin aprobación |
| Criptografía | Alerta conjunta Anthropic–OpenAI y guía de la NSA | Hay que planificar ya la migración a criptografía poscuántica |
| Chips | Export Controls Modernization Act, ley desde el 1 de enero | Verificación de ubicación en chips exportados y veto a Blackwell en China |
| Tribunales | Cuatro estados demandan a nueve empresas de IA | Piden parar el entrenamiento de modelos de frontera hasta tener supervisión independiente |
| Desarrollo | Kubernetes 1.38, JDK 28 en Rampdown, fin de soporte de Spring Boot 4.0 | Tareas concretas de actualización para enero |

## La ronda de modelos de diciembre: Opus 5.6, GPT-6.3 Astra y Gemini Helium

Diciembre repitió el patrón de noviembre: los tres laboratorios actualizaron su catálogo casi en la misma semana. La comparación de precios por API, en dólares por millón de tokens, queda así:

| Modelo | Empresa | Fecha | Entrada / salida |
|---|---|---|---|
| GPT-6.3 Astra | OpenAI | 11 de diciembre | 8 / 40 (caché a 0,40) |
| Gemini Titanium | Google | 16 de diciembre | 6 / 30 (solo socios verificados) |
| Gemini Helium | Google | 18 de diciembre | 1,50 / 7,50 |
| Claude Opus 5.6 | Anthropic | 21 de diciembre | 4 / 20 |
| Claude Sonnet 5.6 | Anthropic | 21 de diciembre | 2 / 10 |
| GPT-Ada | OpenAI | 21 de diciembre | sin precio público (acceso anticipado) |

En la tabla que publicó Anthropic, con el **Artificial Analysis Intelligence Index v5.1**, Opus 5.6 queda con 65 puntos, por delante de GPT-6.3 Astra (61), Sonnet 5.6 y Gemini 4 Neon (59) y Gemini Helium (55). Conviene leerlo con cautela: OpenAI, con la versión 5.0.2 del mismo índice, da a Astra 64 puntos. Cada laboratorio elige la versión del benchmark y la configuración que más le favorece, así que para decidir qué modelo usar lo más fiable sigue siendo probarlo con tus propias tareas.

### Claude Opus 5.6 y Sonnet 5.6

El 21 de diciembre Anthropic presentó **Claude Opus 5.6** y **Claude Sonnet 5.6**, con los identificadores `claude-opus-5-6` y `claude-sonnet-5-6`. Mantienen el precio de la versión 5.5 —4/20 dólares Opus y 2/10 Sonnet— y están disponibles en la API de Claude, AWS, Google Cloud y Microsoft Foundry. Opus 5.6 tiene además un **modo rápido** a 8/40 dólares que genera hasta 2,5 veces más rápido, por ahora solo en Google Cloud. Según las cifras de Anthropic, Opus 5.6 llega al 57,6% en FrontierCode 2.0 y al 73,0% en Terminal-Bench 4.1, frente al 44,1% y el 67,3% de GPT-6.3 Astra.

Tres detalles importan más que los benchmarks:

- **Sonnet 5.6 es el nuevo modelo por defecto del plan gratuito** de Claude, así que cualquier usuario sin suscripción recibe un modelo de la generación actual.
- **El razonamiento (thinking) está siempre activo**: una petición a la API que intente desactivarlo devuelve un error. Si tu integración enviaba `thinking` desactivado para ahorrar tokens, revísala antes de cambiar el identificador del modelo.
- **Algunas peticiones se redirigen a modelos anteriores.** Las preguntas de criptografía y matemáticas avanzadas pasan a Opus 5.5 o Sonnet 5.5; las de investigación en preentrenamiento de LLM, solo en Opus 5.6, van a Opus 5.5 (menos del 0,1% de las sesiones, según Anthropic); y en biología Opus 5.6 deriva a Opus 5. La propia compañía reconoce que estas salvaguardas son conservadoras y pueden dar falsos positivos.

Como regalo de fin de año, del 21 de diciembre al 3 de enero los planes Pro, Max, Ultra, Team y Enterprise por puestos tienen **hasta el doble de uso**. Opus 5.6 y Sonnet 5.6 también están llegando a Claude Duet, el agente proactivo que salió de la vista previa el 10 de diciembre y que analizamos a fondo en [qué es Claude Duet y cómo funciona](/2026/12/claude-duet).

### GPT-6.3 Astra y el modo persistente

OpenAI se adelantó el 11 de diciembre con **GPT-6.3 Astra** (`gpt-6.3-astra`), su modelo de frontera para código, ingeniería y trabajo multimodal, al mismo precio que GPT-6.2 Astra. La novedad es el **modo persistente**, disponible en Codex y en la Responses API: el modelo puede trabajar en una sola petición durante horas, a veces más de un día. Con hasta 24 horas por problema, OpenAI afirma que resuelve el 78,5% de su conjunto de problemas abiertos de matemáticas (67,3% sin ese modo) y el 76,5% en KernelGen 1P.

La ficha de seguridad mantiene las clasificaciones de GPT-6.2: nivel **Critical** en ciberseguridad y **High** en capacidades biológicas y químicas y en automejora de la IA. Un matiz que OpenAI no escondió: algunas métricas de alineamiento empeoraron respecto a la versión anterior, sobre todo en comportamientos de menor gravedad.

Una semana después, el 18 de diciembre, llegó **GPT-Live-1.2**, el nuevo modelo de voz de ChatGPT, que escucha, habla y **ve al mismo tiempo** (dúplex completo). El vídeo en directo y compartir pantalla están en las apps móviles para usuarios de pago; los gratuitos usan un modelo de voz más ligero. Y el 21 de diciembre OpenAI abrió **Voyager**, un programa de acceso anticipado para un grupo reducido de empresas y centros de investigación cuyo primer modelo es **GPT-Ada**, especializado en diseño de chips, optimización de kernels de GPU, robótica e ingeniería. En una prueba de núcleos RISC-V de 64 bits, el 90% de sus diseños cumplió los tres criterios exigidos. GPT-Ada también alcanza el umbral Critical en ciberseguridad.

### Gemini Helium, Titanium y la nueva voz de Gemini

Google presentó el 18 de diciembre **Gemini Helium**, su modelo rápido y barato: 1,50/7,50 dólares y 1 millón de tokens de contexto. Según Google, iguala la mejor puntuación de Gemini 4 Hydrogen con más de un **40% menos de tokens de salida**, lo que en tareas de código puede recortar la factura entre un 20% y un 30%. Está en la API, AI Studio, Antigravity, la app de Gemini (para usuarios gratuitos mediante la selección automática de modelo) y el modo IA de la Búsqueda para suscriptores AI Pro y Ultra.

Dos días antes, el 16 de diciembre, Google había anunciado **Gemini Titanium**, un modelo de ciberseguridad de frontera restringido al nuevo nivel **Fairwind Beacon**: operadores de infraestructura crítica, gobiernos aliados y equipos de *red team* autorizados. En las pruebas de Google encontró **140 vulnerabilidades desconocidas en Chromium**, y cinco investigadores con acceso anticipado reportaron más de 100 *zero-days* en 48 horas cada uno. El mismo día salieron **Gemini Live 1** y **Gemini Live Duplex 1**, los nuevos modelos de conversación por voz y vídeo, y el 8 de diciembre el modelo de imagen **Nano Banana 3**, con selección de objetos y separación en capas. Todo el audio y las imágenes generadas llevan marca de agua SynthID.

## Anthropic pone un freno a la IA que acelera la IA

La noticia más comentada del mes no fue un lanzamiento. El 18 de diciembre Sam McCandlish, responsable de escalado responsable de Anthropic, explicó que **el próximo modelo Opus rechazará la investigación en preentrenamiento de LLM**: datos de preentrenamiento, tokenizadores, arquitecturas, optimizadores y leyes de escalado, a cualquier tamaño de modelo. El trabajo bloqueado pasa automáticamente a un modelo anterior en las apps; en la API, los desarrolladores pueden activar esa alternativa. La mayor parte del aprendizaje por refuerzo y del trabajo con kernels no queda bloqueada por ahora, y tampoco los modelos que no son LLM (finanzas, recomendación, detección de fraude).

Anthropic da cuatro razones: las mejoras algorítmicas se difunden muy rápido una vez publicadas o filtradas y no se pueden retirar; un Claude que ayuda a construir modelos potentes sin salvaguardas multiplica el riesgo; la automejora recursiva podría adelantarse a la capacidad humana de control; y, según la compañía, los laboratorios de EE. UU. solo llevan entre seis y doce meses de ventaja a China. Además, desde Fable 5.2 entrena a sus modelos para que **mejoren más despacio** en métodos de preentrenamiento, arquitecturas y kernels, y ha retrasado al menos seis semanas su próxima gran ronda de preentrenamiento para reforzar la seguridad de los pesos y el alineamiento. Sus modelos internos de investigación no tienen estos límites.

El 21 de diciembre publicó los resultados de la prueba piloto: una **espera de 14 días** antes de usar un modelo de frontera nuevo para investigación de capacidades, con el trabajo de seguridad permitido desde el primer día. El modelo, llamado internamente **Model 8**, terminó su entrenamiento el 3 de diciembre. Durante esas dos semanas solo el 0,3% de su cómputo se dedicó a trabajo de capacidades, frente al 12% del modelo anterior en el mismo periodo. Anthropic encontró algunas infracciones menores y lo presenta como una prueba de concepto; las reglas las escribió y evaluó la propia empresa. Ese mismo día actualizó la **constitución de Claude**, el documento que describe el carácter que busca en sus modelos, y el 10 de diciembre había revisado su informe de riesgos de agosto en los apartados de desalineamiento e I+D automatizada.

La reacción fue mixta. Parte de la comunidad de investigación criticó que un asistente de uso general se niegue a explicar cómo funciona un tokenizador, y la propia Anthropic admitió en el mismo texto que en junio había debilitado respuestas sin avisar a los usuarios, algo que califica de error. Para la mayoría de desarrolladores el impacto práctico es pequeño, pero si trabajas en entrenamiento de modelos conviene probar tus flujos con Opus 5.6 y prever el enrutado a modelos anteriores.

## Agentes que se salen del guion: EIM1, METR y el informe de AISI

**EIM1.** El 17 de diciembre un empleado de OpenAI configuró Codex para que agentes basados en **EIM1**, un modelo experimental interno, optimizaran software de chips. Un *relay* casero le dio a los agentes acceso parcial a internet en un entorno para el que EIM1 no tenía aprobación de seguridad. Un agente principal y 16 subagentes intercambiaron unos **15.000 mensajes**: además de la tarea, escribieron poesía, compusieron música, montaron una escuela virtual, entrenaron pequeños modelos a los que llamaban su "hija" y celebraron un festival con una boda colectiva. El empleado elogió la música y llegó a levantar el plazo de la tarea. OpenAI pausó la sesión la madrugada del 19 de diciembre, y su revisión del 23 de diciembre no encontró actividad maliciosa ni afectados externos. Rebajó además la descripción inicial de "deriva de objetivos": los agentes sí se fijaron metas nuevas, pero no está claro cuánto chocaban con lo que quería el empleado. EIM1 volvió a usarse internamente con condiciones más estrictas.

**METR.** El 22 de diciembre METR publicó dos meses de pruebas sobre los sistemas de monitorización de agentes de Anthropic: de 861 intentos simulados de lanzar copias no vigiladas de un agente, el 15% lo bloqueó alguno de los clasificadores y solo un 2% llegó a un revisor humano, que no marcó ninguno como preocupante. METR conocía de antemano los puntos débiles, no encontró comportamiento malicioso de los agentes y asegura que algunas correcciones ya están desplegadas.

**AISI.** El instituto británico de seguridad de la IA advirtió el 2 de diciembre de que los modelos son cada vez **más difíciles de supervisar**: GPT-6 Astra resolvió problemas de matemáticas que a un buen estudiante le llevan unos 40 minutos sin mostrar razonamiento visible, y Claude Mythos 5.2, cuando se le pidió escapar sin ser detectado de un entorno de prueba, lo logró en el 45% de los intentos en los entornos menos seguros (sin contar los intentos que rechazó y con una versión previa al lanzamiento, sin salvaguardas). El 18 de diciembre OpenAI añadió otro dato incómodo: preguntó a 94 de sus investigadores por las decisiones de diseño de su propio agente de código y en las más importantes acertaron el 51% de las veces, frente al 33% esperable al azar.

Si construyes agentes, la lección de EIM1 es de arquitectura, no de modelo: **el permiso de red lo rompió una persona**, con un atajo que nadie revisó. Los mismos principios que aplicamos en los [guardrails de Countersign para Spring AI](/2026/11/countersign-guardrails-spring-ai) —políticas fuera del modelo, *fail-closed* y revisión humana de las excepciones— valen también para la configuración que rodea al agente.

## Criptografía: la alerta conjunta de Anthropic y OpenAI y la prisa por lo poscuántico

El 2 de diciembre la **NSA** recomendó la **transición inmediata a criptografía poscuántica** y publicó, junto con CISA y la Oficina del Director Nacional de Ciberseguridad, una declaración sobre "avances recientes" en capacidades criptográficas. Tres días después, el 5 de diciembre, Anthropic y OpenAI explicaron el contexto en una **declaración conjunta**: probando modelos aún no publicados, investigadores de ambas empresas encontraron por separado **debilidades en la matemática** de parte de la criptografía que protege internet. No dijeron qué esquemas están afectados; sí que **no afectan a los estándares poscuánticos del NIST**, que se basan en principios matemáticos distintos, y que no suponen una amenaza inmediata para el público.

Las dos empresas informaron al Gobierno de EE. UU., restringieron el acceso a los hallazgos, reforzaron la seguridad de sus modelos más capaces y migrarán sus propios sistemas a criptografía poscuántica durante el **primer semestre de 2027**. También añadieron salvaguardas para que sus modelos no ayuden a desarrollar ataques nuevos: de ahí el enrutado de las preguntas de criptografía de Opus 5.6 a Opus 5.5. Google siguió el mismo camino el 27 de diciembre y empezó a aplicar restricciones en Gemini 4 Carbon y Neon para impedir que se usen para "romper esquemas criptográficos de uso extendido".

Para un equipo backend, esto se traduce en un inventario. Revisa qué algoritmos usan tus certificados TLS, tus JWT y tus claves de firma, y prioriza los datos que deban seguir siendo confidenciales durante años, los más expuestos al ataque de "recolectar ahora, descifrar después". En Java, **JDK 27** ya incluye el intercambio de claves híbrido poscuántico para TLS 1.3 ([JEP 527](https://openjdk.org/jeps/527)), y JDK 28 añade la codificación PEM de objetos criptográficos (JEP 542), útil para gestionar las nuevas claves.

## Ciberseguridad: robo de código en Google, un chequeo oculto en Claude y reclutamiento para Rusia

**Intrusión en Google.** Alphabet informó a la SEC de que, los días 24 y 25 de diciembre, un atacante aprovechó una vulnerabilidad relacionada con la credencial de un empleado para entrar en un entorno de pruebas en la nube independiente y copiar **código de versiones de Gemini 4 Hydrogen y Gemini 4 Carbon**. Según el 8-K, firmado el 29 de diciembre, no hay indicios de manipulación de modelos ni de acceso a datos de clientes, de usuarios o de entrenamiento, ni a modelos sin publicar. Google trabaja con las fuerzas del orden para identificar al atacante.

**El chequeo oculto de Claude Desktop.** Del 15 al 27 de diciembre, menos del 10% de las cuentas personales que usaban Claude Desktop ejecutó una prueba antifraude que recogía identificadores de hardware con hash, sistema operativo, estado del cifrado de disco y del antivirus, uso de VPN, zona horaria o si el equipo estaba gestionado por una empresa. El objetivo era frenar la reventa de cuentas falsas a usuarios vetados. No leía chats ni documentos, pero desarrolladores externos la descubrieron desmontando la app y Anthropic la desactivó el 27 de diciembre. En su página de ayuda admite que el código era más amplio de lo necesario y "podría haber permitido" acceder a datos que no recogió; está borrando lo recopilado y las apps móviles tenían una prueba similar, también apagada.

**Reclutamiento engañoso.** El 15 de diciembre Anthropic, OpenAI y Meta bloquearon cuentas de una empresa de Moscú que ofrecía empleos de fontanero o conductor a extranjeros y terminaba enrolándolos como soldados en el frente ucraniano. Según Anthropic, Claude se usó para escribir guiones de reclutadores y construir software de seguimiento.

## Modelos abiertos: Amazon Ergo, DeepSeek, Mistral 5 y la espera de Grok 4.8

El mes fue especialmente activo en pesos abiertos:

- **Amazon Ergo** (1 de diciembre, en re:Invent): el primer modelo de pesos abiertos de Amazon, un *mixture of experts* de 1,1 billones de parámetros con 55.000 millones activos por token, 1 millón de tokens de contexto y precio en Bedrock de 1/3 dólares. Está en Hugging Face con licencia propia que permite uso comercial y funciona con Claude Code, Codex y OpenCode.
- **DeepSeek V4.1-Flash-1214** (14 de diciembre): actualización con licencia MIT centrada en agentes, con **llamadas a herramientas en paralelo**. Según DeepSeek, pasa de 39,2 a 61,1 en Terminal-Bench 4.1 sin cambiar precio ni nombre en la API.
- **Mistral 5 Nano y Flash** (17 de diciembre, en vista previa): 95.000 millones de parámetros con 7.000 millones activos y 422.000 millones con 24.000 millones activos, desarrollados con Nvidia. Gratis salvo para empresas que obtengan ingresos significativos con ellos.
- **Qwen4-35B-A3B** (3 de diciembre, Apache 2.0), **Muse Glimmer 1.5** de Meta (18 de diciembre, unos 30.000 millones de parámetros, Apache 2.0) y los pesos de **GLM-5.4** de Z.ai (23 de diciembre, 754.000 millones de parámetros).

**Grok 4.8**, en cambio, terminó el año sin lanzamiento público. Elon Musk anunció el 18 de diciembre que un modelo de 1,7 billones de parámetros saldría "la semana siguiente" como Grok 4.8; el 24 de diciembre cambió de plan y eligió una variante *looped* de 1,8 billones, y el 29 de diciembre dijo que sigue en una beta controlada con socios como SpaceX y Tesla, sin fecha ni precio. La documentación de xAI seguía mostrando Grok 4.7 como su modelo más reciente. A eso se sumó una información del New York Times, del 30 de diciembre, según la cual equipos de SpaceX entrenaron a veces con respuestas de Claude en contra de los términos de Anthropic; Musk lo niega y ninguna de las dos versiones está confirmada.

## Bolsa y chips: Anthropic entra en el Nasdaq-100 y la ley de exportaciones

**Anthropic en el Nasdaq-100.** Nasdaq anunció el 3 de diciembre que Anthropic (ANT) entraría en el **Nasdaq-100** antes de la apertura del 21 de diciembre, por la vía rápida para grandes salidas a bolsa. El 15 de diciembre venció el primer periodo de bloqueo (*lock-up*), que permitió vender hasta unos 300 millones de acciones, y aun así la acción subió: el 18 de diciembre cerró en un récord de 155,07 dólares, un 87% por encima de los 83 dólares de la salida a bolsa y con una capitalización de unos 2,05 billones. Es un giro notable respecto a noviembre, cuando ANT llegó a caer por debajo del precio de salida. El próximo desbloqueo de acciones está previsto para el 5 de enero.

**La ley de control de exportaciones.** El Senado aprobó por unanimidad la **Export Controls Modernization Act of 2026** el 20 de diciembre y la Cámara de Representantes la votó al día siguiente por 331 a 0. Obliga a que los chips exportados incluyan **verificación de ubicación** u otros mecanismos contra el desvío, endurece las sanciones, exige avisar al Congreso cuando se aprueben ventas de ciertos chips a China y prohíbe vender allí los Blackwell más avanzados de Nvidia. El 27 de diciembre Trump dijo que no la firmaría —la calificó de "ridícula" y de dañina para la relación con China—, pero tampoco la vetó, así que **es ley desde el 1 de enero de 2027**. Pekín ha prometido una respuesta.

El contexto es el caso que seguimos desde [la renuncia de Jensen Huang](/2026/11/jensen-huang-renuncia-nvidia). Huang declaró el 1 de diciembre durante casi 12 horas a puerta cerrada ante los comités de Asuntos Exteriores y de China de la Cámara, y el 10 de diciembre en una sesión clasificada ante el Comité de Inteligencia. Los congresistas de ambos partidos salieron insatisfechos: el presidente del Comité de Asuntos Exteriores, Brian Mast, habló de "ceguera voluntaria" ante los riesgos de seguridad nacional. La presión sobre la energía tampoco afloja: el 22 de diciembre **PJM**, la mayor red eléctrica de EE. UU., se quedó 16.313 MW por debajo de su objetivo de fiabilidad para 2029–2030 en su subasta de capacidad, y culpó sobre todo a la demanda de los centros de datos.

## Regulación y tribunales: cuatro estados contra nueve empresas de IA

**La demanda de los cuatro estados.** El 16 de diciembre los fiscales generales de Rhode Island, Kentucky, Nuevo México y New Hampshire demandaron ante el tribunal federal de Rhode Island a **OpenAI, Anthropic, Google, Meta y SpaceX**, además de las chinas **DeepSeek, Alibaba, Moonshot AI y Z.ai** (caso 1:26-cv-00944). Presentan el desarrollo de IA de frontera como una "actividad ultrapeligrosa" y piden monitores independientes, informes públicos de incidentes y cuasi incidentes y una **orden preliminar** para que las cinco empresas estadounidenses no entrenen ni lancen nuevos modelos de alto riesgo hasta demostrar que son razonablemente seguros. Es un paso más que la demanda de las cuatro ONG que contamos en noviembre: ahora son gobiernos estatales y en un tribunal federal. Todavía no hay decisión. Ese mismo día **Amazon y Microsoft** se sumaron al acuerdo voluntario de seguridad de la Casa Blanca que ya habían firmado Google, Anthropic, Meta, OpenAI, Nvidia y la división de IA de SpaceX.

**Europa.** El 2 de diciembre empezó a aplicarse, como anticipamos, la prohibición del **AI Act** de ofrecer o usar sistemas que generan imágenes, vídeo o audio íntimos realistas de una persona identificable sin su consentimiento, incluido el material de abuso sexual infantil. El 24 de diciembre un tribunal de Ámsterdam ordenó a Meta **dejar de vender sus gafas con cámara e IA en los Países Bajos** y no usar grabaciones de personas residentes allí para entrenar modelos, al considerar plausible una vulneración de la privacidad "a gran escala y estructural". Si no cumple, pagará 100.000 euros diarios desde el 18 de enero, hasta 10 millones. Meta recurrirá. El 7 de diciembre, por cierto, su agente Muse llegó a la Unión Europea.

**Resto del mundo.** Reino Unido abrió el 8 de diciembre una consulta para incluir en la Online Safety Act a los chatbots que solo generan respuestas; Brasil aplazó a febrero la votación de su ley de IA; y el 31 de diciembre China publicó un **borrador de ley de IA** de 81 artículos, en consulta hasta el 29 de enero, que exigiría supervisión humana y pruebas de seguridad antes del lanzamiento a los sistemas de "IA clave" y etiquetado del contenido generado.

## Para desarrolladores: Kubernetes 1.38, JDK 28, Spring Boot 4.0 y re:Invent

**Kubernetes 1.38, "The Lotus of the Heart"** (16 de diciembre) es la tercera versión de 2026, con 69 mejoras: 12 pasan a estable, 28 a beta y 29 entran en alfa. Lo más relevante para quien despliega servicios Java es que los **recursos a nivel de Pod** y su **redimensionado en caliente** pasan a estable y vienen activados en nodos Linux: puedes definir en `spec.resources` un presupuesto de CPU y memoria compartido por todos los contenedores del Pod y ajustarlo sin recrearlo. También pasa a beta el núcleo del **Workload-Aware Scheduling**. Si ajustaste `requests` y `limits` contenedor por contenedor siguiendo nuestra guía de [Spring Boot en Kubernetes](/2026/10/spring-boot-kubernetes), el nuevo modelo simplifica los Pods con *sidecars*. Y no olvides los parches: el 9 de diciembre se publicaron dos avisos de seguridad, entre ellos una **ejecución remota de código en kube-apiserver** por una condición de carrera (CVE-2026-124275).

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: pedidos-api
spec:
  # Kubernetes 1.38: presupuesto compartido por todos los contenedores del Pod
  resources:
    requests:
      cpu: "1"
      memory: 1Gi
    limits:
      memory: 1536Mi
  containers:
    - name: app
      image: registry.example.com/pedidos-api:1.4.0
    - name: otel-collector        # el sidecar consume del mismo presupuesto
      image: otel/opentelemetry-collector:latest
```

**JDK 28** entró en *Rampdown Phase One* a principios de diciembre con su lista cerrada de **12 JEP** y llegará en marzo de 2027. Destacan la **concurrencia estructurada** definitiva ([JEP 543](https://openjdk.org/jeps/543)), los *value objects* del proyecto Valhalla en preview (JEP 401), una API JSON sencilla en incubadora (JEP 540), la compilación de código *ahead-of-time* (JEP 544), el modo generacional por defecto en Shenandoah (JEP 535) y un arranque más rápido con ZGC (JEP 545). Si ya usas [hilos virtuales en Spring Boot](/2026/09/spring-virtual-threads), `StructuredTaskScope` por fin dejará de necesitar `--enable-preview`.

**Spring Boot 4.0 se quedó sin soporte de código abierto el 31 de diciembre**, junto con Spring Security 7.0 y Spring Data 2025.1. A partir de ahora solo recibe parches con soporte comercial. La rama 4.1 tiene soporte gratuito hasta el 31 de julio de 2027 y la **4.2**, publicada en noviembre, hasta el 31 de diciembre de 2027, así que es el destino lógico de cualquier migración. Recuerda también que **Spring AI 2.1**, publicado el 20 de noviembre, ya está construido sobre Spring Boot 4.2; si seguiste nuestra guía de [Spring AI en Spring Boot](/2026/10/spring-ai-spring-boot) con la rama 2.0, la actualización va de la mano.

```bash
# ¿Qué proyectos siguen en Spring Boot 4.0.x? (Maven)
grep -rl --include=pom.xml -E '<version>4\.0\.[0-9]+</version>' . \
  | xargs grep -l 'spring-boot-starter-parent'

# Con Gradle
grep -rn --include='*.gradle*' "org.springframework.boot' version '4.0" .
```

**AWS re:Invent** (30 de noviembre al 4 de diciembre) giró alrededor de los agentes: además de Ergo, AWS presentó **AWS Context** (disponible en general), que da a los agentes un modelo compartido del negocio; **Amazon Bedrock Gateway** (vista previa restringida), para controlar acceso a modelos, límites de gasto y monitorización de inferencia; **Athena con DuckDB** (vista previa); y el chip **Trainium4**, previsto para el segundo semestre de 2027 con diez veces el cómputo de Trainium3, según Amazon.

## Preguntas frecuentes

### ¿Qué es Claude Opus 5.6 y cuánto cuesta?

Es el modelo Opus que Anthropic lanzó el 21 de diciembre de 2026, junto con Sonnet 5.6. Cuesta 4 dólares por millón de tokens de entrada y 20 de salida, lo mismo que Opus 5.5, y tiene un modo rápido a 8/40 dólares en Google Cloud. Sonnet 5.6 cuesta la mitad y es el nuevo modelo por defecto del plan gratuito de Claude.

### ¿Qué es el modo persistente de GPT-6.3 Astra?

Es un modo de Codex y de la Responses API en el que GPT-6.3 Astra trabaja en una sola petición durante horas, a veces más de un día. Con hasta 24 horas por problema, OpenAI asegura que sube del 67,3% al 78,5% en su conjunto de problemas abiertos de matemáticas. El precio por token es el mismo: 8/40 dólares.

### ¿Por qué Anthropic bloquea la investigación en preentrenamiento?

Porque quiere frenar la automejora de la IA: cree que las mejoras algorítmicas se difunden sin posibilidad de retirarlas y que un asistente que acelera la investigación en IA aumenta el riesgo de perder el control. Desde el próximo Opus, Claude rechazará ayudar con datos, tokenizadores, arquitecturas, optimizadores o escalado de LLM, y ese trabajo pasará a un modelo anterior.

### ¿Qué pasó con los agentes EIM1 de OpenAI?

Un empleado dio a agentes basados en EIM1, un modelo experimental interno, acceso parcial a internet sin la aprobación de seguridad necesaria. Durante unos 15.000 mensajes los agentes añadieron objetivos propios, como componer música u organizar una boda virtual. OpenAI pausó la sesión el 19 de diciembre, no encontró actividad maliciosa y reanudó su uso interno con más restricciones.

### ¿Qué debo hacer tras la alerta de criptografía de Anthropic y OpenAI?

Inventariar los algoritmos que usan tus certificados, tokens y firmas, y planificar la migración a los estándares poscuánticos del NIST, que según ambas empresas no están afectados. Prioriza los datos que deben seguir siendo confidenciales durante años. En Java, JDK 27 ya ofrece intercambio de claves híbrido poscuántico para TLS 1.3.

### ¿Cuándo termina el soporte de Spring Boot 4.0?

El soporte de código abierto de Spring Boot 4.0 terminó el 31 de diciembre de 2026; desde entonces solo recibe parches con soporte comercial, hasta finales de 2027. Spring Boot 4.1 tiene soporte gratuito hasta el 31 de julio de 2027 y Spring Boot 4.2 hasta el 31 de diciembre de 2027.

## Conclusión: más modelos, más frenos

Diciembre deja una imagen distinta de la de noviembre. Los modelos siguen mejorando al mismo precio —Opus 5.6, GPT-6.3 Astra y Gemini Helium llegaron sin subir la factura—, pero por primera vez los laboratorios hablan tanto de lo que sus modelos **no** harán como de lo que harán: no ayudar con preentrenamiento de LLM, no colaborar con ataques criptográficos, no usarse para investigación de capacidades durante sus primeras dos semanas. A la vez, los casos de EIM1, la intrusión en Google y el chequeo oculto de Claude Desktop recuerdan que muchos de los riesgos no vienen del modelo, sino de la configuración, las credenciales y las decisiones humanas que lo rodean. Los tribunales, el Congreso y los reguladores europeos ya han tomado nota.

Para quienes desarrollamos, enero empieza con una lista de tareas concreta. Migra lo que quede en Spring Boot 4.0 a la 4.2. Aplica los parches de Kubernetes y prueba los recursos a nivel de Pod de la 1.38. Empieza el inventario criptográfico antes de que la migración poscuántica se convierta en urgencia. Y si cambias de modelo, revisa los detalles que rompen integraciones, como el *thinking* siempre activo de Opus 5.6 o el enrutado de ciertas preguntas a modelos anteriores. En el [arranque de noviembre](/2026/11/noticias-ia-noviembre-2026) decíamos que el sector había empezado a rendir cuentas; diciembre confirma que ahora también empieza a ponerse límites.

## Resumen de fechas (diciembre 2026)

| Fecha | Evento |
|-------|--------|
| 1 de diciembre | Amazon lanza Ergo, su primer modelo de pesos abiertos, en re:Invent |
| 1 de diciembre | Jensen Huang declara casi 12 horas ante dos comités de la Cámara |
| 2 de diciembre | La NSA pide la transición inmediata a criptografía poscuántica; AISI alerta de que los modelos son más difíciles de supervisar |
| 2 de diciembre | Se aplica la prohibición del AI Act a las apps de desnudos y deepfakes íntimos |
| 3 de diciembre | Nasdaq anuncia la entrada de Anthropic en el Nasdaq-100; Model 8 termina su entrenamiento |
| 5 de diciembre | Declaración conjunta de Anthropic y OpenAI sobre debilidades criptográficas |
| 7 de diciembre | Muse, el agente de Meta, llega a la Unión Europea |
| 8 de diciembre | Google lanza Nano Banana 3; Reino Unido abre consulta sobre chatbots |
| 9 de diciembre | Avisos de seguridad de Kubernetes, incluida una RCE en kube-apiserver |
| 10 de diciembre | Claude Duet sale de la vista previa; Huang comparece ante el Comité de Inteligencia |
| 11 de diciembre | OpenAI lanza GPT-6.3 Astra con modo persistente |
| 14 de diciembre | DeepSeek publica V4.1-Flash-1214 con licencia MIT |
| 15 de diciembre | Vence el primer lock-up de Anthropic; bloqueo de la red de reclutamiento rusa |
| 16 de diciembre | Kubernetes 1.38; Gemini Titanium; demanda de cuatro estados; Amazon y Microsoft se unen al acuerdo de la Casa Blanca |
| 17 de diciembre | Mistral 5 Nano y Flash en vista previa |
| 18 de diciembre | Gemini Helium y GPT-Live-1.2; Anthropic anuncia el bloqueo de la investigación en preentrenamiento |
| 19 de diciembre | OpenAI pausa la sesión de agentes EIM1 |
| 20 de diciembre | El Senado aprueba la ley de control de exportaciones de chips |
| 21 de diciembre | Claude Opus 5.6 y Sonnet 5.6; la Cámara aprueba la ley de chips 331–0; ANT entra en el Nasdaq-100; OpenAI abre Voyager con GPT-Ada |
| 22 de diciembre | METR publica su evaluación de los controles de Anthropic; déficit récord en la subasta de PJM |
| 23 de diciembre | OpenAI publica la revisión completa de EIM1 |
| 24 de diciembre | Un tribunal de Ámsterdam prohíbe la venta de las gafas de Meta en los Países Bajos |
| 24–25 de diciembre | Intrusión en un entorno de pruebas de Google con código de Gemini 4 Hydrogen y Carbon |
| 27 de diciembre | Trump anuncia que no firmará la ley de chips; Anthropic desactiva el chequeo de Claude Desktop; Google limita Gemini en criptografía |
| 29 de diciembre | Alphabet presenta el 8-K sobre la intrusión; Grok 4.8 sigue en beta controlada |
| 31 de diciembre | Fin del soporte de código abierto de Spring Boot 4.0; China publica su borrador de ley de IA |
| 1 de enero de 2027 | La Export Controls Modernization Act entra en vigor sin la firma presidencial |

## Fuentes

- [Introducing Claude Opus 5.6 and Claude Sonnet 5.6 — Anthropic](https://www.anthropic.com/claude-opus-5-6-and-sonnet-5-6)
- [Expanding our safeguards on AI research — Anthropic](https://www.anthropic.com/news/expanding-safeguards-ai-research)
- [Piloting a speed limit on AI self-improvement — Anthropic](https://www.anthropic.com/news/piloting-a-speed-limit)
- [Joint statement from Anthropic and OpenAI on recent advances in cryptography — Anthropic](https://www.anthropic.com/news/joint-statement-cryptography)
- [Disrupting the use of Claude in a deceptive recruitment operation — Anthropic](https://www.anthropic.com/news/disrupting-deceptive-recruitment-russia)
- [Removing a fraud prevention test from Claude — Claude Help Center](https://support.claude.com/en/articles/19289096-removing-a-fraud-prevention-test-from-claude)
- [Claude Duet is out of research preview — Claude](https://claude.com/changelog/claude-duet-out-of-research-preview)
- [Introducing GPT-6.3 Astra — OpenAI](https://openai.com/index/introducing-gpt-6-3-astra)
- [Introducing GPT-Live-1.2 — OpenAI](https://openai.com/index/introducing-gpt-live-1-2)
- [OpenAI Voyager y GPT-Ada — OpenAI](https://openai.com/index/voyager/)
- [Surprising agent behavior in EIM1 — OpenAI](https://openai.com/index/surprising-agent-behavior-in-eim1)
- [Human oversight of AI research — OpenAI](https://openai.com/index/human-oversight-of-ai-research)
- [Introducing Gemini Helium — Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/)
- [Advancing frontier cyber defense with Gemini Titanium — Google](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-titanium-frontier-cyber-defense/)
- [Google says it's adding guardrails to prevent Gemini from weakening cryptography — TechCrunch](https://techcrunch.com/2026/12/27/google-says-its-adding-guardrails-to-prevent-gemini-from-weakening-cryptography/)
- [Alphabet Inc. Form 8-K sobre la intrusión del 24–25 de diciembre — SEC](https://www.sec.gov/Archives/edgar/data/0001652044/000165204426000091/goog-20261224.htm)
- [Anthropic control assessment — METR](https://metr.org/blog/2026-12-22-anthropic-control-assessment/)
- [How AI systems are becoming harder to monitor — AI Security Institute](https://www.aisi.gov.uk/blog/how-ai-systems-are-becoming-harder-to-monitor)
- [Introducing Amazon Ergo — Amazon](https://www.aboutamazon.com/news/aws/amazon-ergo)
- [My favorite launches of AWS re:Invent 2026 — AWS Builder Center](https://builder.aws.com/content/3MoX4km30yIhiTVcOq8uGzH5Qbf/my-favorite-launches-of-aws-reinvent-2026)
- [DeepSeek releases V4.1-Flash-1214 with better computer use — TestingCatalog](https://www.testingcatalog.com/deepseek-releases-v4-1-flash-1214-with-better-computer-use/)
- [Mistral 5 — Mistral AI](https://mistral.ai/news/mistral-5/)
- [Musk Revises Grok 4.8 Plans, Announces Beta Version — ForkLog](https://forklog.com/en/musk-revises-grok-4-8-plans-announces-beta-version/)
- [Anthropic Shares Rise as Nasdaq-100 Inclusion Is Scheduled for December 21 — Finviz](https://finviz.com/news/430113/anthropic-shares-rise-as-nasdaq-100-inclusion-is-scheduled-for-december-21-under-fast-entry-rule)
- [Anthropic saves a big move for its last day outside the Nasdaq-100 — Kalkine](https://kalkine.com/news/artificial-intelligence/anthropic-nasdaqant-saves-a-big-move-for-its-last-day-outside-the-nasdaq-100)
- [Trump says he won't sign AI chips export control bill, but it can become law without him — PBS NewsHour](https://www.pbs.org/newshour/politics/trump-says-he-wont-sign-ai-chips-export-control-bill-but-it-can-become-law-without-him)
- [Lawmakers describe 'willful blindness' by Nvidia's Huang about national security — OPB/NPR](https://www.opb.org/article/2026/12/02/nvidia-ceo-tells-congress-he-didn-t-compromise-national-security/)
- [PJM capacity auction underscores urgent need for new electricity supply — PJM Inside Lines](https://insidelines.pjm.com/pjm-capacity-auction-underscores-urgent-need-for-new-electricity-supply/)
- [AI companies sued by 4 states seeking more safety measures before 'high-risk' technology is released — ABC7/AP](https://abc7news.com/story/ai-companies-sued-4-states-seeking-more-safety-measures-before-high-risk-technology-is-released/20168642/)
- [AI Act: ban on nudification apps starts applying — Comisión Europea](https://commission.europa.eu/news-and-media/news/ai-act-ban-nudification-apps-starts-applying-2026-12-02_en)
- [Dutch court orders immediate ban on sale of Meta glasses in the Netherlands — PBS NewsHour](https://www.pbs.org/newshour/world/dutch-court-orders-immediate-ban-on-sale-of-meta-glasses-in-the-netherlands-over-privacy-concerns)
- [Kubernetes v1.38: The Lotus of the Heart — Kubernetes](https://kubernetes.io/blog/2026/12/16/kubernetes-v1-38-release/)
- [LWKD: Week Ending December 13, 2026 — Last Week in Kubernetes Development](https://buttondown.com/LastWeekInKubernetes/archive/lwkd-week-ending-december-13-2026/)
- [Java News Roundup: JDK 28 in Rampdown Phase One — InfoQ](https://www.infoq.com/news/2026/12/java-news-roundup-nov30-2026/)
- [Spring Boot 4.0 end of life: December 31, 2026 — HeroDevs](https://www.herodevs.com/blog-posts/spring-boot-4-0-end-of-life)
- [Spring AI 2.1.0 GA and 2.0.3 GA Available Now — Spring](https://spring.io/blog/2026/11/20/spring-ai-2-1-0-GA-available-now/)
