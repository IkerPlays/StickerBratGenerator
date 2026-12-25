# StickerBratGenerator

Generador de stickers de texto estilo "brat" para WhatsApp. HTML, CSS y JS sin dependencias ni compilación.

- Texto justificado y estrecho que se ajusta solo al cuadrado
- Emojis dentro del texto o sueltos, e imágenes propias (mover, escalar, girar)
- Desenfoque, baja resolución, pixelado y calidad "frita"
- Colores, fondo transparente y borde de sticker
- Exporta 512×512 en WebP (menos de 100 KB) o PNG
- Deshacer/rehacer, varias fuentes y "Mis stickers" guardados en el navegador
- Instalable como app (PWA) y funciona sin conexión
- Stickers animados (11 movimientos) con exportación a GIF y a vídeo MP4
- Sonido: grabar, subir un archivo, sonidos incluidos, Openverse o Freesound (con tu API key)
- Texto sincronizado con la voz (tiempos de Whisper, por detección de voz o marcando a toques)
- Voz a texto con Whisper en el propio navegador
- Tutorial con imágenes

Librerías: [gifenc](https://github.com/mattdesl/gifenc) (MIT, en `vendor/`) y
[Transformers.js](https://github.com/huggingface/transformers.js) (se carga de jsDelivr al transcribir).

## Probar en local

```
python3 -m http.server 8000
```

## Despliegue

Netlify publica la raíz del repo (ver `netlify.toml`).

© Iker's Studio
