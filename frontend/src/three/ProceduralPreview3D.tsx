import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createProceduralCharacter } from './proceduralCharacters';
import { createProceduralBomb, createProceduralExplosionMesh } from './proceduralProps';

interface Props {
  itemType: string;
  assetKey: string;
  height?: number;
}

export const ProceduralPreview3D: React.FC<Props> = ({ itemType, assetKey, height = 160 }) => {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const width = el.clientWidth || 200;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 1.1, 2.5);
    camera.lookAt(0, 0.55, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const amb = new THREE.AmbientLight('#ffffff', 0.85);
    const dir = new THREE.DirectionalLight('#ffffff', 1.1);
    dir.position.set(2, 4, 3);
    scene.add(amb, dir);

    let obj: THREE.Object3D;
    if (itemType === 'character' || itemType === 'character_skin') {
      obj = createProceduralCharacter(
        itemType === 'character_skin' ? 'char_pyro_bot' : assetKey,
        itemType === 'character_skin' ? assetKey : undefined,
      );
    } else if (itemType === 'bomb_skin') {
      obj = createProceduralBomb(assetKey);
      obj.scale.setScalar(1.4);
    } else if (itemType === 'explosion_effect') {
      obj = createProceduralExplosionMesh(assetKey);
      obj.scale.setScalar(1.3);
    } else {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.4 }),
      );
      gem.position.y = 0.55;
      obj = gem;
    }
    scene.add(obj);

    let dragging = false;
    let prevX = 0;
    let rotY = 0.35;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      prevX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      rotY += (e.clientX - prevX) * 0.015;
      prevX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      if (!dragging) rotY += 0.012;
      obj.rotation.y = rotY;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
    };
  }, [itemType, assetKey, height]);

  return <div ref={mountRef} style={{ height }} className="w-full cursor-grab active:cursor-grabbing" />;
};
