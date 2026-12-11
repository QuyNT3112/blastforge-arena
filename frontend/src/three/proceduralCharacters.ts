import * as THREE from 'three';

export interface CharacterPalette {
  primary: string;
  secondary: string;
  accent: string;
  visor?: string;
}

const CHARACTER_PALETTES: Record<string, CharacterPalette> = {
  char_pyro_bot: { primary: '#ff4d6d', secondary: '#ffd166', accent: '#334155' },
  char_moss_hop: { primary: '#38d399', secondary: '#bef264', accent: '#15803d' },
  char_frost_cub: { primary: '#38bdf8', secondary: '#f8fafc', accent: '#0284c7' },
  char_sand_fox: { primary: '#fb923c', secondary: '#fef3c7', accent: '#b45309' },
  char_volt_imp: { primary: '#facc15', secondary: '#818cf8', accent: '#312e81' },
  char_astro_pug: { primary: '#c084fc', secondary: '#ffffff', accent: '#e2e8f0' },
  char_coral_fin: { primary: '#22d3ee', secondary: '#fb7185', accent: '#0e7490' },
  char_void_knight: { primary: '#4f46e5', secondary: '#f472b6', accent: '#1e1b4b', visor: '#38bdf8' },
  skin_gold_pyro: { primary: '#fbbf24', secondary: '#ffffff', accent: '#78350f' },
};

export function createProceduralCharacter(
  characterKey: string,
  skinKey?: string,
  customColor?: string,
): THREE.Group {
  const key = skinKey && CHARACTER_PALETTES[skinKey] ? skinKey : characterKey;
  const basePal = CHARACTER_PALETTES[key] ?? CHARACTER_PALETTES.char_pyro_bot;
  const pal: CharacterPalette = customColor ? { ...basePal, primary: customColor } : basePal;

  const root = new THREE.Group();
  root.name = 'character_root';

  // Glossy toy-like materials
  const bodyMat = new THREE.MeshStandardMaterial({ color: pal.primary, roughness: 0.32, metalness: 0.06 });
  const secMat = new THREE.MeshStandardMaterial({ color: pal.secondary, roughness: 0.35, metalness: 0.08 });
  const accMat = new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.4, metalness: 0.12 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: '#fda4af', roughness: 0.6 });
  const shineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  // Chubby chibi torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.16, 8, 16), bodyMat);
  torso.position.y = 0.35;
  torso.castShadow = true;
  root.add(torso);

  // Cute belly patch
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), secMat);
  belly.position.set(0, 0.33, 0.15);
  belly.scale.set(1, 0.92, 0.52);
  root.add(belly);

  // Cute rounded backpack / booster on back (looks great from top-down camera!)
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.14), secMat);
  pack.position.set(0, 0.38, -0.22);
  pack.castShadow = true;
  root.add(pack);
  const packCap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10), accMat);
  packCap.position.set(0, 0.51, -0.22);
  root.add(packCap);

  // Chunky rounded shoes
  const leftFoot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), accMat);
  leftFoot.position.set(-0.12, 0.09, 0.05);
  leftFoot.scale.set(1, 0.72, 1.35);
  leftFoot.castShadow = true;
  leftFoot.name = 'left_foot';
  root.add(leftFoot);

  const rightFoot = leftFoot.clone();
  rightFoot.position.x = 0.12;
  rightFoot.name = 'right_foot';
  root.add(rightFoot);

  // Cute stubby arms with mittens
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.29, 0.39, 0);
  leftArm.rotation.z = 0.4;
  leftArm.name = 'left_arm';
  const armMeshL = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.11, 6, 10), bodyMat);
  armMeshL.castShadow = true;
  const handMeshL = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), secMat);
  handMeshL.position.y = -0.09;
  leftArm.add(armMeshL, handMeshL);
  root.add(leftArm);

  const rightArm = leftArm.clone();
  rightArm.position.x = 0.29;
  rightArm.rotation.z = -0.4;
  rightArm.name = 'right_arm';
  root.add(rightArm);

  // Big expressive chibi head
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.75;
  headGroup.name = 'head';

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 18, 16), bodyMat);
  head.scale.set(1.06, 0.96, 1.0);
  head.castShadow = true;
  headGroup.add(head);

  // Eyes + rosy cheeks
  if (characterKey === 'char_void_knight') {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.1, 0.16),
      new THREE.MeshStandardMaterial({
        color: pal.visor ?? '#38bdf8',
        emissive: pal.visor ?? '#38bdf8',
        emissiveIntensity: 0.95,
      }),
    );
    visor.position.set(0, 0.02, 0.22);
    headGroup.add(visor);
  } else {
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 12), eyeMat);
    eyeL.position.set(-0.11, 0.03, 0.25);
    const shineL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), shineMat);
    shineL.position.set(-0.09, 0.055, 0.30);
    const shineL2 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), shineMat);
    shineL2.position.set(-0.125, 0.01, 0.302);

    const eyeR = eyeL.clone();
    eyeR.position.x = 0.11;
    const shineR = shineL.clone();
    shineR.position.x = 0.13;
    const shineR2 = shineL2.clone();
    shineR2.position.x = 0.095;

    // Rosy cheeks
    const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), cheekMat);
    cheekL.position.set(-0.18, -0.05, 0.22);
    cheekL.scale.set(1.2, 0.7, 0.5);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.18;

    // Happy little smile
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.04, 0.012, 6, 12, Math.PI),
      eyeMat,
    );
    smile.position.set(0, -0.04, 0.275);
    smile.rotation.z = Math.PI;

    headGroup.add(eyeL, shineL, shineL2, eyeR, shineR, shineR2, cheekL, cheekR, smile);
  }

  // Unique cute silhouette details per character
  switch (characterKey) {
    case 'char_pyro_bot': {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.18, 8), accMat);
      stalk.position.y = 0.31;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#f59e0b', emissiveIntensity: 0.9 }),
      );
      bulb.position.y = 0.42;
      const headsetL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), secMat);
      headsetL.rotation.z = Math.PI / 2;
      headsetL.position.set(-0.3, 0.02, 0);
      const headsetR = headsetL.clone();
      headsetR.position.x = 0.3;
      headGroup.add(stalk, bulb, headsetL, headsetR);
      break;
    }
    case 'char_moss_hop': {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.14, 6), accMat);
      stem.position.y = 0.29;
      const leaf1 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), secMat);
      leaf1.scale.set(1.3, 0.5, 0.8);
      leaf1.position.set(0.09, 0.36, 0);
      leaf1.rotation.z = 0.4;
      const leaf2 = leaf1.clone();
      leaf2.position.x = -0.09;
      leaf2.rotation.z = -0.4;
      headGroup.add(stem, leaf1, leaf2);
      break;
    }
    case 'char_frost_cub': {
      const earL = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), secMat);
      earL.position.set(-0.21, 0.22, 0);
      const earR = earL.clone();
      earR.position.x = 0.21;
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 16), secMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = -0.2;
      headGroup.add(earL, earR, scarf);
      break;
    }
    case 'char_sand_fox': {
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.26, 6), secMat);
      earL.position.set(-0.17, 0.29, 0);
      earL.rotation.z = 0.28;
      const earR = earL.clone();
      earR.position.x = 0.17;
      earR.rotation.z = -0.28;
      headGroup.add(earL, earR);
      break;
    }
    case 'char_volt_imp': {
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 8), secMat);
      hornL.position.set(-0.15, 0.28, 0);
      hornL.rotation.z = 0.35;
      const hornR = hornL.clone();
      hornR.position.x = 0.15;
      hornR.rotation.z = -0.35;
      headGroup.add(hornL, hornR);
      break;
    }
    case 'char_astro_pug': {
      const visor = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 16, 14),
        new THREE.MeshStandardMaterial({
          color: '#bae6fd',
          transparent: true,
          opacity: 0.35,
          roughness: 0.1,
          metalness: 0.2,
        }),
      );
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 8, 16), secMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = -0.18;
      headGroup.add(visor, collar);
      break;
    }
    case 'char_coral_fin': {
      const fin = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), secMat);
      fin.scale.set(0.35, 1.1, 1.2);
      fin.position.set(0, 0.27, -0.04);
      headGroup.add(fin);
      break;
    }
    case 'char_void_knight': {
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.32), secMat);
      crest.position.set(0, 0.29, -0.02);
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 6), secMat);
      hornL.position.set(-0.2, 0.22, 0.05);
      hornL.rotation.z = 0.5;
      const hornR = hornL.clone();
      hornR.position.x = 0.2;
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
  const head = group.getObjectByName('head');

  if (isMoving) {
    const swing = Math.sin(timeSec * 15) * 0.12;
    if (leftFoot) leftFoot.position.z = 0.05 + swing;
    if (rightFoot) rightFoot.position.z = 0.05 - swing;
    if (leftArm) leftArm.rotation.x = -swing * 3.5;
    if (rightArm) rightArm.rotation.x = swing * 3.5;
    if (head) head.rotation.z = Math.sin(timeSec * 15) * 0.06;
    group.position.y = Math.abs(Math.sin(timeSec * 15)) * 0.08;
  } else {
    if (leftFoot) leftFoot.position.z = 0.05;
    if (rightFoot) rightFoot.position.z = 0.05;
    if (leftArm) leftArm.rotation.x = Math.sin(timeSec * 3.2) * 0.08;
    if (rightArm) rightArm.rotation.x = -Math.sin(timeSec * 3.2) * 0.08;
    if (head) head.rotation.z = Math.sin(timeSec * 2.5) * 0.03;
    group.position.y = Math.sin(timeSec * 3.5) * 0.025;
  }
}
