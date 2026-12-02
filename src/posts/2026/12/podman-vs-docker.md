---
titulo: "Podman vs Docker: qué es Podman, contenedores rootless, pods y Quadlet para desarrolladores Spring Boot"
seoTitulo: "Podman vs Docker: diferencias, rootless y Quadlet"
fecha: "2026-12-03"
nombreAutor: "Jesús Flórez"
fotoAutor: "/authors/jesus-florez.jpeg"
descripcion: "Podman vs Docker en 2026: arquitectura sin daemon, contenedores rootless, pods, Quadlet, novedades de Podman 6 y cómo usarlo con Spring Boot y Testcontainers."
imagenPortada: "https://i.imgur.com/LWUYyFD.png"
etiquetas: ["Podman", "Docker", "Contenedores", "DevOps", "Spring Boot", "Seguridad", "Backend"]
categoria: "tech"
keywords: "podman vs docker, diferencias entre podman y docker, qué es podman, podman rootless, contenedores rootless, podman sin root, podman pods, podman quadlet, quadlet systemd, podman 6, novedades podman 6, podman compose, docker compose con podman, podman testcontainers, testcontainers podman spring boot, podman spring boot, podman kube play, podman machine mac windows, migrar de docker a podman, podman desktop, subuid subgid user namespaces"
---

# Podman vs Docker: qué es Podman, contenedores rootless, pods y Quadlet para desarrolladores Spring Boot

La comparación **Podman vs Docker** suele resolverse en una frase: "Podman es Docker sin daemon y sin root, y puedes hacer `alias docker=podman`". Es verdad a medias. La CLI es casi idéntica y las imágenes son las mismas, pero debajo hay una arquitectura distinta que cambia cómo se gestionan los permisos, la red, los procesos y el arranque de los contenedores. Ese alias funciona hasta el día en que un test de Testcontainers no encuentra el socket, un volumen aparece con permisos de un UID que no existe en tu máquina o el `docker compose` de Spring Boot no arranca en el portátil de un compañero que ya migró.

En este artículo vamos más allá del alias. Veremos qué es Podman y en qué se diferencia realmente de Docker, cómo funcionan los **contenedores rootless** con *user namespaces*, qué cambió con **Podman 6** (que eliminó cgroups v1, CNI y slirp4netns), cómo construir y ejecutar una imagen de Spring Boot, qué son los **pods**, cómo hacer que **Testcontainers** y Docker Compose funcionen con Podman y cómo usar **Quadlet** para desplegar servicios con systemd sin necesidad de Kubernetes. Si vienes de [dockerizar Spring Boot con imágenes multietapa](/2026/10/dockerizar-spring-boot), todo lo que aprendiste allí sigue sirviendo: el Containerfile es el mismo, lo que cambia es el motor.

## ¿Qué es Podman?

**Podman** (*Pod Manager*) es un motor de contenedores de código abierto, compatible con OCI, que ejecuta contenedores e imágenes sin un daemon central y, por defecto, sin privilegios de root. Ofrece una CLI compatible con la de Docker, soporta pods al estilo Kubernetes e integra los contenedores con systemd mediante Quadlet.

Nació en Red Hat como parte de un conjunto de herramientas con responsabilidades separadas: **Podman** ejecuta contenedores, **Buildah** construye imágenes y **Skopeo** copia e inspecciona imágenes entre registros sin descargarlas. Desde enero de 2025 Podman y Podman Desktop forman parte de la Cloud Native Computing Foundation (CNCF), lo que despeja la duda habitual de "¿y si Red Hat lo abandona?". A diciembre de 2026 la versión estable es la **6.2.0**, publicada el 10 de noviembre.

Lo importante para un desarrollador backend es que Podman consume las mismas imágenes OCI que Docker, desde los mismos registros (Docker Hub, GHCR, Quay, ECR…), y produce imágenes que Docker y Kubernetes ejecutan sin cambios. No hay un "formato Podman": puedes construir con Podman en CI y desplegar en un clúster con containerd, o al revés.

## Podman vs Docker: diferencias de arquitectura

La diferencia de fondo entre Podman y Docker no está en los comandos sino en **quién ejecuta los contenedores**.

![Diagrama comparativo de la arquitectura de Docker y Podman: en Docker la CLI habla por API REST con el daemon dockerd que corre como root y delega en containerd para lanzar todos los contenedores; en Podman cada comando hace fork/exec de conmon y crun para lanzar su propio contenedor, sin daemon y con el usuario actual, ambos sobre imágenes OCI y los mismos registros](/diagrams/2026/12/podman-vs-docker/arquitectura-docker-vs-podman-daemon.webp)

**Docker** sigue un modelo cliente-servidor. El comando `docker` es un cliente que envía peticiones a la API REST de `dockerd`, un daemon de larga duración que normalmente corre como root. Es ese daemon, a través de `containerd`, quien crea los contenedores. Por eso todos los contenedores son "hijos" de `dockerd`, y por eso quien puede hablar con `/var/run/docker.sock` tiene en la práctica privilegios de root en la máquina.

**Podman** sigue un modelo *fork-exec*. Cuando ejecutas `podman run`, el propio proceso de Podman prepara el contenedor y lanza un pequeño monitor, **conmon**, que a su vez arranca el runtime OCI (**crun** por defecto, o runc). Cuando el comando termina, Podman desaparece; el contenedor queda como proceso hijo de conmon, con tu usuario. No hay un proceso central del que dependan todos los contenedores, ni un socket privilegiado que proteger.

Esa decisión arquitectónica explica casi todas las demás diferencias:

| Aspecto | Docker | Podman |
|---|---|---|
| Arquitectura | Daemon (`dockerd`) + cliente | Sin daemon, fork-exec con `conmon` |
| Usuario por defecto | Root (el modo rootless existe, pero es opcional) | Rootless por defecto |
| Si el daemon se reinicia | Afecta a los contenedores (salvo `live-restore`) | No hay daemon que reiniciar |
| Pods | No (solo con Compose o Kubernetes) | Nativos, como en Kubernetes |
| Integración con systemd | Unidades escritas a mano | Quadlet: ficheros `.container` declarativos |
| Kubernetes YAML | No | `podman kube play` y `podman kube generate` |
| Compose | `docker compose` integrado | `podman compose` delega en un proveedor externo |
| API | API de Docker | API compatible con Docker + API propia (vía `podman.socket`) |
| Escritorio | Docker Desktop (licencia comercial en empresas grandes) | Podman Desktop (Apache 2.0) |
| Auditoría | Las acciones aparecen como del daemon | Cada contenedor queda asociado al usuario que lo lanzó |

Un matiz que la mayoría de comparativas en español omite: Docker también tiene **modo rootless** desde hace años, y Podman también puede exponer un socket con la API de Docker. La diferencia no es lo que cada uno *puede* hacer, sino lo que hace **por defecto** y lo que asume su diseño. En Docker el rootless es una instalación alternativa; en Podman es el camino principal y el resto del ecosistema (red, almacenamiento, systemd) está pensado para él.

## Contenedores rootless: cómo funciona Podman sin root

Un **contenedor rootless** es un contenedor que crea y ejecuta un usuario sin privilegios. Si un atacante escapa del contenedor, llega al host como ese usuario normal, no como root. Es una de las mejores defensas en profundidad contra las vulnerabilidades de escape del runtime o del kernel: aunque el atacante salga del contenedor, no obtiene privilegios de administrador.

El truco que lo hace posible son los **user namespaces** de Linux. Dentro del contenedor, el proceso cree ser root (UID 0) y puede instalar paquetes o cambiar permisos de sus ficheros; fuera, el kernel lo ve como tu usuario.

![Diagrama de Podman rootless con user namespaces: dentro del contenedor el UID 0 root se mapea al UID 1000 del usuario en el host, el UID 1 al UID 100000 y el UID 1000 del usuario spring al UID 100999, según el rango definido en /etc/subuid, de forma que root en el contenedor no es root en el host](/diagrams/2026/12/podman-vs-docker/podman-rootless-user-namespaces-subuid.webp)

El mapeo se construye así:

- El **UID 0 del contenedor** se mapea a **tu UID** en el host (por ejemplo, 1000).
- El resto de UIDs del contenedor se mapean a un **rango subordinado** asignado a tu usuario en `/etc/subuid` (y `/etc/subgid` para los grupos). Con la línea `jesus:100000:65536`, el UID 1 del contenedor es el 100000 del host, el UID 1000 es el 100999, y así hasta 65.536 UIDs.

Puedes verlo con tus propios ojos:

```bash
# Rango de UIDs subordinados asignado a tu usuario
grep "$USER" /etc/subuid /etc/subgid

# Mapeo activo dentro del user namespace de Podman
podman unshare cat /proc/self/uid_map
#          0       1000          1
#          1     100000      65536

# Un proceso que es "root" dentro del contenedor...
podman run --rm docker.io/library/alpine:3.22 id -u      # 0
# ...es tu usuario en el host
podman run -d --name dormir docker.io/library/alpine:3.22 sleep 300
ps -o user,pid,cmd -C sleep                               # jesus ... sleep 300
```

Este mapeo tiene consecuencias prácticas que conviene conocer antes de migrar:

1. **Permisos de volúmenes.** Si tu imagen de Spring Boot corre con un usuario `spring` (UID 1000 dentro del contenedor, como en el Containerfile del artículo de Docker) y montas un directorio de tu home, ese usuario aparece en el host como 100999 y no puede escribir en tu carpeta. Las soluciones son `--userns=keep-id`, que mapea tu UID del host al mismo UID dentro del contenedor, o usar volúmenes con nombre en lugar de *bind mounts*. Para ajustar permisos de ficheros ya creados, `podman unshare chown` ejecuta el `chown` dentro del namespace.
2. **SELinux.** En Fedora, RHEL o derivados, un *bind mount* sin etiqueta da `Permission denied` aunque los permisos Unix sean correctos. Añade `:Z` (privado) o `:z` (compartido) al volumen para que Podman reetiquete el directorio.
3. **Puertos por debajo de 1024.** Un usuario sin privilegios no puede abrir el puerto 80. Publica en el 8080 y deja que un proxy escuche en el 80, o baja el umbral con `sysctl net.ipv4.ip_unprivileged_port_start=80` si sabes lo que haces.
4. **Red rootless.** Sin root no se pueden crear interfaces de red en el host, así que Podman usa **pasta**, un proceso en espacio de usuario que traduce el tráfico. Es rápido y preserva las IP de origen, pero los contenedores rootless en redes distintas no se ven entre sí como en una red puente de root.
5. **Límites de memoria y CPU.** `--memory` y `--cpus` funcionan en rootless gracias a cgroups v2 con delegación de systemd, que es lo habitual en distribuciones modernas. Importa para la JVM: el `-XX:MaxRAMPercentage` que configuramos en el Containerfile solo tiene sentido si el contenedor tiene un límite real.

## Novedades de Podman 6 que debes conocer

Podman 6.0 salió a finales de junio de 2026 y es la versión mayor con más cambios incompatibles en años. Si sigues tutoriales escritos para Podman 4 o 5, algunos comandos y configuraciones ya no funcionan. Según las [notas de la versión 6.0.0](https://github.com/podman-container-tools/podman/releases/tag/v6.0.0), lo que se eliminó es:

- **cgroups v1.** Podman 6 solo funciona con cgroups v2. Afecta a servidores antiguos (CentOS 7, RHEL 7, Ubuntu 20.04 sin cambiar la configuración).
- **CNI.** La red se gestiona exclusivamente con **Netavark** y el DNS interno con Aardvark.
- **slirp4netns.** La red rootless es **pasta**; un `--network=slirp4netns` copiado de un tutorial antiguo falla.
- **iptables.** Netavark requiere **nftables**.
- **BoltDB.** La base de datos interna pasa a ser SQLite; Podman intenta la migración automática la primera vez que arranca.
- **Macs con Intel y Windows 10** dejan de estar soportados por `podman machine`.

Y entre los cambios de comportamiento y las novedades que más afectan al día a día:

- El proveedor por defecto de `podman machine` en macOS pasa a ser **libkrun**, y hay un nuevo `podman machine os update` para actualizar el sistema de la VM.
- `podman volume prune` ahora borra solo volúmenes anónimos, igual que Docker; para el comportamiento anterior existe `--all`.
- `podman commit` pausa el contenedor mientras hace el commit (`--pause=false` para evitarlo).
- El aislamiento de red entre redes distintas está activado por defecto.
- **Quadlet** se reorganiza: `podman quadlet install` coloca cada aplicación en su propio subdirectorio y las unidades `.volume` aceptan `UID=`, `GID=` y `Options=`.
- `--gpus` admite GPU de AMD además de NVIDIA.

La 6.2.0 de noviembre añadió `podman kube play --validate` y `podman push --platform`. Antes de actualizar un servidor, comprueba que usa cgroups v2 (`stat -fc %T /sys/fs/cgroup` debe devolver `cgroup2fs`) y que no tienes configuraciones heredadas de CNI.

## Instalar Podman y migrar desde Docker

En Linux, Podman está en los repositorios oficiales de prácticamente todas las distribuciones y no necesita ningún servicio en ejecución:

```bash
# Fedora / RHEL / Rocky / Alma
sudo dnf install -y podman

# Debian / Ubuntu
sudo apt install -y podman

podman info --format '{{.Version.Version}} {{.Host.CgroupsVersion}} {{.Host.NetworkBackend}}'
# 6.2.0 v2 netavark
```

En macOS y Windows los contenedores necesitan un kernel Linux, así que Podman crea una máquina virtual ligera con `podman machine` (libkrun en macOS, WSL2 por defecto en Windows 11). **Podman Desktop** ofrece lo mismo con interfaz gráfica, además de gestión de imágenes, pods y extensiones para Kind o Minikube:

```bash
brew install podman          # macOS (o el instalador de podman.io)
podman machine init --cpus 4 --memory 8192
podman machine start
podman run --rm docker.io/library/hello-world
```

### Migrar de Docker a Podman sin sorpresas

La mayoría de comandos son idénticos: `podman build`, `run`, `ps`, `logs`, `exec`, `push`, `pull`… Aun así, hay cuatro trampas que conviene resolver antes de tirar el `alias docker=podman` en el `.bashrc` del equipo:

1. **Nombres cortos de imágenes.** Docker asume Docker Hub cuando escribes `postgres:17`. Podman consulta los registros de `unqualified-search-registries` en `/etc/containers/registries.conf` y, si hay varios, puede preguntarte cuál usar, lo que **cuelga los scripts y los tests**. Usa siempre nombres completos: `docker.io/library/postgres:17`. Es una buena práctica también con Docker, porque elimina ambigüedad y ataques de *typosquatting* entre registros.
2. **Imágenes locales.** Las imágenes de Docker no aparecen en Podman: cada motor tiene su almacenamiento. Para no descargarlas de nuevo, `docker save mi-imagen:1.0 | podman load`.
3. **Root y rootless son mundos separados.** `podman ps` y `sudo podman ps` muestran contenedores y almacenes distintos. Lo mismo con las imágenes. No mezcles ambos modos salvo que lo necesites.
4. **Herramientas que hablan con el socket de Docker.** IDEs, Testcontainers, la integración de Docker Compose de Spring Boot o los plugins de Maven buscan `/var/run/docker.sock`. Podman puede exponer una API compatible; lo vemos en las secciones de Compose y Testcontainers.

En Fedora y RHEL existe el paquete `podman-docker`, que instala un comando `docker` que en realidad invoca a Podman. Es más robusto que un alias, porque también funciona en scripts que no cargan tu `.bashrc`.

## Construir y ejecutar una imagen Spring Boot con Podman

No hace falta cambiar el Dockerfile multietapa: Podman lo entiende tal cual (por debajo usa Buildah). Por convención, en el ecosistema de Podman se llama `Containerfile`, pero `podman build` busca primero `Containerfile` y, si no existe, `Dockerfile`. Las cachés de BuildKit como `RUN --mount=type=cache` también están soportadas.

```bash
# Construye con el mismo Dockerfile multietapa de Spring Boot
podman build -t localhost/pedidos-service:1.0.0 .

# Una red para que la app resuelva la base de datos por nombre (DNS de Aardvark)
podman network create pedidos-net

# Secreto para la contraseña: no queda en la configuración del contenedor ni en el historial
printf 's3cr3t0' | podman secret create pedidos-db-password -

podman run -d --name pedidos-db --network pedidos-net \
  --secret pedidos-db-password,type=env,target=POSTGRES_PASSWORD \
  -e POSTGRES_DB=pedidos -e POSTGRES_USER=pedidos \
  -v pedidos-data:/var/lib/postgresql/data \
  docker.io/library/postgres:17

podman run -d --name pedidos --network pedidos-net -p 8080:8080 \
  --memory 1g \
  --secret pedidos-db-password,type=env,target=SPRING_DATASOURCE_PASSWORD \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://pedidos-db:5432/pedidos \
  -e SPRING_DATASOURCE_USERNAME=pedidos \
  --health-cmd 'curl -fs http://localhost:8080/actuator/health/readiness || exit 1' \
  --health-interval 15s \
  localhost/pedidos-service:1.0.0

podman ps --format '{{.Names}} {{.Status}}'
# pedidos-db  Up 30 seconds
# pedidos     Up 12 seconds (healthy)
```

Fíjate en tres detalles. El prefijo `localhost/` deja claro que la imagen es local y evita la búsqueda en registros. Los **secretos de Podman** (`podman secret`) inyectan la contraseña como variable de entorno o fichero sin que aparezca en `podman inspect`, lo que encaja con el principio de [configuración en el entorno de la Twelve-Factor App](/2026/07/twelve-factor-app). Y el *health check* usa el endpoint de readiness de Actuator; recuerda que tu imagen necesita `curl` (o usa `wget`, o un pequeño cliente HTTP en Java) para que funcione.

Si prefieres la alternativa sin Dockerfile, `./mvnw spring-boot:build-image` también funciona con Podman: el plugin de Spring Boot habla con la API de Docker, así que necesita el socket de Podman activo (lo configuramos en la sección de Testcontainers) y apuntar a él con la variable `DOCKER_HOST`.

## Pods en Podman: el concepto que Docker no tiene

Un **pod** es un grupo de contenedores que comparten espacios de nombres, sobre todo el de red: todos ven la misma `localhost` y los mismos puertos. Es exactamente el concepto de pod de Kubernetes, y de ahí viene el nombre de Podman. Cada pod tiene un contenedor *infra* que mantiene vivos los namespaces aunque los demás contenedores se reinicien.

Esto permite reproducir en local el patrón *sidecar*. Por ejemplo, la aplicación de pedidos y su base de datos en un mismo pod, hablando por `localhost` sin red adicional:

```bash
# Los puertos se publican a nivel de pod, no de contenedor
podman pod create --name pedidos-pod -p 8080:8080

podman run -d --pod pedidos-pod --name pod-db \
  --secret pedidos-db-password,type=env,target=POSTGRES_PASSWORD \
  -e POSTGRES_DB=pedidos -e POSTGRES_USER=pedidos \
  docker.io/library/postgres:17

podman run -d --pod pedidos-pod --name pod-app \
  --secret pedidos-db-password,type=env,target=SPRING_DATASOURCE_PASSWORD \
  -e SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/pedidos \
  -e SPRING_DATASOURCE_USERNAME=pedidos \
  localhost/pedidos-service:1.0.0

podman pod ps
```

Lo interesante es el puente con Kubernetes. `podman kube generate` exporta el pod a un manifiesto YAML de Kubernetes, y `podman kube play` hace el camino inverso: ejecuta en tu máquina un manifiesto de Pod, Deployment, ConfigMap o Secret sin necesidad de un clúster.

```bash
# Del pod local a YAML de Kubernetes (también --type deployment)
podman kube generate pedidos-pod -f pedidos-pod.yaml

# Del YAML al pod local; --replace lo recrea, --down lo destruye
podman kube play --replace pedidos-pod.yaml
podman kube play --down pedidos-pod.yaml
```

No sustituye a un clúster de verdad (no hay Services, Ingress ni probes con la misma semántica), pero es una forma rápida de validar que un manifiesto arranca antes de subirlo, y un punto de partida para los recursos que vimos en [Spring Boot en Kubernetes](/2026/10/spring-boot-kubernetes). Desde Podman 6.2, `podman kube play --validate` comprueba el YAML contra el esquema de Kubernetes antes de ejecutarlo.

## Podman Compose y Docker Compose

Podman no reimplementa Compose. El comando `podman compose` es un envoltorio que busca un proveedor instalado (el binario oficial `docker-compose` o el proyecto comunitario `podman-compose`) y le pasa la conexión al socket de Podman. Con el binario oficial tienes la misma compatibilidad que en Docker, porque es el mismo programa hablando con una API compatible:

```bash
# Activa la API compatible con Docker para tu usuario (socket activado por systemd)
systemctl --user enable --now podman.socket

# Cualquier herramienta que respete DOCKER_HOST hablará con Podman
export DOCKER_HOST=unix://$XDG_RUNTIME_DIR/podman/podman.sock

podman compose up -d       # usa docker-compose o podman-compose, el que encuentre
podman compose ps
```

La **integración de Docker Compose de Spring Boot** (`spring-boot-docker-compose`, que arranca el `compose.yaml` al lanzar la aplicación y crea las conexiones automáticamente) merece una advertencia. Según la [documentación de Spring Boot](https://docs.spring.io/spring-boot/reference/features/dev-services.html), necesita los comandos `docker` y `docker compose` (o `docker-compose`) en el `PATH`. Con Podman eso se consigue instalando `podman-docker` (que aporta el comando `docker`) y el binario `docker-compose`, con `DOCKER_HOST` apuntando al socket de Podman. Funciona en la mayoría de los casos, pero no es un entorno que Spring pruebe oficialmente; si algo falla, el primer sospechoso es la resolución de nombres cortos de imágenes en el `compose.yaml`.

## Testcontainers con Podman en Spring Boot

Este es el punto donde más equipos tropiezan al migrar de Docker a Podman, y el que menos cubren los tutoriales en español. **Testcontainers** habla con la API de Docker, así que necesita tres cosas: el socket de Podman activo, saber dónde está y, en modo rootless, desactivar **Ryuk**, el contenedor que limpia los recursos al terminar los tests, porque necesita montar el socket con permisos que rootless no le da.

En Linux, según la [guía de entornos soportados de Testcontainers](https://java.testcontainers.org/supported_docker_environment/):

```bash
systemctl --user enable --now podman.socket

export DOCKER_HOST=unix://${XDG_RUNTIME_DIR}/podman/podman.sock
export TESTCONTAINERS_RYUK_DISABLED=true
```

En macOS, con `podman machine`, el socket vive en la VM y Testcontainers necesita además saber qué ruta montar dentro de los contenedores:

```bash
export DOCKER_HOST=unix://$(podman machine inspect --format '{{.ConnectionInfo.PodmanSocket.Path}}')
export TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock
export TESTCONTAINERS_RYUK_DISABLED=true
```

Las variables de entorno son frágiles: tu IDE no siempre las hereda de la terminal. Para que funcione igual en IntelliJ, en Maven y en la terminal, define el host en `~/.testcontainers.properties` (fuera del repositorio, porque la ruta depende de tu UID):

```properties
# ~/.testcontainers.properties
docker.client.strategy=org.testcontainers.dockerclient.EnvironmentAndSystemPropertyClientProviderStrategy
docker.host=unix\:///run/user/1000/podman/podman.sock
```

Con eso, los tests no cambian ni una línea. Este es el mismo patrón de [Testcontainers con Spring Boot](/2026/07/spring-testcontainers), con `@ServiceConnection` para que Spring Boot cree el `DataSource` a partir del contenedor:

```java
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@Testcontainers
class PedidoRepositoryIT {

    // Nombre de imagen COMPLETO: con Podman, "postgres:17" podría disparar
    // la pregunta interactiva de qué registro usar y colgar el build
    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres =
            new PostgreSQLContainer("docker.io/library/postgres:17-alpine");

    @Autowired
    PedidoRepository pedidos;

    @Test
    void guardaYRecuperaUnPedido() {
        Pedido guardado = pedidos.save(new Pedido("cliente-42", 3));

        assertThat(pedidos.findById(guardado.getId()))
                .get()
                .extracting(Pedido::getClienteId)
                .isEqualTo("cliente-42");
    }
}
```

Sin Ryuk, los contenedores se eliminan cuando la JVM de los tests termina normalmente, pero pueden quedar huérfanos si matas el proceso a mitad de ejecución. Un `podman container prune` de vez en cuando, o filtrar por la etiqueta `org.testcontainers=true`, lo resuelve. Y ten presente la advertencia que la propia documentación de Testcontainers deja por escrito: los runtimes alternativos **no se prueban activamente** en su flujo de desarrollo. En la práctica funciona bien con PostgreSQL, Redis, Kafka o Keycloak; los módulos que montan el socket dentro de otro contenedor (como el de Docker Compose) son los más delicados.

## Quadlet: contenedores como servicios de systemd

Aquí Podman ofrece algo que Docker no tiene. En un servidor sin Kubernetes (una VM con dos o tres servicios, un entorno de staging, un equipo de borde), Docker depende de `restart: always` y de que el daemon arranque con la máquina. Podman propone otra cosa: que **systemd** gestione cada contenedor como un servicio más, con dependencias, reinicios, logs en el journal y arranque al iniciar.

**Quadlet** es la forma declarativa de hacerlo. Escribes un fichero `.container` con una sintaxis parecida a la de una unidad de systemd; al hacer `daemon-reload`, el generador de Quadlet lo convierte en un servicio que ejecuta `podman run` con las opciones correctas. Sustituye al antiguo `podman generate systemd`, que está deprecado.

![Diagrama del flujo de Quadlet en Podman: el fichero pedidos.container con la sección Container, Image y PublishPort pasa por el generador Quadlet al hacer daemon-reload, que crea el servicio pedidos.service de systemd con arranque al iniciar, reinicio automático y logs en journalctl, el cual ejecuta podman run para lanzar el contenedor pedidos; podman auto-update consulta el registro y actualiza el contenedor cuando hay una nueva imagen](/diagrams/2026/12/podman-vs-docker/quadlet-systemd-podman-flujo.webp)

Para contenedores rootless, los ficheros van en `~/.config/containers/systemd/` (para root, en `/etc/containers/systemd/`). Empezamos por la red y la base de datos:

```ini
# ~/.config/containers/systemd/pedidos.network
[Network]
NetworkName=pedidos
```

```ini
# ~/.config/containers/systemd/pedidos-db.container
[Unit]
Description=PostgreSQL de pedidos

[Container]
Image=docker.io/library/postgres:17
ContainerName=pedidos-db
Network=pedidos.network
Volume=pedidos-data:/var/lib/postgresql/data
Environment=POSTGRES_DB=pedidos POSTGRES_USER=pedidos
Secret=pedidos-db-password,type=env,target=POSTGRES_PASSWORD
HealthCmd=pg_isready -U pedidos
HealthInterval=10s

[Service]
Restart=always

[Install]
WantedBy=default.target
```

Y la aplicación Spring Boot, que depende de la base de datos:

```ini
# ~/.config/containers/systemd/pedidos.container
[Unit]
Description=Microservicio de pedidos (Spring Boot)
Requires=pedidos-db.service
After=pedidos-db.service

[Container]
Image=registry.ejemplo.com/pedidos-service:1.0.0
ContainerName=pedidos
Network=pedidos.network
PublishPort=8080:8080
Environment=SPRING_DATASOURCE_URL=jdbc:postgresql://pedidos-db:5432/pedidos
Environment=SPRING_DATASOURCE_USERNAME=pedidos
Secret=pedidos-db-password,type=env,target=SPRING_DATASOURCE_PASSWORD
HealthCmd=curl -fs http://localhost:8080/actuator/health/readiness || exit 1
HealthInterval=15s
# Permite que podman auto-update actualice la imagen desde el registro
AutoUpdate=registry

[Service]
Restart=always
# La JVM necesita tiempo para el graceful shutdown de Spring Boot
TimeoutStopSec=45

[Install]
WantedBy=default.target
```

Con los ficheros en su sitio, los gestionas como cualquier servicio:

```bash
systemctl --user daemon-reload          # Quadlet genera pedidos.service y compañía
systemctl --user start pedidos.service  # arranca también pedidos-db por la dependencia
systemctl --user status pedidos.service
journalctl --user -u pedidos.service -f # logs de Spring Boot en el journal

# Sin esto, los servicios de usuario se detienen al cerrar tu sesión SSH
loginctl enable-linger "$USER"

# Actualizaciones automáticas de las imágenes marcadas con AutoUpdate=registry
systemctl --user enable --now podman-auto-update.timer
podman auto-update --dry-run
```

`podman auto-update` compara el digest de la imagen en el registro con el del contenedor; si cambió, descarga la nueva y reinicia el servicio. Si el contenedor no arranca bien, hace *rollback* a la imagen anterior. No es un sistema de despliegue progresivo como los de [estrategias de despliegue Blue-Green, Canary y Rolling](/2026/09/estrategias-despliegue), pero para un puñado de servicios en una VM es sorprendentemente completo. Además de `.container` y `.network`, Quadlet admite unidades `.volume`, `.pod`, `.kube` (para ejecutar un YAML de Kubernetes con `kube play`), `.build` e `.image`; la referencia completa está en la [documentación de podman-systemd.unit](https://docs.podman.io/en/stable/markdown/podman-systemd.unit.5.html).

## Riesgos y trade-offs de Podman

Podman no es una mejora gratuita sobre Docker. Antes de migrar conviene tener claro lo que se gana y lo que se paga:

- **Compatibilidad, no identidad.** La API compatible con Docker cubre lo habitual, pero herramientas que usan funciones avanzadas del daemon (algunos plugins de red o de volúmenes, Docker Swarm, ciertas extensiones de Docker Desktop) no funcionan. Swarm, directamente, no existe en Podman.
- **Red rootless con particularidades.** pasta funciona bien, pero el rendimiento y el comportamiento de los puertos publicados no son idénticos a los de una red puente con root. En cargas con mucho tráfico entre contenedores, mide.
- **Permisos de volúmenes.** El mapeo de UIDs es la primera fuente de "en mi máquina funciona" al migrar. Se resuelve con `--userns=keep-id`, volúmenes con nombre o `:Z`, pero hay que entenderlo.
- **Ecosistema de herramientas.** Testcontainers, Spring Boot Docker Compose o Buildpacks funcionan con Podman, pero no es su entorno de referencia. Un error raro en CI puede costar más horas de diagnóstico que con Docker.
- **Cambios incompatibles entre versiones mayores.** Podman 6 obligó a actualizar servidores con cgroups v1 y configuraciones con CNI o slirp4netns. Docker suele ser más conservador.
- **macOS y Windows.** En ambos sistemas tanto Docker como Podman ejecutan una VM; ahí la ventaja de "sin daemon" se diluye y la elección depende más de licencias y de la experiencia de uso.

## ¿Cuándo usar Podman y cuándo Docker?

**Usa Podman cuando** la seguridad del host importa y quieres contenedores sin root por defecto (servidores compartidos, entornos regulados, máquinas de CI multiusuario); cuando trabajas en Fedora, RHEL o derivados, donde es el motor nativo; cuando quieres desplegar servicios en VMs sin Kubernetes y te convence gestionarlos con systemd y Quadlet; o cuando las condiciones de licencia de Docker Desktop son un problema para tu empresa.

**Quédate con Docker cuando** tu equipo depende de Docker Desktop y sus extensiones, de Swarm o de herramientas que asumen el daemon; cuando tu pipeline de CI ya está construido sobre Docker y funciona; o cuando no hay un motivo concreto para cambiar. Migrar por moda no compensa el tiempo de diagnóstico.

**Y no es una decisión binaria.** Como ambos producen y consumen imágenes OCI, es perfectamente razonable que unos desarrolladores usen Podman y otros Docker, que CI construya con Buildah y que producción corra en Kubernetes con containerd. Lo que hay que estandarizar es el Containerfile, los nombres completos de imagen y los tests, no el motor.

## Buenas prácticas con Podman

- **Rootless siempre que puedas.** Reserva `sudo podman` para lo que realmente lo exija (puertos bajos sin sysctl, acceso a dispositivos).
- **Nombres de imagen completos** (`docker.io/library/postgres:17`) en Containerfiles, scripts, `compose.yaml` y tests. Evita la búsqueda en registros y los bloqueos interactivos.
- **Imágenes con usuario no root** también en Podman. Rootless protege al host, pero un proceso que no es root dentro del contenedor limita además lo que un atacante puede hacer dentro.
- **Secretos con `podman secret`** en lugar de variables `-e` con contraseñas en claro.
- **Quadlet para servidores**, no scripts con `podman run` en el `crontab` ni el deprecado `podman generate systemd`. Y `loginctl enable-linger` para los servicios de usuario.
- **Configura el socket una sola vez** (`systemctl --user enable --now podman.socket`) y documenta en el README del proyecto las variables de Testcontainers por sistema operativo.
- **Verifica cgroups v2 y la versión de Podman** en servidores antes de actualizar a Podman 6.
- **Límites de memoria siempre** (`--memory` o `Memory=` en Quadlet), para que la configuración de la JVM basada en porcentajes tenga sentido.

## Preguntas frecuentes

### ¿Cuál es la diferencia principal entre Podman y Docker?

Docker ejecuta los contenedores a través de un daemon central (`dockerd`) que normalmente corre como root, mientras que Podman no tiene daemon: cada comando lanza directamente sus contenedores con el usuario que lo ejecuta. Por eso Podman es rootless por defecto, se integra con systemd mediante Quadlet y soporta pods nativos. Las imágenes y la mayoría de comandos son compatibles entre ambos.

### ¿Podman puede reemplazar a Docker?

Para el uso habitual de un desarrollador (construir imágenes, ejecutar contenedores, Compose, Testcontainers) sí, con algo de configuración del socket y nombres de imagen completos. No reemplaza a Docker Swarm ni a las herramientas que dependen de funciones específicas del daemon o de Docker Desktop. Al usar ambos imágenes OCI, se pueden combinar en el mismo equipo.

### ¿Podman es más seguro que Docker?

Por defecto, sí: los contenedores rootless de Podman hacen que un escape del contenedor termine en un usuario sin privilegios, y no existe un socket privilegiado que equivalga a acceso root al host. Docker puede alcanzar un nivel similar con su modo rootless, pero no es su configuración por defecto. En ambos casos la imagen debe seguir las mismas buenas prácticas: usuario no root, imagen base mínima y parches al día.

### ¿Se puede usar Docker Compose con Podman?

Sí. `podman compose` delega en un proveedor externo, que puede ser el binario oficial `docker-compose` o `podman-compose`. Activando `podman.socket` y apuntando `DOCKER_HOST` al socket de Podman, el `docker-compose` oficial funciona con los mismos `compose.yaml`. La integración de Docker Compose de Spring Boot requiere además un comando `docker` en el `PATH`, que puedes obtener con el paquete `podman-docker`.

### ¿Cómo uso Testcontainers con Podman?

Activa el socket con `systemctl --user enable --now podman.socket`, exporta `DOCKER_HOST=unix://${XDG_RUNTIME_DIR}/podman/podman.sock` y, en modo rootless, `TESTCONTAINERS_RYUK_DISABLED=true`. En macOS añade `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE=/var/run/docker.sock`. Para que el IDE también lo use, define `docker.host` en `~/.testcontainers.properties`. Los tests no cambian.

### ¿Qué es Quadlet en Podman?

Quadlet es el mecanismo de Podman para ejecutar contenedores como servicios de systemd de forma declarativa. Escribes un fichero `.container` (o `.pod`, `.network`, `.volume`, `.kube`) en `~/.config/containers/systemd/` y, tras `systemctl --user daemon-reload`, systemd lo gestiona como un servicio con reinicios, dependencias, logs en el journal y actualizaciones automáticas con `podman auto-update`. Sustituye a `podman generate systemd`, que está deprecado.

## Conclusión

La pregunta **Podman vs Docker** no tiene una respuesta universal, pero sí una respuesta técnica clara: Podman cambia el modelo de daemon con root por procesos sin privilegios gestionados por el propio usuario y por systemd. Eso le da una ventaja real en seguridad, unos pods que acercan el desarrollo local a Kubernetes y, con Quadlet, una forma elegante de operar servicios en servidores sin orquestador. A cambio exige entender los user namespaces, configurar el socket para las herramientas que esperan Docker y estar atento a los cambios incompatibles, como los de Podman 6.

Si desarrollas con Spring Boot, el camino de migración es corto: el mismo Containerfile multietapa, nombres de imagen completos, el socket activado para Testcontainers y, si despliegas en VMs, unas pocas unidades Quadlet. Empieza por tu máquina, lanza tu suite de tests de integración con Podman y decide con datos. Y, uses el motor que uses, la imagen bien construida, sin root y con límites de memoria sigue siendo lo que de verdad marca la diferencia en producción.
