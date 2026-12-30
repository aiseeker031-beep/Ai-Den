import * as THREE from 'three';
import type { AgentConfig } from '@/lib/types';
import { CENTRAL_BOARD_POS, COLLAB_HUB_POS } from '@/lib/default-workforce';
import type { OfficeFurnishingRefs } from './animation-controller';
import {
  createFloorTextures,
  createMonitorTexture,
  createNameplateTexture,
  createTaskBoardTexture,
} from './textures';

export interface BuiltOfficeScene {
  root: THREE.Group;
  furnishings: Map<string, OfficeFurnishingRefs>;
  officeHitboxes: THREE.Mesh[];
  taskBoardCanvas: HTMLCanvasElement;
  taskBoardTexture: THREE.CanvasTexture;
  handoffArcGroup: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Builds the futuristic open-plan AI operations center with 10 glass-walled workstations,
 * sliding doors, articulated desks/monitors/chairs, central holographic Task Board,
 * collaboration table, architectural planters, and handoff route visualizers.
 */
export function buildFuturisticOffice(
  agents: AgentConfig[],
  isSoftwareGl: boolean,
  maxAnisotropy: number,
): BuiltOfficeScene {
  const root = new THREE.Group();
  const furnishings = new Map<string, OfficeFurnishingRefs>();
  const officeHitboxes: THREE.Mesh[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  // Floor & perimeter slab
  const { map: floorMap, bumpMap: floorBump } = createFloorTextures(maxAnisotropy);
  track(floorMap);
  track(floorBump);

  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorMap,
      bumpMap: floorBump,
      bumpScale: 0.015,
      roughness: 0.62,
      metalness: 0.14,
    }),
  );
  const floorMesh = new THREE.Mesh(track(new THREE.BoxGeometry(38, 0.3, 27)), floorMat);
  floorMesh.position.y = -0.15;
  floorMesh.receiveShadow = true;
  root.add(floorMesh);

  // Subtle architectural boulevard inlay lines (offset +0.02 on Y to prevent Z-fighting)
  const trimStripMat = track(
    new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: new THREE.Color('#10b981'),
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.4,
    }),
  );
  const stripGeo = track(new THREE.PlaneGeometry(31, 0.08));
  const northStrip = new THREE.Mesh(stripGeo, trimStripMat);
  northStrip.rotation.x = -Math.PI / 2;
  northStrip.position.set(0, 0.02, -4.35);
  const southStrip = new THREE.Mesh(stripGeo, trimStripMat);
  southStrip.rotation.x = -Math.PI / 2;
  southStrip.position.set(0, 0.02, 4.35);
  root.add(northStrip, southStrip);

  // Shared architectural materials
  const frameMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#252d3a',
      roughness: 0.32,
      metalness: 0.78,
    }),
  );
  const lightMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.24,
      metalness: 0.82,
    }),
  );
  const wallMat = track(
    new THREE.MeshStandardMaterial({
      color: '#19202b',
      roughness: 0.82,
      metalness: 0.1,
    }),
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#93c5fd',
      roughness: 0.08,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.65,
      transparent: true,
      opacity: isSoftwareGl ? 0.22 : 0.38,
      depthWrite: false,
      ior: 1.48,
      thickness: 0.12,
    }),
  );
  const doorGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#6ee7b7',
      roughness: 0.1,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.55,
      transparent: true,
      opacity: isSoftwareGl ? 0.28 : 0.44,
      depthWrite: false,
    }),
  );
  const deskTopMat = track(
    new THREE.MeshStandardMaterial({
      color: '#262f3e',
      roughness: 0.48,
      metalness: 0.15,
    }),
  );
  const chairFabricMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1e2430',
      roughness: 0.85,
      metalness: 0.06,
    }),
  );
  const monitorBezelMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0f131a',
      roughness: 0.28,
      metalness: 0.65,
    }),
  );

  // Outer low architectural perimeter walls (north & south back walls so offices feel enclosed & grounded)
  const backWallGeo = track(new THREE.BoxGeometry(36, 3.2, 0.28));
  const northBackWall = new THREE.Mesh(backWallGeo, wallMat);
  northBackWall.position.set(0, 1.6, -11.5);
  northBackWall.receiveShadow = true;
  const southBackWall = new THREE.Mesh(backWallGeo, wallMat);
  southBackWall.position.set(0, 1.6, 11.5);
  southBackWall.receiveShadow = true;
  root.add(northBackWall, southBackWall);

  // Reusable shared sub-geometries for office furniture
  const sideGlassGeo = track(new THREE.BoxGeometry(0.06, 2.55, 5.5));
  const frontGlassGeo = track(new THREE.BoxGeometry(1.75, 2.55, 0.06));
  const doorGlassGeo = track(new THREE.BoxGeometry(1.55, 2.35, 0.05));
  const pillarGeo = track(new THREE.BoxGeometry(0.14, 2.8, 0.14));
  const deskSlabGeo = track(new THREE.BoxGeometry(2.3, 0.08, 0.95));
  const deskSideReturnGeo = track(new THREE.BoxGeometry(0.65, 0.08, 1.25));
  const deskLegGeo = track(new THREE.BoxGeometry(0.08, 0.74, 0.78));
  const keyboardGeo = track(new THREE.BoxGeometry(0.46, 0.025, 0.16));
  const mouseGeo = track(new THREE.BoxGeometry(0.07, 0.025, 0.11));
  const shelfGeo = track(new THREE.BoxGeometry(1.85, 0.06, 0.36));

  // Build individual glass-walled studio for each agent
  for (const agent of agents) {
    const office = agent.office;
    const isNorth = office.deskPosition.z < 0;
    const dirSign = isNorth ? 1 : -1; // direction from back wall toward central corridor
    const cx = office.roomBounds.x;
    const cz = office.roomBounds.z;
    const halfW = office.roomBounds.width / 2;
    const frontZ = isNorth ? cz + office.roomBounds.depth / 2 : cz - office.roomBounds.depth / 2;

    const studioGroup = new THREE.Group();
    studioGroup.name = `office-${agent.id}`;
    root.add(studioGroup);

    // Subtle colored studio carpet/mat at y = 0.02
    const accentMat = track(
      new THREE.MeshStandardMaterial({
        color: agent.accentColor,
        roughness: 0.4,
        metalness: 0.2,
        emissive: new THREE.Color(agent.accentColor),
        emissiveIntensity: 0.25,
      }),
    );
    const floorMatStrip = new THREE.Mesh(
      track(new THREE.PlaneGeometry(office.roomBounds.width - 0.3, 0.09)),
      accentMat,
    );
    floorMatStrip.rotation.x = -Math.PI / 2;
    floorMatStrip.position.set(cx, 0.022, frontZ - dirSign * 0.25);
    studioGroup.add(floorMatStrip);

    // Glass side partition walls + anodized corner mullions
    const leftGlass = new THREE.Mesh(sideGlassGeo, glassMat);
    leftGlass.position.set(cx - halfW, 1.32, cz);
    const rightGlass = new THREE.Mesh(sideGlassGeo, glassMat);
    rightGlass.position.set(cx + halfW, 1.32, cz);
    studioGroup.add(leftGlass, rightGlass);

    // Front glass flanks framing the sliding doorway (solid jambs on both sides)
    const frontLeft = new THREE.Mesh(frontGlassGeo, glassMat);
    frontLeft.position.set(cx - halfW + 0.92, 1.32, frontZ);
    const frontRight = new THREE.Mesh(frontGlassGeo, glassMat);
    frontRight.position.set(cx + halfW - 0.92, 1.32, frontZ);
    studioGroup.add(frontLeft, frontRight);

    // Structural pillars & top lintel beam
    const pillarCoords = [
      [cx - halfW, frontZ],
      [cx + halfW, frontZ],
      [cx - 0.85, frontZ],
      [cx + 0.85, frontZ],
    ];
    for (const [px, pz] of pillarCoords) {
      const p = new THREE.Mesh(pillarGeo, frameMetalMat);
      p.position.set(px, 1.4, pz);
      studioGroup.add(p);
    }
    const headerBeam = new THREE.Mesh(
      track(new THREE.BoxGeometry(office.roomBounds.width + 0.14, 0.16, 0.16)),
      frameMetalMat,
    );
    headerBeam.position.set(cx, 2.75, frontZ);
    studioGroup.add(headerBeam);

    // Animated sliding glass door
    const doorPanel = new THREE.Mesh(doorGlassGeo, doorGlassMat);
    doorPanel.position.set(cx, 1.2, frontZ + dirSign * 0.04);
    studioGroup.add(doorPanel);

    // Floating crisp double-sided 3D signboard nameplate above doorway (reads cleanly from both sides)
    const plateTex = track(
      createNameplateTexture(agent.shortTitle.toUpperCase(), agent.name, agent.accentColor, maxAnisotropy),
    );
    const plateFaceMat = track(
      new THREE.MeshBasicMaterial({
        map: plateTex,
      }),
    );
    const plateSideMat = track(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.4,
        metalness: 0.6,
      }),
    );
    const nameplate = new THREE.Mesh(track(new THREE.BoxGeometry(2.25, 0.56, 0.06)), [
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateSideMat,
      plateFaceMat,
      plateFaceMat,
    ]);
    nameplate.position.set(cx, 3.16, frontZ + dirSign * 0.12);
    studioGroup.add(nameplate);

    // Floating workstation progress bar above desk
    const progBg = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.5, 0.1)),
      track(new THREE.MeshBasicMaterial({ color: '#1e293b', side: THREE.DoubleSide })),
    );
    progBg.position.set(cx, 2.42, office.deskPosition.z + dirSign * 0.1);
    if (!isNorth) progBg.rotation.y = Math.PI;
    studioGroup.add(progBg);

    const progFillGeo = track(new THREE.PlaneGeometry(1.46, 0.07));
    progFillGeo.translate(0.73, 0, 0);
    const progressBarFill = new THREE.Mesh(
      progFillGeo,
      track(new THREE.MeshBasicMaterial({ color: agent.accentColor, side: THREE.DoubleSide })),
    );
    progressBarFill.position.set(cx - 0.73, 2.42, office.deskPosition.z + dirSign * 0.12);
    if (!isNorth) {
      progressBarFill.rotation.y = Math.PI;
      progressBarFill.position.x = cx + 0.73;
    }
    progressBarFill.scale.x = 0.05;
    progressBarFill.visible = false;
    studioGroup.add(progressBarFill);

    // Composite L-desk assembly
    const deskGroup = new THREE.Group();
    deskGroup.position.set(office.deskPosition.x, 0, office.deskPosition.z);
    if (!isNorth) deskGroup.rotation.y = Math.PI;
    studioGroup.add(deskGroup);

    const mainTop = new THREE.Mesh(deskSlabGeo, deskTopMat);
    mainTop.position.set(0, 0.76, 0);
    mainTop.castShadow = true;
    mainTop.receiveShadow = true;
    deskGroup.add(mainTop);

    const sideReturn = new THREE.Mesh(deskSideReturnGeo, deskTopMat);
    sideReturn.position.set(1.02, 0.76, 0.45);
    sideReturn.castShadow = true;
    deskGroup.add(sideReturn);

    const legL = new THREE.Mesh(deskLegGeo, frameMetalMat);
    legL.position.set(-1.05, 0.37, 0);
    const legR = new THREE.Mesh(deskLegGeo, frameMetalMat);
    legR.position.set(1.05, 0.37, 0.45);
    deskGroup.add(legL, legR);

    // Ultrawide dual-bezel workstation monitor with role-specific CanvasTexture
    const monStand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.05, 0.28, 10)), lightMetalMat);
    monStand.position.set(0, 0.92, -0.22);
    const monFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.56, 0.045)), monitorBezelMat);
    monFrame.position.set(0, 1.18, -0.22);
    monFrame.castShadow = true;

    const screenTex = track(createMonitorTexture(office.screenTheme, agent.accentColor, maxAnisotropy));
    const monitorScreenMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: screenTex,
        emissiveMap: screenTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.42,
        roughness: 0.18,
        metalness: 0.1,
      }),
    );
    const screenPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(1.1, 0.49)), monitorScreenMat);
    screenPlane.position.set(0, 1.18, -0.194);
    deskGroup.add(monStand, monFrame, screenPlane);

    // Secondary angled side display
    const sideMon = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.38, 0.035)), monitorBezelMat);
    sideMon.position.set(-0.78, 1.11, -0.1);
    sideMon.rotation.y = 0.38;
    const sideScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(0.5, 0.32)), monitorScreenMat);
    sideScreen.position.set(-0.768, 1.11, -0.078);
    sideScreen.rotation.y = 0.38;
    deskGroup.add(sideMon, sideScreen);

    // Sculpted keyboard, mouse, and desk lamp
    const kb = new THREE.Mesh(keyboardGeo, monitorBezelMat);
    kb.position.set(0, 0.812, 0.16);
    const mouse = new THREE.Mesh(mouseGeo, lightMetalMat);
    mouse.position.set(0.36, 0.812, 0.17);
    const lampStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.02, 0.42, 8)), lightMetalMat);
    lampStem.position.set(0.88, 0.98, -0.18);
    const lampHead = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.025, 0.06)), accentMat);
    lampHead.position.set(0.82, 1.19, -0.12);
    deskGroup.add(kb, mouse, lampStem, lampHead);

    // Back wall shelving credenza with folders
    const shelf1 = new THREE.Mesh(shelfGeo, deskTopMat);
    shelf1.position.set(cx - 1.35, 1.55, isNorth ? -11.15 : 11.15);
    const shelf2 = new THREE.Mesh(shelfGeo, deskTopMat);
    shelf2.position.set(cx - 1.35, 2.02, isNorth ? -11.15 : 11.15);
    studioGroup.add(shelf1, shelf2);

    // Ergonomic swivel office chair (animated independently when agent stands up!)
    const chairGroup = new THREE.Group();
    chairGroup.position.set(office.chairPosition.x, 0, office.chairPosition.z);
    if (!isNorth) chairGroup.rotation.y = Math.PI;
    studioGroup.add(chairGroup);

    const chairBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.3, 0.05, 12)), lightMetalMat);
    chairBase.position.y = 0.04;
    const chairPiston = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 10)), frameMetalMat);
    chairPiston.position.y = 0.25;
    const chairSeat = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.08, 0.52)), chairFabricMat);
    chairSeat.position.set(0, 0.48, 0);
    chairSeat.castShadow = true;
    const chairBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.62, 0.08)), chairFabricMat);
    chairBack.position.set(0, 0.82, 0.24);
    chairBack.castShadow = true;
    const chairAccentBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.05, 0.09)), accentMat);
    chairAccentBar.position.set(0, 1.1, 0.24);
    chairGroup.add(chairBase, chairPiston, chairSeat, chairBack, chairAccentBar);

    // Overhead sleek architectural pendant light bar
    const lightFixture = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.2, 0.05, 0.14)),
      track(
        new THREE.MeshStandardMaterial({
          color: '#e2e8f0',
          emissive: new THREE.Color('#dbeafe'),
          emissiveIntensity: 0.7,
          roughness: 0.2,
        }),
      ),
    );
    lightFixture.position.set(cx, 3.05, cz);
    studioGroup.add(lightFixture);

    // Invisible office click-zone floor pad so clicking an office navigates the camera smoothly to it
    const officeHitbox = new THREE.Mesh(
      track(new THREE.BoxGeometry(office.roomBounds.width - 0.3, 0.15, office.roomBounds.depth - 0.3)),
      track(new THREE.MeshBasicMaterial({ visible: false })),
    );
    officeHitbox.position.set(cx, 0.08, cz);
    officeHitbox.userData = { kind: 'office', agentId: agent.id };
    studioGroup.add(officeHitbox);
    officeHitboxes.push(officeHitbox);

    furnishings.set(agent.id, {
      agentId: agent.id,
      chairGroup,
      chairRestZ: office.chairPosition.z,
      chairPullDirection: dirSign,
      doorPanel,
      doorClosedX: cx,
      doorOpenOffset: 1.32,
      doorPosition: office.doorPosition,
      monitorScreenMat,
      progressBarFill,
    });
  }

  // Central Holographic Task Board
  const boardGroup = new THREE.Group();
  boardGroup.position.set(CENTRAL_BOARD_POS.x, 0, CENTRAL_BOARD_POS.z);
  root.add(boardGroup);

  const boardPedestal = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 0.24, 0.6)), frameMetalMat);
  boardPedestal.position.y = 0.12;
  boardPedestal.castShadow = true;
  const boardFrame = new THREE.Mesh(track(new THREE.BoxGeometry(3.7, 1.95, 0.12)), frameMetalMat);
  boardFrame.position.y = 1.65;
  boardFrame.castShadow = true;

  const taskBoardTexture = track(
    createTaskBoardTexture(
      'Ready for Task Assignment',
      'Submit a task or replay execution history',
      0,
      'standby',
      maxAnisotropy,
    ),
  );
  const taskBoardCanvas = taskBoardTexture.image as HTMLCanvasElement;
  const boardScreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: taskBoardTexture,
      emissiveMap: taskBoardTexture,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.1,
    }),
  );
  const boardFront = new THREE.Mesh(track(new THREE.PlaneGeometry(3.5, 1.75)), boardScreenMat);
  boardFront.position.set(0, 1.65, 0.068);
  const boardBack = new THREE.Mesh(track(new THREE.PlaneGeometry(3.5, 1.75)), boardScreenMat);
  boardBack.position.set(0, 1.65, -0.068);
  boardBack.rotation.y = Math.PI;

  const boardPillarL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 10)), lightMetalMat);
  boardPillarL.position.set(-1.35, 0.48, 0);
  const boardPillarR = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 10)), lightMetalMat);
  boardPillarR.position.set(1.35, 0.48, 0);

  boardGroup.add(boardPedestal, boardFrame, boardFront, boardBack, boardPillarL, boardPillarR);

  // Central Collaboration Hub Table + 4 architectural stools
  const hubGroup = new THREE.Group();
  hubGroup.position.set(COLLAB_HUB_POS.x, 0, COLLAB_HUB_POS.z);
  root.add(hubGroup);

  const hubRug = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.65, 2.65, 0.02, 32)),
    track(new THREE.MeshStandardMaterial({ color: '#171f2c', roughness: 0.9, metalness: 0.05 })),
  );
  hubRug.position.y = 0.015;
  hubGroup.add(hubRug);

  const tableBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.55, 0.72, 18)), frameMetalMat);
  tableBase.position.y = 0.36;
  const tableTop = new THREE.Mesh(track(new THREE.CylinderGeometry(1.32, 1.28, 0.08, 28)), deskTopMat);
  tableTop.position.y = 0.76;
  tableTop.castShadow = true;
  const tableRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.65, 0.018, 8, 28)), trimStripMat);
  tableRing.rotation.x = Math.PI / 2;
  tableRing.position.y = 0.805;
  hubGroup.add(tableBase, tableTop, tableRing);

  const stoolGeo = track(new THREE.CylinderGeometry(0.24, 0.2, 0.48, 14));
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const stool = new THREE.Mesh(stoolGeo, chairFabricMat);
    stool.position.set(Math.cos(angle) * 1.78, 0.24, Math.sin(angle) * 1.78);
    stool.castShadow = true;
    hubGroup.add(stool);
  }

  // Architectural Planters flanking the central corridor (composite monolith + sculpted leaves)
  const planterPotGeo = track(new THREE.BoxGeometry(0.85, 0.65, 0.85));
  const foliageMat = track(
    new THREE.MeshStandardMaterial({
      color: '#15803d',
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const foliageAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: '#10b981',
      roughness: 0.68,
      metalness: 0.05,
    }),
  );
  const planterCoords = [
    [-15.5, 0],
    [15.5, 0],
    [-8.8, 0],
    [8.8, 0],
  ];
  const leafGeo = track(new THREE.ConeGeometry(0.18, 0.68, 5));
  for (const [px, pz] of planterCoords) {
    const planter = new THREE.Group();
    planter.position.set(px, 0, pz);
    const pot = new THREE.Mesh(planterPotGeo, frameMetalMat);
    pot.position.y = 0.325;
    pot.castShadow = true;
    planter.add(pot);

    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(leafGeo, j % 2 === 0 ? foliageMat : foliageAccentMat);
      leaf.position.set(Math.cos(a) * 0.16, 0.88 + (j % 2) * 0.12, Math.sin(a) * 0.16);
      leaf.rotation.z = Math.cos(a) * 0.32;
      leaf.rotation.x = Math.sin(a) * 0.32;
      leaf.castShadow = true;
      planter.add(leaf);
    }
    root.add(planter);
  }

  // Group holding dynamic handoff route ribbons
  const handoffArcGroup = new THREE.Group();
  handoffArcGroup.name = 'handoff-routes';
  root.add(handoffArcGroup);

  return {
    root,
    furnishings,
    officeHitboxes,
    taskBoardCanvas,
    taskBoardTexture,
    handoffArcGroup,
    disposables,
  };
}
