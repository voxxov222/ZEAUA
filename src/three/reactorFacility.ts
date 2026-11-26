import * as THREE from 'three';
import {
  createBrushedMetalBumpTexture,
  createContactShadowTexture,
  createFloorPlatingTextures,
  createHazardStripeTexture,
} from './textures';
import {
  createEnergyConduitMaterial,
  createLightShaftMaterial,
} from './shaders';

export interface ReactorFacilityRig {
  group: THREE.Group;
  update: (elapsed: number, activity: number, containment: number) => void;
  dispose: () => void;
}

export function createReactorFacility(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): ReactorFacilityRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const floorTex = createFloorPlatingTextures(maxAnisotropy);
  const brushedBump = createBrushedMetalBumpTexture(maxAnisotropy);
  const hazardTex = createHazardStripeTexture(maxAnisotropy);
  const contactShadowTex = createContactShadowTexture();
  disposables.push(
    floorTex.map,
    floorTex.bumpMap,
    floorTex.roughnessMap,
    brushedBump,
    hazardTex,
    contactShadowTex,
  );

  // Calibrated industrial PBR materials (varied roughness/metalness)
  const matteDeckMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: floorTex.map,
    bumpMap: floorTex.bumpMap,
    bumpScale: 0.035,
    roughnessMap: floorTex.roughnessMap,
    roughness: 0.78,
    metalness: 0.32,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    bumpMap: brushedBump,
    bumpScale: 0.02,
    roughness: 0.36,
    metalness: 0.88,
  });
  const darkGraphiteMat = new THREE.MeshStandardMaterial({
    color: 0x0e1014,
    roughness: 0.82,
    metalness: 0.24,
  });
  const mutedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xb48a28,
    bumpMap: brushedBump,
    bumpScale: 0.015,
    roughness: 0.28,
    metalness: 0.92,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hazardTex,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const emissiveYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: new THREE.Color('#facc15'),
    emissiveIntensity: 1.85,
    roughness: 0.25,
    metalness: 0.1,
  });

  disposables.push(
    matteDeckMat,
    titaniumMat,
    darkGraphiteMat,
    mutedGoldMat,
    hazardMat,
    emissiveYellowMat,
  );

  // 1. Main Reactor Floor Deck (y = 0)
  const floorGeo = new THREE.CylinderGeometry(36, 36, 0.4, 32);
  const floorMesh = new THREE.Mesh(floorGeo, matteDeckMat);
  floorMesh.position.y = -0.2;
  floorMesh.receiveShadow = !isSoftwareGl;
  group.add(floorMesh);
  disposables.push(floorGeo);

  // Inner Reactor Well Ring (y = 0.03 offset to prevent z-fighting)
  const innerRingGeo = new THREE.RingGeometry(4.4, 5.2, 48);
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerHazardMesh = new THREE.Mesh(innerRingGeo, hazardMat);
  innerHazardMesh.position.y = 0.03;
  group.add(innerHazardMesh);
  disposables.push(innerRingGeo);

  // Outer Orbital Calibration Ring on floor (y = 0.04)
  const outerTrackGeo = new THREE.RingGeometry(15.2, 15.65, 64);
  outerTrackGeo.rotateX(-Math.PI / 2);
  const outerTrackMesh = new THREE.Mesh(outerTrackGeo, hazardMat);
  outerTrackMesh.position.y = 0.04;
  group.add(outerTrackMesh);
  disposables.push(outerTrackGeo);

  // Illuminated floor conduit channels (3 radial spokes to Archon chambers at 120 deg)
  const walkwayGeo = new THREE.BoxGeometry(1.8, 0.08, 11.5);
  const stripGeo = new THREE.BoxGeometry(0.14, 0.04, 11.2);
  const conduitMats: THREE.ShaderMaterial[] = [];
  const archonColors = ['#facc15', '#f59e0b', '#fef08a'];
  disposables.push(walkwayGeo, stripGeo);

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 - Math.PI / 2;
    const spokeGroup = new THREE.Group();
    spokeGroup.rotation.y = angle;

    const walkway = new THREE.Mesh(walkwayGeo, titaniumMat);
    walkway.position.set(0, 0.04, 7.6);
    walkway.receiveShadow = !isSoftwareGl;
    spokeGroup.add(walkway);

    const stripL = new THREE.Mesh(stripGeo, emissiveYellowMat);
    stripL.position.set(-0.78, 0.09, 7.6);
    spokeGroup.add(stripL);

    const stripR = new THREE.Mesh(stripGeo, emissiveYellowMat);
    stripR.position.set(0.78, 0.09, 7.6);
    spokeGroup.add(stripR);

    // Dual arched power transmission conduits running alongside walkway
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.35, 3.2),
      new THREE.Vector3(0.95, 0.55, 6.2),
      new THREE.Vector3(0.95, 0.42, 9.2),
      new THREE.Vector3(0, 0.35, 11.2),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.09, 8, false);
    const conduitMat = createEnergyConduitMaterial(archonColors[i]);
    const conduitMesh = new THREE.Mesh(tubeGeo, conduitMat);
    spokeGroup.add(conduitMesh);
    conduitMats.push(conduitMat);
    disposables.push(tubeGeo, conduitMat);

    group.add(spokeGroup);
  }

  // 2. Monumental Angled Structural Buttress Columns (6 composite groups around perimeter R = 21.5m)
  const pillarShape = new THREE.Shape();
  pillarShape.moveTo(-0.85, 0);
  pillarShape.lineTo(0.85, 0);
  pillarShape.lineTo(0.55, 15.5);
  pillarShape.lineTo(-0.35, 15.5);
  pillarShape.closePath();

  const pillarGeo = new THREE.ExtrudeGeometry(pillarShape, {
    depth: 1.1,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  pillarGeo.translate(0, 0, -0.55);

  const plinthGeo = new THREE.BoxGeometry(2.6, 0.8, 2.2);
  const ribGeo = new THREE.BoxGeometry(0.35, 13.5, 1.38);
  const channelGeo = new THREE.BoxGeometry(0.14, 12.8, 1.44);
  const hydraulicGeo = new THREE.CylinderGeometry(0.16, 0.22, 6.2, 10);
  const contactGeo = new THREE.CircleGeometry(2.8, 24);
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.5,
  });
  disposables.push(pillarGeo, plinthGeo, ribGeo, channelGeo, hydraulicGeo, contactGeo, contactMat);

  for (let i = 0; i < 6; i++) {
    const theta = (i * Math.PI * 2) / 6 + Math.PI / 6;
    const colGroup = new THREE.Group();
    const radius = 21.5;
    colGroup.position.set(Math.cos(theta) * radius, 0, Math.sin(theta) * radius);
    colGroup.rotation.y = -theta + Math.PI / 2;

    // Grounded contact shadow & footing plinth
    const cShadow = new THREE.Mesh(contactGeo, contactMat);
    cShadow.position.y = 0.015;
    colGroup.add(cShadow);

    const plinth = new THREE.Mesh(plinthGeo, darkGraphiteMat);
    plinth.position.y = 0.4;
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = !isSoftwareGl;
    colGroup.add(plinth);

    // Primary angled structural monolith
    const monolith = new THREE.Mesh(pillarGeo, titaniumMat);
    monolith.position.y = 0.8;
    monolith.rotation.x = 0.14;
    monolith.castShadow = !isSoftwareGl;
    colGroup.add(monolith);

    // Secondary mechanical rib & hydraulic damper
    const rib = new THREE.Mesh(ribGeo, darkGraphiteMat);
    rib.position.set(0, 7.6, 0.2);
    rib.rotation.x = 0.14;
    colGroup.add(rib);

    const channel = new THREE.Mesh(channelGeo, emissiveYellowMat);
    channel.position.set(0, 7.6, 0.22);
    channel.rotation.x = 0.14;
    colGroup.add(channel);

    const hydraulic = new THREE.Mesh(hydraulicGeo, mutedGoldMat);
    hydraulic.position.set(0, 3.3, -1.15);
    hydraulic.rotation.x = -0.22;
    colGroup.add(hydraulic);

    group.add(colGroup);
  }

  // 3. Overhead Suspended Reactor Crown & Volumetric Light Shafts (y = 14.8m)
  const overheadGroup = new THREE.Group();
  overheadGroup.position.y = 14.8;

  const crownRingGeo = new THREE.TorusGeometry(9.5, 0.55, 12, 48);
  crownRingGeo.rotateX(Math.PI / 2);
  const crownRing = new THREE.Mesh(crownRingGeo, titaniumMat);
  overheadGroup.add(crownRing);

  const innerCrownGeo = new THREE.TorusGeometry(5.6, 0.32, 10, 48);
  innerCrownGeo.rotateX(Math.PI / 2);
  const innerCrown = new THREE.Mesh(innerCrownGeo, mutedGoldMat);
  innerCrown.position.y = -0.6;
  overheadGroup.add(innerCrown);

  const crownGlowGeo = new THREE.TorusGeometry(5.6, 0.08, 8, 48);
  crownGlowGeo.rotateX(Math.PI / 2);
  const crownGlow = new THREE.Mesh(crownGlowGeo, emissiveYellowMat);
  crownGlow.position.y = -0.92;
  overheadGroup.add(crownGlow);

  // Volumetric vertical light cone descending into Central Quantum Core
  const shaftMat = createLightShaftMaterial();
  const shaftGeo = new THREE.CylinderGeometry(2.6, 4.8, 12.5, 32, 1, true);
  const shaftMesh = new THREE.Mesh(shaftGeo, shaftMat);
  shaftMesh.position.y = -6.5;
  overheadGroup.add(shaftMesh);

  disposables.push(crownRingGeo, innerCrownGeo, crownGlowGeo, shaftMat, shaftGeo);
  group.add(overheadGroup);

  // 4. Outer Containment Bulkhead Wall Ring (R = 32m, industrial framing into fog)
  const wallRibGeo = new THREE.BoxGeometry(1.4, 18, 2.2);
  const wallInstanced = new THREE.InstancedMesh(wallRibGeo, darkGraphiteMat, 24);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    dummy.position.set(Math.cos(a) * 31.5, 9, Math.sin(a) * 31.5);
    dummy.rotation.set(0, -a, 0);
    dummy.updateMatrix();
    wallInstanced.setMatrixAt(i, dummy.matrix);
  }
  wallInstanced.instanceMatrix.needsUpdate = true;
  wallInstanced.computeBoundingSphere();
  group.add(wallInstanced);
  disposables.push(wallRibGeo);

  const update = (elapsed: number, activity: number, containment: number) => {
    shaftMat.uniforms.uTime.value = elapsed;
    shaftMat.uniforms.uIntensity.value = (0.16 + activity * 0.18) * (1 - containment * 0.5);
    shaftMat.uniforms.uColor.value.set(containment > 0.5 ? '#ef4444' : '#facc15');

    emissiveYellowMat.emissive.set(containment > 0.5 ? '#dc2626' : '#facc15');
    emissiveYellowMat.emissiveIntensity = containment > 0.5
      ? 1.1 + Math.sin(elapsed * 8) * 0.6
      : 1.4 + activity * 0.9;

    for (const cm of conduitMats) {
      cm.uniforms.uTime.value = elapsed;
      cm.uniforms.uSpeed.value = 1.0 + activity * 1.6;
      cm.uniforms.uIntensity.value = containment > 0.5 ? 0.25 : 0.65 + activity * 0.35;
    }

    overheadGroup.rotation.y = elapsed * 0.04;
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return { group, update, dispose };
}
