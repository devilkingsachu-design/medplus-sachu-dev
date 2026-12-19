import { useCallback, useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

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
  /** Raw landmark[9].x in [0, 1] */
  palmXRaw: number;
  /** Raw landmark[9].y in [0, 1] */
  palmYRaw: number;
}

export interface HandGestureTarget {
  active: boolean;
  handCount: 0 | 1 | 2;
  /** Primary hand pose (used for unified core or active single-hand control during sticky split) */
  handX: number;
  handY: number;
  handRoll: number;
  pinchOpenness: number;
  /** Symmetrical left and right hand poses in mirrored camera space */
  leftHand: SingleHandPose | null;
  rightHand: SingleHandPose | null;
  /** 2D distance between landmark[9] palm centers when 2 hands are visible */
  palmDistance: number;
  /** Persistent sticky split flag (ONLY resets to false when 2 hands come < 0.16 apart) */
  isSplit: boolean;
  /** Incremented whenever two split cores fuse back into one unified core */
  fusionPulseCount: number;
}

export type HandTrackingStatus = 'off' | 'initializing' | 'scanning' | 'locked' | 'error';

// Official MediaPipe Tasks Vision v1.5.0 WASM + float16 hand landmarker model CDN
const MEDIAPIPE_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const HAND_LANDMARKER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Split & fusion hysteresis thresholds measured on landmark[9] palm-center distance
export const SPLIT_PALM_DISTANCE_THRESHOLD = 0.32;
export const FUSE_PALM_DISTANCE_THRESHOLD = 0.16;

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

  // Thumb-to-index pinch distance (landmark[4] to landmark[8]) normalized by palm size
  const pinchDist = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y);
  const palmSize = Math.max(
    0.08,
    Math.hypot(hand[0].x - hand[9].x, hand[0].y - hand[9].y)
  );
  const pinchOpenness = clamp((pinchDist / palmSize - 0.2) / 0.95, 0, 1);

  return {
    x: normX,
    y: normY,
    z: normZ,
    roll,
    pinchOpenness,
    palmXRaw: hand[9].x,
    palmYRaw: hand[9].y,
  };
}

function drawHandSkeletons(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  hands: NormalizedLandmark[][],
  isSplit: boolean
) {
  ctx.clearRect(0, 0, width, height);
  if (hands.length === 0) return;

  const px = (lm: NormalizedLandmark) => (1 - lm.x) * width;
  const py = (lm: NormalizedLandmark) => lm.y * height;

  // Draw energy link bridge between both palm centers (landmark[9]) when 2 hands are detected
  if (hands.length >= 2) {
    ctx.save();
    ctx.setLineDash(isSplit ? [3, 3] : []);
    ctx.lineWidth = isSplit ? 1.5 : 2.2;
    ctx.strokeStyle = isSplit ? 'rgba(0, 240, 255, 0.85)' : 'rgba(255, 245, 245, 0.9)';
    ctx.beginPath();
    ctx.moveTo(px(hands[0][9]), py(hands[0][9]));
    ctx.lineTo(px(hands[1][9]), py(hands[1][9]));
    ctx.stroke();
    ctx.restore();
  }

  for (let h = 0; h < hands.length; h++) {
    const hand = hands[h];
    if (hand.length < 21) continue;

    // Distinct subtle hue per hand when split (cyan-emerald left vs amber-crimson right)
    const boneColor = isSplit
      ? h === 0
        ? 'rgba(0, 240, 255, 0.82)'
        : 'rgba(255, 107, 53, 0.82)'
      : 'rgba(255, 77, 77, 0.78)';
    const dotColor = isSplit ? (h === 0 ? '#00f0ff' : '#ff6b35') : '#ff1e1e';

    ctx.lineWidth = 1.4;
    ctx.strokeStyle = boneColor;
    ctx.beginPath();
    for (const [a, b] of HAND_SKELETON_CONNECTIONS) {
      ctx.moveTo(px(hand[a]), py(hand[a]));
      ctx.lineTo(px(hand[b]), py(hand[b]));
    }
    ctx.stroke();

    // Thumb-to-index pinch laser connector
    const pinchDist = Math.hypot(hand[4].x - hand[8].x, hand[4].y - hand[8].y);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = pinchDist > 0.08 ? 'rgba(255, 255, 255, 0.92)' : 'rgba(245, 158, 11, 0.95)';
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
        isPalmCenter ? 3.4 : isPinchTip ? 2.9 : 1.6,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = isPinchTip || isPalmCenter ? '#ffffff' : dotColor;
      ctx.fill();
    }
  }
}

export function useHandGestureControl() {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState<HandTrackingStatus>('off');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSplit, setIsSplit] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number>(0);
  const statusRef = useRef<HandTrackingStatus>('off');
  const lastVideoTimeRef = useRef<number>(-1);

  // Persistent sticky separation ref — ONLY resets to false when BOTH hands come < 0.16 apart (or toggle OFF)
  const isCoreSplitRef = useRef<boolean>(false);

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
    isSplit: false,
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

    if (landmarkerRef.current) {
      try {
        landmarkerRef.current.close();
      } catch {
        // Ignore close errors
      }
      landmarkerRef.current = null;
    }

    lastVideoTimeRef.current = -1;
    isCoreSplitRef.current = false;
    const t = gestureTargetRef.current;
    t.active = false;
    t.handCount = 0;
    t.leftHand = null;
    t.rightHand = null;
    t.palmDistance = 0;
    t.isSplit = false;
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

      // 2. Load MediaPipe FilesetResolver & HandLandmarker with 2-hand tracking (numHands: 2)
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
          numHands: 2,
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
          numHands: 2,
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

      // 3. Real-time 2-hand detection loop synced to display refresh
      const detectLoop = () => {
        if (cancelled) return;
        rafRef.current = requestAnimationFrame(detectLoop);

        const video = videoRef.current;
        const lmEngine = landmarkerRef.current;
        if (!video || !lmEngine || video.readyState < 2) return;

        if (video.currentTime === lastVideoTimeRef.current) return;
        lastVideoTimeRef.current = video.currentTime;

        const result = lmEngine.detectForVideo(video, performance.now());
        const detectedHands = (result.landmarks ?? []).filter((h) => h && h.length >= 21);

        const canvas = overlayCanvasRef.current;
        const ctx = canvas?.getContext('2d') ?? null;
        const target = gestureTargetRef.current;

        if (detectedHands.length === 0) {
          // Sticky rule: keep isCoreSplitRef.current unchanged when hands leave the frame!
          target.active = false;
          target.handCount = 0;
          target.leftHand = null;
          target.rightHand = null;
          target.palmDistance = 0;
          target.isSplit = isCoreSplitRef.current;
          if (ctx && canvas) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
          }
          if (statusRef.current !== 'scanning') {
            statusRef.current = 'scanning';
            setStatus('scanning');
          }
          return;
        }

        if (detectedHands.length === 1) {
          // Sticky rule: if already split, do NOT re-merge when 1 hand leaves the frame!
          const pose = extractHandPose(detectedHands[0]);
          const isLeftSide = pose.x <= 0;

          target.active = true;
          target.handCount = 1;
          target.handX = pose.x;
          target.handY = pose.y;
          target.handRoll = pose.roll;
          target.pinchOpenness = pose.pinchOpenness;
          target.leftHand = isLeftSide ? pose : null;
          target.rightHand = isLeftSide ? null : pose;
          target.palmDistance = 0;
          target.isSplit = isCoreSplitRef.current;

          if (ctx && canvas) {
            drawHandSkeletons(
              ctx,
              canvas.width,
              canvas.height,
              detectedHands,
              isCoreSplitRef.current
            );
          }
        } else {
          // Sort both detected hands left-to-right in mirrored screen space
          const sorted = detectedHands
            .slice(0, 2)
            .sort((a, b) => (1 - a[9].x) - (1 - b[9].x));

          const leftPose = extractHandPose(sorted[0]);
          const rightPose = extractHandPose(sorted[1]);

          // Distance between the two palm centers (landmark[9])
          const palmDistance = Math.hypot(
            sorted[0][9].x - sorted[1][9].x,
            sorted[0][9].y - sorted[1][9].y
          );

          // Split & fusion hysteresis:
          // - Trigger Split when distance > 0.32
          // - Fuse ONLY when BOTH hands are visible AND distance < 0.16
          let splitChanged = false;
          if (!isCoreSplitRef.current && palmDistance > SPLIT_PALM_DISTANCE_THRESHOLD) {
            isCoreSplitRef.current = true;
            splitChanged = true;
          } else if (isCoreSplitRef.current && palmDistance < FUSE_PALM_DISTANCE_THRESHOLD) {
            isCoreSplitRef.current = false;
            target.fusionPulseCount += 1;
            splitChanged = true;
          }

          if (splitChanged) {
            setIsSplit(isCoreSplitRef.current);
          }

          target.active = true;
          target.handCount = 2;
          target.leftHand = leftPose;
          target.rightHand = rightPose;
          target.palmDistance = palmDistance;
          target.isSplit = isCoreSplitRef.current;
          // Blend both palms for unified X/Y/roll and map distance/pinch cleanly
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
              isCoreSplitRef.current
            );
          }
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
    isSplit,
    errorMessage,
    toggleEnabled,
    disable,
    videoRef,
    overlayCanvasRef,
    gestureTargetRef,
    isCoreSplitRef,
  };
}
