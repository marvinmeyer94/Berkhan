# MediaPipe Tasks Vision (selbst gehostet)

- Paket: `@mediapipe/tasks-vision` 1.2.3 (npm), Lizenz Apache-2.0
- Dateien: `vision_bundle.mjs`, `wasm/vision_wasm_internal.js`, `wasm/vision_wasm_internal.wasm`
- Modell: `selfie_segmenter.tflite` (MediaPipe Selfie Segmenter, float16), Lizenz Apache-2.0,
  Quelle: storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/

## Änderung gegenüber dem Original

`vision_bundle.mjs` schickt im Original alle 60 s Nutzungsstatistiken an
`odml.pa.googleapis.com`. Die Funktion `flush` ist abgeschaltet (Kommentar „Berkhan: Telemetrie
abgeschaltet“). Zusätzlich verbietet die Content-Security-Policy in `index.html` Verbindungen
zu fremden Servern.

Beim Aktualisieren der Bibliothek diese Stelle erneut anpassen.
