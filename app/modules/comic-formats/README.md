# comic-formats

Módulo nativo (solo Android) que extrae las páginas de RAR, ZIP con contraseña y PDF al importar.
La contraseña no se guarda; las páginas quedan sin cifrar en el almacenamiento privado de la app.
También encuentra las viñetas de una página para el modo Viñetas del lector, en el mismo teléfono.
No funciona en Expo Go: hace falta un APK.

## Licencias de terceros

- [7-Zip-JBinding-4Android](https://github.com/omicronapps/7-Zip-JBinding-4Android): LGPL 2.1, con 7-Zip.
  El código de RAR de 7-Zip lleva la restricción de UnRAR: no puede usarse para recrear el compresor RAR.
- [PdfiumAndroidKt](https://github.com/johngray1965/PdfiumAndroidKt): Apache 2.0; PDFium: BSD.
