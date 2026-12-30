// Runs the hand detection in its own thread, so a slow detection never freezes the page.
import { FilesetResolver, HandLandmarker } from '../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs';

const path = (file) => new URL(`../${file}`, import.meta.url).href;

async function load() {
  const files = await FilesetResolver.forVisionTasks(path('node_modules/@mediapipe/tasks-vision/wasm'), true);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: path('models/hand_landmarker.task'), delegate },
    runningMode: 'VIDEO',
    numHands: 2,
  });
  try {
    return await HandLandmarker.createFromOptions(files, options('GPU'));
  } catch {
    return HandLandmarker.createFromOptions(files, options('CPU'));
  }
}

const loading = load();

onmessage = async ({ data: image }) => {
  try {
    const landmarker = await loading;
    const { landmarks, handedness } = landmarker.detectForVideo(image, performance.now());
    postMessage({ landmarks, handedness });
  } catch (error) {
    postMessage({ error: String(error) });
  } finally {
    image.close();
  }
};
