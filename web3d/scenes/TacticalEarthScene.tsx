import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, ThreeEvent } from '@react-three/fiber';
import { Float, useTexture, Stars } from '@react-three/drei';
import * as THREE from 'three';
import {
  BULLION_HUBS,
  BullionHub,
  earthStore,
  getEarthHooks,
  getNormalizedCursor,
} from '../bridge';
import { StudioEnvironment } from '../components/StudioEnvironment';
import { StudioPostProcessing } from '../components/StudioPostProcessing';
import { useSceneVisibility } from '../hooks/useVisibility';

const EARTH_RADIUS = 10;
const DEFAULT_EARTH_ZOOM = 28.5;

const CORRIDORS: [number, number, string][] = [
  [0, 1, '#f5c542'],
  [0, 2, '#f5c542'],
  [2, 5, '#00f0ff'],
  [5, 4, '#f5c542'],
  [4, 3, '#10b981'],
  [0, 6, '#00f0ff'],
  [1, 3, '#f5c542'],
];

function latLonToVector3(lat: number, lon: number, r: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -r * Math.sin(phi) * Math.cos(theta);
  const y = r * Math.cos(phi);
  const z = r * Math.sin(phi) * Math.sin(theta);
  return new THREE.Vector3(x, y, z);
}

/**
 * Inverts a greyscale water specular mask (white=water, black=land)
 * into a physically accurate PBR roughness map (low roughness=water, high roughness=land).
 */
function buildOceanRoughnessTexture(specTex: THREE.Texture): THREE.CanvasTexture | null {
  const img = specTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap | undefined;
  if (!img || !img.width || !img.height) return null;

  const w = Math.min(1024, img.width);
  const h = Math.min(512, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;

  for (let i = 0; i < d.length; i += 4) {
    const waterWeight = d[i] / 255; // 1 = ocean, 0 = land
    // Ocean roughness ~0.18 (glossy HDRI shimmer), Land roughness ~0.88 (matte terrain)
    const rough = Math.round((0.88 - waterWeight * 0.70) * 255);
    d[i] = rough;
    d[i + 1] = rough;
    d[i + 2] = rough;
  }
  ctx.putImageData(imageData, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const ATMOS_VERTEX = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vPosition = (modelViewMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ATMOS_FRAGMENT = `
  varying vec3 vNormal;
  varying vec3 vPosition;
  void main() {
    vec3 viewDir = normalize(-vPosition);
    // BackSide normal points outward; -dot(vNormal, viewDir) is 0.0 at sphere silhouette and >0 inward
    float edgeDot = clamp(-dot(vNormal, viewDir), 0.0, 1.0);
    float innerFade = smoothstep(0.0, 0.42, edgeDot);
    float rimCurve = pow(1.0 - edgeDot, 3.2);
    float alpha = innerFade * rimCurve * 0.95;
    vec3 glowColor = mix(vec3(0.08, 0.72, 1.0), vec3(0.96, 0.77, 0.26), 0.16);
    gl_FragColor = vec4(glowColor * 1.1, alpha);
  }
`;

interface EarthMotionState {
  isDragging: boolean;
  lastX: number;
  lastY: number;
  dragDeltaX: number;
  dragDeltaY: number;
  velX: number;
  velY: number;
  targetZoom: number;
  flyAnim: {
    active: boolean;
    step: number;
    startX: number;
    startY: number;
    startZoom: number;
    destX: number;
    destY: number;
    destZoom: number;
  };
}

const EarthSurfaceMeshes: React.FC<{
  motionRef: React.MutableRefObject<EarthMotionState>;
}> = ({ motionRef }) => {
  const earthMeshRef = useRef<THREE.Mesh>(null);
  const earthMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const ambLightRef = useRef<THREE.AmbientLight>(null);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const photonRefs = useRef<(THREE.Mesh | null)[]>([]);
  const hoveredHubRef = useRef<string | null>(null);
  const [viewMode, setViewMode] = useState<'satellite' | 'night'>(() => earthStore.get().viewMode);
  const autoRotateRef = useRef<boolean>(earthStore.get().autoRotate);

  const [dayTex, normalTex, specularTex, nightTex, cloudsTex] = useTexture([
    './assets/earth_atmos.jpg',
    './assets/earth_normal.jpg',
    './assets/earth_specular.jpg',
    './assets/earth_night.jpg',
    './assets/earth_clouds.png',
  ]);

  const oceanRoughnessTex = useMemo(() => buildOceanRoughnessTexture(specularTex), [specularTex]);

  useEffect(() => {
    dayTex.colorSpace = THREE.SRGBColorSpace;
    nightTex.colorSpace = THREE.SRGBColorSpace;
    cloudsTex.colorSpace = THREE.SRGBColorSpace;
    dayTex.needsUpdate = true;
    nightTex.needsUpdate = true;
    cloudsTex.needsUpdate = true;
  }, [dayTex, nightTex, cloudsTex]);

  useEffect(() => {
    return () => {
      oceanRoughnessTex?.dispose();
    };
  }, [oceanRoughnessTex]);

  useEffect(() => {
    return earthStore.subscribe((next) => {
      autoRotateRef.current = next.autoRotate;
      setViewMode((prev) => (prev !== next.viewMode ? next.viewMode : prev));
    });
  }, []);

  const normalScale = useMemo(() => new THREE.Vector2(0.85, 0.85), []);

  const hubItems = useMemo(() => {
    const upVec = new THREE.Vector3(0, 1, 0);
    const zVec = new THREE.Vector3(0, 0, 1);
    return BULLION_HUBS.map((hub) => {
      const pos = latLonToVector3(hub.lat, hub.lon, EARTH_RADIUS);
      const normal = pos.clone().normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(zVec, normal);
      const pillarQuat = new THREE.Quaternion().setFromUnitVectors(upVec, normal);
      return {
        hub,
        ringPos: pos.clone().multiplyScalar(1.004),
        beaconPos: pos.clone().multiplyScalar(1.018),
        pillarPos: pos.clone().multiplyScalar(1.095),
        hitPos: pos.clone().multiplyScalar(1.022),
        quat,
        pillarQuat,
      };
    });
  }, []);

  const corridorData = useMemo(() => {
    return CORRIDORS.map(([fromIdx, toIdx, colorHex], idx) => {
      const hubA = BULLION_HUBS[fromIdx];
      const hubB = BULLION_HUBS[toIdx];
      const pA = latLonToVector3(hubA.lat, hubA.lon, EARTH_RADIUS + 0.02);
      const pB = latLonToVector3(hubB.lat, hubB.lon, EARTH_RADIUS + 0.02);
      const dist = pA.distanceTo(pB);
      const mid = pA.clone().add(pB).multiplyScalar(0.5);
      const alt = EARTH_RADIUS + Math.max(1.6, dist * 0.24);
      const apex = mid.normalize().multiplyScalar(alt);
      const curve = new THREE.QuadraticBezierCurve3(pA, apex, pB);
      const tubeGeo = new THREE.TubeGeometry(curve, 44, 0.024, 6, false);
      return {
        curve,
        tubeGeo,
        colorHex,
        phase: (idx * 0.17) % 1,
        speed: 0.28 + (idx % 3) * 0.07,
      };
    });
  }, []);

  useEffect(() => {
    if (earthMeshRef.current) {
      earthMeshRef.current.rotation.set(0.35, -1.57, 0);
    }
    return () => {
      corridorData.forEach((c) => c.tubeGeo.dispose());
    };
  }, [corridorData]);

  const updateCoordHud = (zoomVal: number, hub: BullionHub) => {
    const coordEl = document.getElementById('canvas-coord-hud');
    if (!coordEl) return;
    const altKm = Math.round((zoomVal - 10) * 35);
    coordEl.textContent = `TARGET: ${hub.name} • ${Math.abs(hub.lat).toFixed(2)}°${
      hub.lat >= 0 ? 'N' : 'S'
    } ${Math.abs(hub.lon).toFixed(2)}°${hub.lon >= 0 ? 'E' : 'W'} • ALT: ${altKm} KM`;
  };

  useEffect(() => {
    updateCoordHud(motionRef.current.targetZoom, earthStore.get().activeHub);
  }, [motionRef]);

  const handleHubClick = (e: ThreeEvent<MouseEvent>, hub: BullionHub) => {
    e.stopPropagation();
    const hooks = getEarthHooks();
    hooks.playSonar?.();
    hooks.speak?.(`Orbiting ${hub.name}. Interbank bullion liquidity cleared.`);
    hooks.onCitySelect?.(hub);
    earthStore.set({ activeHub: hub });
    updateCoordHud(motionRef.current.targetZoom, hub);

    if (earthMeshRef.current) {
      motionRef.current.flyAnim = {
        active: true,
        step: 0,
        startY: earthMeshRef.current.rotation.y,
        startX: earthMeshRef.current.rotation.x,
        startZoom: motionRef.current.targetZoom,
        destY: -((hub.lon - 90) * Math.PI) / 180,
        destX: ((hub.lat * Math.PI) / 180) * 0.45,
        destZoom: 21.0,
      };
    }
  };

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const damp = 1 - Math.exp(-5.0 * dt);
    const t = clock.getElapsedTime();
    const m = motionRef.current;
    const cursor = getNormalizedCursor();

    if (earthMeshRef.current) {
      if (m.flyAnim.active) {
        m.flyAnim.step = Math.min(1, m.flyAnim.step + dt * 1.8);
        const ease = Math.sin((m.flyAnim.step * Math.PI) / 2);
        earthMeshRef.current.rotation.y =
          m.flyAnim.startY + (m.flyAnim.destY - m.flyAnim.startY) * ease;
        earthMeshRef.current.rotation.x =
          m.flyAnim.startX + (m.flyAnim.destX - m.flyAnim.startX) * ease;
        m.targetZoom =
          m.flyAnim.startZoom + (m.flyAnim.destZoom - m.flyAnim.startZoom) * ease;
        if (m.flyAnim.step >= 1) {
          m.flyAnim.active = false;
        }
        updateCoordHud(m.targetZoom, earthStore.get().activeHub);
      } else if (m.isDragging) {
        earthMeshRef.current.rotation.y += m.dragDeltaX;
        earthMeshRef.current.rotation.x = Math.max(
          -1.1,
          Math.min(1.1, earthMeshRef.current.rotation.x + m.dragDeltaY)
        );
        m.dragDeltaX = 0;
        m.dragDeltaY = 0;
        updateCoordHud(m.targetZoom, earthStore.get().activeHub);
      } else {
        if (autoRotateRef.current) {
          earthMeshRef.current.rotation.y += 0.11 * dt;
        } else {
          earthMeshRef.current.rotation.y += m.velY;
          earthMeshRef.current.rotation.x = Math.max(
            -1.1,
            Math.min(1.1, earthMeshRef.current.rotation.x + m.velX)
          );
          m.velY *= 0.94;
          m.velX *= 0.94;
        }
      }
    }

    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += 0.038 * dt;
    }

    // Subtle mouse-parallax camera drift around Earth orbit using THREE.MathUtils.lerp
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, cursor.x * 1.15, damp);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, 3 + cursor.y * 0.75, damp);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, m.targetZoom, damp);
    camera.lookAt(0, 0, 0);

    ringRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const scale = 1.0 + (Math.sin(t * 2.8 + idx * 0.8) * 0.5 + 0.5) * 0.45;
      mesh.scale.set(scale, scale, 1);
    });

    corridorData.forEach((corridor, idx) => {
      const photon = photonRefs.current[idx];
      if (!photon) return;
      const progress = (t * corridor.speed + corridor.phase) % 1.0;
      photon.position.copy(corridor.curve.getPoint(progress));
    });
  });

  const isNight = viewMode === 'night';

  useEffect(() => {
    if (earthMatRef.current) {
      earthMatRef.current.needsUpdate = true;
    }
    if (dirLightRef.current) {
      dirLightRef.current.intensity = isNight ? 0.35 : 1.5;
    }
    if (ambLightRef.current) {
      ambLightRef.current.intensity = isNight ? 0.8 : 0.45;
    }
  }, [isNight]);

  return (
    <group>
      <directionalLight ref={dirLightRef} position={[-35, 16, 25]} color="#fff8e8" intensity={1.5} />
      <ambientLight ref={ambLightRef} color="#162238" intensity={0.45} />

      {/* 1. Physical Earth Sphere with Inverted PBR Ocean Roughness & Ocean Clearcoat Mask */}
      <mesh ref={earthMeshRef}>
        <sphereGeometry args={[EARTH_RADIUS, 64, 64]} />
        <meshPhysicalMaterial
          ref={earthMatRef}
          map={isNight ? nightTex : dayTex}
          normalMap={normalTex}
          normalScale={normalScale}
          roughnessMap={oceanRoughnessTex || undefined}
          roughness={isNight ? 0.95 : 1.0}
          metalness={isNight ? 0.12 : 0.14}
          clearcoatMap={specularTex}
          clearcoat={isNight ? 0.35 : 0.82}
          clearcoatRoughness={0.14}
          envMapIntensity={isNight ? 0.48 : 0.95}
          emissive={isNight ? '#ffda85' : '#000000'}
          emissiveMap={isNight ? nightTex : null}
          emissiveIntensity={isNight ? 1.45 : 0}
        />

        {/* Financial Hub Pins & Beacons */}
        {hubItems.map((item, idx) => (
          <group key={item.hub.name}>
            <mesh
              ref={(el) => {
                ringRefs.current[idx] = el;
              }}
              position={item.ringPos}
              quaternion={item.quat}
            >
              <ringGeometry args={[0.11, 0.31, 32]} />
              <meshPhysicalMaterial
                color={item.hub.color}
                emissive={item.hub.color}
                emissiveIntensity={1.45}
                toneMapped={false}
                side={THREE.DoubleSide}
                transparent
                opacity={0.88}
                roughness={0.2}
                metalness={0.1}
              />
            </mesh>

            <mesh position={item.beaconPos}>
              <sphereGeometry args={[0.12, 16, 16]} />
              <meshPhysicalMaterial
                color="#ffffff"
                emissive={item.hub.color}
                emissiveIntensity={2.1}
                toneMapped={false}
                roughness={0.1}
                metalness={0.1}
              />
            </mesh>

            <mesh position={item.pillarPos} quaternion={item.pillarQuat}>
              <cylinderGeometry args={[0.016, 0.026, 1.75, 8]} />
              <meshPhysicalMaterial
                color={item.hub.color}
                emissive={item.hub.color}
                emissiveIntensity={1.65}
                toneMapped={false}
                transparent
                opacity={0.85}
                roughness={0.2}
                metalness={0.2}
              />
            </mesh>

            <mesh
              position={item.hitPos}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
                if (hoveredHubRef.current !== item.hub.name) {
                  hoveredHubRef.current = item.hub.name;
                  getEarthHooks().playClick?.();
                }
              }}
              onPointerOut={() => {
                document.body.style.cursor = 'default';
                hoveredHubRef.current = null;
              }}
              onClick={(e) => handleHubClick(e, item.hub)}
            >
              <sphereGeometry args={[0.8, 10, 10]} />
              <meshPhysicalMaterial visible={false} />
            </mesh>
          </group>
        ))}

        {/* Transcontinental 3D Bullion Arbitrage Arcs + Photons */}
        {corridorData.map((c, idx) => (
          <group key={idx}>
            <mesh geometry={c.tubeGeo}>
              <meshPhysicalMaterial
                color={c.colorHex}
                emissive={c.colorHex}
                emissiveIntensity={1.25}
                toneMapped={false}
                roughness={0.2}
                metalness={0.4}
                transparent
                opacity={0.48}
              />
            </mesh>
            <mesh
              ref={(el) => {
                photonRefs.current[idx] = el;
              }}
            >
              <sphereGeometry args={[0.14, 12, 12]} />
              <meshPhysicalMaterial
                color="#ffffff"
                emissive="#00f0ff"
                emissiveIntensity={2.4}
                toneMapped={false}
                roughness={0.1}
                metalness={0.1}
              />
            </mesh>
          </group>
        ))}
      </mesh>

      {/* 2. Physical Cloud Layer */}
      {!isNight && (
        <mesh ref={cloudsRef}>
          <sphereGeometry args={[EARTH_RADIUS * 1.015, 64, 64]} />
          <meshPhysicalMaterial
            map={cloudsTex}
            transparent
            opacity={0.42}
            roughness={0.9}
            metalness={0.0}
            clearcoat={0.1}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* 3. Atmospheric Rim Glow */}
      <mesh>
        <sphereGeometry args={[EARTH_RADIUS * 1.045, 64, 64]} />
        <shaderMaterial
          vertexShader={ATMOS_VERTEX}
          fragmentShader={ATMOS_FRAGMENT}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
          transparent
        />
      </mesh>
    </group>
  );
};

const StaticEarthStudioStage = React.memo(() => (
  <>
    <color attach="background" args={['#02040a']} />
    <StudioEnvironment intensity={0.85} />
    <Stars radius={160} depth={80} count={900} factor={3.2} saturation={0.15} fade speed={0.4} />
    <StudioPostProcessing
      bloomIntensity={0.4}
      luminanceThreshold={1}
      vignetteDarkness={0.68}
      noiseOpacity={0.02}
    />
  </>
));

export const TacticalEarthMount: React.FC<{ container: HTMLElement }> = ({ container }) => {
  const hostRef = useRef<HTMLElement>(container);
  const [isCockpitGlobeTab, setIsCockpitGlobeTab] = useState<boolean>(
    () => earthStore.get().isCockpitGlobeTab
  );
  const { hasActivated, isVisible } = useSceneVisibility(hostRef, isCockpitGlobeTab);

  const motionRef = useRef<EarthMotionState>({
    isDragging: false,
    lastX: 0,
    lastY: 0,
    dragDeltaX: 0,
    dragDeltaY: 0,
    velX: 0,
    velY: 0.002,
    targetZoom: DEFAULT_EARTH_ZOOM,
    flyAnim: {
      active: false,
      step: 0,
      startX: 0,
      startY: 0,
      startZoom: DEFAULT_EARTH_ZOOM,
      destX: 0,
      destY: 0,
      destZoom: 21.0,
    },
  });

  useEffect(() => {
    return earthStore.subscribe((next) => {
      setIsCockpitGlobeTab((prev) => (prev !== next.isCockpitGlobeTab ? next.isCockpitGlobeTab : prev));
    });
  }, []);

  useEffect(() => {
    const start = (x: number, y: number) => {
      motionRef.current.isDragging = true;
      motionRef.current.lastX = x;
      motionRef.current.lastY = y;
      motionRef.current.dragDeltaX = 0;
      motionRef.current.dragDeltaY = 0;
      motionRef.current.velX = 0;
      motionRef.current.velY = 0;
      motionRef.current.flyAnim.active = false;
    };

    const move = (x: number, y: number) => {
      const m = motionRef.current;
      if (!m.isDragging) return;
      const dx = x - m.lastX;
      const dy = y - m.lastY;
      m.dragDeltaX += dx * 0.005;
      m.dragDeltaY += dy * 0.005;
      m.velY = dx * 0.003;
      m.velX = dy * 0.003;
      m.lastX = x;
      m.lastY = y;
    };

    const end = () => {
      motionRef.current.isDragging = false;
    };

    const onMouseDown = (e: MouseEvent) => start(e.clientX, e.clientY);
    const onMouseMove = (e: MouseEvent) => move(e.clientX, e.clientY);
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      motionRef.current.targetZoom = Math.max(
        15.0,
        Math.min(44.0, motionRef.current.targetZoom + e.deltaY * 0.018)
      );
    };

    container.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseup', end);
    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: true });
    container.addEventListener('touchend', end);
    container.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      container.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', end);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', end);
      container.removeEventListener('wheel', onWheel);
    };
  }, [container]);

  if (!hasActivated) return null;

  return (
    <Canvas
      frameloop={isVisible ? 'always' : 'never'}
      dpr={[1, 2]}
      camera={{ position: [0, 3, DEFAULT_EARTH_ZOOM], fov: 45, near: 0.1, far: 1000 }}
      gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }}
      style={{ width: '100%', height: '100%', display: 'block', borderRadius: 'inherit' }}
    >
      <StaticEarthStudioStage />
      <Suspense fallback={null}>
        <Float speed={1.15} rotationIntensity={0.04} floatIntensity={0.28} floatingRange={[-0.18, 0.18]}>
          <EarthSurfaceMeshes motionRef={motionRef} />
        </Float>
      </Suspense>
    </Canvas>
  );
};
