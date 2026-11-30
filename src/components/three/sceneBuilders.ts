import * as THREE from 'three';
import { getEffectiveInterval, isWastedBlock } from '../../engine/timeAudit';
import type { LifeDomain, OpportunitySlot, ThemeMode, TimeBlock, UserSettings } from '../../types/models';
import { formatShortDay, getCurrentMinutesOfDay, getWeekDates, toDateKey } from '../../utils/dateUtils';

export interface SceneHitData {
  type: 'block' | 'opportunity';
  block?: TimeBlock;
  slot?: OpportunitySlot;
  domain?: LifeDomain;
}

export interface BuiltSceneArtifacts {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  animatedPads: THREE.Mesh[];
  animatedHazards: THREE.Mesh[];
}

function makeTextSprite(text: string, color: string, scaleX = 2.4, scaleY = 0.65): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '600 30px "Space Grotesk", Inter, sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(scaleX, scaleY, 1);
  return sprite;
}

/**
 * 3D TIME-CITY SKYLINE BUILDER
 * Days are luminous avenues along X; hours flow along Z.
 * Productive blocks rise as beveled glass towers; wasted blocks appear as coral hazard prisms;
 * open opportunity windows glow as pulsing cyan blueprint pads.
 */
export function buildTimeCityScene(opts: {
  weekStart: string;
  blocks: TimeBlock[];
  opportunities: OpportunitySlot[];
  domains: LifeDomain[];
  settings: UserSettings;
  theme: ThemeMode;
  selectedId?: string | null;
}): BuiltSceneArtifacts {
  const { weekStart, blocks, opportunities, domains, settings, theme, selectedId } = opts;
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const animatedPads: THREE.Mesh[] = [];
  const animatedHazards: THREE.Mesh[] = [];

  const dates = getWeekDates(weekStart);
  const todayKey = toDateKey(new Date());
  const domainMap = new Map(domains.map((d) => [d.id, d]));

  const startMin = settings.dayStartHour * 60;
  const endMin = Math.max(startMin + 60, settings.dayEndHour * 60);
  const spanMin = endMin - startMin;

  const daySpacing = 3.2;
  const avenueLength = 18;
  const totalWidth = (dates.length - 1) * daySpacing + 4.4;
  const totalDepth = avenueLength + 4;

  const isDark = theme === 'dark';

  // Sleek base foundation deck
  const baseGeo = new THREE.BoxGeometry(totalWidth, 0.35, totalDepth);
  const baseMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x0d1424 : 0xe2e8f0,
    roughness: 0.6,
    metalness: 0.25,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.set(0, -0.18, 0);
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  // Subtle architectural grid on top of base
  const gridHelper = new THREE.GridHelper(
    Math.max(totalWidth, totalDepth),
    24,
    isDark ? 0x1e3a5f : 0x94a3b8,
    isDark ? 0x132038 : 0xcbd5e1,
  );
  gridHelper.position.y = 0.01;
  root.add(gridHelper);

  const labelColor = isDark ? '#cbd5e1' : '#334155';
  const todayAccent = '#38bdf8';

  const mapMinToZ = (minute: number) => {
    const ratio = (minute - startMin) / spanMin;
    return -avenueLength / 2 + ratio * avenueLength;
  };

  // Hour tick markers along left edge
  for (let h = settings.dayStartHour; h <= settings.dayEndHour; h += 2) {
    const z = mapMinToZ(h * 60);
    const label = makeTextSprite(`${String(h).padStart(2, '0')}:00`, labelColor, 1.9, 0.52);
    label.position.set(-totalWidth / 2 - 1.1, 0.35, z);
    root.add(label);
  }

  // Day avenues
  dates.forEach((dateKey, dayIdx) => {
    const x = (dayIdx - 3) * daySpacing;
    const isToday = dateKey === todayKey;

    const stripGeo = new THREE.BoxGeometry(2.15, 0.06, avenueLength + 0.4);
    const stripMat = new THREE.MeshStandardMaterial({
      color: isToday ? (isDark ? 0x172554 : 0xdbeafe) : isDark ? 0x111a2e : 0xf1f5f9,
      roughness: 0.5,
      metalness: 0.2,
      emissive: isToday ? new THREE.Color(0x1d4ed8) : new THREE.Color(0x000000),
      emissiveIntensity: isToday ? 0.22 : 0,
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(x, 0.03, 0);
    strip.receiveShadow = true;
    root.add(strip);

    // Day label sprite at front of avenue
    const dayInfo = formatShortDay(dateKey);
    const sprite = makeTextSprite(dayInfo.label, isToday ? todayAccent : labelColor, 2.3, 0.65);
    sprite.position.set(x, 0.5, avenueLength / 2 + 1.3);
    root.add(sprite);
  });

  // Render Opportunity Pads (Pulsing Cyan Holographic Blueprints)
  for (const slot of opportunities) {
    const dayIdx = dates.indexOf(slot.date);
    if (dayIdx === -1) continue;
    const x = (dayIdx - 3) * daySpacing;
    const z1 = mapMinToZ(Math.max(startMin, slot.startMin));
    const z2 = mapMinToZ(Math.min(endMin, slot.endMin));
    const segLen = Math.max(0.45, z2 - z1 - 0.14);
    const zCenter = (z1 + z2) / 2;

    const padGeo = new THREE.BoxGeometry(1.75, 0.12, segLen);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: selectedId === slot.id ? 0.95 : 0.45,
      transparent: true,
      opacity: selectedId === slot.id ? 0.55 : 0.28,
      roughness: 0.2,
    });
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(x, 0.12, zCenter);
    padMesh.userData = { type: 'opportunity', slot } satisfies SceneHitData;
    root.add(padMesh);
    interactables.push(padMesh);
    animatedPads.push(padMesh);

    // Glowing wireframe outline for blueprint feel
    const edges = new THREE.EdgesGeometry(padGeo);
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 }),
    );
    line.position.copy(padMesh.position);
    root.add(line);
  }

  // Render Time Blocks as 3D Towers or Wasted Hazard Prisms
  for (const block of blocks) {
    const dayIdx = dates.indexOf(block.date);
    if (dayIdx === -1 || block.reviewStatus === 'missed') continue;

    const eff = getEffectiveInterval(block);
    const durationMin = Math.max(15, eff.end - eff.start);
    const x = (dayIdx - 3) * daySpacing;
    const z1 = mapMinToZ(Math.max(startMin, eff.start));
    const z2 = mapMinToZ(Math.min(endMin, eff.end));
    const depth = Math.max(0.5, z2 - z1 - 0.12);
    const zCenter = (z1 + z2) / 2;

    const domain = domainMap.get(block.domainId);
    const wasted = isWastedBlock(block);
    const isSelected = selectedId === block.id;

    // Height scales dramatically with duration (30m -> ~0.85, 3h -> ~4.8)
    const height = Math.min(6.4, Math.max(0.6, (durationMin / 60) * 1.65));

    if (wasted) {
      // Fractured / warning coral hazard prism
      const geo = new THREE.BoxGeometry(1.5, height * 0.82, depth);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: isSelected ? 0.85 : 0.42,
        transparent: true,
        opacity: 0.78,
        roughness: 0.35,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.06 + (height * 0.82) / 2, zCenter);
      mesh.rotation.y = 0.06; // subtle skew signals drift/chaos
      mesh.castShadow = true;
      mesh.userData = { type: 'block', block, domain } satisfies SceneHitData;
      root.add(mesh);
      interactables.push(mesh);
      animatedHazards.push(mesh);

      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.85 }),
      );
      wire.position.copy(mesh.position);
      wire.rotation.copy(mesh.rotation);
      root.add(wire);
    } else {
      const hexColor = block.kind === 'break' ? '#64748b' : (domain?.color ?? '#3B82F6');
      const colorObj = new THREE.Color(hexColor);

      const towerGeo = new THREE.BoxGeometry(1.62, height, depth);
      const towerMat = new THREE.MeshPhysicalMaterial({
        color: colorObj,
        emissive: colorObj,
        emissiveIntensity: isSelected ? 0.55 : isDark ? 0.22 : 0.08,
        roughness: 0.18,
        metalness: 0.15,
        transmission: isDark ? 0.18 : 0.08,
        transparent: true,
        opacity: 0.92,
      });
      const tower = new THREE.Mesh(towerGeo, towerMat);
      tower.position.set(x, 0.06 + height / 2, zCenter);
      tower.castShadow = true;
      tower.receiveShadow = true;
      tower.userData = { type: 'block', block, domain } satisfies SceneHitData;
      root.add(tower);
      interactables.push(tower);

      // Luminous top roof cap
      const capGeo = new THREE.BoxGeometry(1.66, 0.09, depth + 0.04);
      const capMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: colorObj,
        emissiveIntensity: isSelected ? 1.4 : 0.9,
        roughness: 0.1,
      });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(x, 0.06 + height + 0.04, zCenter);
      root.add(cap);
    }
  }

  return { root, interactables, animatedPads, animatedHazards };
}

/**
 * 3D SPATIAL CALENDAR BUILDER
 * Elevated translucent glass schedule grid (Days x Hours) with floating task slabs,
 * a live "Now" laser plane, and clickable cyan opportunity windows.
 */
export function buildSpatialCalendarScene(opts: {
  weekStart: string;
  blocks: TimeBlock[];
  opportunities: OpportunitySlot[];
  domains: LifeDomain[];
  settings: UserSettings;
  theme: ThemeMode;
  selectedId?: string | null;
}): BuiltSceneArtifacts {
  const { weekStart, blocks, opportunities, domains, settings, theme, selectedId } = opts;
  const root = new THREE.Group();
  const interactables: THREE.Object3D[] = [];
  const animatedPads: THREE.Mesh[] = [];
  const animatedHazards: THREE.Mesh[] = [];

  const dates = getWeekDates(weekStart);
  const todayKey = toDateKey(new Date());
  const domainMap = new Map(domains.map((d) => [d.id, d]));

  const startMin = settings.dayStartHour * 60;
  const endMin = Math.max(startMin + 60, settings.dayEndHour * 60);
  const spanMin = endMin - startMin;

  const colW = 3.1;
  const boardW = dates.length * colW + 1.2;
  const boardD = 18;
  const isDark = theme === 'dark';

  // Floating frosted glass calendar board
  const boardGeo = new THREE.BoxGeometry(boardW, 0.16, boardD);
  const boardMat = new THREE.MeshPhysicalMaterial({
    color: isDark ? 0x0f172a : 0xf8fafc,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: isDark ? 0.84 : 0.92,
  });
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.position.set(0, 0, 0);
  board.receiveShadow = true;
  root.add(board);

  // Subtle glowing board border
  const borderEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(boardGeo),
    new THREE.LineBasicMaterial({ color: isDark ? 0x38bdf8 : 0x64748b, transparent: true, opacity: 0.35 }),
  );
  root.add(borderEdges);

  const mapMinToZ = (minute: number) => {
    const ratio = (minute - startMin) / spanMin;
    return -boardD / 2 + 0.6 + ratio * (boardD - 1.2);
  };

  const lineMat = new THREE.LineBasicMaterial({
    color: isDark ? 0x334155 : 0xcbd5e1,
    transparent: true,
    opacity: 0.55,
  });

  // Hour horizontal lines + labels
  const labelColor = isDark ? '#cbd5e1' : '#334155';
  for (let h = settings.dayStartHour; h <= settings.dayEndHour; h++) {
    const z = mapMinToZ(h * 60);
    const pts = [new THREE.Vector3(-boardW / 2 + 0.4, 0.1, z), new THREE.Vector3(boardW / 2 - 0.4, 0.1, z)];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));

    if ((h - settings.dayStartHour) % 2 === 0) {
      const lbl = makeTextSprite(`${String(h).padStart(2, '0')}:00`, labelColor, 1.85, 0.5);
      lbl.position.set(-boardW / 2 - 1.1, 0.25, z);
      root.add(lbl);
    }
  }

  // Day column dividers + headers
  dates.forEach((dateKey, idx) => {
    const x = (idx - 3) * colW;
    const isToday = dateKey === todayKey;

    const divX = x - colW / 2;
    const pts = [
      new THREE.Vector3(divX, 0.1, -boardD / 2 + 0.4),
      new THREE.Vector3(divX, 0.1, boardD / 2 - 0.4),
    ];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));

    const info = formatShortDay(dateKey);
    const header = makeTextSprite(info.label, isToday ? '#38bdf8' : labelColor, 2.2, 0.62);
    header.position.set(x, 0.4, -boardD / 2 - 0.85);
    root.add(header);

    // Glowing "Now" laser bar on today's column
    if (isToday) {
      const nowMin = getCurrentMinutesOfDay();
      if (nowMin >= startMin && nowMin <= endMin) {
        const zNow = mapMinToZ(nowMin);
        const laserGeo = new THREE.BoxGeometry(colW - 0.25, 0.08, 0.09);
        const laserMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x38bdf8,
          emissiveIntensity: 1.8,
        });
        const laser = new THREE.Mesh(laserGeo, laserMat);
        laser.position.set(x, 0.55, zNow);
        root.add(laser);
      }
    }
  });

  // Opportunity slots as glowing recessed cyan pads
  for (const slot of opportunities) {
    const dayIdx = dates.indexOf(slot.date);
    if (dayIdx === -1) continue;
    const x = (dayIdx - 3) * colW;
    const z1 = mapMinToZ(Math.max(startMin, slot.startMin));
    const z2 = mapMinToZ(Math.min(endMin, slot.endMin));
    const len = Math.max(0.35, z2 - z1 - 0.12);

    const padGeo = new THREE.BoxGeometry(colW - 0.45, 0.08, len);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: selectedId === slot.id ? 0.9 : 0.35,
      transparent: true,
      opacity: 0.22,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, 0.14, (z1 + z2) / 2);
    pad.userData = { type: 'opportunity', slot } satisfies SceneHitData;
    root.add(pad);
    interactables.push(pad);
    animatedPads.push(pad);
  }

  // Elevated 3D floating schedule cards
  for (const block of blocks) {
    const dayIdx = dates.indexOf(block.date);
    if (dayIdx === -1 || block.reviewStatus === 'missed') continue;

    const eff = getEffectiveInterval(block);
    const x = (dayIdx - 3) * colW;
    const z1 = mapMinToZ(Math.max(startMin, eff.start));
    const z2 = mapMinToZ(Math.min(endMin, eff.end));
    const len = Math.max(0.45, z2 - z1 - 0.1);
    const zCenter = (z1 + z2) / 2;

    const domain = domainMap.get(block.domainId);
    const wasted = isWastedBlock(block);
    const isSelected = selectedId === block.id;

    const colorHex = wasted ? '#F43F5E' : block.kind === 'break' ? '#64748b' : (domain?.color ?? '#3B82F6');
    const colorObj = new THREE.Color(colorHex);
    const elevation = isSelected ? 0.85 : wasted ? 0.42 : 0.56;

    const slabGeo = new THREE.BoxGeometry(colW - 0.38, 0.36, len);
    const slabMat = new THREE.MeshPhysicalMaterial({
      color: colorObj,
      emissive: colorObj,
      emissiveIntensity: isSelected ? 0.6 : isDark ? 0.25 : 0.1,
      roughness: 0.2,
      metalness: 0.15,
      transparent: true,
      opacity: 0.92,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.set(x, elevation, zCenter);
    slab.castShadow = true;
    slab.userData = { type: 'block', block, domain } satisfies SceneHitData;
    root.add(slab);
    interactables.push(slab);
    if (wasted) animatedHazards.push(slab);

    // Crisp rim outline
    const rim = new THREE.LineSegments(
      new THREE.EdgesGeometry(slabGeo),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: isSelected ? 0.9 : 0.3 }),
    );
    rim.position.copy(slab.position);
    root.add(rim);
  }

  return { root, interactables, animatedPads, animatedHazards };
}
