import * as THREE from 'three';
import type { AgentConfig } from '@/lib/types';

export interface ArticulatedAgentRig {
  agentId: string;
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  carriedFolder: THREE.Group;
  statusHalo: THREE.Mesh;
  statusHaloMaterial: THREE.MeshBasicMaterial;
  hitbox: THREE.Mesh;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Constructs a composite, multi-part stylized 3D humanoid character with bottom-center pivot (y = 0),
 * articulated limbs, sculpted hair, facial features, tailored attire, role accessories, and an attachable
 * glowing digital handoff folder.
 */
export function buildArticulatedCharacter(
  agent: AgentConfig,
  shadowTex: THREE.CanvasTexture,
): ArticulatedAgentRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const { appearance, accentColor } = agent;

  const skinMat = track(
    new THREE.MeshStandardMaterial({
      color: appearance.skinTone,
      roughness: 0.62,
      metalness: 0.04,
    }),
  );
  const hairMat = track(
    new THREE.MeshStandardMaterial({
      color: appearance.hairColor,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );
  const outfitMainMat = track(
    new THREE.MeshStandardMaterial({
      color: appearance.outfitPrimary,
      roughness: 0.82,
      metalness: 0.08,
    }),
  );
  const outfitAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: appearance.outfitSecondary,
      roughness: 0.35,
      metalness: 0.25,
      emissive: new THREE.Color(accentColor),
      emissiveIntensity: 0.18,
    }),
  );
  const pantsMat = track(
    new THREE.MeshStandardMaterial({
      color: '#171c26',
      roughness: 0.86,
      metalness: 0.05,
    }),
  );
  const shoeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0c0f15',
      roughness: 0.28,
      metalness: 0.2,
    }),
  );
  const eyeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.15,
      metalness: 0.1,
    }),
  );
  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.22,
      metalness: 0.85,
    }),
  );

  const root = new THREE.Group();
  root.name = `agent-root-${agent.id}`;

  // Grounded contact shadow disc at y = 0.015
  const shadowGeo = track(new THREE.CircleGeometry(0.46, 20));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    }),
  );
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  root.add(shadowMesh);

  // Hips / pelvis pivot (standing height y = 0.88)
  const hips = new THREE.Group();
  hips.position.y = 0.88;
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.16, 0.17, 0.16, 14)),
    pantsMat,
  );
  pelvisMesh.scale.set(1.1, 1, 0.78);
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  // Waist belt accent
  const beltMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.172, 0.172, 0.038, 14)),
    outfitAccentMat,
  );
  beltMesh.scale.set(1.1, 1, 0.78);
  beltMesh.position.y = 0.075;
  hips.add(beltMesh);

  // Torso group
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  // Tapered jacket body
  const chestGeo = track(new THREE.CylinderGeometry(0.21, 0.165, 0.44, 16));
  const chestMesh = new THREE.Mesh(chestGeo, outfitMainMat);
  chestMesh.scale.set(1.08, 1, 0.7);
  chestMesh.position.y = 0.22;
  chestMesh.castShadow = true;
  torso.add(chestMesh);

  // Shoulder yoke (sculpted broad silhouette)
  const shoulderBar = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.085, 0.28, 6, 12)),
    outfitMainMat,
  );
  shoulderBar.rotation.z = Math.PI / 2;
  shoulderBar.position.y = 0.41;
  shoulderBar.castShadow = true;
  torso.add(shoulderBar);

  // Collar / lapel V-accent
  const collar = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.14, 0.24, 0.04)),
    outfitAccentMat,
  );
  collar.position.set(0, 0.31, 0.13);
  torso.add(collar);

  // Lanyard / ID badge accessory on chest
  if (appearance.accessory === 'badge' || appearance.accessory === 'tablet') {
    const badge = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.07, 0.09, 0.015)),
      metalMat,
    );
    badge.position.set(0.09, 0.27, 0.155);
    torso.add(badge);
  }

  // Neck + Head group
  const neckMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.055, 0.062, 0.1, 12)),
    skinMat,
  );
  neckMesh.position.y = 0.48;
  torso.add(neckMesh);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.54;
  torso.add(headGroup);

  // Sculpted slightly elongated humanoid head
  const cranium = new THREE.Mesh(track(new THREE.SphereGeometry(0.145, 18, 16)), skinMat);
  cranium.scale.set(0.94, 1.08, 0.96);
  cranium.position.y = 0.11;
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Subtle ears
  const earGeo = track(new THREE.SphereGeometry(0.028, 10, 10));
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.135, 0.1, 0.0);
  const rightEar = new THREE.Mesh(earGeo, skinMat);
  rightEar.position.set(0.135, 0.1, 0.0);
  headGroup.add(leftEar, rightEar);

  // Eyes & eyebrows (facing +Z)
  const eyeGeo = track(new THREE.SphereGeometry(0.018, 10, 10));
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.048, 0.125, 0.126);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.048, 0.125, 0.126);
  headGroup.add(leftEye, rightEye);

  const browGeo = track(new THREE.BoxGeometry(0.042, 0.01, 0.012));
  const leftBrow = new THREE.Mesh(browGeo, hairMat);
  leftBrow.position.set(-0.048, 0.156, 0.128);
  const rightBrow = new THREE.Mesh(browGeo, hairMat);
  rightBrow.position.set(0.048, 0.156, 0.128);
  headGroup.add(leftBrow, rightBrow);

  // Sculpted hair style
  const hairCap = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.154, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    hairMat,
  );
  hairCap.scale.set(0.96, 1.06, 1.0);
  hairCap.position.set(0, 0.125, -0.012);
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  if (appearance.hairStyle === 'bun') {
    const bun = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 12, 12)), hairMat);
    bun.position.set(0, 0.21, -0.13);
    headGroup.add(bun);
  } else if (appearance.hairStyle === 'bob') {
    const backBob = new THREE.Mesh(track(new THREE.BoxGeometry(0.27, 0.14, 0.16)), hairMat);
    backBob.position.set(0, 0.08, -0.06);
    headGroup.add(backBob);
  } else if (appearance.hairStyle === 'curly') {
    const puffGeo = track(new THREE.SphereGeometry(0.055, 10, 10));
    const offsets = [
      [-0.08, 0.24, 0.04],
      [0, 0.26, 0.03],
      [0.08, 0.24, 0.04],
      [-0.1, 0.21, -0.05],
      [0.1, 0.21, -0.05],
    ];
    offsets.forEach(([x, y, z]) => {
      const p = new THREE.Mesh(puffGeo, hairMat);
      p.position.set(x, y, z);
      headGroup.add(p);
    });
  } else if (appearance.hairStyle === 'slick') {
    const crest = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.04, 0.18)), hairMat);
    crest.position.set(0, 0.255, 0.01);
    headGroup.add(crest);
  }

  // Head accessories: glasses, headset, or visor
  if (appearance.accessory === 'glasses') {
    const frameGeo = track(new THREE.TorusGeometry(0.034, 0.005, 8, 16));
    const lg = new THREE.Mesh(frameGeo, metalMat);
    lg.position.set(-0.048, 0.125, 0.142);
    const rg = new THREE.Mesh(frameGeo, metalMat);
    rg.position.set(0.048, 0.125, 0.142);
    const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.006, 0.006)), metalMat);
    bridge.position.set(0, 0.125, 0.142);
    headGroup.add(lg, rg, bridge);
  } else if (appearance.accessory === 'visor') {
    const visorMat = track(
      new THREE.MeshStandardMaterial({
        color: accentColor,
        roughness: 0.12,
        metalness: 0.6,
        emissive: new THREE.Color(accentColor),
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.85,
      }),
    );
    const visor = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.148, 0.148, 0.046, 16, 1, true, -0.75, 1.5)),
      visorMat,
    );
    visor.position.set(0, 0.13, 0.01);
    headGroup.add(visor);
  } else if (appearance.accessory === 'headset') {
    const band = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.155, 0.012, 8, 18, Math.PI)),
      metalMat,
    );
    band.position.set(0, 0.13, 0);
    const cupGeo = track(new THREE.CylinderGeometry(0.036, 0.036, 0.025, 12));
    const leftCup = new THREE.Mesh(cupGeo, outfitAccentMat);
    leftCup.rotation.z = Math.PI / 2;
    leftCup.position.set(-0.155, 0.11, 0);
    const rightCup = new THREE.Mesh(cupGeo, outfitAccentMat);
    rightCup.rotation.z = Math.PI / 2;
    rightCup.position.set(0.155, 0.11, 0);
    const mic = new THREE.Mesh(track(new THREE.BoxGeometry(0.01, 0.01, 0.11)), metalMat);
    mic.position.set(-0.13, 0.06, 0.06);
    headGroup.add(band, leftCup, rightCup, mic);
  }

  // Arms builder
  function makeArm(side: -1 | 1) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.255, 0.4, 0);
    torso.add(shoulder);

    const upper = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.048, 0.2, 6, 10)),
      outfitMainMat,
    );
    upper.position.y = -0.12;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.25;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.04, 0.18, 6, 10)),
      outfitMainMat,
    );
    forearm.position.y = -0.11;
    forearm.castShadow = true;
    elbow.add(forearm);

    const cuff = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.043, 0.043, 0.025, 10)),
      outfitAccentMat,
    );
    cuff.position.y = -0.21;
    elbow.add(cuff);

    const hand = new THREE.Mesh(track(new THREE.SphereGeometry(0.042, 10, 10)), skinMat);
    hand.position.y = -0.255;
    elbow.add(hand);

    return { shoulder, elbow };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Legs builder
  function makeLeg(side: -1 | 1) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.05, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.064, 0.28, 6, 10)),
      pantsMat,
    );
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.39;
    hip.add(knee);

    const shin = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.052, 0.28, 6, 10)),
      pantsMat,
    );
    shin.position.y = -0.18;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.07, 0.22)), shoeMat);
    shoe.position.set(0, -0.4, 0.045);
    shoe.castShadow = true;
    knee.add(shoe);

    return { hip, knee };
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Glowing digital artifact folder carried during handoffs
  const carriedFolder = new THREE.Group();
  carriedFolder.position.set(0, 0.17, 0.36);
  carriedFolder.visible = false;
  torso.add(carriedFolder);

  const folderCaseMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.35,
      metalness: 0.5,
    }),
  );
  const folderGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: new THREE.Color(accentColor),
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.2,
    }),
  );
  const folderBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.28, 0.032, 0.22)),
    folderCaseMat,
  );
  const folderTrim = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.29, 0.012, 0.04)),
    folderGlowMat,
  );
  folderTrim.position.set(0, 0.018, 0.08);
  const folderHolosheet = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.22, 0.008, 0.16)),
    folderGlowMat,
  );
  folderHolosheet.position.y = 0.022;
  carriedFolder.add(folderBody, folderTrim, folderHolosheet);

  // Overhead subtle status halo ring (hidden when idle, glows according to active state)
  const statusHaloMaterial = track(
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const statusHalo = new THREE.Mesh(
    track(new THREE.RingGeometry(0.22, 0.28, 24)),
    statusHaloMaterial,
  );
  statusHalo.rotation.x = -Math.PI / 2;
  statusHalo.position.y = 1.98;
  root.add(statusHalo);

  // Invisible simplified hitbox for fast, accurate pointer raycasting
  const hitbox = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.38, 0.38, 1.85, 8)),
    track(new THREE.MeshBasicMaterial({ visible: false })),
  );
  hitbox.position.y = 0.92;
  hitbox.userData = { kind: 'agent', agentId: agent.id };
  root.add(hitbox);

  return {
    agentId: agent.id,
    root,
    hips,
    torso,
    headGroup,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    carriedFolder,
    statusHalo,
    statusHaloMaterial,
    hitbox,
    disposables,
  };
}
