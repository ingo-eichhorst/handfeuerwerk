// The page's side of the hand detection: hands camera pictures to the worker, one at a time.

// Milliseconds between two pictures: brisk while a hand is up, relaxed while nobody is there.
const EVERY_MS = { hand: 60, nobody: 130 };
const PAUSE = 0.5; // but always rest at least half as long as the last picture took

export class Detector {
  constructor() {
    // A worker started from a blob inherits this page's Content-Security-Policy. Started from
    // its file it would not, and MediaPipe could send usage metrics to Google.
    const source = new URL('./detector-worker.js', import.meta.url);
    const blob = new Blob([`import ${JSON.stringify(source.href)};`], { type: 'text/javascript' });
    this.worker = new Worker(URL.createObjectURL(blob), { type: 'module' });
  }

  async detect(video) {
    const image = await createImageBitmap(video);
    return new Promise((resolve, reject) => {
      this.worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data));
      this.worker.onerror = (event) => reject(new Error(event.message ?? 'hand detection failed to load'));
      this.worker.postMessage(image, [image]);
    });
  }

  // Calls onResult for picture after picture, but only while wanted() says so.
  async watch(video, wanted, onResult) {
    let pace = EVERY_MS.nobody;
    for (;;) {
      const began = performance.now();
      if (wanted()) {
        const result = await this.detect(video);
        pace = result.landmarks.length ? EVERY_MS.hand : EVERY_MS.nobody;
        if (wanted()) onResult(result);
      }
      const took = performance.now() - began;
      await new Promise((resolve) => setTimeout(resolve, Math.max(pace - took, took * PAUSE)));
    }
  }
}
