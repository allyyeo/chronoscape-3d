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
  ambientParticles?: THREE.Points;
}

/** Creates a rounded-rectangle THREE.Shape centered at (0,0). */
function createRoundedRectShape(width: number, depth: number, radius: number): THREE.Shape {
  const r = Math.min(radius, width / 2 - 0.01, depth / 2 - 0.01);
  const x = -width / 2;
  const y = -depth / 2;
  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + depth - r);
  shape.quadraticCurveTo(x + width, y + depth, x + width - r, y + depth);
  shape.lineTo(x + r, y + depth);
  shape.quadraticCurveTo(x, y + depth, x, y + depth - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

/** Creates a smooth vertical rounded-bevel prism oriented upright along Y (base at y=0). */
function createRoundedTowerGeo(width: number, height: number, depth: number, radius = 0.22, bevel = 0.06): THREE.BufferGeometry {
  const shape = createRoundedRectShape(Math.max(0.2, width - bevel * 2), Math.max(0.2, depth - bevel * 2), radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, height - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  // Rotate so extrusion goes +Y instead of +Z, and shift base to y = 0
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  return geo;
}

/** Creates a crisp pill-shaped floating label sprite. */
function makePillSprite(
  text: string,
  opts: { bg: string; border: string; textColor: string; scaleX?: number; scaleY?: number },
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pad = 10;
    const w = canvas.width - pad * 2;
    const h = canvas.height - pad * 2;
    const r = h / 2;

    ctx.beginPath();
    ctx.moveTo(pad + r, pad);
    ctx.lineTo(pad + w - r, pad);
    ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + r);
    ctx.quadraticCurveTo(pad + w, pad + h, pad + w - r, pad + h);
    ctx.lineTo(pad + r, pad + h);
    ctx.quadraticCurveTo(pad, pad + h, pad, pad + r);
    ctx.quadraticCurveTo(pad, pad, pad + r, pad);
    ctx.closePath();

    ctx.fillStyle = opts.bg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = opts.border;
    ctx.stroke();

    ctx.font = '700 30px "Plus Jakarta Sans", Inter, sans-serif';
    ctx.fillStyle = opts.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(opts.scaleX ?? 2.35, opts.scaleY ?? 0.72, 1);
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
  const tubeMat = new THREE.MeshPhysicalMaterial({
    color: arcColor,
    emissive: arcColor,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    clearcoat: 1,
    transparent: true,
    opacity: 0.88,
  });

  for (let i = 0; i < sorted.length - 1; i++) {
    const p1 = sorted[i].pos;
    const p2 = sorted[i + 1].pos;
    const dist = p1.distanceTo(p2);
    const mid = new THREE.Vector3(
      (p1.x + p2.x) / 2,
      Math.max(p1.y, p2.y) + Math.min(3.6, 1.1 + dist * 0.18),
      (p1.z + p2.z) / 2,
    );
    const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
    const tubeGeo = new THREE.TubeGeometry(curve, 28, 0.07, 10, false);
    root.add(new THREE.Mesh(tubeGeo, tubeMat));

    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), tubeMat);
    bead.position.copy(p1);
    root.add(bead);
  }
  const lastBead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), tubeMat);
  lastBead.position.copy(sorted[sorted.length - 1].pos);
  root.add(lastBead);
}

/** Adds gentle floating sunlit studio dust/light motes above the architectural island. */
function createAmbientMotes(width: number, depth: number, isDark: boolean): THREE.Points {
  const count = 48;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * width * 1.1;
    positions[i * 3 + 1] = 1.2 + Math.random() * 7.5;
    positions[i * 3 + 2] = (Math.random() - 0.5) * depth * 1.1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: isDark ? 0xfbbf24 : 0x60a5fa,
    size: 0.14,
    transparent: true,
    opacity: isDark ? 0.35 : 0.28,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

/**
 * STUDIO-GRADE ARCHITECTURAL 3D TIME-CITY
 * Rounded-bevel marble island with brushed champagne trim, sculpted clearcoat towers
 * with illuminated hourly terrace bands, faceted ruby distraction crystals, and aqua plazas.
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

  const daySpacing = 3.4;
  const avenueLength = 18.5;
  const totalWidth = (dates.length - 1) * daySpacing + 5.2;
  const totalDepth = avenueLength + 4.8;
  const isDark = theme === 'dark';

  // Sculpted Rounded Architectural Island Platform
  const deckGeo = createRoundedTowerGeo(totalWidth, 0.52, totalDepth, 1.4, 0.14);
  const deckMat = new THREE.MeshPhysicalMaterial({
    color: isDark ? 0x202530 : 0xffffff,
    roughness: isDark ? 0.55 : 0.35,
    metalness: 0.05,
    clearcoat: 0.4,
    clearcoatRoughness: 0.25,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(0, -0.52, 0);
  deck.receiveShadow = true;
  root.add(deck);

  // Brushed Champagne-Gold / Warm Bronze Architectural Base Plinth
  const plinthGeo = createRoundedTowerGeo(totalWidth + 0.45, 0.24, totalDepth + 0.45, 1.55, 0.08);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x3b352c : 0xe5dccb,
    roughness: 0.42,
    metalness: 0.35,
  });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.set(0, -0.76, 0);
  root.add(plinth);

  const mapMinToZ = (minute: number) => {
    const ratio = (minute - startMin) / spanMin;
    return -avenueLength / 2 + ratio * avenueLength;
  };

  // Subtle Architectural Hour Guide Grooves & Pill Time Markers
  const guideMat = new THREE.LineBasicMaterial({
    color: isDark ? 0x384152 : 0xdbe2ec,
    transparent: true,
    opacity: 0.75,
  });
  for (let h = settings.dayStartHour; h <= settings.dayEndHour; h += 2) {
    const z = mapMinToZ(h * 60);
    const pts = [
      new THREE.Vector3(-totalWidth / 2 + 1.2, 0.015, z),
      new THREE.Vector3(totalWidth / 2 - 1.2, 0.015, z),
    ];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), guideMat));

    const pill = makePillSprite(`${String(h).padStart(2, '0')}:00`, {
      bg: isDark ? 'rgba(30,36,48,0.9)' : 'rgba(255,255,255,0.95)',
      border: isDark ? 'rgba(148,163,184,0.25)' : 'rgba(148,163,184,0.35)',
      textColor: isDark ? '#cbd5e1' : '#475569',
      scaleX: 1.75,
      scaleY: 0.54,
    });
    pill.position.set(-totalWidth / 2 - 1.2, 0.35, z);
    root.add(pill);
  }

  // Sculpted Day Boulevards + Floating Day Pill Badges
  dates.forEach((dateKey, dayIdx) => {
    const x = (dayIdx - 3) * daySpacing;
    const isToday = dateKey === todayKey;

    const stripGeo = createRoundedTowerGeo(2.35, 0.07, avenueLength + 0.5, 0.45, 0.02);
    const stripMat = new THREE.MeshStandardMaterial({
      color: isToday ? (isDark ? 0x2b354b : 0xeff6ff) : isDark ? 0x262c38 : 0xf4f6fa,
      roughness: 0.65,
      metalness: 0.04,
    });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.position.set(x, 0, 0);
    strip.receiveShadow = true;
    root.add(strip);

    if (isToday) {
      // Subtle glowing golden-blue beacon bar at front of Today's boulevard
      const beacon = new THREE.Mesh(
        createRoundedTowerGeo(1.6, 0.1, 0.18, 0.08, 0.02),
        new THREE.MeshStandardMaterial({
          color: 0x3b82f6,
          emissive: 0x3b82f6,
          emissiveIntensity: 0.65,
          roughness: 0.2,
        }),
      );
      beacon.position.set(x, 0.06, avenueLength / 2 + 0.22);
      root.add(beacon);
    }

    const dayInfo = formatShortDay(dateKey);
    const badge = makePillSprite(dayInfo.label, {
      bg: isToday ? '#2563eb' : isDark ? 'rgba(30,36,48,0.92)' : 'rgba(255,255,255,0.96)',
      border: isToday ? '#60a5fa' : isDark ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.32)',
      textColor: isToday ? '#ffffff' : isDark ? '#e2e8f0' : '#1e293b',
      scaleX: 2.35,
      scaleY: 0.68,
    });
    badge.position.set(x, 0.55, avenueLength / 2 + 1.55);
    root.add(badge);
  });

  // Recessed Aqua-Glass Opportunity Plazas
  for (const slot of opportunities) {
    const dayIdx = dates.indexOf(slot.date);
    if (dayIdx === -1) continue;
    const x = (dayIdx - 3) * daySpacing;
    const z1 = mapMinToZ(Math.max(startMin, slot.startMin));
    const z2 = mapMinToZ(Math.min(endMin, slot.endMin));
    const segLen = Math.max(0.5, z2 - z1 - 0.18);
    const zCenter = (z1 + z2) / 2;

    const padGeo = createRoundedTowerGeo(1.75, 0.1, segLen, 0.3, 0.02);
    const padMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5a4,
      emissive: 0x14b8a6,
      emissiveIntensity: selectedId === slot.id ? 0.5 : 0.15,
      roughness: 0.2,
      clearcoat: 0.8,
      transparent: true,
      opacity: selectedId === slot.id ? 0.52 : isDark ? 0.28 : 0.2,
    });
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(x, 0.06, zCenter);
    padMesh.userData = { type: 'opportunity', slot } satisfies SceneHitData;
    root.add(padMesh);
    interactables.push(padMesh);
    animatedPads.push(padMesh);
  }

  const hasCorrelationFocus = Boolean(relatedBlockIds && relatedBlockIds.size > 0);
  const correlationAnchors: Array<{ block: TimeBlock; pos: THREE.Vector3 }> = [];
  let arcColorHex = '#D98A2B';

  // Sculpted Architectural Towers & Faceted Distraction Crystals
  for (const block of blocks) {
    const dayIdx = dates.indexOf(block.date);
    if (dayIdx === -1 || block.reviewStatus === 'missed') continue;

    const eff = getEffectiveInterval(block);
    const durationMin = Math.max(15, eff.end - eff.start);
    const x = (dayIdx - 3) * daySpacing;
    const z1 = mapMinToZ(Math.max(startMin, eff.start));
    const z2 = mapMinToZ(Math.min(endMin, eff.end));
    const depth = Math.max(0.65, z2 - z1 - 0.16);
    const zCenter = (z1 + z2) / 2;

    const domain = domainMap.get(block.domainId);
    const wasted = isWastedBlock(block);
    const isSelected = selectedId === block.id;
    const isCorrelated = Boolean(relatedBlockIds?.has(block.id));
    const dimmed = hasCorrelationFocus && !isCorrelated;

    const height = Math.min(6.0, Math.max(0.75, (durationMin / 60) * 1.6));

    if (isSelected) {
      arcColorHex = wasted ? '#E11D48' : (domain?.color ?? '#2563EB');
    }

    if (wasted) {
      // Sculpted Faceted Ruby/Coral Crystal Prism for Distractions
      const radius = Math.min(0.78, Math.max(0.42, depth * 0.45));
      const crystalH = height * 0.85;
      const geo = new THREE.CylinderGeometry(radius * 0.68, radius, crystalH, 6);
      const mat = new THREE.MeshPhysicalMaterial({
        color: 0xe11d48,
        emissive: 0xf43f5e,
        emissiveIntensity: isSelected ? 0.55 : isCorrelated ? 0.3 : 0.14,
        roughness: 0.18,
        metalness: 0.08,
        clearcoat: 1,
        transparent: true,
        opacity: dimmed ? 0.2 : 0.88,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, 0.07 + crystalH / 2, zCenter);
      mesh.castShadow = !dimmed;
      mesh.receiveShadow = true;
      mesh.userData = { type: 'block', block, domain } satisfies SceneHitData;
      root.add(mesh);
      interactables.push(mesh);
      if (!dimmed) animatedHazards.push(mesh);

      // Subtle floating warning halo around crystal base
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 1.05, 0.035, 8, 24),
        new THREE.MeshStandardMaterial({
          color: 0xfb7185,
          emissive: 0xf43f5e,
          emissiveIntensity: 0.5,
          transparent: true,
          opacity: dimmed ? 0.15 : 0.75,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.14, zCenter);
      root.add(ring);

      if (isCorrelated) {
        correlationAnchors.push({ block, pos: new THREE.Vector3(x, 0.07 + crystalH + 0.2, zCenter) });
      }
    } else {
      const hexColor = block.kind === 'break' ? '#94a3b8' : (domain?.color ?? '#3B6FD8');
      const colorObj = new THREE.Color(hexColor);

      // 1. Chamfered Architectural Base Plinth
      const plinthH = 0.14;
      const baseP = new THREE.Mesh(
        createRoundedTowerGeo(1.82, plinthH, depth + 0.12, 0.28, 0.03),
        new THREE.MeshStandardMaterial({
          color: isDark ? 0x334155 : 0xf1f5f9,
          roughness: 0.4,
          metalness: 0.1,
          transparent: dimmed,
          opacity: dimmed ? 0.2 : 1,
        }),
      );
      baseP.position.set(x, 0.07, zCenter);
      baseP.receiveShadow = true;
      root.add(baseP);

      // 2. Sculpted Rounded-Bevel Clearcoat Tower Body
      const bodyGeo = createRoundedTowerGeo(1.64, height, depth, 0.26, 0.07);
      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: colorObj,
        emissive: colorObj,
        emissiveIntensity: isSelected ? 0.42 : isCorrelated ? 0.2 : 0.06,
        roughness: 0.2,
        metalness: 0.08,
        clearcoat: 0.92,
        clearcoatRoughness: 0.12,
        transparent: dimmed,
        opacity: dimmed ? 0.2 : 0.96,
      });
      const tower = new THREE.Mesh(bodyGeo, bodyMat);
      tower.position.set(x, 0.07 + plinthH, zCenter);
      tower.castShadow = !dimmed;
      tower.receiveShadow = true;
      tower.userData = { type: 'block', block, domain } satisfies SceneHitData;
      root.add(tower);
      interactables.push(tower);

      // 3. Illuminated Hourly Terrace Bands (1 band per 45-60 min so duration is architecturally legible!)
      const floorCount = Math.min(4, Math.floor(durationMin / 45));
      for (let f = 1; f <= floorCount; f++) {
        const fy = 0.07 + plinthH + (height * f) / (floorCount + 1);
        const band = new THREE.Mesh(
          createRoundedTowerGeo(1.7, 0.045, depth + 0.05, 0.26, 0.01),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            emissive: 0xffffff,
            emissiveIntensity: isSelected ? 0.9 : 0.45,
            roughness: 0.1,
            transparent: true,
            opacity: dimmed ? 0.1 : 0.85,
          }),
        );
        band.position.set(x, fy, zCenter);
        root.add(band);
      }

      // 4. Floating Sky-Crown Terrace Cap
      const crown = new THREE.Mesh(
        createRoundedTowerGeo(1.48, 0.1, Math.max(0.4, depth - 0.16), 0.22, 0.03),
        new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          emissive: colorObj,
          emissiveIntensity: isSelected ? 0.7 : 0.22,
          roughness: 0.12,
          clearcoat: 1,
          transparent: dimmed,
          opacity: dimmed ? 0.2 : 0.95,
        }),
      );
      crown.position.set(x, 0.07 + plinthH + height + 0.03, zCenter);
      crown.castShadow = !dimmed;
      root.add(crown);

      if (isCorrelated) {
        correlationAnchors.push({
          block,
          pos: new THREE.Vector3(x, 0.07 + plinthH + height + 0.26, zCenter),
        });
      }
    }
  }

  if (hasCorrelationFocus) {
    addCorrelationArcs(root, correlationAnchors, arcColorHex);
  }

  const ambientParticles = createAmbientMotes(totalWidth, totalDepth, isDark);
  root.add(ambientParticles);

  return { root, interactables, animatedPads, animatedHazards, ambientParticles };
}

/**
 * STUDIO-GRADE 3D SPATIAL CALENDAR
 * Rounded frosted architectural glass desk with elevated sculpted ceramic cards
 * and a glowing golden-amber live-time ribbon.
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

  const colW = 3.25;
  const boardW = dates.length * colW + 2.2;
  const boardD = 18.5;
  const isDark = theme === 'dark';

  const boardGeo = createRoundedTowerGeo(boardW, 0.28, boardD, 1.1, 0.08);
  const boardMat = new THREE.MeshPhysicalMaterial({
    color: isDark ? 0x1f2532 : 0xffffff,
    roughness: 0.3,
    metalness: 0.05,
    clearcoat: 0.65,
  });
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.position.set(0, -0.28, 0);
  board.receiveShadow = true;
  root.add(board);

  const mapMinToZ = (minute: number) => {
    const ratio = (minute - startMin) / spanMin;
    return -boardD / 2 + 0.8 + ratio * (boardD - 1.6);
  };

  const lineMat = new THREE.LineBasicMaterial({
    color: isDark ? 0x353f52 : 0xe2e8f0,
    transparent: true,
    opacity: 0.9,
  });

  for (let h = settings.dayStartHour; h <= settings.dayEndHour; h++) {
    const z = mapMinToZ(h * 60);
    const pts = [new THREE.Vector3(-boardW / 2 + 0.8, 0.015, z), new THREE.Vector3(boardW / 2 - 0.8, 0.015, z)];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));

    if ((h - settings.dayStartHour) % 2 === 0) {
      const pill = makePillSprite(`${String(h).padStart(2, '0')}:00`, {
        bg: isDark ? 'rgba(30,36,48,0.9)' : 'rgba(255,255,255,0.95)',
        border: isDark ? 'rgba(148,163,184,0.25)' : 'rgba(148,163,184,0.35)',
        textColor: isDark ? '#cbd5e1' : '#475569',
        scaleX: 1.75,
        scaleY: 0.54,
      });
      pill.position.set(-boardW / 2 - 1.15, 0.25, z);
      root.add(pill);
    }
  }

  dates.forEach((dateKey, idx) => {
    const x = (idx - 3) * colW;
    const isToday = dateKey === todayKey;

    const divX = x - colW / 2;
    const pts = [
      new THREE.Vector3(divX, 0.015, -boardD / 2 + 0.7),
      new THREE.Vector3(divX, 0.015, boardD / 2 - 0.7),
    ];
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));

    const info = formatShortDay(dateKey);
    const header = makePillSprite(info.label, {
      bg: isToday ? '#2563eb' : isDark ? 'rgba(30,36,48,0.92)' : 'rgba(255,255,255,0.96)',
      border: isToday ? '#60a5fa' : isDark ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.32)',
      textColor: isToday ? '#ffffff' : isDark ? '#e2e8f0' : '#1e293b',
      scaleX: 2.3,
      scaleY: 0.66,
    });
    header.position.set(x, 0.45, -boardD / 2 - 1.0);
    root.add(header);

    if (isToday) {
      const nowMin = getCurrentMinutesOfDay();
      if (nowMin >= startMin && nowMin <= endMin) {
        const zNow = mapMinToZ(nowMin);
        const nowBar = new THREE.Mesh(
          createRoundedTowerGeo(colW - 0.35, 0.09, 0.1, 0.04, 0.01),
          new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.85,
            roughness: 0.2,
          }),
        );
        nowBar.position.set(x, 0.56, zNow);
        root.add(nowBar);
      }
    }
  });

  // Opportunity pads
  for (const slot of opportunities) {
    const dayIdx = dates.indexOf(slot.date);
    if (dayIdx === -1) continue;
    const x = (dayIdx - 3) * colW;
    const z1 = mapMinToZ(Math.max(startMin, slot.startMin));
    const z2 = mapMinToZ(Math.min(endMin, slot.endMin));
    const len = Math.max(0.4, z2 - z1 - 0.14);

    const padGeo = createRoundedTowerGeo(colW - 0.52, 0.07, len, 0.24, 0.02);
    const padMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ea5a4,
      roughness: 0.25,
      clearcoat: 0.7,
      transparent: true,
      opacity: selectedId === slot.id ? 0.5 : 0.18,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, 0.02, (z1 + z2) / 2);
    pad.userData = { type: 'opportunity', slot } satisfies SceneHitData;
    root.add(pad);
    interactables.push(pad);
    animatedPads.push(pad);
  }

  const hasCorrelationFocus = Boolean(relatedBlockIds && relatedBlockIds.size > 0);
  const correlationAnchors: Array<{ block: TimeBlock; pos: THREE.Vector3 }> = [];
  let arcColorHex = '#D98A2B';

  // Elevated Rounded-Bevel Ceramic Schedule Cards
  for (const block of blocks) {
    const dayIdx = dates.indexOf(block.date);
    if (dayIdx === -1 || block.reviewStatus === 'missed') continue;

    const eff = getEffectiveInterval(block);
    const x = (dayIdx - 3) * colW;
    const z1 = mapMinToZ(Math.max(startMin, eff.start));
    const z2 = mapMinToZ(Math.min(endMin, eff.end));
    const len = Math.max(0.55, z2 - z1 - 0.14);
    const zCenter = (z1 + z2) / 2;

    const domain = domainMap.get(block.domainId);
    const wasted = isWastedBlock(block);
    const isSelected = selectedId === block.id;
    const isCorrelated = Boolean(relatedBlockIds?.has(block.id));
    const dimmed = hasCorrelationFocus && !isCorrelated;

    const colorHex = wasted ? '#E11D48' : block.kind === 'break' ? '#94a3b8' : (domain?.color ?? '#3B6FD8');
    if (isSelected) arcColorHex = colorHex;
    const colorObj = new THREE.Color(colorHex);
    const elevation = isSelected ? 0.65 : isCorrelated ? 0.45 : wasted ? 0.2 : 0.3;

    const slabGeo = createRoundedTowerGeo(colW - 0.42, 0.34, len, 0.24, 0.05);
    const slabMat = new THREE.MeshPhysicalMaterial({
      color: colorObj,
      emissive: colorObj,
      emissiveIntensity: isSelected ? 0.36 : isCorrelated ? 0.18 : 0.05,
      roughness: 0.22,
      metalness: 0.06,
      clearcoat: 0.9,
      transparent: dimmed,
      opacity: dimmed ? 0.2 : 0.96,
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
      correlationAnchors.push({ block, pos: new THREE.Vector3(x, elevation + 0.45, zCenter) });
    }
  }

  if (hasCorrelationFocus) {
    addCorrelationArcs(root, correlationAnchors, arcColorHex);
  }

  return { root, interactables, animatedPads, animatedHazards };
}
