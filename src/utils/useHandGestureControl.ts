import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

export interface HandGestureTarget {
  active: boolean;
  /** Mirrored palm center X in [-1, 1] */
  handX: number;
  /** Palm center Y in [-1, 1] */
  handY: number;
  /** Palm roll tilt in radians */
  handRoll: number;
  /** Normalized thumb-to-index pinch openness in [0, 1] (0 = pinched/zoom out, 1 = spread wide/zoom in) */
  pinchOpenness: number;
}

export type HandTrackingStatus = 'off' | 'initializing' | 'scanning' | 'locked' | 'error';

// Official MediaPipe Tasks Vision v1.5.0 WASM + float16 hand landmarker model CDN
const MEDIAPIPE_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Standard 21-point hand skeleton bone connections for the corner HUD preview
export const HAND_SKELETON_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],// Ring
  [13, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [0, 17],                               // Palm base
];

function drawHandSkeleton(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmarks: NormalizedLandmark[] | null,
  pinchOpenness: number
) {
  ctx.clearRect(0, 0, width, height);
  if (!landmarks || landmarks.length < 21) return;

  // Mirror X coordinates so the tiny HUD preview matches the user's natural reflection
  const px = (idx: number) => (1 - landmarks[idx].x) * width;
  const py = (idx: number) => landmarks[idx].y * height;

  // Glowing skeleton bone segments
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgba(255, 77, 77, 0.78)';
  ctx.beginPath();
  for (const [a, b] of HAND_SKELETON_CONNECTIONS) {
    ctx.moveTo(px(a), py(a));
    ctx.lineTo(px(b), py(b));
  }
  ctx.stroke();

  // Thumb-to-index pinch laser connector (landmark[4] <-> landmark[8])
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = pinchOpenness > 0.55 ? 'rgba(255, 245, 245, 0.95)' : 'rgba(255, 107, 53, 0.95)';
  ctx.beginPath();
  ctx.moveTo(px(4), py(4));
  ctx.lineTo(px(8), py(8));
  ctx.stroke();

  // Individual landmark joint dots
  for (let i = 0; i < landmarks.length; i++) {
    const isPinchTip = i === 4 || i === 8;
    const isAnchor = i === 5 || i === 9;
    ctx.beginPath();
    ctx.arc(px(i), py(i), isPinchTip ? 3.1 : isAnchor ? 2.4 : 1.7, 0, Math.PI * 2);
    ctx.fillStyle = isPinchTip ? '#ffffff' : isAnchor ? '#ff6b35' : '#ff1e1e';
    ctx.fill();
  }
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function useHandGestureControl() {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<HandTrackingStatus>('off');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const statusRef = useRef<HandTrackingStatus>('off');
  const lastVideoTimeRef = useRef<number>(-1);

  // High-frequency gesture target read directly inside Three.js RAF loop (zero React re-renders)
  const gestureTargetRef = useRef<HandGestureTarget>({
    active: false,
    handX: 0,
    handY: 0,
    handRoll: 0,
    pinchOpenness: 0.45,
  });

  const stopResources = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors during teardown
        }
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // Ignore pause errors
      }
      videoRef.current.srcObject = null;
    }

    if (overlayCanvasRef.current) {
      const ctx = overlayCanvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
    }

    if (landmarkerRef.current) {
      try {
        landmarkerRef.current.close();
      } catch {
        // Ignore close errors
      }
      landmarkerRef.current = null;
    }

    lastVideoTimeRef.current = -1;
    gestureTargetRef.current.active = false;
  }, []);

  const toggleEnabled = useCallback(() => {
    setEnabled((prev) => !prev);
  }, []);

  const disable = useCallback(() => {
    setEnabled(false);
  }, []);

  useEffect(() => {
    if (!enabled) {
      stopResources();
      statusRef.current = 'off';
      setStatus('off');
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    statusRef.current = 'initializing';
    setStatus('initializing');
    setErrorMessage(null);

    const startTracking = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera unavailable in this browser.');
      }

      // 1. Start front camera stream first (only after explicit user toggle)
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 320 },
          height: { ideal: 240 },
        },
        audio: false,
      });

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        await videoEl.play().catch(() => undefined);
      }

      // 2. Load MediaPipe FilesetResolver & HandLandmarker from official CDN (numHands: 1, VIDEO)
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      if (cancelled) return;

      let landmarker: HandLandmarker;
      try {
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        // Automatic CPU fallback for software WebGL or restricted mobile GPUs
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }

      if (cancelled) {
        landmarker.close();
        return;
      }

      landmarkerRef.current = landmarker;
      statusRef.current = 'scanning';
      setStatus('scanning');

      // 3. Real-time frame detection loop synced to display refresh
      const detectLoop = () => {
        if (cancelled) return;
        rafRef.current = requestAnimationFrame(detectLoop);

        const video = videoRef.current;
        const lmEngine = landmarkerRef.current;
        if (!video || !lmEngine || video.readyState < 2) return;

        if (video.currentTime === lastVideoTimeRef.current) return;
        lastVideoTimeRef.current = video.currentTime;

        const result = lmEngine.detectForVideo(video, performance.now());
        const hand = result.landmarks?.[0] ?? null;

        const canvas = overlayCanvasRef.current;
        const ctx = canvas?.getContext('2d') ?? null;

        if (!hand || hand.length < 21) {
          gestureTargetRef.current.active = false;
          if (ctx && canvas) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
          }
          if (statusRef.current !== 'scanning') {
            statusRef.current = 'scanning';
            setStatus('scanning');
          }
          return;
        }

        // Rock-steady palm anchor blending index MCP (landmark[5]) and palm center
        const palmCenterX = (hand[0].x + hand[5].x + hand[9].x + hand[17].x) * 0.25;
        const palmCenterY = (hand[0].y + hand[5].y + hand[9].y + hand[17].y) * 0.25;
        const blendedX = palmCenterX * 0.55 + hand[5].x * 0.45;
        const blendedY = palmCenterY * 0.55 + hand[5].y * 0.45;

        // Mirror X so moving hand right rotates the hologram naturally rightward
        const normX = clamp((1 - blendedX - 0.5) * 2.25, -1, 1);
        const normY = clamp((blendedY - 0.5) * 2.25, -1, 1);

        // Palm tilt angle between index MCP [5] and pinky MCP [17] for subtle Z-axis roll
        const dxKnuckle = (1 - hand[17].x) - (1 - hand[5].x);
        const dyKnuckle = hand[17].y - hand[5].y;
        const roll = clamp(Math.atan2(dyKnuckle, dxKnuckle), -0.95, 0.95);

        // Thumb-to-index pinch distance (landmark[4] to landmark[8]) normalized by palm size
        const pinchDist = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y);
        const palmSize = Math.max(
          0.08,
          Math.hypot(hand[0].x - hand[9].x, hand[0].y - hand[9].y)
        );
        const pinchRatio = pinchDist / palmSize;
        const pinchOpenness = clamp((pinchRatio - 0.2) / 0.95, 0, 1);

        const target = gestureTargetRef.current;
        target.active = true;
        target.handX = normX;
        target.handY = normY;
        target.handRoll = roll;
        target.pinchOpenness = pinchOpenness;

        if (ctx && canvas) {
          drawHandSkeleton(ctx, canvas.width, canvas.height, hand, pinchOpenness);
        }

        if (statusRef.current !== 'locked') {
          statusRef.current = 'locked';
          setStatus('locked');
        }
      };

      rafRef.current = requestAnimationFrame(detectLoop);
    };

    void startTracking().catch((err: unknown) => {
      if (cancelled) return;
      stopResources();
      const msg =
        err instanceof Error && /denied|notallowed/i.test(err.name + err.message)
          ? 'Camera permission denied'
          : err instanceof Error
            ? err.message
            : 'Unable to start hand tracking';
      statusRef.current = 'error';
      setStatus('error');
      setErrorMessage(msg);
    });

    return () => {
      cancelled = true;
      stopResources();
    };
  }, [enabled, stopResources]);

  return {
    enabled,
    status,
    errorMessage,
    toggleEnabled,
    disable,
    videoRef,
    overlayCanvasRef,
    gestureTargetRef,
  };
}
