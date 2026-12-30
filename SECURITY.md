# Política de seguridad

## Versiones soportadas

Se da soporte de seguridad a la rama `main` (lector web y backend) y al [último release](https://github.com/pipetboy2001/CBRverse/releases/latest) de la app para Android.

## Reportar una vulnerabilidad

Si encontrás una vulnerabilidad de seguridad, por favor **no abras un issue público**. En su lugar, usá el reporte privado de GitHub:

1. Entrá a la pestaña [Security](https://github.com/pipetboy2001/CBRverse/security) del repositorio.
2. Hacé clic en "Report a vulnerability" para abrir un reporte privado.

Vamos a confirmar la recepción y responder con una evaluación inicial lo antes posible.

## Alcance

- **Lector web:** funciona por completo en el navegador y no usa el backend para leer. El riesgo principal es el procesamiento de archivos `.cbr`/`.cbz`/`.zip`/`.rar`/`.pdf` provistos por el usuario, incluyendo las librerías de descompresión vendored en `public/lib/`.
- **App para Android:** importación de archivos (módulo nativo `app/modules/comic-formats`), sesión guardada en el dispositivo y contenido obtenido de los sitios del catálogo.
- **Backend:** cuentas, autenticación, historial de lectura, listas y panel de admin (`/admin`).
