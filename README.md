# Práctica de laboratorio · Cámara y galería

Aplicación para Android e iOS hecha con Expo SDK 58 y TypeScript. Permite alternar entre las cámaras frontal y posterior, tomar fotos, grabar videos con audio de hasta 30 segundos y revisar cada captura antes de guardarla o descartarla.

## Ejecutar

Desde la carpeta del proyecto ejecuta estos comandos. Abre el enlace del servidor de desarrollo en un teléfono con Expo Go compatible con SDK 58.

```bash
npm ci
npx expo start --go
```

En una compilación propia, `app.json` configura los mensajes y permisos nativos de cámara, micrófono y galería. Si cambias esa configuración, vuelve a compilar la aplicación.

## Dónde está cada parte

| Concepto | Implementación |
| --- | --- |
| Cámara y micrófono | `App.tsx` usa `useCameraPermissions` para habilitar el visor. `iniciarVideo` solicita el micrófono al grabar. |
| Ref y estado | `cameraRef` da acceso a los métodos de `CameraView`. `lente`, `modo`, `lista` y `captura` determinan lo que se muestra y qué acciones están habilitadas. |
| Promesas y URI temporal | `tomarFoto` espera `takePictureAsync`. `iniciarVideo` espera `recordAsync`. Sus resultados contienen la URI local que se utiliza en la revisión. |
| Reproducción | `components/VistaVideo.tsx` instancia `useVideoPlayer` con la URI del video y muestra los controles nativos. |
| Guardar y descartar | `guardarCaptura` usa `Asset.create` y solicita acceso de escritura cuando el sistema lo exige. `descartarCaptura` elimina el archivo temporal con `File.delete()`. |

Desde Android 10, el sistema permite que la aplicación publique sus propias capturas directamente en MediaStore. En iOS y en las versiones anteriores de Android se solicita permiso de escritura al guardar. [Documentación de almacenamiento de Android](https://developer.android.com/training/data-storage/shared/media#storage-permission)

## Pruebas de desempeño

Prueba estos casos en un teléfono físico con cámara y micrófono. En cada prueba de galería, distingue la captura recién hecha de las que ya estaban guardadas.

| Acción | Resultado esperado |
| --- | --- |
| Deniega el permiso de cámara; después concédelo desde la aplicación o Ajustes. | Con el permiso denegado se muestra la solicitud de acceso. Al concederlo aparece el visor. |
| Cambia entre la cámara posterior y la frontal. | Cambia la imagen del visor si están disponibles ambos sensores. La captura se habilita al quedar listo el visor. |
| Toma una foto y revisa la galería antes y después de guardarla. | La galería solo muestra la nueva foto después de pulsar **Guardar en galería**. |
| Toma otra foto y pulsa **Descartar**. | Se borra el archivo temporal, vuelve el visor y la foto queda fuera de la galería. |
| Graba de 3 a 5 segundos hablando y pulsa **Detener video**. | El video se puede reproducir con sonido en la revisión. Después de guardarlo, también se reproduce en la galería. |
| Graba un segundo video y descártalo en la revisión. | Se elimina el archivo temporal y el video queda fuera de la galería. |
| Deniega la escritura en la galería si el sistema ofrece esa opción. | Aparece un aviso y la captura sigue disponible para guardar de nuevo o descartar. |
| Deniega el micrófono y prueba los modos de video y foto. | La grabación con sonido queda bloqueada. El modo Foto sigue disponible con permiso de cámara. |
| Deja que un video alcance los 30 segundos. | La grabación termina automáticamente y se abre la revisión. |

### Verificación realizada

Expo Doctor aprobó las 20 comprobaciones. También pasaron `npm run typecheck` y la exportación de los paquetes JavaScript de Android e iOS con `npx expo export --platform all`.

En un emulador Android se comprobó la denegación y concesión de cámara y micrófono, el cambio de lente, el guardado y descarte de fotos y videos, y la detención manual y por duración. Se abrió el video guardado en Google Fotos y se verificaron las pistas de imagen y audio del MP4. La comprobación en un teléfono físico y la denegación de escritura en iOS quedan pendientes.

## Preguntas de cierre

1. **¿En qué se diferencian los permisos de cámara y galería?** El permiso de cámara habilita el sensor para mostrar el visor y capturar. El permiso de escritura en la galería permite publicar la captura como un archivo visible en Fotos o Galería. Se comprueban en momentos distintos.
2. **¿Por qué `cameraRef` es una referencia y el lente es un estado?** La referencia apunta a la instancia de `CameraView` para llamar a métodos como `takePictureAsync` y `stopRecording`. Cambiar la referencia por sí solo no provoca un render. El estado del lente actualiza la prop `facing` y cambia el visor.
3. **¿Cuándo pasa la captura de caché a galería?** Cuando el usuario pulsa **Guardar en galería** y `Asset.create(uri)` termina correctamente. Si el sistema exige autorización de escritura, se obtiene primero. La revisión lee la URI temporal devuelta por la cámara.
4. **¿Por qué `recordAsync` espera hasta que termina la grabación?** Devuelve una promesa que permanece pendiente mientras el archivo se graba. `stopRecording` ordena detener la grabación. Cuando se finaliza el archivo, la promesa de `recordAsync` se resuelve con su URI. El límite de 30 segundos también puede terminar la grabación.
5. **¿Qué pasa si se deniega el micrófono?** La app muestra un aviso y no inicia la grabación con sonido. Si el usuario ya no puede volver a responder al aviso del sistema, se ofrece abrir Ajustes. El visor y la captura de fotos siguen dependiendo del permiso de cámara.
