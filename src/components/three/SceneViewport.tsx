import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { LifeDomain, OpportunitySlot, ThemeMode, TimeBlock, UserSettings } from '../../types/models';
import { formatDuration, formatMinutes } from '../../utils/dateUtils';
import {
  buildSpatialCalendarScene,
  buildTimeCityScene,
  type SceneHitData,
} from './sceneBuilders';

export type CameraPreset = 'isometric' | 'top' | 'street';

interface SceneViewportProps {
  mode: 'city' | 'calendar';
  weekStart: string;
  blocks: TimeBlock[];
  opportunities: OpportunitySlot[];
  domains: LifeDomain[];
  settings: UserSettings;
  theme: ThemeMode;
  cameraPreset: CameraPreset;
  cameraTrigger: number;
  selectedId: string | null;
  relatedBlockIds?: Set<string>;
  onSelect: (hit: SceneHitData | null) => void;
}

const CAMERA_PRESETS: Record<'city' | 'calendar', Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }>> = {
  city: {
    isometric: { pos: [17, 15, 19], target: [0, 1.2, 0] },
    top: { pos: [0, 26, 4], target: [0, 0, 0] },
    street: { pos: [0, 4.8, 17], target: [0, 1.8, -2] },
  },
  calendar: {
    isometric: { pos: [13, 18, 17], target: [0, 0.2, 0] },
    top: { pos: [0, 25, 2], target: [0, 0, 0] },
    street: { pos: [0, 9.5, 19], target: [0, 0.3, -1] },
  },
};

export const SceneViewport: React.FC<SceneViewportProps> = ({
  mode,
  weekStart,
  blocks,
  opportunities,
  domains,
  settings,
  theme,
  cameraPreset,
  cameraTrigger,
  selectedId,
  relatedBlockIds,
  onSelect,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const contentGroupRef = useRef<THREE.Group | null>(null);
  const interactablesRef = useRef<THREE.Object3D[]>([]);
  const animatedPadsRef = useRef<THREE.Mesh[]>([]);
  const animatedHazardsRef = useRef<THREE.Mesh[]>([]);
  const targetCameraPosRef = useRef<THREE.Vector3 | null>(null);
  const targetControlsLookRef = useRef<THREE.Vector3 | null>(null);

  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    hit: SceneHitData;
  } | null>(null);

  // Initialize Three.js WebGL context once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 150);
    camera.position.set(17, 15, 19);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 42;
    controls.target.set(0, 1.2, 0);
    controlsRef.current = controls;

    // Cancel camera tween if user manually drags
    const onUserStart = () => {
      targetCameraPosRef.current = null;
      targetControlsLookRef.current = null;
    };
    controls.addEventListener('start', onUserStart);

    // Warm natural studio lighting (sunlight + sky/ground bounce)
    const hemi = new THREE.HemisphereLight(0xfffcf5, 0xd9d0c1, 1.05);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xfff6e8, 1.15);
    dirLight.position.set(16, 26, 14);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0xe0ecff, 0.38);
    fillLight.position.set(-14, 12, -12);
    scene.add(fillLight);

    // Raycaster for hover + click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const getHitAtEvent = (ev: PointerEvent): SceneHitData | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(interactablesRef.current, false);
      if (hits.length > 0 && hits[0].object.userData?.type) {
        return hits[0].object.userData as SceneHitData;
      }
      return null;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const hit = getHitAtEvent(ev);
      const rect = renderer.domElement.getBoundingClientRect();
      if (hit) {
        renderer.domElement.style.cursor = 'pointer';
        setHoverInfo({
          x: ev.clientX - rect.left,
          y: ev.clientY - rect.top,
          hit,
        });
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoverInfo(null);
      }
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return; // drag, not click
      const hit = getHitAtEvent(ev);
      onSelect(hit);
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Animation loop
    let animFrame = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      animFrame = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Pulse opportunity pads gently
      for (let i = 0; i < animatedPadsRef.current.length; i++) {
        const pad = animatedPadsRef.current[i];
        const mat = pad.material as THREE.MeshStandardMaterial;
        mat.opacity = 0.2 + Math.sin(t * 2.4 + i * 0.7) * 0.1;
      }

      // Subtle pulse on wasted hazard blocks
      for (let i = 0; i < animatedHazardsRef.current.length; i++) {
        const haz = animatedHazardsRef.current[i];
        const mat = haz.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = 0.38 + Math.sin(t * 3.2 + i) * 0.14;
      }

      // Smooth camera preset transition
      if (targetCameraPosRef.current && targetControlsLookRef.current) {
        camera.position.lerp(targetCameraPosRef.current, 0.08);
        controls.target.lerp(targetControlsLookRef.current, 0.08);
        if (camera.position.distanceTo(targetCameraPosRef.current) < 0.08) {
          targetCameraPosRef.current = null;
          targetControlsLookRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animFrame);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onUserStart);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild 3D content when data, mode, or theme changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const bgHex = theme === 'dark' ? 0x181b22 : 0xf2f5fa;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.0085);

    if (contentGroupRef.current) {
      scene.remove(contentGroupRef.current);
      contentGroupRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }

    const built =
      mode === 'city'
        ? buildTimeCityScene({ weekStart, blocks, opportunities, domains, settings, theme, selectedId, relatedBlockIds })
        : buildSpatialCalendarScene({ weekStart, blocks, opportunities, domains, settings, theme, selectedId, relatedBlockIds });

    scene.add(built.root);
    contentGroupRef.current = built.root;
    interactablesRef.current = built.interactables;
    animatedPadsRef.current = built.animatedPads;
    animatedHazardsRef.current = built.animatedHazards;
  }, [mode, weekStart, blocks, opportunities, domains, settings, theme, selectedId, relatedBlockIds]);

  // Trigger camera preset animation
  useEffect(() => {
    const preset = CAMERA_PRESETS[mode][cameraPreset];
    targetCameraPosRef.current = new THREE.Vector3(...preset.pos);
    targetControlsLookRef.current = new THREE.Vector3(...preset.target);
  }, [mode, cameraPreset, cameraTrigger]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl">
      <div
        ref={containerRef}
        className="h-full w-full touch-none"
        aria-label="Interactive 3D Schedule Visualization"
      />

      {/* Hover Tooltip */}
      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-20 max-w-xs -translate-x-1/2 -translate-y-full rounded-xl px-3 py-2 text-xs shadow-xl glass-panel-strong"
          style={{ left: hoverInfo.x, top: Math.max(56, hoverInfo.y - 12) }}
        >
          {hoverInfo.hit.type === 'block' && hoverInfo.hit.block && (
            <div>
              <div className="flex items-center gap-1.5 font-semibold">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      hoverInfo.hit.block.kind === 'wasted'
                        ? '#F43F5E'
                        : hoverInfo.hit.domain?.color ?? '#3B82F6',
                  }}
                />
                <span>{hoverInfo.hit.block.title}</span>
              </div>
              <div className="mt-0.5 text-[11px] opacity-75">
                {formatMinutes(hoverInfo.hit.block.actualStartMin ?? hoverInfo.hit.block.plannedStartMin)} –{' '}
                {formatMinutes(hoverInfo.hit.block.actualEndMin ?? hoverInfo.hit.block.plannedEndMin)} ·{' '}
                {hoverInfo.hit.block.kind === 'wasted' ? 'Wasted / Drift' : hoverInfo.hit.domain?.name ?? 'General'}
              </div>
            </div>
          )}
          {hoverInfo.hit.type === 'opportunity' && hoverInfo.hit.slot && (
            <div>
              <div className="flex items-center gap-1.5 font-semibold text-cyan-400">
                <span className="inline-block h-2 w-2 rounded-full bg-cyan-400" />
                <span>Open Opportunity · {formatDuration(hoverInfo.hit.slot.durationMin)}</span>
              </div>
              <div className="mt-0.5 text-[11px] opacity-80">
                {formatMinutes(hoverInfo.hit.slot.startMin)} – {formatMinutes(hoverInfo.hit.slot.endMin)} · Click to fill
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
