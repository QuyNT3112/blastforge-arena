import * as THREE from 'three';

export function createProceduralBomb(bombSkinKey: string): THREE.Group {
  const group = new THREE.Group();
  const isCrystal = bombSkinKey === 'bomb_crystal';
  const isPumpkin = bombSkinKey === 'bomb_pumpkin';

  const bodyGeo = isCrystal
    ? new THREE.OctahedronGeometry(0.33, 0)
    : isPumpkin
      ? new THREE.SphereGeometry(0.33, 14, 12)
      : new THREE.SphereGeometry(0.32, 18, 16);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isCrystal ? '#38bdf8' : isPumpkin ? '#fb923c' : '#334155',
    roughness: isCrystal ? 0.15 : 0.28,
    metalness: isCrystal ? 0.4 : 0.25,
    emissive: isCrystal ? '#0284c7' : '#0f172a',
    emissiveIntensity: isCrystal ? 0.35 : 0.1,
  });

  const body = new THREE.Mesh(bodyGeo, bodyMat);
  if (isPumpkin) body.scale.set(1.12, 0.86, 1.12);
  body.position.y = 0.33;
  body.castShadow = true;
  group.add(body);

  // Cute cartoon glossy highlight
  const highlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }),
  );
  highlight.position.set(-0.1, 0.48, 0.2);
  group.add(highlight);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.11, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.4, roughness: 0.3 }),
  );
  cap.position.y = 0.63;
  group.add(cap);

  const spark = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 10, 10),
    new THREE.MeshBasicMaterial({ color: isCrystal ? '#e879f9' : '#fef08a' }),
  );
  spark.position.set(0.04, 0.76, 0);
  spark.name = 'fuse_spark';
  group.add(spark);

  return group;
}

interface PowerUpStyle {
  color: string;
  accent: string;
  isDebuff?: boolean;
}

const POWERUP_STYLES: Record<string, PowerUpStyle> = {
  bomb_up: { color: '#3b82f6', accent: '#93c5fd' },
  fire_up: { color: '#ff4d6d', accent: '#fde047' },
  speed_up: { color: '#22c55e', accent: '#fef08a' },
  shield: { color: '#06b6d4', accent: '#e0f2fe' },
  remote_bomb: { color: '#a855f7', accent: '#f43f5e' },
  bomb_kick: { color: '#f97316', accent: '#fed7aa' },
  bomb_pass: { color: '#ec4899', accent: '#fbcfe8' },
  fire_suit: { color: '#f59e0b', accent: '#ef4444' },
  slow: { color: '#64748b', accent: '#c084fc', isDebuff: true },
  extra_life: { color: '#f43f5e', accent: '#6ee7b7' },
};

function makeGlossyMat(color: string, emissiveIntensity = 0.35, metalness = 0.25, roughness = 0.2): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity,
    metalness,
    roughness,
  });
}

function makeMetalMat(color: string, roughness = 0.22): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 0.72,
    roughness,
  });
}

function createExtrudedShape(
  shape: THREE.Shape,
  depth = 0.12,
  bevelSize = 0.025,
  bevelThickness = 0.025,
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geo.center();
  return geo;
}

function buildBombUpIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Mini glossy cobalt bomb
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 20, 16),
    makeGlossyMat(style.color, 0.3, 0.35, 0.18),
  );
  body.castShadow = true;
  icon.add(body);

  // Specular highlight
  const shine = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }),
  );
  shine.position.set(-0.07, 0.1, 0.14);
  icon.add(shine);

  // Golden cap & spark
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.06, 12), makeMetalMat('#fbbf24'));
  cap.position.y = 0.21;
  icon.add(cap);

  const spark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.06, 0),
    new THREE.MeshBasicMaterial({ color: '#fef08a' }),
  );
  spark.position.set(0.03, 0.29, 0);
  icon.add(spark);

  // Bold 3D "+" badge floating on the side
  const plusMat = makeGlossyMat('#fef08a', 0.55, 0.1, 0.2);
  const plusV = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.2, 0.05), plusMat);
  const plusH = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.065, 0.05), plusMat);
  const plusGroup = new THREE.Group();
  plusGroup.add(plusV, plusH);
  plusGroup.position.set(0.2, 0.14, 0.14);
  icon.add(plusGroup);

  return icon;
}

function buildFireUpIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Outer flame silhouette (extruded stylized flame)
  const flameShape = new THREE.Shape();
  flameShape.moveTo(0, -0.24);
  flameShape.bezierCurveTo(0.24, -0.2, 0.26, 0.05, 0.12, 0.18);
  flameShape.bezierCurveTo(0.14, 0.06, 0.06, 0.12, 0.02, 0.3);
  flameShape.bezierCurveTo(-0.08, 0.16, -0.06, 0.05, -0.14, 0.14);
  flameShape.bezierCurveTo(-0.26, 0.02, -0.22, -0.2, 0, -0.24);

  const outerFlame = new THREE.Mesh(
    createExtrudedShape(flameShape, 0.1, 0.025, 0.025),
    makeGlossyMat(style.color, 0.55, 0.1, 0.22),
  );
  outerFlame.castShadow = true;
  icon.add(outerFlame);

  // Inner bright core flame
  const innerFlame = new THREE.Mesh(
    createExtrudedShape(flameShape, 0.13, 0.015, 0.015),
    makeGlossyMat(style.accent, 0.75, 0.05, 0.15),
  );
  innerFlame.scale.set(0.56, 0.58, 1);
  innerFlame.position.y = -0.04;
  icon.add(innerFlame);

  // Floating ember sparks
  const emberMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  const ember1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), emberMat);
  ember1.position.set(0.2, 0.22, 0.06);
  const ember2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), emberMat);
  ember2.position.set(-0.18, 0.25, -0.04);
  icon.add(ember1, ember2);

  return icon;
}

function buildSpeedUpIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Sharp 3D lightning bolt
  const bolt = new THREE.Shape();
  bolt.moveTo(0.06, 0.28);
  bolt.lineTo(-0.18, 0.02);
  bolt.lineTo(-0.02, 0.02);
  bolt.lineTo(-0.1, -0.28);
  bolt.lineTo(0.2, 0.01);
  bolt.lineTo(0.03, 0.01);
  bolt.closePath();

  const boltMesh = new THREE.Mesh(
    createExtrudedShape(bolt, 0.1, 0.02, 0.02),
    makeGlossyMat(style.color, 0.5, 0.2, 0.18),
  );
  boltMesh.castShadow = true;
  icon.add(boltMesh);

  // Glowing golden speed trim
  const trim = new THREE.Mesh(
    createExtrudedShape(bolt, 0.12, 0.01, 0.01),
    makeGlossyMat(style.accent, 0.7, 0.1, 0.15),
  );
  trim.scale.set(0.65, 0.65, 1);
  icon.add(trim);

  // Speed wing accents on both sides
  const wingGeo = new THREE.BoxGeometry(0.14, 0.04, 0.03);
  const wingMat = new THREE.MeshBasicMaterial({ color: '#bbf7d0' });
  const w1 = new THREE.Mesh(wingGeo, wingMat);
  w1.position.set(-0.22, 0.08, 0);
  w1.rotation.z = 0.25;
  const w2 = new THREE.Mesh(wingGeo, wingMat);
  w2.position.set(-0.24, -0.02, 0);
  w2.rotation.z = 0.25;
  icon.add(w1, w2);

  return icon;
}

function buildShieldIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Classic heater shield silhouette
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 0.26);
  shieldShape.lineTo(0.22, 0.18);
  shieldShape.quadraticCurveTo(0.22, -0.08, 0, -0.26);
  shieldShape.quadraticCurveTo(-0.22, -0.08, -0.22, 0.18);
  shieldShape.closePath();

  // Metallic rim
  const rim = new THREE.Mesh(
    createExtrudedShape(shieldShape, 0.08, 0.025, 0.025),
    makeMetalMat(style.accent, 0.18),
  );
  rim.castShadow = true;
  icon.add(rim);

  // Glowing cyan energy face
  const face = new THREE.Mesh(
    createExtrudedShape(shieldShape, 0.1, 0.015, 0.015),
    makeGlossyMat(style.color, 0.55, 0.2, 0.12),
  );
  face.scale.set(0.8, 0.8, 1);
  icon.add(face);

  // Central diamond crest
  const crest = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.075, 0),
    makeGlossyMat('#ffffff', 0.6, 0.3, 0.1),
  );
  crest.scale.set(0.8, 1.15, 0.5);
  crest.position.z = 0.06;
  icon.add(crest);

  return icon;
}

function buildRemoteBombIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Handheld detonator body
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.34, 0.12),
    makeGlossyMat(style.color, 0.35, 0.35, 0.22),
  );
  body.castShadow = true;
  icon.add(body);

  // Metallic antenna
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.022, 0.18, 8),
    makeMetalMat('#e2e8f0'),
  );
  antenna.position.set(0.07, 0.24, 0);
  icon.add(antenna);

  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#fde047' }),
  );
  tip.position.set(0.07, 0.34, 0);
  icon.add(tip);

  // Signal wave arcs above antenna
  const waveMat = new THREE.MeshBasicMaterial({ color: '#e9d5ff', transparent: true, opacity: 0.85 });
  const wave1 = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.014, 6, 16, Math.PI), waveMat);
  wave1.position.set(0.07, 0.34, 0);
  const wave2 = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 6, 16, Math.PI), waveMat);
  wave2.position.set(0.07, 0.34, 0);
  icon.add(wave1, wave2);

  // Big red detonation button
  const btn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.07, 0.05, 14),
    makeGlossyMat(style.accent, 0.65, 0.1, 0.15),
  );
  btn.rotation.x = Math.PI / 2;
  btn.position.set(0, 0.04, 0.07);
  icon.add(btn);

  // Small indicator LED
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.04, 0.02),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  led.position.set(0, -0.09, 0.065);
  icon.add(led);

  return icon;
}

function buildBombKickIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Dynamic kicking boot
  const bootGroup = new THREE.Group();
  const bootMat = makeGlossyMat(style.color, 0.35, 0.2, 0.25);
  const soleMat = makeGlossyMat('#ffffff', 0.15, 0.1, 0.4);

  const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.085, 0.22, 12), bootMat);
  ankle.position.set(-0.07, 0.08, 0);
  ankle.castShadow = true;

  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.15), bootMat);
  foot.position.set(0.02, -0.05, 0);
  foot.castShadow = true;

  const toe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), bootMat);
  toe.scale.set(1.15, 0.78, 1);
  toe.position.set(0.14, -0.05, 0);

  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.16), soleMat);
  sole.position.set(0.03, -0.115, 0);

  bootGroup.add(ankle, foot, toe, sole);
  bootGroup.rotation.z = 0.28;
  bootGroup.position.set(-0.06, 0.04, 0);
  icon.add(bootGroup);

  // Mini bomb being kicked + impact chevron
  const miniBomb = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 12, 10),
    makeMetalMat('#334155', 0.25),
  );
  miniBomb.position.set(0.21, -0.04, 0);
  icon.add(miniBomb);

  const impact = new THREE.Mesh(
    new THREE.ConeGeometry(0.06, 0.14, 4),
    new THREE.MeshBasicMaterial({ color: '#fef08a' }),
  );
  impact.rotation.z = -Math.PI / 2;
  impact.position.set(0.12, 0.12, 0.08);
  icon.add(impact);

  return icon;
}

function buildBombPassIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Translucent ghost bomb
  const ghostBomb = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 18, 14),
    new THREE.MeshStandardMaterial({
      color: style.color,
      emissive: style.color,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.42,
      roughness: 0.15,
    }),
  );
  icon.add(ghostBomb);

  // Holographic ring around bomb
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.25, 0.022, 8, 24),
    new THREE.MeshBasicMaterial({ color: style.accent }),
  );
  ring.rotation.x = Math.PI / 3;
  icon.add(ring);

  // Solid bright pass-through arrow piercing straight through the bomb
  const arrowMat = makeGlossyMat('#ffffff', 0.65, 0.2, 0.15);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.46, 10), arrowMat);
  shaft.rotation.z = -Math.PI / 2;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 10), arrowMat);
  head.rotation.z = -Math.PI / 2;
  head.position.x = 0.25;
  icon.add(shaft, head);

  return icon;
}

function buildFireSuitIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Protective chestplate silhouette
  const armorShape = new THREE.Shape();
  armorShape.moveTo(-0.1, 0.24);
  armorShape.lineTo(-0.06, 0.17);
  armorShape.lineTo(0.06, 0.17);
  armorShape.lineTo(0.1, 0.24);
  armorShape.lineTo(0.24, 0.18);
  armorShape.lineTo(0.2, 0.02);
  armorShape.lineTo(0.15, -0.22);
  armorShape.lineTo(0, -0.26);
  armorShape.lineTo(-0.15, -0.22);
  armorShape.lineTo(-0.2, 0.02);
  armorShape.lineTo(-0.24, 0.18);
  armorShape.closePath();

  const plate = new THREE.Mesh(
    createExtrudedShape(armorShape, 0.12, 0.025, 0.025),
    makeMetalMat(style.color, 0.2),
  );
  plate.castShadow = true;
  icon.add(plate);

  // Heat-resistant crimson core emblem on chest
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.09, 0),
    makeGlossyMat(style.accent, 0.65, 0.2, 0.15),
  );
  core.scale.set(0.85, 1.15, 0.6);
  core.position.set(0, 0.02, 0.08);
  icon.add(core);

  return icon;
}

function buildSlowIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Heavy iron weight / kettlebell
  const weight = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 16, 14),
    makeMetalMat('#475569', 0.45),
  );
  weight.scale.set(1.08, 0.92, 1.08);
  weight.position.y = -0.04;
  weight.castShadow = true;
  icon.add(weight);

  // Top handle
  const handle = new THREE.Mesh(
    new THREE.TorusGeometry(0.1, 0.032, 8, 16, Math.PI),
    makeMetalMat('#94a3b8', 0.35),
  );
  handle.position.y = 0.12;
  icon.add(handle);

  // Downward debuff arrow on front
  const arrowMat = makeGlossyMat(style.accent, 0.6, 0.1, 0.2);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 0.04), arrowMat);
  shaft.position.set(0, 0.01, 0.2);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.1, 4), arrowMat);
  tip.rotation.x = Math.PI;
  tip.rotation.y = Math.PI / 4;
  tip.position.set(0, -0.08, 0.2);
  icon.add(shaft, tip);

  return icon;
}

function buildExtraLifeIcon(style: PowerUpStyle): THREE.Group {
  const icon = new THREE.Group();

  // Plump 3D heart
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.22);
  heart.bezierCurveTo(-0.04, -0.2, -0.26, -0.04, -0.26, 0.11);
  heart.bezierCurveTo(-0.26, 0.23, -0.14, 0.28, -0.05, 0.22);
  heart.bezierCurveTo(-0.02, 0.19, 0, 0.15, 0, 0.13);
  heart.bezierCurveTo(0, 0.15, 0.02, 0.19, 0.05, 0.22);
  heart.bezierCurveTo(0.14, 0.28, 0.26, 0.23, 0.26, 0.11);
  heart.bezierCurveTo(0.26, -0.04, 0.04, -0.2, 0, -0.22);

  const heartMesh = new THREE.Mesh(
    createExtrudedShape(heart, 0.12, 0.035, 0.035),
    makeGlossyMat(style.color, 0.45, 0.15, 0.14),
  );
  heartMesh.castShadow = true;
  icon.add(heartMesh);

  // Cute glossy highlight
  const shine = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }),
  );
  shine.position.set(-0.11, 0.13, 0.09);
  icon.add(shine);

  // Emerald halo ring
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.018, 8, 24),
    new THREE.MeshBasicMaterial({ color: style.accent }),
  );
  halo.rotation.x = Math.PI / 2.3;
  icon.add(halo);

  return icon;
}

export function createProceduralPowerUp(type: string): THREE.Group {
  const style = POWERUP_STYLES[type] ?? { color: '#eab308', accent: '#fef08a' };
  const group = new THREE.Group();

  // Multi-tiered glossy pedestal
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.06, 20),
    new THREE.MeshStandardMaterial({
      color: style.isDebuff ? '#1e293b' : '#ffffff',
      roughness: 0.25,
      metalness: 0.15,
    }),
  );
  base.position.y = 0.03;
  base.receiveShadow = true;
  group.add(base);

  const innerDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.27, 0.03, 20),
    makeGlossyMat(style.color, 0.35, 0.3, 0.2),
  );
  innerDeck.position.y = 0.075;
  group.add(innerDeck);

  // Neon rim ring
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.028, 10, 24),
    new THREE.MeshBasicMaterial({ color: style.color }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.065;
  rim.name = 'pu_rim';
  group.add(rim);

  // Subtle vertical energy aura column
  const aura = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.3, 0.55, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: style.color,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  aura.position.y = 0.35;
  aura.name = 'pu_aura';
  group.add(aura);

  let icon: THREE.Group;
  switch (type) {
    case 'bomb_up':
      icon = buildBombUpIcon(style);
      break;
    case 'fire_up':
      icon = buildFireUpIcon(style);
      break;
    case 'speed_up':
      icon = buildSpeedUpIcon(style);
      break;
    case 'shield':
      icon = buildShieldIcon(style);
      break;
    case 'remote_bomb':
      icon = buildRemoteBombIcon(style);
      break;
    case 'bomb_kick':
      icon = buildBombKickIcon(style);
      break;
    case 'bomb_pass':
      icon = buildBombPassIcon(style);
      break;
    case 'fire_suit':
      icon = buildFireSuitIcon(style);
      break;
    case 'slow':
      icon = buildSlowIcon(style);
      break;
    case 'extra_life':
      icon = buildExtraLifeIcon(style);
      break;
    default:
      icon = buildBombUpIcon(style);
      break;
  }

  icon.position.y = 0.44;
  icon.name = 'pu_icon';
  group.add(icon);

  return group;
}

export function createProceduralExplosionMesh(explosionKey: string): THREE.Group {
  const isPlasma = explosionKey === 'expl_plasma';
  const group = new THREE.Group();

  const outer = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 12, 10),
    new THREE.MeshBasicMaterial({
      color: isPlasma ? '#c084fc' : '#ff6b6b',
      transparent: true,
      opacity: 0.82,
    }),
  );
  outer.position.y = 0.38;

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 10, 10),
    new THREE.MeshBasicMaterial({
      color: isPlasma ? '#67e8f9' : '#fef08a',
      transparent: true,
      opacity: 0.96,
    }),
  );
  core.position.y = 0.38;

  group.add(outer, core);
  return group;
}

export function createProceduralCrateTexture(baseHex: string, stripeHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Smooth toy-like crate face
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle plank lines
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(16, 16, 224, 24);
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.fillRect(16, 124, 224, 8);

  // Rounded-feel border frame
  ctx.strokeStyle = stripeHex;
  ctx.lineWidth = 22;
  ctx.strokeRect(11, 11, 234, 234);

  // Diagonal cross brace
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(32, 32);
  ctx.lineTo(224, 224);
  ctx.moveTo(224, 32);
  ctx.lineTo(32, 224);
  ctx.stroke();

  // Cute corner rivets
  ctx.fillStyle = '#fef3c7';
  for (const [rx, ry] of [
    [22, 22],
    [234, 22],
    [22, 234],
    [234, 234],
  ]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return tex;
}

export interface ArenaThemeConfig {
  groundA: string;
  groundB: string;
  wallColor: string;
  wallCapColor: string;
  crateBase: string;
  crateStripe: string;
  bgColor: string;
  ambientColor: string;
}

export const ARENA_THEMES: Record<string, ArenaThemeConfig> = {
  GREEN_FOREST: {
    groundA: '#6ee7b7',
    groundB: '#34d399',
    wallColor: '#e2e8f0',
    wallCapColor: '#10b981',
    crateBase: '#fbbf24',
    crateStripe: '#d97706',
    bgColor: '#7dd3fc',
    ambientColor: '#ffffff',
  },
  DESERT_TEMPLE: {
    groundA: '#fde047',
    groundB: '#fbbf24',
    wallColor: '#fed7aa',
    wallCapColor: '#06b6d4',
    crateBase: '#fb923c',
    crateStripe: '#c2410c',
    bgColor: '#fde68a',
    ambientColor: '#fffbeb',
  },
  FROZEN_CASTLE: {
    groundA: '#f0f9ff',
    groundB: '#bae6fd',
    wallColor: '#c7d2fe',
    wallCapColor: '#38bdf8',
    crateBase: '#60a5fa',
    crateStripe: '#2563eb',
    bgColor: '#bae6fd',
    ambientColor: '#f0f9ff',
  },
};

export function createArenaDecorations(arenaCode: string, gridSize: number): THREE.Group {
  const group = new THREE.Group();
  const isForest = arenaCode === 'GREEN_FOREST';
  const isDesert = arenaCode === 'DESERT_TEMPLE';

  // Fluffy clouds around the arena sky
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
  const cloudPositions = [
    [-3.5, 4.5, -2.5],
    [gridSize + 2.5, 5.2, -1.5],
    [-3.0, 5.0, gridSize + 1.5],
    [gridSize + 3.0, 4.2, gridSize + 2.0],
  ];
  for (const [cx, cy, cz] of cloudPositions) {
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 10), cloudMat);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 10), cloudMat);
    const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 10), cloudMat);
    c1.position.set(cx, cy, cz);
    c2.position.set(cx + 0.75, cy - 0.1, cz + 0.1);
    c3.position.set(cx - 0.7, cy - 0.15, cz);
    group.add(c1, c2, c3);
  }

  const positions = [
    [-1.4, -1.4],
    [gridSize + 0.4, -1.4],
    [-1.4, gridSize + 0.4],
    [gridSize + 0.4, gridSize + 0.4],
    [gridSize / 2 - 0.5, -1.6],
    [gridSize / 2 - 0.5, gridSize + 0.6],
    [-1.6, gridSize / 2 - 0.5],
    [gridSize + 0.6, gridSize / 2 - 0.5],
  ];

  const flowerColors = ['#f472b6', '#facc15', '#c084fc', '#fb7185'];

  positions.forEach(([px, pz], i) => {
    if (isForest) {
      // Cute rounded lollipop trees
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.24, 0.9, 10),
        new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.7 }),
      );
      trunk.position.set(px, 0.45, pz);
      trunk.castShadow = true;

      const crown1 = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 12, 12),
        new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.6 }),
      );
      crown1.position.set(px, 1.3, pz);
      crown1.castShadow = true;

      const crown2 = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.6 }),
      );
      crown2.position.set(px + 0.2, 1.72, pz - 0.1);

      // Cute colorful flower beside tree
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 8, 8),
        new THREE.MeshStandardMaterial({ color: flowerColors[i % flowerColors.length], roughness: 0.4 }),
      );
      flower.position.set(px + (px < 0 ? 0.5 : -0.5), 0.16, pz);

      group.add(trunk, crown1, crown2, flower);
    } else if (isDesert) {
      // Cute palm trees & golden gems
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.24, 1.4, 8),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.7 }),
      );
      trunk.position.set(px, 0.7, pz);
      trunk.castShadow = true;
      group.add(trunk);

      for (let a = 0; a < 4; a++) {
        const frond = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 8, 8),
          new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.5 }),
        );
        frond.scale.set(1.6, 0.35, 0.7);
        const angle = (a * Math.PI) / 2;
        frond.position.set(px + Math.cos(angle) * 0.45, 1.42, pz + Math.sin(angle) * 0.45);
        frond.rotation.y = -angle;
        frond.castShadow = true;
        group.add(frond);
      }
    } else {
      // Cute snowmen & ice crystals
      const base = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 12, 12),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }),
      );
      base.position.set(px, 0.4, pz);
      base.castShadow = true;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }),
      );
      head.position.set(px, 0.95, pz);
      head.castShadow = true;
      const nose = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.2, 6),
        new THREE.MeshStandardMaterial({ color: '#fb923c' }),
      );
      nose.rotation.x = Math.PI / 2;
      nose.position.set(px, 0.95, pz + 0.3);
      group.add(base, head, nose);
    }
  });

  return group;
}
