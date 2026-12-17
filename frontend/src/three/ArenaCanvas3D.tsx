import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { animateCharacter, createProceduralCharacter } from './proceduralCharacters';
import {
  ARENA_THEMES,
  createArenaDecorations,
  createProceduralBomb,
  createProceduralCrateTexture,
  createProceduralExplosionMesh,
  createProceduralPowerUp,
} from './proceduralProps';

export interface SnapshotPlayer {
  id: string;
  userId: string | null;
  name: string;
  isAi: boolean;
  x: number;
  y: number;
  facing: 'none' | 'up' | 'down' | 'left' | 'right';
  alive: boolean;
  lives: number;
  maxBombs: number;
  bombRange: number;
  speed: number;
  hasRemote: boolean;
  hasKick: boolean;
  hasBombPass: boolean;
  hasShield: boolean;
  hasFireSuit: boolean;
  eliminations: number;
  finalRank: number | null;
  cosmetics: {
    characterKey: string;
    skinKey?: string;
    customColor?: string;
    bombSkinKey: string;
    explosionKey: string;
    trailKey: string;
  };
}

export interface Snapshot {
  arenaCode: string;
  gridSize: number;
  grid: number[][];
  players: SnapshotPlayer[];
  bombs: Array<{ id: string; x: number; y: number; fx: number; fy: number; fuseRemaining: number; bombSkinKey: string }>;
  powerups: Array<{ id: string; x: number; y: number; type: string }>;
  explosions: Array<{ id: string; cells: Array<{ x: number; y: number }>; remaining: number; explosionKey: string }>;
}

interface Props {
  snapshot: Snapshot | null;
}

const FACING_YAW: Record<string, number> = {
  down: 0,
  up: Math.PI,
  left: -Math.PI / 2,
  right: Math.PI / 2,
  none: 0,
};

export const ArenaCanvas3D: React.FC<Props> = ({ snapshot }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const snapshotRef = useRef<Snapshot | null>(snapshot);
  snapshotRef.current = snapshot;

  useEffect(() => {
    const el = mountRef.current;
    if (!el || !snapshotRef.current) return;

    const snap0 = snapshotRef.current;
    const theme = ARENA_THEMES[snap0.arenaCode] ?? ARENA_THEMES.GREEN_FOREST;
    const gridSize = snap0.gridSize;
    const center = (gridSize - 1) / 2;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme.bgColor);
    scene.fog = new THREE.Fog(theme.bgColor, 26, 52);

    const camera = new THREE.PerspectiveCamera(44, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.set(center, 15.5, center + 10.5);
    camera.lookAt(center, 0, center);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight('#ffffff', theme.groundB, 0.85);
    const amb = new THREE.AmbientLight(theme.ambientColor, 0.45);
    const dir = new THREE.DirectionalLight('#fffbeb', 1.15);
    dir.position.set(center + 8, 18, center + 6);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.left = -12;
    dir.shadow.camera.right = 12;
    dir.shadow.camera.top = 12;
    dir.shadow.camera.bottom = -12;
    scene.add(hemi, amb, dir);

    // Floor tiles
    const tileGeo = new THREE.BoxGeometry(1, 0.24, 1);
    const matA = new THREE.MeshStandardMaterial({ color: theme.groundA, roughness: 0.65 });
    const matB = new THREE.MeshStandardMaterial({ color: theme.groundB, roughness: 0.65 });
    const wallBaseGeo = new THREE.BoxGeometry(0.94, 0.72, 0.94);
    const wallCapGeo = new THREE.BoxGeometry(0.98, 0.24, 0.98);
    const wallMat = new THREE.MeshStandardMaterial({ color: theme.wallColor, roughness: 0.45 });
    const wallCapMat = new THREE.MeshStandardMaterial({ color: theme.wallCapColor, roughness: 0.38 });

    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        const tile = new THREE.Mesh(tileGeo, (x + y) % 2 === 0 ? matA : matB);
        tile.position.set(x, -0.12, y);
        tile.receiveShadow = true;
        scene.add(tile);

        if (snap0.grid[y][x] === 1) {
          const wall = new THREE.Mesh(wallBaseGeo, wallMat);
          wall.position.set(x, 0.36, y);
          wall.castShadow = true;
          wall.receiveShadow = true;
          const wallCap = new THREE.Mesh(wallCapGeo, wallCapMat);
          wallCap.position.set(x, 0.82, y);
          wallCap.castShadow = true;
          wallCap.receiveShadow = true;
          scene.add(wall, wallCap);
        }
      }
    }

    scene.add(createArenaDecorations(snap0.arenaCode, gridSize));

    // Destructible crates pool
    const crateTex = createProceduralCrateTexture(theme.crateBase, theme.crateStripe);
    const crateMat = new THREE.MeshStandardMaterial({ map: crateTex, roughness: 0.7 });
    const crateGeo = new THREE.BoxGeometry(0.9, 0.86, 0.9);
    const crateMeshes = new Map<string, THREE.Mesh>();

    const playerMeshes = new Map<string, { group: THREE.Group; prevX: number; prevY: number; shield: THREE.Mesh }>();
    const bombMeshes = new Map<string, THREE.Group>();
    const powerupMeshes = new Map<string, THREE.Group>();
    const explosionMeshes = new Map<string, THREE.Group>();

    const clock = new THREE.Clock();
    let raf = 0;

    const handleResize = () => {
      if (!el) return;
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(el.clientWidth, el.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const snap = snapshotRef.current;
      if (!snap) return;

      // Sync crates
      const activeCrates = new Set<string>();
      for (let y = 0; y < snap.gridSize; y++) {
        for (let x = 0; x < snap.gridSize; x++) {
          if (snap.grid[y][x] === 2) {
            const key = `${x},${y}`;
            activeCrates.add(key);
            if (!crateMeshes.has(key)) {
              const m = new THREE.Mesh(crateGeo, crateMat);
              m.position.set(x, 0.43, y);
              m.castShadow = true;
              m.receiveShadow = true;
              scene.add(m);
              crateMeshes.set(key, m);
            }
          }
        }
      }
      for (const [key, m] of crateMeshes.entries()) {
        if (!activeCrates.has(key)) {
          scene.remove(m);
          crateMeshes.delete(key);
        }
      }

      // Sync players with smooth interpolation
      for (const p of snap.players) {
        let entry = playerMeshes.get(p.id);
        if (!entry) {
          const group = createProceduralCharacter(
            p.cosmetics.characterKey,
            p.cosmetics.skinKey,
            p.cosmetics.customColor,
          );
          const shield = new THREE.Mesh(
            new THREE.SphereGeometry(0.55, 14, 12),
            new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.32, wireframe: true }),
          );
          shield.position.y = 0.48;
          shield.visible = false;
          group.add(shield);
          group.position.set(p.x, 0, p.y);
          scene.add(group);
          entry = { group, prevX: p.x, prevY: p.y, shield };
          playerMeshes.set(p.id, entry);
        }

        const lerpX = THREE.MathUtils.lerp(entry.group.position.x, p.x, 0.35);
        const lerpZ = THREE.MathUtils.lerp(entry.group.position.z, p.y, 0.35);
        const moved = Math.hypot(lerpX - entry.prevX, lerpZ - entry.prevY) > 0.005;
        entry.prevX = lerpX;
        entry.prevY = lerpZ;
        entry.group.position.x = lerpX;
        entry.group.position.z = lerpZ;
        entry.group.rotation.y = FACING_YAW[p.facing] ?? 0;
        entry.shield.visible = p.hasShield || p.hasFireSuit;
        animateCharacter(entry.group, moved, p.alive, t);
      }

      // Sync bombs
      const activeBombIds = new Set<string>();
      for (const b of snap.bombs) {
        activeBombIds.add(b.id);
        let bm = bombMeshes.get(b.id);
        if (!bm) {
          bm = createProceduralBomb(b.bombSkinKey);
          scene.add(bm);
          bombMeshes.set(b.id, bm);
        }
        bm.position.set(b.fx, 0, b.fy);
        const pulse = 1 + Math.sin(t * 14) * 0.12;
        bm.scale.setScalar(pulse);
      }
      for (const [id, bm] of bombMeshes.entries()) {
        if (!activeBombIds.has(id)) {
          scene.remove(bm);
          bombMeshes.delete(id);
        }
      }

      // Sync powerups
      const activePuIds = new Set<string>();
      for (const pu of snap.powerups) {
        activePuIds.add(pu.id);
        let pm = powerupMeshes.get(pu.id);
        if (!pm) {
          pm = createProceduralPowerUp(pu.type);
          pm.position.set(pu.x, 0, pu.y);
          scene.add(pm);
          powerupMeshes.set(pu.id, pm);
        }
        const icon = pm.getObjectByName('pu_icon');
        if (icon) {
          icon.rotation.y = t * 2.2;
          icon.position.y = 0.45 + Math.sin(t * 3.8 + pu.x + pu.y) * 0.065;
        }
        const aura = pm.getObjectByName('pu_aura');
        if (aura) {
          const pulse = 1 + Math.sin(t * 4.2 + pu.x) * 0.07;
          aura.scale.set(pulse, 1, pulse);
        }
      }
      for (const [id, pm] of powerupMeshes.entries()) {
        if (!activePuIds.has(id)) {
          scene.remove(pm);
          powerupMeshes.delete(id);
        }
      }

      // Sync explosions
      const activeExpIds = new Set<string>();
      for (const exp of snap.explosions) {
        for (const cell of exp.cells) {
          const eid = `${exp.id}:${cell.x},${cell.y}`;
          activeExpIds.add(eid);
          let em = explosionMeshes.get(eid);
          if (!em) {
            em = createProceduralExplosionMesh(exp.explosionKey);
            em.position.set(cell.x, 0, cell.y);
            scene.add(em);
            explosionMeshes.set(eid, em);
          }
          const scale = Math.max(0.4, Math.min(1.25, exp.remaining * 2.2));
          em.scale.setScalar(scale);
        }
      }
      for (const [id, em] of explosionMeshes.entries()) {
        if (!activeExpIds.has(id)) {
          scene.remove(em);
          explosionMeshes.delete(id);
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    };
  }, [snapshot?.arenaCode]);

  return <div ref={mountRef} className="w-full h-full min-h-[480px] rounded-xl overflow-hidden border border-slate-800" />;
};
