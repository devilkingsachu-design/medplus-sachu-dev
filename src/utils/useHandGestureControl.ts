import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker,
  NormalizedLandmark,
} from '@mediapipe/tasks-vision';

export interface SingleHandPose {
  /** Mirrored palm center X in [-1, 1] */
  x: number;
  /** Palm center Y in [-1, 1] */
  y: number;
  /** Relative Z depth estimate in [-0.6, 0.6] */
  z: number;
  /** Palm roll tilt in radians */
  roll: number;
  /** Raw thumb-to-index normalized distance between landmark[4] and landmark[8] */
  pinchDist: number;
  /** True when thumb tip (4) and index tip (8) are pinched together (< 0.065) */
  isPinched: boolean;
  /** Midpoint between thumb tip (4) and index tip (8) in normalized coordinates */
  pinchMidX: number;
  pinchMidY: number;
  pinchMidZ: number;
}

export interface HandGestureTarget {
  active: boolean;
  handCount: 0 | 1 | 2;
  /** Primary hand pose (1-hand rotation) */
  handX: number;
  handY: number;
  handRoll: number;
  /** Symmetrical left and right hand poses in mirrored camera space */
  leftHand: SingleHandPose | null;
  rightHand: SingleHandPose | null;
  /** True ONLY when 2 hands are visible AND both have thumb+index pinched (< 0.065) */
  isDoublePinchZoom: boolean;
  /** 3D distance between the two pinched hands' pinch midpoints */
  doublePinchDistance: number;
}

export type HandTrackingStatus = 'off' | 'initializing' | 'scanning' | 'locked' | 'error';

// Official MediaPipe Tasks Vision v1.5.0 WASM + float16 models
const MEDIAPIPE_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// Normalized thumb-tip (landmark[4]) to index-tip (landmark[8]) threshold required on BOTH hands for zoom lock
export const DOUBLE_PINCH_THRESHOLD = 0.065;
// Short grace window before clearing eye-sync on a single dropped frame
const FACE_LOST_GRACE_MS = 450;

// Standard 21-point hand skeleton bone connections for the corner HUD preview
export const HAND_SKELETON_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],// Ring
  [13, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [0, 17],                               // Palm base
];

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function extractHandPose(hand: NormalizedLandmark[]): SingleHandPose {
  // Rock-steady palm anchor blending index MCP (landmark[5]) and palm center
  const palmCenterX = (hand[0].x + hand[5].x + hand[9].x + hand[17].x) * 0.25;
  const palmCenterY = (hand[0].y + hand[5].y + hand[9].y + hand[17].y) * 0.25;
  const blendedX = palmCenterX * 0.55 + hand[5].x * 0.45;
  const blendedY = palmCenterY * 0.55 + hand[5].y * 0.45;

  // Mirror X so moving hand right moves hologram naturally rightward
  const normX = clamp((1 - blendedX - 0.5) * 2.25, -1, 1);
  const normY = clamp((blendedY - 0.5) * 2.25, -1, 1);
  const normZ = clamp(-(hand[9].z ?? 0) * 3.8, -0.6, 0.6);

  // Palm tilt angle between index MCP [5] and pinky MCP [17] for Z-axis roll
  const dxKnuckle = (1 - hand[17].x) - (1 - hand[5].x);
  const dyKnuckle = hand[17].y - hand[5].y;
  const roll = clamp(Math.atan2(dyKnuckle, dxKnuckle), -0.95, 0.95);

  // Thumb-to-index pinch distance (landmark[4] to landmark[8])
  const pinchDist = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y);
  const isPinched = pinchDist < DOUBLE_PINCH_THRESHOLD;
  const pinchMidX = (hand[4].x + hand[8].x) * 0.5;
  const pinchMidY = (hand[4].y + hand[8].y) * 0.5;
  const pinchMidZ = ((hand[4].z ?? 0) + (hand[8].z ?? 0)) * 0.5;

  return {
    x: normX,
    y: normY,
    z: normZ,
    roll,
    pinchDist,
    isPinched,
    pinchMidX,
    pinchMidY,
    pinchMidZ,
  };
}

function drawHandSkeletons(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hands: NormalizedLandmark[][],
  isDoublePinchZoom: boolean
) {
  ctx.clearRect(0, 0, width, height);
  if (hands.length === 0) return;

  const px = (lm: NormalizedLandmark) => (1 - lm.x) * width;
  const py = (lm: NormalizedLandmark) => lm.y * height;

  // Draw energy link bridge between both hands when 2 hands are detected
  if (hands.length >= 2) {
    ctx.save();
    if (isDoublePinchZoom) {
      // Bright cyan-white locked beam between the two pinched thumb+index anchors
      const ax = (px(hands[0][4]) + px(hands[0][8])) * 0.5;
      const ay = (py(hands[0][4]) + py(hands[0][8])) * 0.5;
      const bx = (px(hands[1][4]) + px(hands[1][8])) * 0.5;
      const by = (py(hands[1][4]) + py(hands[1][8])) * 0.5;
      ctx.setLineDash([]);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.95)';
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.beginPath();
      ctx.arc(ax, ay, 7.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(255, 245, 245, 0.45)';
      ctx.beginPath();
      ctx.moveTo(px(hands[0][9]), py(hands[0][9]));
      ctx.lineTo(px(hands[1][9]), py(hands[1][9]));
      ctx.stroke();
    }
    ctx.restore();
  }

  for (let h = 0; h < hands.length; h++) {
    const hand = hands[h];
    if (hand.length < 21) continue;

    const pinchDist = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y);
    const isPinched = pinchDist < DOUBLE_PINCH_THRESHOLD;

    const boneColor = isDoublePinchZoom
      ? 'rgba(0, 240, 255, 0.92)'
      : 'rgba(255, 77, 77, 0.78)';
    const dotColor = isDoublePinchZoom ? '#00f0ff' : '#ff1e1e';

    ctx.lineWidth = 1.4;
    ctx.strokeStyle = boneColor;
    ctx.beginPath();
    for (const [a, b] of HAND_SKELETON_CONNECTIONS) {
      ctx.moveTo(px(hand[a]), py(hand[a]));
      ctx.lineTo(px(hand[b]), py(hand[b]));
    }
    ctx.stroke();

    // Thumb-to-index pinch laser connector
    ctx.lineWidth = isPinched ? 2.0 : 1.4;
    ctx.strokeStyle = isPinched
      ? 'rgba(0, 240, 255, 0.98)'
      : 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.moveTo(px(hand[4]), py(hand[4]));
    ctx.lineTo(px(hand[8]), py(hand[8]));
    ctx.stroke();

    for (let i = 0; i < hand.length; i++) {
      const isPinchTip = i === 4 || i === 8;
      const isPalmCenter = i === 9;
      ctx.beginPath();
      ctx.arc(
        px(hand[i]),
        py(hand[i]),
        isPalmCenter ? 3.5 : isPinchTip ? (isPinched ? 3.6 : 2.8) : 1.5,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = isPinchTip && isPinched ? '#00f0ff' : isPinchTip || isPalmCenter ? '#ffffff' : dotColor;
      ctx.fill();
    }
  }
}

export function useHandGestureControl() {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<HandTrackingStatus>('off');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [doublePinchActive, setDoublePinchActive] = useState(false);
  const [eyeSyncActive, setEyeSyncActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const statusRef = useRef<HandTrackingStatus>('off');
  const lastVideoTimeRef = useRef<number>(-1);
  const lastFaceSeenAtRef = useRef<number>(0);
  const eyeSyncActiveRef = useRef<boolean>(false);
  const doublePinchActiveRef = useRef<boolean>(false);

  // Dedicated high-frequency refs written every frame directly by FaceLandmarker
  const leftEyeOpenRef = useRef<number>(1.0);
  const rightEyeOpenRef = useRef<number>(1.0);
  const faceActiveRef = useRef<boolean>(false);

  // High-frequency gesture target read directly inside Three.js RAF loop (zero React re-renders)
  const gestureTargetRef = useRef<HandGestureTarget>({
    active: false,
    handCount: 0,
    handX: 0,
    handY: 0,
    handRoll: 0,
    leftHand: null,
    rightHand: null,
    isDoublePinchZoom: false,
    doublePinchDistance: 0,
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

    if (handLandmarkerRef.current) {
      try {
        handLandmarkerRef.current.close();
      } catch {
        // Ignore close errors
      }
      handLandmarkerRef.current = null;
    }

    if (faceLandmarkerRef.current) {
      try {
        faceLandmarkerRef.current.close();
      } catch {
        // Ignore close errors
      }
      faceLandmarkerRef.current = null;
    }

    lastVideoTimeRef.current = -1;
    lastFaceSeenAtRef.current = 0;

    eyeSyncActiveRef.current = false;
    doublePinchActiveRef.current = false;
    faceActiveRef.current = false;
    leftEyeOpenRef.current = 1.0;
    rightEyeOpenRef.current = 1.0;

    const t = gestureTargetRef.current;
    t.active = false;
    t.handCount = 0;
    t.leftHand = null;
    t.rightHand = null;
    t.isDoublePinchZoom = false;
    t.doublePinchDistance = 0;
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
      setDoublePinchActive(false);
      setEyeSyncActive(false);
      setErrorMessage(null);
      return;
    }

    let cancelled = false;
    statusRef.current = 'initializing';
    setStatus('initializing');
    setErrorMessage(null);

    const createHandTracker = async (vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>) => {
      try {
        return await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.48,
          minHandPresenceConfidence: 0.48,
          minTrackingConfidence: 0.48,
        });
      } catch {
        return await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: HAND_LANDMARKER_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.48,
          minHandPresenceConfidence: 0.48,
          minTrackingConfidence: 0.48,
        });
      }
    };

    const createFaceTracker = async (vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>) => {
      try {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          minFaceDetectionConfidence: 0.45,
          minFacePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
      } catch {
        return await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: FACE_LANDMARKER_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: true,
          minFaceDetectionConfidence: 0.45,
          minFacePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
      }
    };

    const startTracking = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera unavailable in this browser.');
      }

      // 1. Start front camera stream once (shared by both independent MediaPipe trackers)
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

      // 2. Load MediaPipe WASM once, then initialize HandLandmarker & FaceLandmarker independently
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      if (cancelled) return;

      const [handResult, faceResult] = await Promise.allSettled([
        createHandTracker(vision),
        createFaceTracker(vision),
      ]);

      if (cancelled) {
        if (handResult.status === 'fulfilled') handResult.value.close();
        if (faceResult.status === 'fulfilled') faceResult.value.close();
        return;
      }

      if (handResult.status === 'fulfilled') {
        handLandmarkerRef.current = handResult.value;
      }
      if (faceResult.status === 'fulfilled') {
        faceLandmarkerRef.current = faceResult.value;
      }

      if (!handLandmarkerRef.current && !faceLandmarkerRef.current) {
        throw new Error('Unable to load MediaPipe tracking models.');
      }

      statusRef.current = 'scanning';
      setStatus('scanning');

      // 3. Real-time dual independent RAF loop:
      //    - FaceLandmarker runs in its own isolated try/catch (never blocked by hands)
      //    - HandLandmarker runs in its own isolated try/catch (1-hand rotation, 2-hand double-pinch zoom)
      const detectLoop = () => {
        if (cancelled) return;
        rafRef.current = requestAnimationFrame(detectLoop);

        const video = videoRef.current;
        if (!video || video.readyState < 2) return;

        if (video.currentTime === lastVideoTimeRef.current) return;
        lastVideoTimeRef.current = video.currentTime;

        const now = performance.now();

        // ------------------------------------------------------------------
        // A. DEDICATED, INDEPENDENT FaceLandmarker EYE-BLINK TRACKING BLOCK
        // ------------------------------------------------------------------
        const faceEngine = faceLandmarkerRef.current;
        if (faceEngine) {
          try {
            const faceRes = faceEngine.detectForVideo(video, now);
            const categories = faceRes.faceBlendshapes?.[0]?.categories;
            if (categories && categories.length > 0) {
              let blinkLeftScore = 0;
              let blinkRightScore = 0;
              for (let i = 0; i < categories.length; i++) {
                const cat = categories[i];
                if (cat.categoryName === 'eyeBlinkLeft') {
                  blinkLeftScore = cat.score;
                } else if (cat.categoryName === 'eyeBlinkRight') {
                  blinkRightScore = cat.score;
                }
              }

              // Slightly amplified blink sensitivity clamped cleanly at 0.04
              leftEyeOpenRef.current = Math.max(0.04, 1 - blinkLeftScore * 1.35);
              rightEyeOpenRef.current = Math.max(0.04, 1 - blinkRightScore * 1.35);
              faceActiveRef.current = true;
              lastFaceSeenAtRef.current = now;

              if (!eyeSyncActiveRef.current) {
                eyeSyncActiveRef.current = true;
                setEyeSyncActive(true);
              }
            } else if (now - lastFaceSeenAtRef.current > FACE_LOST_GRACE_MS) {
              faceActiveRef.current = false;
              leftEyeOpenRef.current = 1.0;
              rightEyeOpenRef.current = 1.0;
              if (eyeSyncActiveRef.current) {
                eyeSyncActiveRef.current = false;
                setEyeSyncActive(false);
              }
            }
          } catch {
            // Isolate face-tracking errors so hand tracking continues unaffected
          }
        }

        // ------------------------------------------------------------------
        // B. INDEPENDENT HandLandmarker (1H Rotate, 2H Double-Pinch Zoom ONLY)
        // ------------------------------------------------------------------
        const handEngine = handLandmarkerRef.current;
        const canvas = overlayCanvasRef.current;
        const ctx = canvas?.getContext('2d') ?? null;
        const target = gestureTargetRef.current;

        if (handEngine) {
          try {
            const handRes = handEngine.detectForVideo(video, now);
            const detectedHands = (handRes.landmarks ?? []).filter((h) => h && h.length >= 21);

            if (detectedHands.length === 0) {
              target.active = false;
              target.handCount = 0;
              target.leftHand = null;
              target.rightHand = null;
              target.isDoublePinchZoom = false;
              target.doublePinchDistance = 0;

              if (doublePinchActiveRef.current) {
                doublePinchActiveRef.current = false;
                setDoublePinchActive(false);
              }
              if (ctx && canvas) {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
              }
              if (statusRef.current !== 'scanning') {
                statusRef.current = 'scanning';
                setStatus('scanning');
              }
            } else if (detectedHands.length === 1) {
              const pose = extractHandPose(detectedHands[0]);
              const isLeftSide = pose.x <= 0;

              // Single hand strictly rotates X/Y/Z — never zooms
              target.active = true;
              target.handCount = 1;
              target.handX = pose.x;
              target.handY = pose.y;
              target.handRoll = pose.roll;
              target.leftHand = isLeftSide ? pose : null;
              target.rightHand = isLeftSide ? null : pose;
              target.isDoublePinchZoom = false;
              target.doublePinchDistance = 0;

              if (doublePinchActiveRef.current) {
                doublePinchActiveRef.current = false;
                setDoublePinchActive(false);
              }
              if (ctx && canvas) {
                drawHandSkeletons(
                  ctx,
                  canvas.width,
                  canvas.height,
                  detectedHands,
                  false
                );
              }
              if (statusRef.current !== 'locked') {
                statusRef.current = 'locked';
                setStatus('locked');
              }
            } else {
              // Sort both detected hands left-to-right in mirrored screen space
              const sorted = detectedHands
                .slice(0, 2)
                .sort((a, b) => (1 - a[9].x) - (1 - b[9].x));

              const leftPose = extractHandPose(sorted[0]);
              const rightPose = extractHandPose(sorted[1]);

              // Double-pinch zoom lock: BOTH hands must have thumb[4] + index[8] distance < 0.065
              const isDoublePinchZoom = leftPose.isPinched && rightPose.isPinched;
              const doublePinchDistance = isDoublePinchZoom
                ? Math.hypot(
                    leftPose.pinchMidX - rightPose.pinchMidX,
                    leftPose.pinchMidY - rightPose.pinchMidY,
                    (leftPose.pinchMidZ - rightPose.pinchMidZ) * 0.5
                  )
                : 0;

              if (isDoublePinchZoom !== doublePinchActiveRef.current) {
                doublePinchActiveRef.current = isDoublePinchZoom;
                setDoublePinchActive(isDoublePinchZoom);
              }

              target.active = true;
              target.handCount = 2;
              target.leftHand = leftPose;
              target.rightHand = rightPose;
              target.isDoublePinchZoom = isDoublePinchZoom;
              target.doublePinchDistance = doublePinchDistance;
              target.handX = (leftPose.x + rightPose.x) * 0.5;
              target.handY = (leftPose.y + rightPose.y) * 0.5;
              target.handRoll = (leftPose.roll + rightPose.roll) * 0.5;

              if (ctx && canvas) {
                drawHandSkeletons(
                  ctx,
                  canvas.width,
                  canvas.height,
                  sorted,
                  isDoublePinchZoom
                );
              }
              if (statusRef.current !== 'locked') {
                statusRef.current = 'locked';
                setStatus('locked');
              }
            }
          } catch {
            // Isolate hand-tracking errors so FaceLandmarker keeps mirroring eye blinks
          }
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
            : 'Unable to start camera tracking';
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
    doublePinchActive,
    eyeSyncActive,
    errorMessage,
    toggleEnabled,
    disable,
    videoRef,
    overlayCanvasRef,
    gestureTargetRef,
    leftEyeOpenRef,
    rightEyeOpenRef,
    faceActiveRef,
  };
}
