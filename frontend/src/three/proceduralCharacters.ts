import * as THREE from 'three';

export interface CharacterPalette {
  primary: string;
  secondary: string;
  accent: string;
  visor?: string;
}

const CHARACTER_PALETTES: Record<string, CharacterPalette> = {
  char_pyro_bot: { primary: '#ef4444', secondary: '#f59e0b', accent: '#334155' },
  char_moss_hop: { primary: '#22c55e', secondary: '#a3e635', accent: '#15803d' },
  char_frost_cub: { primary: '#38bdf8', secondary: '#f0f9ff', accent: '#0284c7' },
  char_sand_fox: { primary: '#f59e0b', secondary: '#fef3c7', accent: '#b45309' },
  char_volt_imp: { primary: '#eab308', secondary: '#6366f1', accent: '#312e81' },
  char_astro_pug: { primary: '#a855f7', secondary: '#f8fafc', accent: '#e2e8f0' },
  char_coral_fin: { primary: '#06b6d4', secondary: '#fb7185', accent: '#0e7490' },
  char_void_knight: { primary: '#312e81', secondary: '#ec4899', accent: '#1e1b4b', visor: '#38bdf8' },
  skin_gold_pyro: { primary: '#fbbf24', secondary: '#ffffff', accent: '#78350f' },
};

export function createProceduralCharacter(
  characterKey: string,
  skinKey?: string,
  customColor?: string,
): THREE.Group {
  const key = skinKey && CHARACTER_PALETTES[skinKey] ? skinKey : characterKey;
  const basePal = CHARACTER_PALETTES[key] ?? CHARACTER_PALETTES.char_pyro_bot;
  const pal: CharacterPalette = customColor
    ? { ...basePal, primary: customColor }
    : basePal;

  const root = new THREE.Group();
  root.name = 'character_root';

  const bodyMat = new THREE.MeshStandardMaterial({ color: pal.primary, roughness: 0.45, metalness: 0.1 });
  const secMat = new THREE.MeshStandardMaterial({ color: pal.secondary, roughness: 0.4, metalness: 0.15 });
  const accMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.5, metalness: 0.2 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });
  const shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  // Torso (rounded capsule-like cylinder + sphere)
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.18, 6, 12), bodyMat);
  torso.position.y = 0.36;
  torso.castShadow = true;
  root.add(torso);

  // Belly badge
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 10), secMat);
  belly.position.set(0, 0.34, 0.14);
  belly.scale.set(1, 0.9, 0.55);
  root.add(belly);

  // Feet
  const leftFoot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), accMat);
  leftFoot.position.set(-0.12, 0.09, 0.04);
  leftFoot.scale.set(1, 0.7, 1.3);
  leftFoot.castShadow = true;
  leftFoot.name = 'left_foot';
  root.add(leftFoot);

  const rightFoot = leftFoot.clone();
  rightFoot.position.x = 0.12;
  rightFoot.name = 'right_foot';
  root.add(rightFoot);

  // Arms
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.12, 4, 8), secMat);
  leftArm.position.set(-0.29, 0.38, 0);
  leftArm.rotation.z = 0.35;
  leftArm.castShadow = true;
  leftArm.name = 'left_arm';
  root.add(leftArm);

  const rightArm = leftArm.clone();
  rightArm.position.x = 0.29;
  rightArm.rotation.z = -0.35;
  rightArm.name = 'right_arm';
  root.add(rightArm);

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.72;
  headGroup.name = 'head';

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), bodyMat);
  head.castShadow = true;
  headGroup.add(head);

  // Eyes (unless Void Knight uses glowing visor)
  if (characterKey === 'char_void_knight') {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.09, 0.14),
      new THREE.MeshStandardMaterial({
        color: pal.visor ?? '#38bdf8',
        emissive: pal.visor ?? '#38bdf8',
        emissiveIntensity: 0.9,
      }),
    );
    visor.position.set(0, 0.02, 0.19);
    headGroup.add(visor);
  } else {
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    eyeL.position.set(-0.09, 0.03, 0.22);
    const shineL = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), shineMat);
    shineL.position.set(-0.075, 0.045, 0.255);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.09;
    const shineR = shineL.clone();
    shineR.position.x = 0.105;
    headGroup.add(eyeL, shineL, eyeR, shineR);
  }

  // Unique procedural silhouette details per character
  switch (characterKey) {
    case 'char_pyro_bot': {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.18, 8), accMat);
      stalk.position.y = 0.28;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 0.8 }),
      );
      bulb.position.y = 0.39;
      headGroup.add(stalk, bulb);
      break;
    }
    case 'char_moss_hop': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.12, 6), accMat);
      stem.position.y = 0.26;
      const leaf1 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 5), secMat);
      leaf1.position.set(0.08, 0.32, 0);
      leaf1.rotation.z = -0.9;
      const leaf2 = leaf1.clone();
      leaf2.position.x = -0.08;
      leaf2.rotation.z = 0.9;
      headGroup.add(stem, leaf1, leaf2);
      break;
    }
    case 'char_frost_cub': {
      const earL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), secMat);
      earL.position.set(-0.18, 0.2, 0);
      const earR = earL.clone();
      earR.position.x = 0.18;
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 16), secMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = -0.18;
      headGroup.add(earL, earR, scarf);
      break;
    }
    case 'char_sand_fox': {
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), secMat);
      earL.position.set(-0.15, 0.26, 0);
      earL.rotation.z = 0.25;
      const earR = earL.clone();
      earR.position.x = 0.15;
      earR.rotation.z = -0.25;
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 6), secMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, -0.04, 0.26);
      headGroup.add(earL, earR, snout);
      break;
    }
    case 'char_volt_imp': {
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 5), secMat);
      hornL.position.set(-0.13, 0.25, 0);
      hornL.rotation.z = 0.35;
      const hornR = hornL.clone();
      hornR.position.x = 0.13;
      hornR.rotation.z = -0.35;
      headGroup.add(hornL, hornR);
      break;
    }
    case 'char_astro_pug': {
      const visor = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 14, 12),
        new THREE.MeshStandardMaterial({
          color: '#bae6fd',
          transparent: true,
          opacity: 0.38,
          roughness: 0.1,
          metalness: 0.2,
        }),
      );
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.045, 8, 16), secMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = -0.16;
      headGroup.add(visor, collar);
      break;
    }
    case 'char_coral_fin': {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.26), secMat);
      fin.position.set(0, 0.22, -0.04);
      const cheekL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 4), secMat);
      cheekL.rotation.z = 1.2;
      cheekL.position.set(-0.26, -0.02, 0);
      const cheekR = cheekL.clone();
      cheekR.rotation.z = -1.2;
      cheekR.position.x = 0.26;
      headGroup.add(fin, cheekL, cheekR);
      break;
    }
    case 'char_void_knight': {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.3), secMat);
      crest.position.set(0, 0.26, -0.02);
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 4), secMat);
      hornL.position.set(-0.18, 0.2, 0.05);
      hornL.rotation.z = 0.5;
      const hornR = hornL.clone();
      hornR.position.x = 0.18;
      hornR.rotation.z = -0.5;
      headGroup.add(crest, hornL, hornR);
      break;
    }
  }

  root.add(headGroup);
  return root;
}

export function animateCharacter(
  group: THREE.Group,
  isMoving: boolean,
  alive: boolean,
  timeSec: number,
): void {
  if (!alive) {
    group.scale.setScalar(Math.max(0.01, group.scale.x * 0.9));
    group.rotation.y += 0.15;
    return;
  }
  group.scale.setScalar(1);

  const leftFoot = group.getObjectByName('left_foot');
  const rightFoot = group.getObjectByName('right_foot');
  const leftArm = group.getObjectByName('left_arm');
  const rightArm = group.getObjectByName('right_arm');

  if (isMoving) {
    const swing = Math.sin(timeSec * 14) * 0.1;
    if (leftFoot) leftFoot.position.z = 0.04 + swing;
    if (rightFoot) rightFoot.position.z = 0.04 - swing;
    if (leftArm) leftArm.rotation.x = -swing * 3;
    if (rightArm) rightArm.rotation.x = swing * 3;
    group.position.y = Math.abs(Math.sin(timeSec * 14)) * 0.06;
  } else {
    if (leftFoot) leftFoot.position.z = 0.04;
    if (rightFoot) rightFoot.position.z = 0.04;
    if (leftArm) leftArm.rotation.x = 0;
    if (rightArm) rightArm.rotation.x = 0;
    group.position.y = Math.sin(timeSec * 3) * 0.02;
  }
}
