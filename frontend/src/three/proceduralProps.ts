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

const POWERUP_COLORS: Record<string, { color: string; shape: 'box' | 'octa' | 'torus' | 'cone' }> = {
  bomb_up: { color: '#3b82f6', shape: 'octa' },
  fire_up: { color: '#ff4d6d', shape: 'cone' },
  speed_up: { color: '#22c55e', shape: 'cone' },
  shield: { color: '#06b6d4', shape: 'torus' },
  remote_bomb: { color: '#a855f7', shape: 'box' },
  bomb_kick: { color: '#f97316', shape: 'box' },
  bomb_pass: { color: '#ec4899', shape: 'torus' },
  fire_suit: { color: '#fbbf24', shape: 'octa' },
  slow: { color: '#94a3b8', shape: 'box' },
  extra_life: { color: '#10b981', shape: 'octa' },
};

export function createProceduralPowerUp(type: string): THREE.Group {
  const cfg = POWERUP_COLORS[type] ?? { color: '#eab308', shape: 'box' };
  const group = new THREE.Group();

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.34, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.1 }),
  );
  pedestal.position.y = 0.05;
  group.add(pedestal);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(0.31, 0.03, 8, 18),
    new THREE.MeshBasicMaterial({ color: cfg.color }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.09;
  group.add(rim);

  const mat = new THREE.MeshStandardMaterial({
    color: cfg.color,
    emissive: cfg.color,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  let iconGeo: THREE.BufferGeometry;
  if (cfg.shape === 'octa') iconGeo = new THREE.OctahedronGeometry(0.24, 0);
  else if (cfg.shape === 'torus') iconGeo = new THREE.TorusGeometry(0.17, 0.065, 10, 16);
  else if (cfg.shape === 'cone') iconGeo = new THREE.ConeGeometry(0.19, 0.36, 8);
  else iconGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);

  const icon = new THREE.Mesh(iconGeo, mat);
  icon.position.y = 0.42;
  icon.name = 'pu_icon';
  icon.castShadow = true;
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
