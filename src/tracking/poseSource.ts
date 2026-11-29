import type { Landmark, PoseFrame } from './pose';

/** Must match the installed @mediapipe/tasks-vision version (a test enforces this). */
export const MEDIAPIPE_VERSION = '1.2.3';
export const DEFAULT_WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
export const DEFAULT_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

type RawLandmark = { x: number; y: number; z: number; visibility?: number };

/** MediaPipe landmarks → PoseFrame, mirrored so the player's left is screen left. */
export function toPoseFrame(raw: RawLandmark[], captureT: number, t: number): PoseFrame {
  const landmarks: Landmark[] = raw.map((l) => ({ x: 1 - l.x, y: l.y, z: l.z, visibility: l.visibility ?? 0 }));
  return { t, captureT, landmarks };
}

export function describeCameraError(err: unknown): { title: string; detail: string } {
  const name = err instanceof Error || err instanceof DOMException ? err.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return {
        title: 'Camera permission blocked',
        detail: 'Click the camera icon in the address bar, choose "Allow", then press Retry.',
      };
    case 'NotReadableError':
    case 'AbortError':
      return {
        title: 'Camera is busy',
        detail: 'Close other apps using the camera (Teams, Zoom, Camera app) and retry.',
      };
    case 'NotFoundError':
    case 'OverconstrainedError':
      return {
        title: 'No camera found',
        detail: 'Plug in or enable a webcam, then press Retry.',
      };
    default: {
      const message = err instanceof Error ? err.message : String(err);
      return { title: "Couldn't start the camera", detail: message };
    }
  }
}

export interface PoseSourceOptions {
  video: HTMLVideoElement;
  onFrame: (f: PoseFrame) => void;
  onNoPose?: (t: number) => void;
  modelUrl?: string;
  wasmUrl?: string;
  /** A specific camera (e.g. the phone's ultra-wide lens). */
  deviceId?: string;
  /** Used when no deviceId is given; 'environment' = phone back camera. */
  facingMode?: 'user' | 'environment';
  /** Skip inference on frames that arrive faster than this. */
  maxFps?: number;
}

/** True when enough time has passed since the last processed frame for the fps cap. */
export function frameDue(lastT: number | null, now: number, maxFps?: number): boolean {
  if (lastT === null || !maxFps) return true;
  return now - lastT >= 1000 / maxFps - 2;
}

/** Video cameras on this device. Labels are only filled in after camera permission. */
export async function listCameras(): Promise<{ deviceId: string; label: string }[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === 'videoinput')
    .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }));
}

export interface PoseSource {
  /** Camera frames processed per second (1 s rolling). */
  readonly fps: number;
  /** Average pose inference time in ms (1 s rolling). */
  readonly inferenceMs: number;
  /** 'GPU' or 'CPU' — which MediaPipe delegate is running. */
  readonly delegate: 'GPU' | 'CPU';
  /** Average camera capture → landmarks time in ms (1 s rolling). */
  readonly captureToResultMs: number;
  /** Camera image width / height. */
  readonly aspect: number;
  /** The camera's name as the browser reports it. */
  readonly label: string;
  stop(): void;
}

/**
 * Starts the webcam and runs MediaPipe pose tracking on every new camera frame,
 * entirely in the browser. Video never leaves the machine.
 */
export async function startPoseSource(opts: PoseSourceOptions): Promise<PoseSource> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      width: 640,
      height: 480,
      frameRate: { ideal: opts.maxFps ?? 60 },
      ...(opts.deviceId ? { deviceId: { exact: opts.deviceId } } : opts.facingMode ? { facingMode: opts.facingMode } : {}),
    },
    audio: false,
  });
  const track = stream.getVideoTracks()[0];
  await useWidestZoom(track);
  const { video } = opts;
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();

  let landmarker: import('@mediapipe/tasks-vision').PoseLandmarker;
  let delegate: 'GPU' | 'CPU' = 'GPU';
  try {
    const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(opts.wasmUrl ?? DEFAULT_WASM_URL);
    const create = (d: 'GPU' | 'CPU') =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: opts.modelUrl ?? DEFAULT_MODEL_URL, delegate: d },
        runningMode: 'VIDEO',
        numPoses: 1,
      });
    try {
      landmarker = await create('GPU');
    } catch {
      delegate = 'CPU';
      landmarker = await create('CPU');
    }
  } catch (err) {
    stream.getTracks().forEach((tr) => tr.stop());
    throw err;
  }

  let stopped = false;
  let handle = 0;
  let lastTs = -1;
  let lastProcessed: number | null = null;
  const frameTimes: number[] = [];
  const inferTimes: { t: number; ms: number; total: number }[] = [];

  const onVideoFrame: VideoFrameRequestCallback = (_now, meta) => {
    if (stopped) return;
    if (!frameDue(lastProcessed, performance.now(), opts.maxFps)) {
      handle = video.requestVideoFrameCallback(onVideoFrame);
      return;
    }
    lastProcessed = performance.now();
    const captureT = meta.captureTime ?? meta.expectedDisplayTime;
    // MediaPipe requires strictly increasing timestamps.
    const ts = Math.max(lastTs + 1, Math.round(meta.mediaTime * 1000));
    lastTs = ts;

    const start = performance.now();
    const result = landmarker.detectForVideo(video, ts);
    const t = performance.now();

    frameTimes.push(t);
    inferTimes.push({ t, ms: t - start, total: t - captureT });
    while (frameTimes.length && t - frameTimes[0] > 1000) frameTimes.shift();
    while (inferTimes.length && t - inferTimes[0].t > 1000) inferTimes.shift();

    const pose = result.landmarks[0];
    if (pose) opts.onFrame(toPoseFrame(pose, captureT, t));
    else opts.onNoPose?.(t);

    handle = video.requestVideoFrameCallback(onVideoFrame);
  };
  handle = video.requestVideoFrameCallback(onVideoFrame);

  return {
    get fps() {
      return frameTimes.length;
    },
    get inferenceMs() {
      return inferTimes.length ? inferTimes.reduce((a, b) => a + b.ms, 0) / inferTimes.length : 0;
    },
    get captureToResultMs() {
      return inferTimes.length ? inferTimes.reduce((a, b) => a + b.total, 0) / inferTimes.length : 0;
    },
    get aspect() {
      return (video.videoWidth || 4) / (video.videoHeight || 3);
    },
    label: track?.label ?? 'camera',
    delegate,
    stop() {
      stopped = true;
      video.cancelVideoFrameCallback(handle);
      stream.getTracks().forEach((tr) => tr.stop());
      video.srcObject = null;
      landmarker.close();
    },
  };
}

/** Phones with an ultra-wide lens sometimes expose it as zoom < 1 on the main camera. */
async function useWidestZoom(track: MediaStreamTrack | undefined): Promise<void> {
  try {
    const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { zoom?: { min: number } }) | undefined;
    if (track && caps?.zoom && caps.zoom.min < 1) {
      await track.applyConstraints({ advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet] });
    }
  } catch {
    // Zoom is optional; keep the default view.
  }
}
