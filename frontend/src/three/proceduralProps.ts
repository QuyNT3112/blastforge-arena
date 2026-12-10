import * as THREE from 'three';

export function createProceduralBomb(bombSkinKey: string): THREE.Group {
  const group = new THREE.Group();
  const isCrystal = bombSkinKey === 'bomb_crystal';
  const isPumpkin = bombSkinKey === 'bomb_pumpkin';

  const bodyGeo = isCrystal
    ? new THREE.OctahedronGeometry(0.32, 0)
    : isPumpkin
      ? new THREE.SphereGeometry(0.32, 10, 8)
      : new THREE.SphereGeometry(0.3, 14, 12);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isCrystal ? '#38bdf8' : isPumpkin ? '#ea580c' : '#1e293b',
    roughness: isCrystal ? 0.15 : 0.45,
    metalness: isCrystal ? 0.5 : 0.3,
    emissive: isCrystal ? '#0284c7' : '#000000',
    emissiveIntensity: isCrystal ? 0.35 : 0,
  });

  const body = new THREE.Mesh(bodyGeo, bodyMat);
  if (isPumpkin) body.scale.set(1.1, 0.85, 1.1);
  body.position.y = 0.32;
  body.castShadow = true;
  group.add(body);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.6, roughness: 0.3 }),
  );
  cap.position.y = 0.6;
  group.add(cap);

  const spark = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 8, 8),
    new THREE.MeshBasicMaterial({ color: isCrystal ? '#c084fc' : '#fde047' }),
  );
  spark.position.set(0.04, 0.72, 0);
  spark.name = 'fuse_spark';
  group.add(spark);

  return group;
}

const POWERUP_COLORS: Record<string, { color: string; shape: 'box' | 'octa' | 'torus' | 'cone' }> = {
  bomb_up: { color: '#3b82f6', shape: 'octa' },
  fire_up: { color: '#ef4444', shape: 'cone' },
  speed_up: { color: '#22c55e', shape: 'cone' },
  shield: { color: '#06b6d4', shape: 'torus' },
  remote_bomb: { color: '#a855f7', shape: 'box' },
  bomb_kick: { color: '#f97316', shape: 'box' },
  bomb_pass: { color: '#ec4899', shape: 'torus' },
  fire_suit: { color: '#f59e0b', shape: 'octa' },
  slow: { color: '#64748b', shape: 'box' },
  extra_life: { color: '#10b981', shape: 'octa' },
};

export function createProceduralPowerUp(type: string): THREE.Group {
  const cfg = POWERUP_COLORS[type] ?? { color: '#eab308', shape: 'box' };
  const group = new THREE.Group();

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.32, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 }),
  );
  pedestal.position.y = 0.05;
  group.add(pedestal);

  const mat = new THREE.MeshStandardMaterial({
    color: cfg.color,
    emissive: cfg.color,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });

  let iconGeo: THREE.BufferGeometry;
  if (cfg.shape === 'octa') iconGeo = new THREE.OctahedronGeometry(0.22, 0);
  else if (cfg.shape === 'torus') iconGeo = new THREE.TorusGeometry(0.16, 0.06, 8, 14);
  else if (cfg.shape === 'cone') iconGeo = new THREE.ConeGeometry(0.18, 0.34, 6);
  else iconGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);

  const icon = new THREE.Mesh(iconGeo, mat);
  icon.position.y = 0.38;
  icon.name = 'pu_icon';
  icon.castShadow = true;
  group.add(icon);

  return group;
}

export function createProceduralExplosionMesh(explosionKey: string): THREE.Group {
  const isPlasma = explosionKey === 'expl_plasma';
  const group = new THREE.Group();

  const outer = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 10, 8),
    new THREE.MeshBasicMaterial({
      color: isPlasma ? '#a855f7' : '#ef4444',
      transparent: true,
      opacity: 0.78,
    }),
  );
  outer.position.y = 0.35;

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshBasicMaterial({
      color: isPlasma ? '#38bdf8' : '#fef08a',
      transparent: true,
      opacity: 0.95,
    }),
  );
  core.position.y = 0.35;

  group.add(outer, core);
  return group;
}

export function createProceduralCrateTexture(baseHex: string, stripeHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 64, 64);

  ctx.strokeStyle = stripeHex;
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 56, 56);
  ctx.beginPath();
  ctx.moveTo(6, 6);
  ctx.lineTo(58, 58);
  ctx.moveTo(58, 6);
  ctx.lineTo(6, 58);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

export interface ArenaThemeConfig {
  groundA: string;
  groundB: string;
  wallColor: string;
  crateBase: string;
  crateStripe: string;
  bgColor: string;
  ambientColor: string;
}

export const ARENA_THEMES: Record<string, ArenaThemeConfig> = {
  GREEN_FOREST: {
    groundA: '#4ade80',
    groundB: '#22c55e',
    wallColor: '#475569',
    crateBase: '#a16207',
    crateStripe: '#713f12',
    bgColor: '#0f291e',
    ambientColor: '#dcfce7',
  },
  DESERT_TEMPLE: {
    groundA: '#fcd34d',
    groundB: '#f59e0b',
    wallColor: '#78716c',
    crateBase: '#d97706',
    crateStripe: '#92400e',
    bgColor: '#2a1c0f',
    ambientColor: '#fef3c7',
  },
  FROZEN_CASTLE: {
    groundA: '#e0f2fe',
    groundB: '#bae6fd',
    wallColor: '#334155',
    crateBase: '#38bdf8',
    crateStripe: '#0284c7',
    bgColor: '#0c1e33',
    ambientColor: '#e0f2fe',
  },
};

export function createArenaDecorations(arenaCode: string, gridSize: number): THREE.Group {
  const group = new THREE.Group();
  const isForest = arenaCode === 'GREEN_FOREST';
  const isDesert = arenaCode === 'DESERT_TEMPLE';

  const positions = [
    [-1.4, -1.4],
    [gridSize + 0.4, -1.4],
    [-1.4, gridSize + 0.4],
    [gridSize + 0.4, gridSize + 0.4],
    [gridSize / 2 - 0.5, -1.6],
    [gridSize / 2 - 0.5, gridSize + 0.6],
  ];

  for (const [px, pz] of positions) {
    if (isForest) {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.25, 0.9, 6),
        new THREE.MeshStandardMaterial({ color: '#78350f' }),
      );
      trunk.position.set(px, 0.45, pz);
      const foliage = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 1.5, 7),
        new THREE.MeshStandardMaterial({ color: '#15803d' }),
      );
      foliage.position.set(px, 1.45, pz);
      foliage.castShadow = true;
      group.add(trunk, foliage);
    } else if (isDesert) {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.38, 1.8, 8),
        new THREE.MeshStandardMaterial({ color: '#d6d3d1' }),
      );
      pillar.position.set(px, 0.9, pz);
      pillar.castShadow = true;
      group.add(pillar);
    } else {
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 2.0, 4),
        new THREE.MeshStandardMaterial({ color: '#7dd3fc', roughness: 0.2 }),
      );
      spire.position.set(px, 1.0, pz);
      spire.castShadow = true;
      group.add(spire);
    }
  }
  return group;
}
