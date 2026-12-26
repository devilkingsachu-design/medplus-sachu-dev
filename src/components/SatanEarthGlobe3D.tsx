import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { LiveFlight, SatanTerminalTheme, TrainRouteIntel } from '../utils/satanRadarTypes';

interface SatanEarthGlobe3DProps {
  theme: SatanTerminalTheme;
  centerLat: number;
  centerLon: number;
  flights: LiveFlight[];
  trainRoute: TrainRouteIntel | null;
  selectedFlightIcao?: string | null;
  selectedStationCode?: string | null;
  focusTarget?: { lat: number; lon: number; nonce: number } | null;
  onSelectFlight?: (flight: LiveFlight) => void;
  className?: string;
}

const EARTH_RADIUS = 1.0;

// Simplified equirectangular continent outlines [lon, lat] for procedural crisp cyberpunk world texture
const CONTINENT_POLYGONS: Array<Array<[number, number]>> = [
  // North America
  [[-168, 66], [-160, 71], [-135, 70], [-100, 68], [-82, 62], [-66, 54], [-55, 48], [-70, 41], [-76, 35], [-81, 25], [-84, 29], [-96, 28], [-97, 22], [-88, 21], [-83, 10], [-78, 8], [-86, 12], [-96, 15], [-108, 23], [-114, 32], [-122, 37], [-125, 49], [-138, 58], [-154, 60]],
  // Greenland
  [[-52, 60], [-42, 64], [-24, 72], [-18, 81], [-42, 83], [-68, 76], [-56, 68]],
  // South America
  [[-78, 9], [-66, 10], [-52, 4], [-35, -6], [-38, -14], [-42, -23], [-52, -33], [-64, -44], [-68, -55], [-74, -50], [-72, -35], [-71, -18], [-81, -4], [-79, 2]],
  // Europe
  [[-9, 37], [-9, 43], [-2, 47], [2, 51], [8, 54], [10, 58], [5, 62], [18, 70], [32, 70], [42, 66], [56, 68], [60, 56], [48, 46], [38, 44], [28, 41], [22, 37], [15, 38], [12, 44], [3, 42], [-5, 36]],
  // UK & Ireland
  [[-6, 50], [-3, 55], [-5, 58], [0, 57], [2, 52], [-1, 50]],
  // Africa
  [[-17, 15], [-12, 24], [-6, 35], [10, 37], [18, 32], [32, 31], [38, 22], [43, 12], [51, 11], [46, 2], [40, -10], [35, -24], [28, -33], [18, -34], [14, -22], [12, -6], [8, 4], [2, 6], [-8, 5], [-16, 11]],
  // Madagascar
  [[44, -25], [47, -14], [50, -16], [47, -25]],
  // Asia + India
  [[28, 41], [40, 42], [48, 46], [58, 56], [62, 68], [86, 73], [116, 73], [144, 71], [174, 66], [160, 56], [142, 54], [134, 44], [126, 36], [121, 31], [119, 24], [110, 20], [104, 12], [102, 2], [99, 14], [93, 18], [89, 22], [85, 19], [80.3, 13.1], [77.5, 8.1], [74, 14], [72.8, 19], [68, 23], [61, 25], [54, 26], [48, 30], [42, 16], [36, 28], [32, 34]],
  // Sri Lanka
  [[79.7, 9.6], [81.8, 7.2], [80.6, 5.9], [79.8, 7.6]],
  // Japan
  [[130, 31], [136, 34], [141, 38], [145, 44], [140, 42], [134, 36]],
  // Indonesia / Borneo
  [[96, 5], [105, -6], [115, -8], [114, -6], [104, 0]],
  [[109, 1], [118, 6], [118, -3], [110, -3]],
  // Australia
  [[114, -22], [122, -16], [134, -12], [142, -11], [148, -20], [153, -28], [148, -37], [138, -35], [128, -32], [115, -34]],
  // New Zealand
  [[167, -46], [174, -41], [178, -37], [173, -36], [169, -43]],
];

// Pre-allocated helpers to prevent GC inside render loop
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpColor = new THREE.Color();

function latLonToVec3(latDeg: number, lonDeg: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - latDeg);
  const theta = THREE.MathUtils.degToRad(lonDeg + 180);
  out.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return out;
}

/**
 * Generates a crisp 1024x512 procedural equirectangular Earth CanvasTexture
 * matching the Matrix Green (#00ff41) or Crimson Red (#ff1e1e) hacker terminal theme.
 */
function createProceduralEarthTexture(accentHex: string): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep pitch-obsidian ocean
    ctx.fillStyle = '#020503';
    if (accentHex.toLowerCase() === '#ff1e1e') {
      ctx.fillStyle = '#060101';
    }
    ctx.fillRect(0, 0, w, h);

    // Subtle equirectangular scan grid on the ocean
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.08;
    ctx.lineWidth = 1;
    for (let lon = -180; lon <= 180; lon += 15) {
      const x = ((lon + 180) / 360) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const y = ((90 - lat) / 180) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Crisp continent silhouettes with luminous coastline borders
    const isRed = accentHex.toLowerCase() === '#ff1e1e';
    ctx.globalAlpha = 1;
    ctx.fillStyle = isRed ? '#220606' : '#062410';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 1.6;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 6;

    for (const poly of CONTINENT_POLYGONS) {
      ctx.beginPath();
      poly.forEach(([lon, lat], idx) => {
        const x = ((lon + 180) / 360) * w;
        const y = ((90 - lat) / 180) * h;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Highlight key global hub cities with tiny glowing coordinate nodes
    ctx.shadowBlur = 10;
    ctx.fillStyle = accentHex;
    const hubs: Array<[number, number]> = [
      [80.27, 13.08], // Chennai
      [77.21, 28.61], // Delhi
      [72.88, 19.07], // Mumbai
      [77.59, 12.97], // Bengaluru
      [88.36, 22.57], // Kolkata
      [55.27, 25.20], // Dubai
      [103.82, 1.35], // Singapore
      [-0.12, 51.50], // London
      [-74.0, 40.71], // New York
      [139.69, 35.69], // Tokyo
    ];
    for (const [lon, lat] of hubs) {
      const x = ((lon + 180) / 360) * w;
      const y = ((90 - lat) / 180) * h;
      ctx.beginPath();
      ctx.arc(x, y, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildGraticuleGeometry(radius: number): THREE.BufferGeometry {
  const verts: number[] = [];
  const p = new THREE.Vector3();
  const q = new THREE.Vector3();

  // Parallels every 30°
  for (let lat = -60; lat <= 60; lat += 30) {
    for (let lon = -180; lon < 180; lon += 6) {
      latLonToVec3(lat, lon, radius, p);
      latLonToVec3(lat, lon + 6, radius, q);
      verts.push(p.x, p.y, p.z, q.x, q.y, q.z);
    }
  }
  // Meridians every 30°
  for (let lon = -180; lon < 180; lon += 30) {
    for (let lat = -84; lat < 84; lat += 6) {
      latLonToVec3(lat, lon, radius, p);
      latLonToVec3(lat + 6, lon, radius, q);
      verts.push(p.x, p.y, p.z, q.x, q.y, q.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  return geo;
}

/**
 * Interactive Three.js 3D Earth Globe with glowing lat/lon grid, Fresnel atmosphere shell,
 * pulsing live aircraft & Indian train station markers, and curved trajectory arcs.
 */
export function SatanEarthGlobe3D({
  theme,
  centerLat,
  centerLon,
  flights,
  trainRoute,
  selectedFlightIcao,
  selectedStationCode,
  focusTarget,
  className = '',
}: SatanEarthGlobe3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const accentHex = theme === 'green' ? '#00ff41' : '#ff1e1e';

  const propsRef = useRef({
    theme,
    accentHex,
    centerLat,
    centerLon,
    flights,
    trainRoute,
    selectedFlightIcao,
    selectedStationCode,
  });
  propsRef.current = {
    theme,
    accentHex,
    centerLat,
    centerLon,
    flights,
    trainRoute,
    selectedFlightIcao,
    selectedStationCode,
  };

  const rebuildMarkersRef = useRef<(() => void) | null>(null);
  const applyThemeRef = useRef<((hex: string) => void) | null>(null);
  const targetRotRef = useRef<{ yaw: number; pitch: number; dist?: number } | null>(null);

  // Convert lat/lon into globe rotation so target faces the camera cleanly (+Z)
  const computeRotationForLatLon = (lat: number, lon: number) => {
    const p = latLonToVec3(lat, lon, 1, new THREE.Vector3());
    const yaw = Math.atan2(p.x, p.z);
    const pitch = Math.asin(THREE.MathUtils.clamp(p.y, -0.95, 0.95));
    return { yaw: -yaw, pitch };
  };

  // Focus smoothly whenever user clicks a flight or train station
  useEffect(() => {
    if (!focusTarget) return;
    const rot = computeRotationForLatLon(focusTarget.lat, focusTarget.lon);
    targetRotRef.current = { yaw: rot.yaw, pitch: rot.pitch, dist: 2.35 };
  }, [focusTarget]);

  // Rebuild markers whenever flights, trainRoute, selection, or center GPS change
  useEffect(() => {
    rebuildMarkersRef.current?.();
  }, [flights, trainRoute, selectedFlightIcao, selectedStationCode, centerLat, centerLon, accentHex]);

  // Update textures/colors cleanly when theme toggles Green <-> Red
  useEffect(() => {
    applyThemeRef.current?.(accentHex);
  }, [accentHex]);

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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    const w0 = Math.max(container.clientWidth, 1);
    const h0 = Math.max(container.clientHeight, 1);
    renderer.setSize(w0, h0, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w0 / h0, 0.1, 40);
    let camDist = 2.85;
    let targetCamDist = 2.85;
    camera.position.set(0, 0, camDist);

    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    // Start centered on Chennai / user GPS
    const initialRot = computeRotationForLatLon(propsRef.current.centerLat, propsRef.current.centerLon);
    let yaw = initialRot.yaw;
    let pitch = initialRot.pitch;
    globeGroup.rotation.order = 'XYZ';
    globeGroup.rotation.set(pitch, yaw, 0);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(r: T): T => {
      disposables.push(r);
      return r;
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    let earthTex = createProceduralEarthTexture(propsRef.current.accentHex);
    earthTex.anisotropy = maxAniso;

    const earthGeo = track(new THREE.SphereGeometry(EARTH_RADIUS, 48, 36));
    const earthMat = track(
      new THREE.MeshBasicMaterial({
        map: earthTex,
      })
    );
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeGroup.add(earthMesh);

    // Glowing lat/lon graticule wireframe
    const gridGeo = track(buildGraticuleGeometry(EARTH_RADIUS + 0.008));
    const gridMat = track(
      new THREE.LineBasicMaterial({
        color: propsRef.current.accentHex,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const gridLines = new THREE.LineSegments(gridGeo, gridMat);
    globeGroup.add(gridLines);

    // Fresnel holographic atmosphere halo
    const atmoGeo = track(new THREE.SphereGeometry(EARTH_RADIUS * 1.12, 40, 32));
    const atmoMat = track(
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(propsRef.current.accentHex) },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mvPos.xyz;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vec3 n = normalize(vNormal);
            vec3 v = normalize(vViewPos);
            float rim = pow(clamp(0.72 - dot(n, -v), 0.0, 1.0), 2.8);
            gl_FragColor = vec4(uColor, rim * 0.55);
          }
        `,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      })
    );
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    globeGroup.add(atmoMesh);

    // Orbiting radar sweep ring around the globe
    const sweepRingGeo = track(new THREE.TorusGeometry(EARTH_RADIUS * 1.19, 0.004, 8, 96));
    const sweepRingMat = track(
      new THREE.MeshBasicMaterial({
        color: propsRef.current.accentHex,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const sweepRing = new THREE.Mesh(sweepRingGeo, sweepRingMat);
    sweepRing.rotation.x = Math.PI * 0.36;
    scene.add(sweepRing);

    // Group holding dynamic radar markers, arcs & pulsing beacon rings
    const markersGroup = new THREE.Group();
    globeGroup.add(markersGroup);
    let markerDisposables: Array<{ dispose: () => void }> = [];
    const pulseMeshes: Array<{ mesh: THREE.Mesh; phase: number; baseScale: number }> = [];

    const clearMarkers = () => {
      pulseMeshes.length = 0;
      while (markersGroup.children.length > 0) {
        markersGroup.remove(markersGroup.children[0]);
      }
      for (const d of markerDisposables) d.dispose();
      markerDisposables = [];
    };

    const rebuildMarkers = () => {
      clearMarkers();
      const { accentHex: hex, centerLat: cLat, centerLon: cLon, flights: fList, trainRoute: route, selectedFlightIcao: selIcao, selectedStationCode: selCode } = propsRef.current;
      const accentColor = new THREE.Color(hex);
      const trackM = <T extends { dispose: () => void }>(r: T): T => {
        markerDisposables.push(r);
        return r;
      };

      // Center scanner beacon (user GPS / Chennai Madipakkam)
      const centerPos = latLonToVec3(cLat, cLon, EARTH_RADIUS + 0.015, _tmpVecA.clone());
      const centerDotGeo = trackM(new THREE.SphereGeometry(0.022, 12, 12));
      const centerDotMat = trackM(new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const centerDot = new THREE.Mesh(centerDotGeo, centerDotMat);
      centerDot.position.copy(centerPos);
      markersGroup.add(centerDot);

      const ringGeo = trackM(new THREE.RingGeometry(0.032, 0.044, 32));
      const ringMat = trackM(
        new THREE.MeshBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const pulseRing = new THREE.Mesh(ringGeo, ringMat);
      pulseRing.position.copy(centerPos);
      pulseRing.lookAt(centerPos.clone().multiplyScalar(2));
      markersGroup.add(pulseRing);
      pulseMeshes.push({ mesh: pulseRing, phase: 0, baseScale: 1.0 });

      // Live aircraft markers + great-circle flight trajectory arcs
      const markerGeo = trackM(new THREE.OctahedronGeometry(0.017, 0));
      fList.forEach((flight, idx) => {
        const isSelected = flight.icao24 === selIcao;
        const altScale = EARTH_RADIUS + 0.024 + Math.min(0.08, (flight.altitudeM / 13000) * 0.065);
        const fPos = latLonToVec3(flight.latitude, flight.longitude, altScale, new THREE.Vector3());

        const fMat = trackM(
          new THREE.MeshBasicMaterial({
            color: isSelected ? 0xfde047 : accentColor,
          })
        );
        const m = new THREE.Mesh(markerGeo, fMat);
        m.position.copy(fPos);
        m.scale.setScalar(isSelected ? 1.55 : 1.0);
        markersGroup.add(m);
        if (isSelected) {
          pulseMeshes.push({ mesh: m, phase: idx * 0.7, baseScale: 1.45 });
        }

        // Trajectory arc from radar center to aircraft (or heading preview)
        const mid = centerPos.clone().add(fPos).multiplyScalar(0.5);
        mid.normalize().multiplyScalar(EARTH_RADIUS + 0.095 + (isSelected ? 0.05 : 0.015));
        const arcCurve = new THREE.QuadraticBezierCurve3(centerPos.clone(), mid, fPos);
        const arcPts = arcCurve.getPoints(22);
        const arcGeo = trackM(new THREE.BufferGeometry().setFromPoints(arcPts));
        const arcMat = trackM(
          new THREE.LineBasicMaterial({
            color: isSelected ? 0xfde047 : accentColor,
            transparent: true,
            opacity: isSelected ? 0.92 : 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        markersGroup.add(new THREE.Line(arcGeo, arcMat));

        // Forward heading vector line
        const radHead = THREE.MathUtils.degToRad(flight.headingDeg);
        const dstLat = flight.latitude + Math.cos(radHead) * 1.4;
        const dstLon = flight.longitude + Math.sin(radHead) * 1.4;
        const dstPos = latLonToVec3(dstLat, dstLon, altScale, _tmpVecB.clone());
        const hdGeo = trackM(new THREE.BufferGeometry().setFromPoints([fPos, dstPos]));
        const hdMat = trackM(
          new THREE.LineBasicMaterial({
            color: isSelected ? 0xffffff : accentColor,
            transparent: true,
            opacity: isSelected ? 0.85 : 0.45,
          })
        );
        markersGroup.add(new THREE.Line(hdGeo, hdMat));
      });

      // Indian Railways route stations & glowing corridor line
      if (route && route.stations.length > 0) {
        const stationVecs: THREE.Vector3[] = [];
        const stGeo = trackM(new THREE.SphereGeometry(0.015, 10, 10));
        route.stations.forEach((st, idx) => {
          const sPos = latLonToVec3(st.latitude, st.longitude, EARTH_RADIUS + 0.018, new THREE.Vector3());
          stationVecs.push(sPos);
          const isSel = st.code === selCode;
          const sMat = trackM(
            new THREE.MeshBasicMaterial({
              color: isSel ? 0xfde047 : idx === 0 || idx === route.stations.length - 1 ? 0xffffff : 0x38bdf8,
            })
          );
          const sMesh = new THREE.Mesh(stGeo, sMat);
          sMesh.position.copy(sPos);
          sMesh.scale.setScalar(isSel ? 1.65 : 1.0);
          markersGroup.add(sMesh);
          if (isSel) {
            pulseMeshes.push({ mesh: sMesh, phase: 0.4, baseScale: 1.5 });
          }
        });

        if (stationVecs.length >= 2) {
          const arcVerts: THREE.Vector3[] = [];
          for (let i = 0; i < stationVecs.length - 1; i++) {
            const a = stationVecs[i];
            const b = stationVecs[i + 1];
            const mid = a.clone().add(b).multiplyScalar(0.5);
            mid.normalize().multiplyScalar(EARTH_RADIUS + 0.028);
            const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
            arcVerts.push(...curve.getPoints(10));
          }
          const railGeo = trackM(new THREE.BufferGeometry().setFromPoints(arcVerts));
          const railMat = trackM(
            new THREE.LineBasicMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.92,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          markersGroup.add(new THREE.Line(railGeo, railMat));
        }
      }
    };

    const applyTheme = (hex: string) => {
      _tmpColor.set(hex);
      const nextTex = createProceduralEarthTexture(hex);
      nextTex.anisotropy = maxAniso;
      earthMat.map = nextTex;
      earthMat.needsUpdate = true;
      earthTex.dispose();
      earthTex = nextTex;
      gridMat.color.copy(_tmpColor);
      atmoMat.uniforms.uColor.value.copy(_tmpColor);
      sweepRingMat.color.copy(_tmpColor);
      rebuildMarkers();
    };

    rebuildMarkersRef.current = rebuildMarkers;
    applyThemeRef.current = applyTheme;
    rebuildMarkers();

    // Pointer drag orbit + scroll zoom
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    const domEl = renderer.domElement;

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      targetRotRef.current = null; // user takes over smoothly
      lastX = e.clientX;
      lastY = e.clientY;
      domEl.setPointerCapture?.(e.pointerId);
      domEl.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      yaw += dx * 0.007;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.006, -1.25, 1.25);
    };
    const onUp = (e: PointerEvent) => {
      isDragging = false;
      try {
        domEl.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore
      }
      domEl.style.cursor = 'grab';
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetCamDist = THREE.MathUtils.clamp(targetCamDist + e.deltaY * 0.003, 1.65, 4.8);
    };

    domEl.addEventListener('pointerdown', onDown);
    domEl.addEventListener('pointermove', onMove);
    domEl.addEventListener('pointerup', onUp);
    domEl.addEventListener('pointercancel', onUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (targetRotRef.current) {
        const tgt = targetRotRef.current;
        yaw = THREE.MathUtils.damp(yaw, tgt.yaw, 4.5, dt);
        pitch = THREE.MathUtils.damp(pitch, tgt.pitch, 4.5, dt);
        if (tgt.dist !== undefined) {
          targetCamDist = tgt.dist;
        }
        if (Math.abs(yaw - tgt.yaw) < 0.006 && Math.abs(pitch - tgt.pitch) < 0.006) {
          targetRotRef.current = null;
        }
      } else if (!isDragging) {
        // Gentle idle orbital drift
        yaw += dt * 0.055;
      }

      globeGroup.rotation.set(pitch, yaw, 0);
      sweepRing.rotation.z += dt * 0.45;
      camDist = THREE.MathUtils.damp(camDist, targetCamDist, 6.0, dt);
      camera.position.z = camDist;

      for (let i = 0; i < pulseMeshes.length; i++) {
        const item = pulseMeshes[i];
        const wave = 1.0 + 0.35 * Math.sin(elapsed * 3.4 + item.phase);
        item.mesh.scale.setScalar(item.baseScale * wave);
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(() => tick(performance.now()));
      else frameId = requestAnimationFrame(tick);
    };

    const ro = new ResizeObserver(() => {
      if (disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    ro.observe(container);

    tick(performance.now());

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      domEl.removeEventListener('pointerdown', onDown);
      domEl.removeEventListener('pointermove', onMove);
      domEl.removeEventListener('pointerup', onUp);
      domEl.removeEventListener('pointercancel', onUp);
      domEl.removeEventListener('wheel', onWheel);
      clearMarkers();
      earthTex.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) container.removeChild(domEl);
      rebuildMarkersRef.current = null;
      applyThemeRef.current = null;
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={`w-full h-full relative select-none ${className}`}
      aria-label="Interactive 3D Earth Globe Radar displaying live aircraft trajectories and train stations"
    />
  );
}
