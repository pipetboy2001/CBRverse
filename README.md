# CBRverse

Lector de cómics (CBR, CBZ, ZIP, RAR) y PDF, 100% en el navegador. Arrastrá un archivo o elegilo desde el selector, y lo leés página por página — sin subir nada a ningún servidor.

## Características

- Formatos soportados: `.cbr`, `.cbz`, `.zip`, `.rar`, `.pdf`.
- Drag & drop o selector de archivo.
- Se empieza a leer apenas está lista la primera página; el resto se prepara de fondo.
- Modo página individual (al ancho o completa en la pantalla) o modo cascada (todas las páginas en secuencia), con lectura de derecha a izquierda para manga.
- Retoma cada cómic en la página donde quedó, en los dos modos.
- Zoom con pellizco, doble toque o Ctrl + rueda, centrado en el punto que tocás.
- Tocar los bordes pasa de página y el centro muestra u oculta las barras. En pantallas táctiles también se puede deslizar.
- Pantalla completa, y la pantalla no se apaga mientras leés.
- Navegación por teclado (flechas / A-D, espacio, Home, End).

## Requisitos

- Node.js ≥ 22.19 (ver `engines` en `package.json`).

## Desarrollo

```bash
npm install
npm run dev
```

## Scripts disponibles

| Script            | Qué hace                                  |
| ----------------- | ------------------------------------------ |
| `npm run dev`      | Levanta el servidor de desarrollo (Vite). |
| `npm run build`    | Type-check (`tsc -b`) + build de producción. |
| `npm run lint`     | Corre ESLint sobre todo el proyecto.      |
| `npm run test`     | Corre la suite de tests (Vitest).         |
| `npm run preview`  | Sirve el build de producción localmente.  |

## Arquitectura

```
src/
  components/
    atoms/       # Button, Icon, FileInput
    molecules/   # PageView, PageBar, ConfigMenu, LoadingModal, ErrorAlert, NavbarTitle
    organisms/   # Header, WelcomeScreen, ComicViewer, PasswordPrompt
    templates/   # ComicReaderTemplate
  hooks/         # useComicReader, useViewMode, useUIState, useKeyboardNavigation, useReaderGestures, pageSource, pdfProcessor
  pages/         # ComicReaderPage
  types/         # tipos compartidos
public/lib/      # librerías de descompresión vendored (jszip, libunrar, libuntar, uncompress)
```

El PDF se procesa con [`pdfjs-dist`](https://www.npmjs.com/package/pdfjs-dist) (dependencia npm). Los formatos CBR/CBZ/ZIP/RAR se procesan con librerías vendored en `public/lib/`, cargadas dinámicamente en el navegador.

## App móvil

Cómo generar el APK: [app/README.md](./app/README.md).

## Contribuir

Ver [CONTRIBUTING.md](./CONTRIBUTING.md).

## Licencia

[MIT](./LICENSE)
