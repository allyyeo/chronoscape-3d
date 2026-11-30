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
    ctx.font = '600 28px "Plus Jakarta Sans", Inter, sans-serif';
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

function addCorrelationArcs(
  root: THREE.Group,
  anchors: Array<{ block: TimeBlock; pos: THREE.Vector3 }>,
  colorHex: string,
) {
  if (anchors.length < 2) return;
  const sorted = [...anchors].sort((a, b) => {
    if (a.block.date !== b.block.date) return a.block.date.localeCompare(b.block.date);
    return (a.block.actualStartMin ?? a.block.plannedStartMin) - (b.block.actualStartMin ?? b.block.plannedStartMin);
  });

  const arcColor = new THREE.Color(colorHex);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: arcColor,
    emissive: arcColor,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    transparent: true,
    opacity: 0.85,
  });

  for (let i = 0; i < sorted.length - 1; i++) {
    const p1 = sorted[i].pos;
    const p2 = sorted[i + 1].pos;
    const dist = p1.distanceTo(p2);
    const mid = new THREE.Vector3(
      (p1.x + p2.x) / 2,
      Math.max(p1.y, p2.y) + Math.min(3.2, 0.9 + dist * 0.16),
      (p1.z + p2.z) / 2,
    );
    const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.065, 8, false);
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    root.add(tube);

    // Small glowing node bead at each anchor
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), tubeMat);
    bead.position.copy(p1);
    root.add(bead);
  }
  const lastBead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), tubeMat);
  lastBead.position.copy(sorted[sorted.length - 1].pos);
  root.add(lastBead);
}

/**
 * WARM ARCHITECTURAL 3D TIME-CITY BUILDER
 * Feels like a sunlit architectural maquette: warm stone base, linen avenues,
 * matte ceramic blocks with soft cream roof caps, terracotta drift blocks,
 * and gentle frosted-teal open opportunity tiles.
 */
export function buildTimeCityScene(opts: {
  weekStart: string;
  blocks: TimeBlock[];
  opportunities: OpportunitySlot[];
  domains: LifeDomain[];
  settings: UserSettings;
  theme: ThemeMode;
  selectedId?: string | null;
  relatedBlockIds?: Set<string>;
}): BuiltSceneArtifacts {
  const { weekStart, blocks, opportunities, domains, settings, theme, selectedId, relatedBlockIds } = opts;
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

  // Warm stone / walnut architectural base table
  const baseGeo = new THREE.BoxGeometry(totalWidth, 0.42, totalDepth);
  const baseMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x1e222a : 0xe9e3d8,
    roughness: 0.85,
    metalness: 0.04,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.set(0, -0.21, 0);
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  // Warm subtle floor plinth trim
  const trimGeo = new THREE.BoxGeometry(totalWidth + 0.3, 0.16, totalDepth + 0.3);
  const trimMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x2a2f3a : 0xd8cfc0,
    roughness: 0.9,
    metalness: 0.02,
  });
  const trimMesh = new THREE.Mesh(trimGeo, trimMat);
  trimMesh.position.set(0, -0.44, 0);
  root.add(trimMesh);

  const labelColor = isDark ? '#d6d2c9' : '#4a5568';
  const todayAccent = isDark ? '#e6a15c' : '#2563eb';

  const mapMinToZ = (minute: number) => {
    const ratio = (minute - startMin) / spanMin;
    return -avenueLength / 2 + ratio * avenueLength;
  };

  // Subtle warm horizontal hour guide lines + labels
  const guideMat = new THREE.LineBasicMaterial({
    color: isDark ? 0x353b47 : 0xd0c7b8,
    transparent: true,
    opacity: 0.6,
  });
  for (let h = settings.dayStartHour; h <= settings.dayEndHour; h += 2) {
    const z = mapMinToZ(h * 60);
    const pts = [
      new THREE.Vector3(-totalWidth / 2 + 0.6, 0.02, z),
      new THREE.Vector3(totalWidth / 2 - 0.6, 0.02, z),
    ];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), guideMat));

    const label = makeTextSprite(`${String(h).padStart(2, '0')}:00`, labelColor, 1.85, 0.5);
    label.position.set(-totalWidth / 2 - 1.1, 0.32, z);
    root.add(label);
  }

  // Day avenues (soft warm linen / slate strips)
  dates.forEach((dateKey, dayIdx) => {
    const x = (dayIdx - 3) * daySpacing;
    const isToday = dateKey === todayKey;

    const stripGeo = new THREE.BoxGeometry(2.2, 0.06, avenueLength + 0.4);
    const stripMat = new THREE.MeshStandardMaterial({
      color: isToday ? (isDark ? 0x2c323f : 0xfdf8ef) : isDark ? 0x232730 : 0xf4f0e8,
      roughness: 0.85,
      metalness: 0.02,
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(x, 0.03, 0);
    strip.receiveShadow = true;
    root.add(strip);

    if (isToday) {
      const accentBar = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.07, 0.16),
        new THREE.MeshStandardMaterial({ color: isDark ? 0xe6a15c : 0x3b6fd8, roughness: 0.4 }),
      );
      accentBar.position.set(x, 0.05, avenueLength / 2 + 0.28);
      root.add(accentBar);
    }

    const dayInfo = formatShortDay(dateKey);
    const sprite = makeTextSprite(dayInfo.label, isToday ? todayAccent : labelColor, 2.3, 0.62);
    sprite.position.set(x, 0.48, avenueLength / 2 + 1.35);
    root.add(sprite);
  });

  // Render Opportunity Pads (Gentle frosted teal open tiles)
  for (const slot of opportunities) {
    const dayIdx = dates.indexOf(slot.date);
    if (dayIdx === -1) continue;
    const x = (dayIdx - 3) * daySpacing;
    const z1 = mapMinToZ(Math.max(startMin, slot.startMin));
    const z2 = mapMinToZ(Math.min(endMin, slot.endMin));
    const segLen = Math.max(0.45, z2 - z1 - 0.16);
    const zCenter = (z1 + z2) / 2;

    const padGeo = new THREE.BoxGeometry(1.72, 0.1, segLen);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x2a9db0,
      roughness: 0.55,
      metalness: 0.05,
      transparent: true,
      opacity: selectedId === slot.id ? 0.55 : isDark ? 0.28 : 0.22,
    });
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(x, 0.1, zCenter);
    padMesh.userData = { type: 'opportunity', slot } satisfies SceneHitData;
    root.add(padMesh);
    interactables.push(padMesh);
    animatedPads.push(padMesh);

    const edges = new THREE.EdgesGeometry(padGeo);
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x2a9db0, transparent: true, opacity: 0.65 }),
    );
    line.position.copy(padMesh.position);
    root.add(line);
  }

  const hasCorrelationFocus = Boolean(relatedBlockIds && relatedBlockIds.size > 0);
  const correlationAnchors: Array<{ block: TimeBlock; pos: THREE.Vector3 }> = [];
  let arcColorHex = '#D98A2B';

  // Render Time Blocks as Tactile Matte Architectural Blocks
  for (const block of blocks) {
    const dayIdx = dates.indexOf(block.date);
    if (dayIdx === -1 || block.reviewStatus === 'missed') continue;

    const eff = getEffectiveInterval(block);
    const durationMin = Math.max(15, eff.end - eff.start);
    const x = (dayIdx - 3) * daySpacing;
    const z1 = mapMinToZ(Math.max(startMin, eff.start));
    const z2 = mapMinToZ(Math.min(endMin, eff.end));
    const depth = Math.max(0.5, z2 - z1 - 0.14);
    const zCenter = (z1 + z2) / 2;

    const domain = domainMap.get(block.domainId);
    const wasted = isWastedBlock(block);
    const isSelected = selectedId === block.id;
    const isCorrelated = Boolean(relatedBlockIds?.has(block.id));
    const dimmed = hasCorrelationFocus && !isCorrelated;

    const height = Math.min(5.6, Math.max(0.55, (durationMin / 60) * 1.45));

    if (isSelected) {
      arcColorHex = wasted ? '#D95353' : (domain?.color ?? '#3B6FD8');
    }

    if (wasted) {
      const geo = new THREE.BoxGeometry(1.48, height * 0.78, depth);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xd95353,
        emissive: 0xd95353,
        emissiveIntensity: isSelected ? 0.38 : isCorrelated ? 0.2 : 0.06,
        roughness: 0.65,
        metalness: 0.04,
        transparent: true,
        opacity: dimmed ? 0.22 : 0.9,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.06 + (height * 0.78) / 2, zCenter);
      mesh.rotation.y = 0.04;
      mesh.castShadow = !dimmed;
      mesh.receiveShadow = true;
      mesh.userData = { type: 'block', block, domain } satisfies SceneHitData;
      root.add(mesh);
      interactables.push(mesh);
      if (!dimmed) animatedHazards.push(mesh);

      if (isCorrelated) {
        correlationAnchors.push({
          block,
          pos: new THREE.Vector3(x, 0.06 + height * 0.78 + 0.15, zCenter),
        });
      }

      const wire = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: 0xfca5a5, transparent: true, opacity: dimmed ? 0.18 : 0.7 }),
      );
      wire.position.copy(mesh.position);
      wire.rotation.copy(mesh.rotation);
      root.add(wire);
    } else {
      const hexColor = block.kind === 'break' ? '#94a3b8' : (domain?.color ?? '#3B6FD8');
      const colorObj = new THREE.Color(hexColor);

      const towerGeo = new THREE.BoxGeometry(1.62, height, depth);
      const towerMat = new THREE.MeshStandardMaterial({
        color: colorObj,
        emissive: colorObj,
        emissiveIntensity: isSelected ? 0.35 : isCorrelated ? 0.16 : 0.04,
        roughness: 0.42,
        metalness: 0.06,
        transparent: dimmed,
        opacity: dimmed ? 0.24 : 1,
      });
      const tower = new THREE.Mesh(towerGeo, towerMat);
      tower.position.set(x, 0.06 + height / 2, zCenter);
      tower.castShadow = !dimmed;
      tower.receiveShadow = true;
      tower.userData = { type: 'block', block, domain } satisfies SceneHitData;
      root.add(tower);
      interactables.push(tower);

      if (isCorrelated) {
        correlationAnchors.push({
          block,
          pos: new THREE.Vector3(x, 0.06 + height + 0.18, zCenter),
        });
      }

      const capGeo = new THREE.BoxGeometry(1.66, 0.08, depth + 0.04);
      const capMat = new THREE.MeshStandardMaterial({
        color: isSelected ? 0xffffff : isDark ? 0xf2efe9 : 0xfffcf7,
        roughness: 0.35,
        metalness: 0.05,
        transparent: dimmed,
        opacity: dimmed ? 0.24 : 1,
      });
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(x, 0.06 + height + 0.04, zCenter);
      cap.castShadow = !dimmed;
      root.add(cap);
    }
  }

  if (hasCorrelationFocus) {
    addCorrelationArcs(root, correlationAnchors, arcColorHex);
  }

  return { root, interactables, animatedPads, animatedHazards };
}

/**
 * WARM ARCHITECTURAL 3D SPATIAL CALENDAR BUILDER
 * Clean tactile desk board with elevated ceramic schedule tiles,
 * soft amber current-time indicator, and clickable open time pads.
 */
export function buildSpatialCalendarScene(opts: {
  weekStart: string;
  blocks: TimeBlock[];
  opportunities: OpportunitySlot[];
  domains: LifeDomain[];
  settings: UserSettings;
  theme: ThemeMode;
  selectedId?: string | null;
  relatedBlockIds?: Set<string>;
}): BuiltSceneArtifacts {
  const { weekStart, blocks, opportunities, domains, settings, theme, selectedId, relatedBlockIds } = opts;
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

  const boardGeo = new THREE.BoxGeometry(boardW, 0.2, boardD);
  const boardMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x1f242d : 0xfbf8f3,
    roughness: 0.82,
    metalness: 0.03,
  });
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.position.set(0, 0, 0);
  board.receiveShadow = true;
  root.add(board);

  const mapMinToZ = (minute: number) => {
    const ratio = (minute - startMin) / spanMin;
    return -boardD / 2 + 0.6 + ratio * (boardD - 1.2);
  };

  const lineMat = new THREE.LineBasicMaterial({
    color: isDark ? 0x353c4a : 0xded7cb,
    transparent: true,
    opacity: 0.8,
  });

  const labelColor = isDark ? '#d6d2c9' : '#4a5568';
  for (let h = settings.dayStartHour; h <= settings.dayEndHour; h++) {
    const z = mapMinToZ(h * 60);
    const pts = [new THREE.Vector3(-boardW / 2 + 0.4, 0.11, z), new THREE.Vector3(boardW / 2 - 0.4, 0.11, z)];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));

    if ((h - settings.dayStartHour) % 2 === 0) {
      const lbl = makeTextSprite(`${String(h).padStart(2, '0')}:00`, labelColor, 1.85, 0.5);
      lbl.position.set(-boardW / 2 - 1.1, 0.25, z);
      root.add(lbl);
    }
  }

  dates.forEach((dateKey, idx) => {
    const x = (idx - 3) * colW;
    const isToday = dateKey === todayKey;

    const divX = x - colW / 2;
    const pts = [
      new THREE.Vector3(divX, 0.11, -boardD / 2 + 0.4),
      new THREE.Vector3(divX, 0.11, boardD / 2 - 0.4),
    ];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));

    const info = formatShortDay(dateKey);
    const header = makeTextSprite(info.label, isToday ? (isDark ? '#e6a15c' : '#2563eb') : labelColor, 2.2, 0.62);
    header.position.set(x, 0.4, -boardD / 2 - 0.85);
    root.add(header);

    if (isToday) {
      const nowMin = getCurrentMinutesOfDay();
      if (nowMin >= startMin && nowMin <= endMin) {
        const zNow = mapMinToZ(nowMin);
        const nowBar = new THREE.Mesh(
          new THREE.BoxGeometry(colW - 0.25, 0.08, 0.09),
          new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.3 }),
        );
        nowBar.position.set(x, 0.55, zNow);
        root.add(nowBar);
      }
    }
  });

  // Opportunity windows
  for (const slot of opportunities) {
    const dayIdx = dates.indexOf(slot.date);
    if (dayIdx === -1) continue;
    const x = (dayIdx - 3) * colW;
    const z1 = mapMinToZ(Math.max(startMin, slot.startMin));
    const z2 = mapMinToZ(Math.min(endMin, slot.endMin));
    const len = Math.max(0.35, z2 - z1 - 0.12);

    const padGeo = new THREE.BoxGeometry(colW - 0.45, 0.08, len);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x2a9db0,
      roughness: 0.6,
      transparent: true,
      opacity: selectedId === slot.id ? 0.5 : 0.2,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, 0.15, (z1 + z2) / 2);
    pad.userData = { type: 'opportunity', slot } satisfies SceneHitData;
    root.add(pad);
    interactables.push(pad);
    animatedPads.push(pad);
  }

  const hasCorrelationFocus = Boolean(relatedBlockIds && relatedBlockIds.size > 0);
  const correlationAnchors: Array<{ block: TimeBlock; pos: THREE.Vector3 }> = [];
  let arcColorHex = '#D98A2B';

  // Elevated tactile schedule tiles
  for (const block of blocks) {
    const dayIdx = dates.indexOf(block.date);
    if (dayIdx === -1 || block.reviewStatus === 'missed') continue;

    const eff = getEffectiveInterval(block);
    const x = (dayIdx - 3) * colW;
    const z1 = mapMinToZ(Math.max(startMin, eff.start));
    const z2 = mapMinToZ(Math.min(endMin, eff.end));
    const len = Math.max(0.45, z2 - z1 - 0.12);
    const zCenter = (z1 + z2) / 2;

    const domain = domainMap.get(block.domainId);
    const wasted = isWastedBlock(block);
    const isSelected = selectedId === block.id;
    const isCorrelated = Boolean(relatedBlockIds?.has(block.id));
    const dimmed = hasCorrelationFocus && !isCorrelated;

    const colorHex = wasted ? '#D95353' : block.kind === 'break' ? '#94a3b8' : (domain?.color ?? '#3B6FD8');
    if (isSelected) arcColorHex = colorHex;
    const colorObj = new THREE.Color(colorHex);
    const elevation = isSelected ? 0.85 : isCorrelated ? 0.68 : wasted ? 0.4 : 0.54;

    const slabGeo = new THREE.BoxGeometry(colW - 0.38, 0.34, len);
    const slabMat = new THREE.MeshStandardMaterial({
      color: colorObj,
      emissive: colorObj,
      emissiveIntensity: isSelected ? 0.32 : isCorrelated ? 0.16 : 0.04,
      roughness: 0.45,
      metalness: 0.05,
      transparent: dimmed,
      opacity: dimmed ? 0.22 : 1,
    });
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.set(x, elevation, zCenter);
    slab.castShadow = !dimmed;
    slab.receiveShadow = true;
    slab.userData = { type: 'block', block, domain } satisfies SceneHitData;
    root.add(slab);
    interactables.push(slab);
    if (wasted && !dimmed) animatedHazards.push(slab);

    if (isCorrelated) {
      correlationAnchors.push({
        block,
        pos: new THREE.Vector3(x, elevation + 0.28, zCenter),
      });
    }
  }

  if (hasCorrelationFocus) {
    addCorrelationArcs(root, correlationAnchors, arcColorHex);
  }

  return { root, interactables, animatedPads, animatedHazards };
}
