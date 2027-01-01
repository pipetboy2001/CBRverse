<p align="center">
  <img src="docs/img/portada.png" alt="CBRverse: lector de cómics para el navegador y Android">
</p>

<p align="center">
  <a href="https://github.com/pipetboy2001/CBRverse/actions/workflows/ci.yml"><img src="https://github.com/pipetboy2001/CBRverse/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/pipetboy2001/CBRverse/releases/latest"><img src="https://img.shields.io/github/v/release/pipetboy2001/CBRverse?label=app" alt="Última versión de la app"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/pipetboy2001/CBRverse?label=licencia" alt="Licencia MIT"></a>
</p>

<p align="center">
  <a href="https://cbrverse.vercel.app"><strong>Abrir el lector web</strong></a>
  ·
  <a href="https://github.com/pipetboy2001/CBRverse/releases/latest"><strong>Descargar para Android</strong></a>
</p>

CBRverse es un lector de cómics gratuito y de código abierto. Lee archivos CBR, CBZ, ZIP, RAR y PDF, y viene en dos versiones:

| | Lector web | App para Android |
|---|---|---|
| **Para qué** | Abrir un archivo y leerlo al momento | Tener tu biblioteca en el teléfono |
| **Cuenta** | No hace falta | Necesaria |
| **Tus archivos** | No salen del navegador | No salen del teléfono |
| **Catálogo en línea** | No | Sí |
| **Sin conexión** | No | Cómics importados y capítulos descargados |

## Lector web

<img src="docs/img/web-lector.webp" alt="Lector web con una página completa y el menú de opciones abierto">

- Arrastra un archivo o elígelo. La primera página aparece enseguida y el resto se prepara de fondo.
- Lee página por página o en cascada, con sentido de lectura para manga.
- Retoma cada cómic en la página donde lo dejaste.
- Haz zoom con pellizco, doble toque o Ctrl + rueda, justo donde apuntas.
- Rota las páginas, usa la pantalla completa y elige tema claro u oscuro.
- Abre también archivos RAR con contraseña.

<details>
<summary>Atajos de teclado</summary>

| Tecla | Acción |
|---|---|
| `←` `→` o `A` `D` | Cambiar de página |
| `Espacio`, `Av Pág` | Avanzar dentro de la página y pasar a la siguiente |
| `Mayús` + `Espacio`, `Re Pág` | Retroceder |
| `Inicio`, `Fin` | Ir a la primera o a la última página |

En modo manga, `←` y `→` se invierten.

</details>

## App para Android

<p align="center">
  <img src="docs/img/app-biblioteca.webp" width="32%" alt="Biblioteca con la fila Seguir leyendo y una lista de cómics">
  <img src="docs/img/app-serie.webp" width="32%" alt="Ficha de una serie con sus capítulos leídos y pendientes">
  <img src="docs/img/app-lector.webp" width="32%" alt="Lector de la app en modo cascada">
</p>

- **Biblioteca:** sigue donde quedaste, organiza tus series en listas y entérate de los números nuevos.
- **Importar:** agrega tus archivos CBZ, CBR y PDF, o una carpeta con una serie en cada subcarpeta. Usa los datos de `ComicInfo.xml` si el archivo los trae.
- **Descargas:** guarda un capítulo, los siguientes o la serie entera para leer sin conexión.
- **Lector:** en cascada, como libro o viñeta por viñeta, en vertical u horizontal y con modo manga.
- **Apariencia:** tema claro u oscuro y varias paletas de color.

**Instalar:** descarga el `.apk` del [último release](https://github.com/pipetboy2001/CBRverse/releases/latest) en un teléfono Android de 64 bits y permite instalar apps de origen desconocido. La app avisa cuando sale una versión nueva.

<sub>Los cómics de las capturas son inventados para esta demostración.</sub>

## Desarrollo

El repositorio reúne tres proyectos independientes, cada uno con su `package.json` y sus tests:

| Carpeta | Proyecto | Tecnologías |
|---|---|---|
| [`src/`](./src) | Lector web | React 18, TypeScript, Vite |
| [`app/`](./app) | App móvil | Expo, React Native |
| [`backend/`](./backend) | Cuentas, historial y listas de la app | Express 5, Postgres |

```mermaid
flowchart LR
  archivo[Archivo del usuario] --> web[Lector web]
  archivo --> app[App Android]
  app --> backend[Backend]
  backend --> db[(Postgres)]
  app --> fuentes[Sitios del catálogo]
```

El lector web no usa el backend. La app consulta el catálogo directamente desde el teléfono.

### Lector web

Requiere Node.js 22.19 o superior.

```bash
npm install
npm run dev
```

| Script | Qué hace |
|---|---|
| `npm run dev` | Inicia el servidor de desarrollo |
| `npm run build` | Revisa los tipos y genera la versión de producción |
| `npm run lint` | Ejecuta ESLint |
| `npm run test` | Ejecuta los tests con Vitest |
| `npm run preview` | Sirve la versión de producción en local |

### App y backend

- [Generar el APK y publicar una versión](./app/README.md)
- [Configurar el backend desde cero](./backend/README.md)

## Contribuir

Los reportes y las mejoras son bienvenidos: abre un [issue](https://github.com/pipetboy2001/CBRverse/issues) o lee la [guía para contribuir](./CONTRIBUTING.md). Para vulnerabilidades, sigue la [política de seguridad](./SECURITY.md).

## Contenido de terceros

El catálogo en línea de la app muestra contenido alojado en sitios externos. CBRverse no lo aloja ni tiene relación con esos sitios ni con las editoriales; las obras y marcas pertenecen a sus titulares. Más información en los [términos de uso](https://cbrverse.vercel.app/terminos.html) y la [política de privacidad](https://cbrverse.vercel.app/privacidad.html).

## Licencia

El código de CBRverse se publica bajo la licencia [MIT](./LICENSE). Las librerías para descomprimir archivos y leer PDF tienen las suyas: consulta las de [la web](./public/lib/README.md) y las de [la app](./app/modules/comic-formats/README.md).
