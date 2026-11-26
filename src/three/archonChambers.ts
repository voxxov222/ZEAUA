import * as THREE from 'three';
import type { ArchonRecord } from '../engine/types';
import { createEnergyConduitMaterial } from './shaders';
import {
  createBrushedMetalBumpTexture,
  createContactShadowTexture,
} from './textures';

export interface ArchonChamberInstance {
  slotIndex: 0 | 1 | 2;
  worldPosition: THREE.Vector3;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  triggerSpawnSequence: () => void;
  update: (
    delta: number,
    elapsed: number,
    record: ArchonRecord | undefined,
    containment: number,
  ) => void;
}

export interface ArchonChambersRig {
  group: THREE.Group;
  chambers: ArchonChamberInstance[];
  hitProxies: THREE.Mesh[];
  triggerSpawnBySlot: (slotIndex: number) => void;
  update: (
    delta: number,
    elapsed: number,
    archons: ArchonRecord[],
    containment: number,
  ) => void;
  dispose: () => void;
}

const SLOT_COLORS = ['#facc15', '#f59e0b', '#fef08a'];
const CHAMBER_RADIUS = 11.4;

export function createArchonChambers(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): ArchonChambersRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const brushedBump = createBrushedMetalBumpTexture(maxAnisotropy);
  const contactShadowTex = createContactShadowTexture();
  disposables.push(brushedBump, contactShadowTex);

  const baseMetalMat = new THREE.MeshStandardMaterial({
    color: 0x16181e,
    bumpMap: brushedBump,
    bumpScale: 0.02,
    roughness: 0.44,
    metalness: 0.86,
  });
  const matteDeckMat = new THREE.MeshStandardMaterial({
    color: 0x0c0e12,
    roughness: 0.8,
    metalness: 0.25,
  });
  const goldCollarMat = new THREE.MeshStandardMaterial({
    color: 0xc29329,
    roughness: 0.25,
    metalness: 0.94,
  });
  const cShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
  });

  // Shared chamber geometries
  const cShadowGeo = new THREE.CircleGeometry(3.4, 24);
  cShadowGeo.rotateX(-Math.PI / 2);
  const pedestalGeo = new THREE.CylinderGeometry(2.35, 2.75, 0.55, 6);
  const innerWellGeo = new THREE.CylinderGeometry(1.65, 1.85, 0.18, 6);
  const pylonGeo = new THREE.BoxGeometry(0.28, 4.6, 0.42);
  const crownGeo = new THREE.CylinderGeometry(1.8, 2.1, 0.28, 6);
  const ringOuterGeo = new THREE.TorusGeometry(1.48, 0.085, 10, 40);
  const ringInnerGeo = new THREE.TorusGeometry(1.12, 0.065, 10, 36);
  const holoHaloGeo = new THREE.RingGeometry(1.72, 1.86, 36);
  holoHaloGeo.rotateX(-Math.PI / 2);
  const nucleusGeo = new THREE.IcosahedronGeometry(0.62, 2);
  const neuralWireGeo = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.86, 1), 1);
  const hitGeo = new THREE.CylinderGeometry(2.4, 2.4, 5.2, 8);

  disposables.push(
    baseMetalMat,
    matteDeckMat,
    goldCollarMat,
    cShadowMat,
    cShadowGeo,
    pedestalGeo,
    innerWellGeo,
    pylonGeo,
    crownGeo,
    ringOuterGeo,
    ringInnerGeo,
    holoHaloGeo,
    nucleusGeo,
    neuralWireGeo,
    hitGeo,
  );

  const chambers: ArchonChamberInstance[] = [];
  const hitProxies: THREE.Mesh[] = [];

  for (let i = 0; i < 3; i++) {
    const slotIndex = i as 0 | 1 | 2;
    const angle = (i * Math.PI * 2) / 3 - Math.PI / 2;
    // Note: rotateZ / circle placement matching walkways in reactorFacility
    // In reactorFacility, spokeGroup.rotation.y = angle and walkway is at +Z
    const worldX = Math.sin(angle) * CHAMBER_RADIUS;
    const worldZ = Math.cos(angle) * CHAMBER_RADIUS;
    const worldPosition = new THREE.Vector3(worldX, 0, worldZ);

    const cGroup = new THREE.Group();
    cGroup.position.copy(worldPosition);
    cGroup.rotation.y = angle;
    group.add(cGroup);

    const accentHex = SLOT_COLORS[i];
    const emissiveMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 1.4,
      roughness: 0.22,
      metalness: 0.2,
    });
    const nucleusMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(accentHex),
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 1.1,
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.9,
    });
    const neuralMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.75,
    });
    const holoMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    disposables.push(emissiveMat, nucleusMat, neuralMat, holoMat, hitMat);

    // Grounded contact shadow & hexagonal pedestal
    const cShadow = new THREE.Mesh(cShadowGeo, cShadowMat);
    cShadow.position.y = 0.015;
    cGroup.add(cShadow);

    const pedestal = new THREE.Mesh(pedestalGeo, baseMetalMat);
    pedestal.position.y = 0.275;
    pedestal.castShadow = !isSoftwareGl;
    pedestal.receiveShadow = !isSoftwareGl;
    cGroup.add(pedestal);

    const innerWell = new THREE.Mesh(innerWellGeo, matteDeckMat);
    innerWell.position.y = 0.58;
    cGroup.add(innerWell);

    // 3 Containment Pylons arranged radially around chamber core
    for (let p = 0; p < 3; p++) {
      const pa = (p * Math.PI * 2) / 3 + Math.PI / 6;
      const pylon = new THREE.Mesh(pylonGeo, baseMetalMat);
      pylon.position.set(Math.cos(pa) * 2.05, 2.75, Math.sin(pa) * 2.05);
      pylon.rotation.y = -pa;
      pylon.rotation.z = 0.08;
      pylon.castShadow = !isSoftwareGl;
      cGroup.add(pylon);
    }

    // Top stabilization crown
    const crown = new THREE.Mesh(crownGeo, goldCollarMat);
    crown.position.y = 5.15;
    cGroup.add(crown);

    // Rotating containment rings around chamber center (y = 2.85)
    const chamberCoreGroup = new THREE.Group();
    chamberCoreGroup.position.y = 2.85;
    cGroup.add(chamberCoreGroup);

    const ringOuter = new THREE.Mesh(ringOuterGeo, baseMetalMat);
    const ringOuterGlow = new THREE.Mesh(
      new THREE.TorusGeometry(1.48, 0.025, 6, 40),
      emissiveMat,
    );
    const outerGroup = new THREE.Group();
    outerGroup.add(ringOuter, ringOuterGlow);
    chamberCoreGroup.add(outerGroup);
    disposables.push(ringOuterGlow.geometry);

    const ringInner = new THREE.Mesh(ringInnerGeo, goldCollarMat);
    chamberCoreGroup.add(ringInner);

    // Floating Holographic Halo
    const holoHalo = new THREE.Mesh(holoHaloGeo, holoMat);
    holoHalo.position.y = -1.65;
    chamberCoreGroup.add(holoHalo);

    // Materializing Archon Nucleus + Neural Lattice
    const nucleus = new THREE.Mesh(nucleusGeo, nucleusMat);
    chamberCoreGroup.add(nucleus);

    const neuralLattice = new THREE.LineSegments(neuralWireGeo, neuralMat);
    chamberCoreGroup.add(neuralLattice);

    // Elevated Energy Filament Tether connecting Central Core (0, 5.4, 0) to Chamber (worldX, 2.85, worldZ)
    const midX = worldX * 0.5;
    const midZ = worldZ * 0.5;
    const tetherCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 5.4, 0),
      new THREE.Vector3(midX, 4.9, midZ),
      new THREE.Vector3(worldX, 2.85, worldZ),
    ]);
    const tetherGeo = new THREE.TubeGeometry(tetherCurve, 28, 0.055, 8, false);
    const tetherMat = createEnergyConduitMaterial(accentHex);
    const tetherMesh = new THREE.Mesh(tetherGeo, tetherMat);
    group.add(tetherMesh);
    disposables.push(tetherGeo, tetherMat);

    // Raycast Hit Proxy
    const hitProxy = new THREE.Mesh(hitGeo, hitMat);
    hitProxy.position.y = 2.6;
    hitProxy.layers.set(1);
    hitProxy.userData.targetId = `archon-${slotIndex === 0 ? 'A' : slotIndex === 1 ? 'B' : 'C'}`;
    cGroup.add(hitProxy);
    hitProxies.push(hitProxy);

    let spawnProgress = -1; // -1 = idle

    const triggerSpawnSequence = () => {
      spawnProgress = 0;
    };

    const update = (
      delta: number,
      elapsed: number,
      record: ArchonRecord | undefined,
      containment: number,
    ) => {
      const status = record?.status ?? 'DORMANT';
      const isActive = status === 'ACTIVE';
      const isRetired = status === 'RETIRED';

      if (spawnProgress >= 0) {
        spawnProgress += delta * 0.28; // ~3.6s 8-stage cinematic sequence
        if (spawnProgress >= 1) {
          spawnProgress = -1;
        }
      }

      const spawningBoost = spawnProgress >= 0 ? Math.sin(spawnProgress * Math.PI) * 2.8 : 0;
      const spinRate =
        containment > 0.5
          ? 0.1
          : isRetired
            ? 0.04
            : isActive
              ? 0.85 + spawningBoost
              : 0.2;

      outerGroup.rotation.y += delta * spinRate * 0.9;
      outerGroup.rotation.x += delta * spinRate * 0.45;
      ringInner.rotation.x -= delta * spinRate * 1.1;
      ringInner.rotation.z += delta * spinRate * 0.65;

      // Stages 4-8: Energy tether & nucleus materialization
      const tetherVisible = isActive || spawnProgress >= 0.25;
      tetherMesh.visible = tetherVisible && containment < 0.5;
      if (tetherMesh.visible) {
        const returningSync = spawnProgress >= 0.8 ? 1 : 0;
        tetherMat.uniforms.uTime.value = elapsed;
        tetherMat.uniforms.uReverse.value = returningSync;
        tetherMat.uniforms.uSpeed.value = spawnProgress >= 0 ? 2.8 : 1.1;
        tetherMat.uniforms.uIntensity.value = spawnProgress >= 0 ? 0.95 : 0.45;
      }

      let targetScale = isRetired ? 0.05 : isActive ? 1.0 : 0.35;
      if (spawnProgress >= 0) {
        // Stage 5-6 materialization ramp
        const matPhase = THREE.MathUtils.clamp((spawnProgress - 0.35) / 0.4, 0.1, 1.18);
        targetScale = matPhase;
      }
      nucleus.scale.setScalar(
        THREE.MathUtils.damp(nucleus.scale.x, targetScale, 6, delta),
      );
      nucleus.rotation.y = elapsed * 0.9;

      const latticeScale = spawnProgress >= 0
        ? THREE.MathUtils.clamp((spawnProgress - 0.48) / 0.35, 0.05, 1.1)
        : isActive
          ? 1.0
          : 0.45;
      neuralLattice.scale.setScalar(
        THREE.MathUtils.damp(neuralLattice.scale.x, latticeScale, 6, delta),
      );
      neuralLattice.rotation.y = -elapsed * 0.6;
      neuralLattice.rotation.z = elapsed * 0.3;

      holoHalo.position.y = -1.65 + Math.sin(elapsed * 2 + i) * 0.08;
      holoMat.opacity = isRetired ? 0.05 : isActive ? 0.35 : 0.14;

      const activeColor = containment > 0.5 ? '#dc2626' : isRetired ? '#52525b' : accentHex;
      emissiveMat.emissive.set(activeColor);
      emissiveMat.emissiveIntensity = isRetired ? 0.2 : isActive ? 1.5 + spawningBoost : 0.45;
      nucleusMat.emissive.set(activeColor);
      nucleusMat.emissiveIntensity = isRetired ? 0.15 : isActive ? 1.2 + spawningBoost * 0.5 : 0.35;
    };

    chambers.push({
      slotIndex,
      worldPosition,
      group: cGroup,
      hitProxy,
      triggerSpawnSequence,
      update,
    });
  }

  const triggerSpawnBySlot = (slotIndex: number) => {
    const found = chambers.find((c) => c.slotIndex === slotIndex);
    found?.triggerSpawnSequence();
  };

  const update = (
    delta: number,
    elapsed: number,
    archons: ArchonRecord[],
    containment: number,
  ) => {
    for (const chamber of chambers) {
      const record = archons.find((a) => a.slotIndex === chamber.slotIndex);
      chamber.update(delta, elapsed, record, containment);
    }
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  return { group, chambers, hitProxies, triggerSpawnBySlot, update, dispose };
}
