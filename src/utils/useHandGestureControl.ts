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
  /** Normalized thumb-to-index pinch openness in [0, 1] (0 = pinched/zoom out, 1 = wide/zoom in) */
  pinchOpenness: number;
  /** Raw thumb-to-index normalized distance between landmark[4] and landmark[8] */
  pinchDist: number;
  /** True when thumb tip (4) and index tip (8) are pinched together (< 0.065) */
  isPinched: boolean;
  /** Midpoint between thumb tip (4) and index tip (8) in normalized coordinates */
  pinchMidX: number;
  pinchMidY: number;
  pinchMidZ: number;
  /** Raw landmark[9].x in [0, 1] */
  palmXRaw: number;
  /** Raw landmark[9].y in [0, 1] */
  palmYRaw: number;
  /** True when all 5 fingers are extended away from the wrist (open palm gesture) */
  isOpenPalm: boolean;
}

export interface HandGestureTarget {
  active: boolean;
  handCount: 0 | 1 | 2;
  /** Primary hand pose */
  handX: number;
  handY: number;
  handRoll: number;
  pinchOpenness: number;
  /** Symmetrical left and right hand poses in mirrored camera space */
  leftHand: SingleHandPose | null;
  rightHand: SingleHandPose | null;
  /** 2D distance between landmark[9] palm centers when 2 hands are visible */
  palmDistance: number;
  /** True ONLY when 2 hands are visible AND both have thumb+index pinched (< 0.065) */
  isDoublePinchZoom: boolean;
  /** 3D distance between the two pinched hands' pinch midpoints */
  doublePinchDistance: number;
  /** Persistent sticky split / exploded flag */
  isSplit: boolean;
  /** True while particles are exploded and free-floating */
  isExploded: boolean;
  /** Continuous open-palm hold timer in milliseconds (0 -> 5000) */
  openPalmHoldMs: number;
  /** True when at least one visible hand currently holds an open palm */
  openPalmDetected: boolean;
  /** Incremented whenever the core reforms/fuses back into unified formation */
  fusionPulseCount: number;
}

export type HandTrackingStatus = 'off' | 'initializing' | 'scanning' | 'locked' | 'error';

// Official MediaPipe Tasks Vision v1.5.0 WASM + float16 models
const MEDIAPIPE_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// 2-hand pull-apart explosion threshold on landmark[9] palm distance (ignored while double-pinch zoom is locked)
export const SPLIT_PALM_DISTANCE_THRESHOLD = 0.32;
// Normalized thumb-tip (landmark[4]) to index-tip (landmark[8]) threshold required on BOTH hands for zoom lock
export const DOUBLE_PINCH_THRESHOLD = 0.065;
// Continuous open-palm reformation duration
export const REFORM_HOLD_DURATION_MS = 5000;
// Short grace window before clearing eye-sync or open-palm timer on single dropped frame
const FACE_LOST_GRACE_MS = 450;
const PALM_DROP_GRACE_MS = 220;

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

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Reliable orientation-independent Open Palm detector:
 * returns true only when all 5 fingers (thumb, index, middle, ring, pinky)
 * are extended outward away from the wrist (landmark[0]).
 */
function detectOpenPalm(hand: NormalizedLandmark[]): boolean {
  const wrist = hand[0];
  const palmSize = Math.max(0.06, dist2D(wrist, hand[9]));

  // Four main fingers: tip must be noticeably farther from wrist than PIP joint
  const indexOpen = dist2D(hand[8], wrist) > dist2D(hand[6], wrist) * 1.12;
  const middleOpen = dist2D(hand[12], wrist) > dist2D(hand[10], wrist) * 1.12;
  const ringOpen = dist2D(hand[16], wrist) > dist2D(hand[14], wrist) * 1.10;
  const pinkyOpen = dist2D(hand[20], wrist) > dist2D(hand[18], wrist) * 1.10;

  // Thumb: tip extended both from wrist and away from pinky MCP across the palm
  const thumbFromWrist = dist2D(hand[4], wrist) > dist2D(hand[3], wrist) * 1.06;
  const thumbFromPalm = dist2D(hand[4], hand[17]) > dist2D(hand[2], hand[17]) * 1.12;
  const thumbClearance = dist2D(hand[4], hand[5]) > palmSize * 0.34;

  return indexOpen && middleOpen && ringOpen && pinkyOpen && (thumbFromWrist && (thumbFromPalm || thumbClearance));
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
  const palmSize = Math.max(0.08, dist2D(hand[0], hand[9]));
  const pinchOpenness = clamp((pinchDist / palmSize - 0.2) / 0.95, 0, 1);
  const isPinched = pinchDist < DOUBLE_PINCH_THRESHOLD;
  const pinchMidX = (hand[4].x + hand[8].x) * 0.5;
  const pinchMidY = (hand[4].y + hand[8].y) * 0.5;
  const pinchMidZ = ((hand[4].z ?? 0) + (hand[8].z ?? 0)) * 0.5;

  return {
    x: normX,
    y: normY,
    z: normZ,
    roll,
    pinchOpenness,
    pinchDist,
    isPinched,
    pinchMidX,
    pinchMidY,
    pinchMidZ,
    palmXRaw: hand[9].x,
    palmYRaw: hand[9].y,
    isOpenPalm: detectOpenPalm(hand),
  };
}

function drawHandSkeletons(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hands: NormalizedLandmark[][],
  isExploded: boolean,
  openPalmFlags: boolean[],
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
      ctx.setLineDash(isExploded ? [4, 4] : []);
      ctx.lineWidth = isExploded ? 1.2 : 1.8;
      ctx.strokeStyle = isExploded
        ? 'rgba(0, 240, 255, 0.55)'
        : 'rgba(255, 245, 245, 0.65)';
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

    const isOpen = openPalmFlags[h] ?? false;
    const pinchDist = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y);
    const isPinched = pinchDist < DOUBLE_PINCH_THRESHOLD;

    const boneColor = isDoublePinchZoom
      ? 'rgba(0, 240, 255, 0.92)'
      : isExploded
        ? isOpen
          ? 'rgba(16, 185, 129, 0.92)'
          : h === 0
            ? 'rgba(0, 240, 255, 0.84)'
            : 'rgba(255, 107, 53, 0.84)'
        : 'rgba(255, 77, 77, 0.78)';
    const dotColor = isDoublePinchZoom
      ? '#00f0ff'
      : isExploded
        ? isOpen
          ? '#10b981'
          : h === 0
            ? '#00f0ff'
            : '#ff6b35'
        : '#ff1e1e';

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
      : isOpen
        ? 'rgba(16, 185, 129, 0.95)'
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
  const [isSplit, setIsSplit] = useState(false);
  const [isExploded, setIsExploded] = useState(false);
  const [doublePinchActive, setDoublePinchActive] = useState(false);
  const [eyeSyncActive, setEyeSyncActive] = useState(false);
  const [reformingSeconds, setReformingSeconds] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const statusRef = useRef<HandTrackingStatus>('off');
  const lastVideoTimeRef = useRef<number>(-1);
  const lastLoopNowRef = useRef<number>(0);
  const lastFaceSeenAtRef = useRef<number>(0);
  const lastOpenPalmAtRef = useRef<number>(0);
  const lastHudReformStepRef = useRef<number>(-1);
  const eyeSyncActiveRef = useRef<boolean>(false);
  const doublePinchActiveRef = useRef<boolean>(false);

  // Dedicated high-frequency refs written every frame directly by FaceLandmarker
  const leftEyeOpenRef = useRef<number>(1.0);
  const rightEyeOpenRef = useRef<number>(1.0);
  const faceActiveRef = useRef<boolean>(false);

  // Persistent particle explosion & 5.0-second open-palm reformation timer refs
  const isCoreSplitRef = useRef<boolean>(false);
  const isExplodedRef = useRef<boolean>(false);
  const openPalmHoldMsRef = useRef<number>(0);

  // High-frequency gesture target read directly inside Three.js RAF loop (zero React re-renders)
  const gestureTargetRef = useRef<HandGestureTarget>({
    active: false,
    handCount: 0,
    handX: 0,
    handY: 0,
    handRoll: 0,
    pinchOpenness: 0.45,
    leftHand: null,
    rightHand: null,
    palmDistance: 0,
    isDoublePinchZoom: false,
    doublePinchDistance: 0,
    isSplit: false,
    isExploded: false,
    openPalmHoldMs: 0,
    openPalmDetected: false,
    fusionPulseCount: 0,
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
    lastLoopNowRef.current = 0;
    lastFaceSeenAtRef.current = 0;
    lastOpenPalmAtRef.current = 0;
    lastHudReformStepRef.current = -1;

    eyeSyncActiveRef.current = false;
    doublePinchActiveRef.current = false;
    faceActiveRef.current = false;
    leftEyeOpenRef.current = 1.0;
    rightEyeOpenRef.current = 1.0;

    isCoreSplitRef.current = false;
    isExplodedRef.current = false;
    openPalmHoldMsRef.current = 0;

    const t = gestureTargetRef.current;
    t.active = false;
    t.handCount = 0;
    t.leftHand = null;
    t.rightHand = null;
    t.palmDistance = 0;
    t.isDoublePinchZoom = false;
    t.doublePinchDistance = 0;
    t.isSplit = false;
    t.isExploded = false;
    t.openPalmHoldMs = 0;
    t.openPalmDetected = false;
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
      setIsSplit(false);
      setIsExploded(false);
      setDoublePinchActive(false);
      setEyeSyncActive(false);
      setReformingSeconds(0);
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
      lastLoopNowRef.current = performance.now();

      // 3. Real-time dual independent RAF loop:
      //    - FaceLandmarker runs in its own isolated try/catch (never blocked by hands)
      //    - HandLandmarker runs in its own isolated try/catch (2 hands + explosion + 5s reform)
      const detectLoop = () => {
        if (cancelled) return;
        rafRef.current = requestAnimationFrame(detectLoop);

        const video = videoRef.current;
        if (!video || video.readyState < 2) return;

        if (video.currentTime === lastVideoTimeRef.current) return;
        lastVideoTimeRef.current = video.currentTime;

        const now = performance.now();
        const frameDtMs = Math.min(120, Math.max(8, now - (lastLoopNowRef.current || now)));
        lastLoopNowRef.current = now;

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
        // B. INDEPENDENT HandLandmarker (numHands: 2) + EXPLOSION + 5s REFORM
        // ------------------------------------------------------------------
        const handEngine = handLandmarkerRef.current;
        const canvas = overlayCanvasRef.current;
        const ctx = canvas?.getContext('2d') ?? null;
        const target = gestureTargetRef.current;
        let openPalmDetected = false;

        if (handEngine) {
          try {
            const handRes = handEngine.detectForVideo(video, now);
            const detectedHands = (handRes.landmarks ?? []).filter((h) => h && h.length >= 21);

            if (detectedHands.length === 0) {
              target.active = false;
              target.handCount = 0;
              target.leftHand = null;
              target.rightHand = null;
              target.palmDistance = 0;
              target.isDoublePinchZoom = false;
              target.doublePinchDistance = 0;
              target.openPalmDetected = false;
              target.isSplit = isCoreSplitRef.current;
              target.isExploded = isExplodedRef.current;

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
              openPalmDetected = pose.isOpenPalm;

              // Single hand strictly rotates X/Y/Z — never zooms
              target.active = true;
              target.handCount = 1;
              target.handX = pose.x;
              target.handY = pose.y;
              target.handRoll = pose.roll;
              target.pinchOpenness = pose.pinchOpenness;
              target.leftHand = isLeftSide ? pose : null;
              target.rightHand = isLeftSide ? null : pose;
              target.palmDistance = 0;
              target.isDoublePinchZoom = false;
              target.doublePinchDistance = 0;
              target.openPalmDetected = openPalmDetected;
              target.isSplit = isCoreSplitRef.current;
              target.isExploded = isExplodedRef.current;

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
                  isExplodedRef.current,
                  [pose.isOpenPalm],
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
              openPalmDetected = leftPose.isOpenPalm || rightPose.isOpenPalm;

              const palmDistance = Math.hypot(
                sorted[0][9].x - sorted[1][9].x,
                sorted[0][9].y - sorted[1][9].y
              );

              // Double-pinch zoom lock: BOTH hands must have thumb[4] + index[8] distance < 0.065
              const isDoublePinchZoom = leftPose.isPinched && rightPose.isPinched;
              const doublePinchDistance = isDoublePinchZoom
                ? Math.hypot(
                    leftPose.pinchMidX - rightPose.pinchMidX,
                    leftPose.pinchMidY - rightPose.pinchMidY,
                    (leftPose.pinchMidZ - rightPose.pinchMidZ) * 0.5
                  )
                : 0;

              // Only trigger 2-hand pull-apart free-particle explosion when NOT double-pinch zoom locked
              if (!isDoublePinchZoom && !isExplodedRef.current && palmDistance > SPLIT_PALM_DISTANCE_THRESHOLD) {
                isExplodedRef.current = true;
                isCoreSplitRef.current = true;
                openPalmHoldMsRef.current = 0;
                lastOpenPalmAtRef.current = 0;
                setIsExploded(true);
                setIsSplit(true);
              }

              if (isDoublePinchZoom !== doublePinchActiveRef.current) {
                doublePinchActiveRef.current = isDoublePinchZoom;
                setDoublePinchActive(isDoublePinchZoom);
              }

              target.active = true;
              target.handCount = 2;
              target.leftHand = leftPose;
              target.rightHand = rightPose;
              target.palmDistance = palmDistance;
              target.isDoublePinchZoom = isDoublePinchZoom;
              target.doublePinchDistance = doublePinchDistance;
              target.openPalmDetected = openPalmDetected;
              target.isSplit = isCoreSplitRef.current;
              target.isExploded = isExplodedRef.current;
              target.handX = (leftPose.x + rightPose.x) * 0.5;
              target.handY = (leftPose.y + rightPose.y) * 0.5;
              target.handRoll = (leftPose.roll + rightPose.roll) * 0.5;
              target.pinchOpenness = (leftPose.pinchOpenness + rightPose.pinchOpenness) * 0.5;

              if (ctx && canvas) {
                drawHandSkeletons(
                  ctx,
                  canvas.width,
                  canvas.height,
                  sorted,
                  isExplodedRef.current,
                  [leftPose.isOpenPalm, rightPose.isOpenPalm],
                  isDoublePinchZoom
                );
              }
              if (statusRef.current !== 'locked') {
                statusRef.current = 'locked';
                setStatus('locked');
              }
            }

            // ------------------------------------------------------------------
            // C. CONTINUOUS 5.0-SECOND OPEN-PALM CORE REFORMATION TIMER
            // ------------------------------------------------------------------
            if (isExplodedRef.current) {
              if (openPalmDetected) {
                lastOpenPalmAtRef.current = now;
                openPalmHoldMsRef.current = Math.min(
                  REFORM_HOLD_DURATION_MS,
                  openPalmHoldMsRef.current + frameDtMs
                );
              } else if (now - lastOpenPalmAtRef.current > PALM_DROP_GRACE_MS) {
                // Smoothly decay progress if user drops their open palm before 5.0s
                openPalmHoldMsRef.current = Math.max(
                  0,
                  openPalmHoldMsRef.current - frameDtMs * 1.9
                );
              }

              target.openPalmHoldMs = openPalmHoldMsRef.current;

              // Complete reformation at 5.0s: lock particles back & re-ignite plasma core!
              if (openPalmHoldMsRef.current >= REFORM_HOLD_DURATION_MS) {
                isExplodedRef.current = false;
                isCoreSplitRef.current = false;
                openPalmHoldMsRef.current = 0;
                lastOpenPalmAtRef.current = 0;
                target.isExploded = false;
                target.isSplit = false;
                target.openPalmHoldMs = 0;
                target.fusionPulseCount += 1;
                lastHudReformStepRef.current = 0;
                setReformingSeconds(0);
                setIsExploded(false);
                setIsSplit(false);
              } else {
                const quantized = Math.round(openPalmHoldMsRef.current / 100);
                if (quantized !== lastHudReformStepRef.current) {
                  lastHudReformStepRef.current = quantized;
                  setReformingSeconds(quantized / 10);
                }
              }
            } else if (openPalmHoldMsRef.current !== 0) {
              openPalmHoldMsRef.current = 0;
              target.openPalmHoldMs = 0;
              if (lastHudReformStepRef.current !== 0) {
                lastHudReformStepRef.current = 0;
                setReformingSeconds(0);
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
    isSplit,
    isExploded,
    doublePinchActive,
    eyeSyncActive,
    reformingSeconds,
    errorMessage,
    toggleEnabled,
    disable,
    videoRef,
    overlayCanvasRef,
    gestureTargetRef,
    isCoreSplitRef,
    isExplodedRef,
    openPalmHoldMsRef,
    leftEyeOpenRef,
    rightEyeOpenRef,
    faceActiveRef,
  };
}
