import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { JarvisCoreState } from './JarvisCoreOrb';

interface JarvisHologram3DProps {
  state: JarvisCoreState;
  ambient: boolean;
  className?: string;
}

interface PaletteConfig {
  primary: number;
  secondary: number;
  core: number;
  halo: number;
  spark: number;
  speedMult: number;
  pulseFreq: number;
  pulseAmp: number;
  cssGlow: string;
  gridRgb: string;
  accentRgb: string;
}

const STATE_CONFIG: Record<JarvisCoreState, PaletteConfig> = {
  idle: {
    primary: 0x00f0ff,
    secondary: 0x8b5cf6,
    core: 0x7dd3fc,
    halo: 0x00f0ff,
    spark: 0xa5f3fc,
    speedMult: 1.0,
    pulseFreq: 1.7,
    pulseAmp: 0.08,
    cssGlow: 'rgba(0, 240, 255, 0.22)',
    gridRgb: '0,240,255',
    accentRgb: '139,92,246',
  },
  listening: {
    primary: 0x00f0ff,
    secondary: 0x22d3ee,
    core: 0xe0faff,
    halo: 0x00f0ff,
    spark: 0xffffff,
    speedMult: 2.0,
    pulseFreq: 5.5,
    pulseAmp: 0.16,
    cssGlow: 'rgba(0, 240, 255, 0.34)',
    gridRgb: '0,240,255',
    accentRgb: '34,211,238',
  },
  thinking: {
    primary: 0xf59e0b,
    secondary: 0xef4444,
    core: 0xfde68a,
    halo: 0xef4444,
    spark: 0xfbbf24,
    speedMult: 4.2,
    pulseFreq: 6.4,
    pulseAmp: 0.18,
    cssGlow: 'rgba(239, 68, 68, 0.28)',
    gridRgb: '245,158,11',
    accentRgb: '239,68,68',
  },
  speaking: {
    primary: 0xf97316,
    secondary: 0xef4444,
    core: 0xfef3c7,
    halo: 0xf59e0b,
    spark: 0xfcd34d,
    speedMult: 2.6,
    pulseFreq: 8.2,
    pulseAmp: 0.22,
    cssGlow: 'rgba(249, 115, 22, 0.3)',
    gridRgb: '249,115,22',
    accentRgb: '239,68,68',
  },
};

function createSoftGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.82)');
    grad.addColorStop(0.62, 'rgba(255,255,255,0.2)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addTickNodesOnRing(
  parent: THREE.Object3D,
  radius: number,
  count: number,
  axis: 'x' | 'y' | 'z',
  geometry: THREE.BufferGeometry,
  material: THREE.Material
): THREE.InstancedMesh {
  const inst = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const isMajor = i % 3 === 0;
    const s = isMajor ? 1.45 : 0.78;
    if (axis === 'z') {
      dummy.position.set(Math.cos(theta) * radius, Math.sin(theta) * radius, 0);
    } else if (axis === 'y') {
      dummy.position.set(Math.cos(theta) * radius, 0, Math.sin(theta) * radius);
    } else {
      dummy.position.set(0, Math.cos(theta) * radius, Math.sin(theta) * radius);
    }
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
  return inst;
}

/**
 * Interactive 3D Three.js Holographic Core & Multi-Gimbal Ring Assembly.
 * Supports full X/Y/Z axis rotation and pinch/scroll zoom via OrbitControls before the first
 * prompt, then smoothly fades into a subtle non-interactive background layer (opacity 0.14).
 */
export function JarvisHologram3D({ state, ambient, className = '' }: JarvisHologram3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<JarvisCoreState>(state);
  const ambientRef = useRef<boolean>(ambient);
  stateRef.current = state;
  ambientRef.current = ambient;

  const palette = STATE_CONFIG[state];

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialW = Math.max(container.clientWidth, 1);
    const initialH = Math.max(container.clientHeight, 1);
    renderer.setSize(initialW, initialH, false);

    const camera = new THREE.PerspectiveCamera(42, initialW / initialH, 0.1, 60);
    camera.position.set(0, 0.65, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = false;
    controls.minDistance = 2.6;
    controls.maxDistance = 10.5;
    controls.rotateSpeed = 0.85;
    controls.zoomSpeed = 0.9;

    const onControlStart = () => {
      renderer.domElement.style.cursor = 'grabbing';
    };
    const onControlEnd = () => {
      renderer.domElement.style.cursor = 'grab';
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);

    // Track disposable resources cleanly
    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    const sparkTexture = track(createSoftGlowSpriteTexture());
    const assembly = new THREE.Group();
    scene.add(assembly);

    const initPal = STATE_CONFIG[stateRef.current];
    const currentPrimary = new THREE.Color(initPal.primary);
    const currentSecondary = new THREE.Color(initPal.secondary);
    const currentCore = new THREE.Color(initPal.core);
    const currentHalo = new THREE.Color(initPal.halo);
    const currentSpark = new THREE.Color(initPal.spark);

    // Shared holographic materials updated smoothly per frame
    const outerWireMat = track(
      new THREE.MeshBasicMaterial({
        color: currentPrimary.clone(),
        wireframe: true,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerWireMat = track(
      new THREE.MeshBasicMaterial({
        color: currentSecondary.clone(),
        wireframe: true,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ringPrimaryMat = track(
      new THREE.MeshBasicMaterial({
        color: currentPrimary.clone(),
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ringSecondaryMat = track(
      new THREE.MeshBasicMaterial({
        color: currentSecondary.clone(),
        transparent: true,
        opacity: 0.76,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const tickMat = track(
      new THREE.MeshBasicMaterial({
        color: currentCore.clone(),
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const coreSolidMat = track(
      new THREE.MeshBasicMaterial({
        color: currentCore.clone(),
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
      })
    );
    const coreHaloMat = track(
      new THREE.MeshBasicMaterial({
        color: currentHalo.clone(),
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const pulseWaveMat = track(
      new THREE.MeshBasicMaterial({
        color: currentPrimary.clone(),
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const vertexNodeMat = track(
      new THREE.PointsMaterial({
        map: sparkTexture,
        color: currentSpark.clone(),
        size: 0.14,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const sparkFieldMat = track(
      new THREE.PointsMaterial({
        map: sparkTexture,
        color: currentSpark.clone(),
        size: 0.11,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    // 1. Outer Geodesic Wireframe Sphere + Glowing Vertex Nodes
    const outerGeo = track(new THREE.IcosahedronGeometry(1.88, 2));
    const outerSphere = new THREE.Mesh(outerGeo, outerWireMat);
    assembly.add(outerSphere);
    const outerVertices = new THREE.Points(outerGeo, vertexNodeMat);
    assembly.add(outerVertices);

    // 2. Inner Counter-Rotating Geodesic Lattice Sphere
    const innerGeo = track(new THREE.IcosahedronGeometry(1.26, 1));
    const innerSphere = new THREE.Mesh(innerGeo, innerWireMat);
    assembly.add(innerSphere);

    // 3. Multi-Gimbal X, Y, Z Rings with Glowing Tick Nodes
    const tickGeo = track(new THREE.OctahedronGeometry(0.048, 0));

    // X-Axis Gimbal Ring
    const gimbalX = new THREE.Group();
    gimbalX.rotation.z = Math.PI * 0.12;
    const xRingGeo = track(new THREE.TorusGeometry(2.18, 0.022, 10, 96));
    const xRingMesh = new THREE.Mesh(xRingGeo, ringPrimaryMat);
    xRingMesh.rotation.y = Math.PI / 2;
    gimbalX.add(xRingMesh);
    const xArcGeo = track(new THREE.TorusGeometry(2.04, 0.013, 8, 64, Math.PI * 1.15));
    const xArcMesh = new THREE.Mesh(xArcGeo, ringSecondaryMat);
    xArcMesh.rotation.y = Math.PI / 2;
    gimbalX.add(xArcMesh);
    addTickNodesOnRing(gimbalX, 2.28, 18, 'x', tickGeo, tickMat);
    assembly.add(gimbalX);

    // Y-Axis Gimbal Ring
    const gimbalY = new THREE.Group();
    const yRingGeo = track(new THREE.TorusGeometry(1.94, 0.02, 10, 96));
    const yRingMesh = new THREE.Mesh(yRingGeo, ringSecondaryMat);
    yRingMesh.rotation.x = Math.PI / 2;
    gimbalY.add(yRingMesh);
    const yArcGeo = track(new THREE.TorusGeometry(1.78, 0.014, 8, 56, Math.PI * 0.85));
    const yArc1 = new THREE.Mesh(yArcGeo, ringPrimaryMat);
    yArc1.rotation.x = Math.PI / 2;
    const yArc2 = new THREE.Mesh(yArcGeo, ringPrimaryMat);
    yArc2.rotation.x = Math.PI / 2;
    yArc2.rotation.z = Math.PI;
    gimbalY.add(yArc1, yArc2);
    addTickNodesOnRing(gimbalY, 1.94, 12, 'y', tickGeo, tickMat);
    assembly.add(gimbalY);

    // Z-Axis Gimbal Ring
    const gimbalZ = new THREE.Group();
    gimbalZ.rotation.x = Math.PI * 0.16;
    const zRingGeo = track(new THREE.TorusGeometry(2.42, 0.018, 10, 108));
    gimbalZ.add(new THREE.Mesh(zRingGeo, ringPrimaryMat));
    const zSegGeo = track(new THREE.TorusGeometry(2.55, 0.012, 8, 40, Math.PI * 0.42));
    for (let k = 0; k < 3; k++) {
      const seg = new THREE.Mesh(zSegGeo, ringSecondaryMat);
      seg.rotation.z = (k * Math.PI * 2) / 3;
      gimbalZ.add(seg);
    }
    addTickNodesOnRing(gimbalZ, 2.42, 24, 'z', tickGeo, tickMat);
    assembly.add(gimbalZ);

    // 4. Inner Pulsing Plasma Energy Core (Multi-Shell)
    const coreInnerGeo = track(new THREE.IcosahedronGeometry(0.42, 2));
    const coreInner = new THREE.Mesh(coreInnerGeo, coreSolidMat);
    assembly.add(coreInner);

    const coreShellGeo = track(new THREE.IcosahedronGeometry(0.68, 1));
    const coreShellMat = track(
      new THREE.MeshBasicMaterial({
        color: currentPrimary.clone(),
        wireframe: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const coreShell = new THREE.Mesh(coreShellGeo, coreShellMat);
    assembly.add(coreShell);

    const haloGeo = track(new THREE.SphereGeometry(0.92, 24, 24));
    const haloMesh = new THREE.Mesh(haloGeo, coreHaloMat);
    assembly.add(haloMesh);

    // 5. Expanding Equatorial Sonar Pulse Ring
    const pulseGeo = track(new THREE.RingGeometry(0.85, 0.92, 72));
    const pulseRing = new THREE.Mesh(pulseGeo, pulseWaveMat);
    pulseRing.rotation.x = Math.PI / 2;
    assembly.add(pulseRing);

    // 6. 3D Orbiting Holographic Particle Spark Cloud
    const sparkCount = isSoftwareGl ? 90 : 180;
    const sparkPositions = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      const r = 1.45 + Math.random() * 1.65;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      sparkPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      sparkPositions[i * 3 + 1] = r * Math.cos(phi) * 0.72;
      sparkPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const sparkGeo = track(new THREE.BufferGeometry());
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
    const sparkField = new THREE.Points(sparkGeo, sparkFieldMat);
    assembly.add(sparkField);

    const targetPrimary = new THREE.Color();
    const targetSecondary = new THREE.Color();
    const targetCore = new THREE.Color();
    const targetHalo = new THREE.Color();
    const targetSpark = new THREE.Color();

    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
    };
    const handleContextRestored = () => {
      if (!disposed) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const animate = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const cfg = STATE_CONFIG[stateRef.current];
      const lerpAlpha = Math.min(1, dt * 4.5);

      targetPrimary.setHex(cfg.primary);
      targetSecondary.setHex(cfg.secondary);
      targetCore.setHex(cfg.core);
      targetHalo.setHex(cfg.halo);
      targetSpark.setHex(cfg.spark);

      outerWireMat.color.lerp(targetPrimary, lerpAlpha);
      ringPrimaryMat.color.lerp(targetPrimary, lerpAlpha);
      coreShellMat.color.lerp(targetPrimary, lerpAlpha);
      pulseWaveMat.color.lerp(targetPrimary, lerpAlpha);

      innerWireMat.color.lerp(targetSecondary, lerpAlpha);
      ringSecondaryMat.color.lerp(targetSecondary, lerpAlpha);

      coreSolidMat.color.lerp(targetCore, lerpAlpha);
      tickMat.color.lerp(targetCore, lerpAlpha);
      coreHaloMat.color.lerp(targetHalo, lerpAlpha);
      vertexNodeMat.color.lerp(targetSpark, lerpAlpha);
      sparkFieldMat.color.lerp(targetSpark, lerpAlpha);

      const spd = cfg.speedMult;
      outerSphere.rotation.y += dt * 0.14 * spd;
      outerSphere.rotation.x += dt * 0.05 * spd;
      outerVertices.rotation.copy(outerSphere.rotation);

      innerSphere.rotation.y -= dt * 0.28 * spd;
      innerSphere.rotation.z += dt * 0.11 * spd;

      gimbalX.rotation.x += dt * 0.36 * spd;
      gimbalY.rotation.y -= dt * 0.28 * spd;
      gimbalZ.rotation.z += dt * 0.21 * spd;

      coreShell.rotation.x -= dt * 0.52 * spd;
      coreShell.rotation.y += dt * 0.44 * spd;
      sparkField.rotation.y += dt * 0.09 * spd;
      sparkField.rotation.x = Math.sin(elapsed * 0.25) * 0.14;

      const wave = 1 + Math.sin(elapsed * cfg.pulseFreq) * cfg.pulseAmp;
      coreInner.scale.setScalar(wave);
      haloMesh.scale.setScalar(0.95 + Math.sin(elapsed * cfg.pulseFreq) * (cfg.pulseAmp * 1.4));
      coreHaloMat.opacity = 0.24 + (0.5 + 0.5 * Math.sin(elapsed * cfg.pulseFreq)) * 0.18;

      const ripplePhase = (elapsed * (stateRef.current === 'idle' ? 0.36 : 0.95)) % 1;
      pulseRing.scale.setScalar(1 + ripplePhase * 2.35);
      pulseWaveMat.opacity = (1 - ripplePhase) * (stateRef.current === 'idle' ? 0.38 : 0.72);

      // Gentle vertical levitation in hero mode
      assembly.position.y = ambientRef.current ? 0 : Math.sin(elapsed * 1.15) * 0.08 + 0.16;

      controls.update();
      renderer.render(scene, camera);
    };

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      className={`absolute inset-0 overflow-hidden z-0 transition-opacity duration-700 ease-in-out ${
        ambient ? 'pointer-events-none' : 'pointer-events-auto'
      } ${className}`}
      style={{ opacity: ambient ? 0.14 : 1 }}
      aria-label={ambient ? undefined : 'Interactive 3D holographic core — drag to rotate X, Y, Z axes and pinch or scroll to zoom'}
      aria-hidden={ambient}
    >
      {/* Subtle Full-Screen Sci-Fi Grid Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-700 ease-in-out"
        style={{
          backgroundImage: `
            linear-gradient(to right, rgba(${palette.gridRgb}, 0.075) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(${palette.gridRgb}, 0.075) 1px, transparent 1px)
          `,
          backgroundSize: '44px 44px',
          maskImage:
            'radial-gradient(ellipse 76% 72% at 50% 48%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 76% 72% at 50% 48%, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.35) 60%, transparent 100%)',
        }}
      />

      {/* Ambient Radial Plasma Glow Behind 3D Core */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        <div
          className="w-[460px] h-[460px] sm:w-[640px] sm:h-[640px] rounded-full transition-colors duration-500"
          style={{
            background: `radial-gradient(circle, ${palette.cssGlow} 0%, rgba(${palette.accentRgb}, 0.1) 42%, transparent 72%)`,
            filter: 'blur(28px)',
          }}
        />
      </div>

      {/* Live Interactive Three.js WebGL Mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
