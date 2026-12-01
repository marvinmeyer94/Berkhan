// Generator Virtual Background (Lastenheft 9): Desktop-Vorlagen in 1920 × 1080 und Webcam-Test.
// Kamera und Bild bleiben im Browser: keine Aufnahme, nichts wird gespeichert oder gesendet.

import { h } from '../ui.js';
import { segmented } from '../controls.js';
import { createDesktop } from './desktop.js';
import { renderImage } from './render.js';

const isMobile = () => matchMedia('(hover: none) and (pointer: coarse)').matches || innerWidth < 760;

export function createVB(brand) {
  const cfg = brand.generator.vb;
  let cam = null;            // laufender Test
  let bgTimer = 0;

  const gen = createDesktop(brand, {
    kind: 'virtual-background',
    fixedFormat: cfg.format,
    overlays: cfg.overlays,
    abbinderSlider: false,
    bandAlign: 'center',
    onUpdate: () => { if (cam) { clearTimeout(bgTimer); bgTimer = setTimeout(updateBackground, 120); } },
  });

  // ---------------------------------------------------------------- Bedienelemente

  const status = h('p', { class: 'bar-hint', 'aria-live': 'polite' });
  const startBtn = h('button', { type: 'button', class: 'btn primary' }, 'Kamera freigeben und testen');
  const stopBtn = h('button', { type: 'button', class: 'btn', hidden: true }, 'Test beenden');
  const mirrorBar = segmented('Ansicht', [
    { value: 'self', label: 'Selbstansicht (gespiegelt)' },
    { value: 'others', label: 'So sehen es die anderen' },
  ], v => { if (cam) { cam.mirror = v === 'self'; mirrorBar.update(v, { hint: cfg.mirrorHint }); } });
  mirrorBar.el.hidden = true;

  const intro = h('p', { class: 'cam-intro' }, 'Der Browser fragt nach der Kamera. Das Bild bleibt auf diesem Gerät – nichts wird aufgenommen, gespeichert oder gesendet.');
  const camBox = h('div', { class: 'bar cam-box' },
    h('div', { class: 'bar-head' }, h('span', { class: 'bar-label' }, 'Webcam-Test')),
    intro, h('div', { class: 'img-row' }, startBtn, stopBtn), status, mirrorBar.el);
  const mobileHint = h('p', { class: 'cam-intro' }, 'Den Webcam-Test gibt es am Computer.');

  const howto = h('details', { class: 'howto' },
    h('summary', {}, 'So richtest du den Hintergrund in Teams oder Zoom ein'),
    h('dl', {}, cfg.instructions.flatMap(i => [h('dt', {}, i.app), h('dd', {}, i.steps)])));

  const placeCam = () => {
    camBox.hidden = isMobile();
    mobileHint.hidden = !isMobile();
  };
  gen.controls.insertBefore(camBox, gen.downloadBar);
  gen.controls.insertBefore(mobileHint, gen.downloadBar);
  gen.controls.append(howto);
  placeCam();
  addEventListener('resize', placeCam);

  startBtn.addEventListener('click', start);
  stopBtn.addEventListener('click', () => stop());

  // ---------------------------------------------------------------- Kamera

  async function start() {
    if (cam) return;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      status.textContent = 'Der Kamera-Test braucht eine sichere Verbindung (https) und einen aktuellen Browser.';
      return;
    }
    startBtn.disabled = true;
    status.classList.remove('is-reason');
    status.textContent = 'Warte auf Freigabe …';
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
    } catch (e) {
      startBtn.disabled = false;
      status.classList.add('is-reason');
      status.textContent = {
        NotAllowedError: 'Kamera-Zugriff abgelehnt. In den Browser-Einstellungen für diese Seite erlauben und erneut starten.',
        SecurityError: 'Kamera-Zugriff abgelehnt. In den Browser-Einstellungen für diese Seite erlauben und erneut starten.',
        NotFoundError: 'Keine Kamera gefunden.',
        OverconstrainedError: 'Keine passende Kamera gefunden.',
        NotReadableError: 'Die Kamera wird gerade von einem anderen Programm benutzt (z. B. Teams). Dort schließen und erneut versuchen.',
      }[e.name] ?? `Kamera konnte nicht gestartet werden (${e.name}).`;
      return;
    }

    const video = h('video', { playsinline: true, muted: true });
    video.muted = true;
    video.srcObject = stream;
    const canvas = h('canvas', { class: 'cam-canvas', width: 1280, height: 720, 'aria-label': 'Live-Vorschau: du vor dem gewählten Hintergrund' });
    const view = h('div', { class: 'cam-view' }, canvas);
    gen.stage.append(view);
    cam = { stream, video, canvas, view, mirror: true, bg: null, segmenter: null, raf: 0, stopped: false };
    mirrorBar.el.hidden = false;
    mirrorBar.update('self', { hint: cfg.mirrorHint });
    stopBtn.hidden = false;
    startBtn.hidden = true;
    startBtn.disabled = false;
    gen.tools.hidden = true;
    status.textContent = 'Lade Freistellung …';

    try {
      await video.play();
      await updateBackground();
      cam.segmenter = await loadSegmenter();
      if (!cam || cam.stopped) return;
      status.textContent = '';
      loop();
    } catch (e) {
      console.error(e);
      if (cam) {
        status.classList.add('is-reason');
        status.textContent = 'Die Freistellung konnte nicht geladen werden. Der Hintergrund wird ohne Person gezeigt.';
        loop();
      }
    }
  }

  /** Kamera sofort aus (V-05). */
  function stop() {
    if (!cam) return;
    cam.stopped = true;
    cancelAnimationFrame(cam.raf);
    cam.stream.getTracks().forEach(t => t.stop());
    cam.video.srcObject = null;
    cam.view.remove();
    cam = null;
    mirrorBar.el.hidden = true;
    stopBtn.hidden = true;
    startBtn.hidden = false;
    gen.tools.hidden = false;
    status.textContent = '';
  }

  async function updateBackground() {
    if (!cam) return;
    const blob = await renderImage(brand, gen.tpl(), gen.opts(), { photoImg: gen.tpl().photo ? gen.image.photo.img : null });
    const bmp = await createImageBitmap(blob);
    if (!cam) { bmp.close(); return; }
    cam.bg?.close?.();
    cam.bg = bmp;
  }

  let segmenterPromise = null;
  function loadSegmenter() {
    segmenterPromise ??= (async () => {
      const { FilesetResolver, ImageSegmenter } = await import('../../vendor/mediapipe/vision_bundle.mjs');
      const fileset = await FilesetResolver.forVisionTasks(new URL('../../vendor/mediapipe/wasm', import.meta.url).href);
      const make = delegate => ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: new URL('../../vendor/mediapipe/selfie_segmenter.tflite', import.meta.url).href, delegate },
        runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false,
      });
      try { return await make('GPU'); } catch { return make('CPU'); }
    })();
    return segmenterPromise;
  }

  // Zeichenflächen für Maske und Person
  const maskCanvas = document.createElement('canvas');
  const personCanvas = document.createElement('canvas');

  function loop() {
    if (!cam || cam.stopped) return;
    const { video, canvas, bg, segmenter } = cam;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    if (video.readyState >= 2) {
      // Video „cover“ auf 16:9
      const vw = video.videoWidth, vh = video.videoHeight;
      const s = Math.max(W / vw, H / vh);
      const dw = vw * s, dh = vh * s, dx = (W - dw) / 2, dy = (H - dh) / 2;

      ctx.save();
      if (cam.mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      if (bg) ctx.drawImage(bg, 0, 0, W, H);
      else { ctx.fillStyle = '#888'; ctx.fillRect(0, 0, W, H); }

      if (segmenter) {
        const res = segmenter.segmentForVideo(video, performance.now());
        const mask = res.confidenceMasks?.[0];
        if (mask) {
          const data = mask.getAsFloat32Array();
          const mw = mask.width, mh = mask.height;
          if (maskCanvas.width !== mw || maskCanvas.height !== mh) { maskCanvas.width = mw; maskCanvas.height = mh; }
          const mctx = maskCanvas.getContext('2d');
          const img = mctx.createImageData(mw, mh);
          for (let i = 0; i < data.length; i++) img.data[i * 4 + 3] = data[i] * 255;   // Wert = Wahrscheinlichkeit „Person“
          mctx.putImageData(img, 0, 0);
          mask.close();
          res.close?.();

          if (personCanvas.width !== W) { personCanvas.width = W; personCanvas.height = H; }
          const pctx = personCanvas.getContext('2d');
          pctx.globalCompositeOperation = 'source-over';
          pctx.clearRect(0, 0, W, H);
          pctx.drawImage(video, dx, dy, dw, dh);
          pctx.globalCompositeOperation = 'destination-in';
          pctx.imageSmoothingQuality = 'high';
          pctx.drawImage(maskCanvas, dx, dy, dw, dh);
          ctx.drawImage(personCanvas, 0, 0);
        }
      }
      ctx.restore();
    }
    cam.raf = requestAnimationFrame(loop);
  }

  // Beim Verlassen sofort stoppen: Seite verborgen, Bereich aus dem Blick
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  addEventListener('pagehide', () => stop());
  new IntersectionObserver(entries => entries.forEach(e => { if (!e.isIntersecting) stop(); }))
    .observe(gen.stage);

  return {
    el: gen.el,
    init: () => gen.init(),
    leave: () => stop(),
  };
}
