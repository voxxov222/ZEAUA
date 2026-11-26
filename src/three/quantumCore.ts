import * as THREE from 'three';
import {
  createCorePlasmaMaterial,
  createQuantumParticleMaterial,
  createQuantumWaveFieldMaterial,
} from './shaders';
import {
  createBrushedMetalBumpTexture,
  createContactShadowTexture,
} from './textures';

export interface QuantumCoreRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  triggerCollapse: (angleRad: number) => void;
  triggerSyncPulse: () => void;
  update: (delta: number, elapsed: number, activity: number, containment: number) => void;
  dispose: () => void;
}

const _nodeDummy = new THREE.Object3D();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();

export function createQuantumCore(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): QuantumCoreRig {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const brushedBump = createBrushedMetalBumpTexture(maxAnisotropy);
  const contactShadowTex = createContactShadowTexture();
  disposables.push(brushedBump, contactShadowTex);

  // Grounded Core Pedestal Plinth at y = 0
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    bumpMap: brushedBump,
    bumpScale: 0.02,
    roughness: 0.45,
    metalness: 0.85,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xc99a2e,
    bumpMap: brushedBump,
    bumpScale: 0.015,
    roughness: 0.22,
    metalness: 0.94,
  });
  const matteCoreRingMat = new THREE.MeshStandardMaterial({
    color: 0x101216,
    roughness: 0.72,
    metalness: 0.35,
  });
  const filamentGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: new THREE.Color('#facc15'),
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
  });
  disposables.push(plinthMat, goldTrimMat, matteCoreRingMat, filamentGlowMat);

  // Ground contact shadow
  const cShadowGeo = new THREE.CircleGeometry(5.0, 32);
  cShadowGeo.rotateX(-Math.PI / 2);
  const cShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.6,
  });
  const cShadow = new THREE.Mesh(cShadowGeo, cShadowMat);
  cShadow.position.y = 0.015;
  group.add(cShadow);
  disposables.push(cShadowGeo, cShadowMat);

  // Pedestal LatheGeometry profile (grounded bottom-center y=0)
  const lathePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(4.2, 0),
    new THREE.Vector2(3.9, 0.45),
    new THREE.Vector2(3.1, 0.75),
    new THREE.Vector2(2.6, 1.35),
    new THREE.Vector2(1.4, 1.55),
    new THREE.Vector2(0, 1.55),
  ];
  const plinthGeo = new THREE.LatheGeometry(lathePts, 16);
  const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
  plinthMesh.castShadow = !isSoftwareGl;
  plinthMesh.receiveShadow = !isSoftwareGl;
  group.add(plinthMesh);

  const collarGeo = new THREE.TorusGeometry(2.65, 0.12, 10, 32);
  collarGeo.rotateX(Math.PI / 2);
  const collarMesh = new THREE.Mesh(collarGeo, goldTrimMat);
  collarMesh.position.y = 1.35;
  group.add(collarMesh);
  disposables.push(plinthGeo, collarGeo);

  // Quantum Wave Interference Floor Field (hovering at y = 0.12)
  const waveFieldMat = createQuantumWaveFieldMaterial();
  const waveFieldGeo = new THREE.PlaneGeometry(40, 40, 64, 64);
  const waveFieldMesh = new THREE.Mesh(waveFieldGeo, waveFieldMat);
  waveFieldMesh.rotation.x = -Math.PI / 2;
  waveFieldMesh.position.y = 0.12;
  group.add(waveFieldMesh);
  disposables.push(waveFieldMat, waveFieldGeo);

  // Central Suspended Quantum Core Rig at y = 5.4m
  const coreCenter = new THREE.Group();
  coreCenter.position.y = 5.4;
  group.add(coreCenter);

  // Invisible simplified raycast hit proxy on layer 1
  const hitProxyGeo = new THREE.SphereGeometry(3.4, 12, 12);
  const hitProxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitProxy = new THREE.Mesh(hitProxyGeo, hitProxyMat);
  hitProxy.layers.set(1);
  hitProxy.userData.targetId = 'core';
  coreCenter.add(hitProxy);
  disposables.push(hitProxyGeo, hitProxyMat);

  // Procedural Plasma Nucleus
  const plasmaMat = createCorePlasmaMaterial();
  const plasmaGeo = new THREE.IcosahedronGeometry(1.42, 4);
  const plasmaMesh = new THREE.Mesh(plasmaGeo, plasmaMat);
  coreCenter.add(plasmaMesh);

  // Outer Geodesic Wireframe Cage
  const cageGeo = new THREE.IcosahedronGeometry(1.85, 1);
  const cageEdges = new THREE.EdgesGeometry(cageGeo, 1);
  const cageMat = new THREE.LineBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.48,
  });
  const cageLines = new THREE.LineSegments(cageEdges, cageMat);
  coreCenter.add(cageLines);
  disposables.push(plasmaMat, plasmaGeo, cageGeo, cageEdges, cageMat);

  // 4 Nested Counter-Rotating Containment Rings with Mechanical Clamps
  const ringConfigs = [
    { radius: 2.55, tube: 0.12, tiltX: 0.35, tiltZ: 0.2, speedY: 0.42, speedX: 0.22 },
    { radius: 3.15, tube: 0.14, tiltX: -0.65, tiltZ: 0.45, speedY: -0.31, speedX: 0.16 },
    { radius: 3.75, tube: 0.16, tiltX: 0.92, tiltZ: -0.3, speedY: 0.24, speedX: -0.18 },
    { radius: 4.35, tube: 0.13, tiltX: 0.15, tiltZ: 0.88, speedY: -0.18, speedX: 0.12 },
  ];

  const rings: Array<{ group: THREE.Group; speedY: number; speedX: number }> = [];
  const clampGeo = new THREE.BoxGeometry(0.28, 0.36, 0.38);
  disposables.push(clampGeo);

  for (let idx = 0; idx < ringConfigs.length; idx++) {
    const cfg = ringConfigs[idx];
    const rGroup = new THREE.Group();
    rGroup.rotation.set(cfg.tiltX, 0, cfg.tiltZ);

    const torusGeo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 12, 56);
    const ringMat = idx % 2 === 0 ? plinthMat : matteCoreRingMat;
    const ringMesh = new THREE.Mesh(torusGeo, ringMat);
    ringMesh.castShadow = !isSoftwareGl;
    rGroup.add(ringMesh);

    const trackGeo = new THREE.TorusGeometry(cfg.radius - cfg.tube * 0.55, 0.035, 8, 56);
    const trackMesh = new THREE.Mesh(trackGeo, filamentGlowMat);
    rGroup.add(trackMesh);

    // 4 bolted gold/titanium clamps per ring
    for (let c = 0; c < 4; c++) {
      const a = (c * Math.PI) / 2;
      const clamp = new THREE.Mesh(clampGeo, goldTrimMat);
      clamp.position.set(Math.cos(a) * cfg.radius, Math.sin(a) * cfg.radius, 0);
      clamp.rotation.z = a;
      rGroup.add(clamp);
    }

    coreCenter.add(rGroup);
    rings.push({ group: rGroup, speedY: cfg.speedY, speedX: cfg.speedX });
    disposables.push(torusGeo, trackGeo);
  }

  // ZEAUA Neural Intelligence Cortex (64 nodes + 140 synaptic filaments)
  const nodeCount = 64;
  const nodePositions: THREE.Vector3[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < nodeCount; i++) {
    const y = 1 - (i / (nodeCount - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const shell = i % 2 === 0 ? 2.08 : 2.38;
    nodePositions.push(
      new THREE.Vector3(Math.cos(theta) * r * shell, y * shell, Math.sin(theta) * r * shell),
    );
  }

  const nodeGeo = new THREE.OctahedronGeometry(0.065, 0);
  const nodeMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const neuralNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
  neuralNodes.frustumCulled = false;
  for (let i = 0; i < nodeCount; i++) {
    _nodeDummy.position.copy(nodePositions[i]);
    _nodeDummy.scale.setScalar(1);
    _nodeDummy.updateMatrix();
    neuralNodes.setMatrixAt(i, _nodeDummy.matrix);
  }
  neuralNodes.instanceMatrix.needsUpdate = true;
  coreCenter.add(neuralNodes);
  disposables.push(nodeGeo, nodeMat);

  // Connect nearby neural nodes with synaptic filaments
  const edgeVertices: number[] = [];
  const edgeColors: number[] = [];
  for (let i = 0; i < nodeCount; i++) {
    for (let j = i + 1; j < nodeCount; j++) {
      const dist = nodePositions[i].distanceTo(nodePositions[j]);
      if (dist < 1.38) {
        edgeVertices.push(
          nodePositions[i].x,
          nodePositions[i].y,
          nodePositions[i].z,
          nodePositions[j].x,
          nodePositions[j].y,
          nodePositions[j].z,
        );
        edgeColors.push(0.98, 0.8, 0.08, 0.99, 0.95, 0.65);
      }
    }
  }
  const synapseGeo = new THREE.BufferGeometry();
  synapseGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgeVertices, 3));
  synapseGeo.setAttribute('color', new THREE.Float32BufferAttribute(edgeColors, 3));
  const synapseMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
  });
  const synapseLines = new THREE.LineSegments(synapseGeo, synapseMat);
  coreCenter.add(synapseLines);
  disposables.push(synapseGeo, synapseMat);

  // 1,600 Orbital Quantum Superposition Particles
  const particleCount = isSoftwareGl ? 700 : 1600;
  const pPos = new Float32Array(particleCount * 3);
  const pOrbit = new Float32Array(particleCount);
  const pAngle = new Float32Array(particleCount);
  const pSpeed = new Float32Array(particleCount);
  const pHeight = new Float32Array(particleCount);
  const pPhase = new Float32Array(particleCount);
  const pColor = new Float32Array(particleCount * 3);

  const cPalette = [
    new THREE.Color('#facc15'),
    new THREE.Color('#f59e0b'),
    new THREE.Color('#fef9c3'),
  ];

  for (let i = 0; i < particleCount; i++) {
    pOrbit[i] = 2.6 + Math.random() * 5.8;
    pAngle[i] = Math.random() * Math.PI * 2;
    pSpeed[i] = (0.12 + Math.random() * 0.35) * (i % 2 === 0 ? 1 : -1);
    pHeight[i] = (Math.random() - 0.5) * 4.4;
    pPhase[i] = Math.random() * Math.PI * 2;

    const col = cPalette[i % 3];
    pColor[i * 3] = col.r;
    pColor[i * 3 + 1] = col.g;
    pColor[i * 3 + 2] = col.b;
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  particleGeo.setAttribute('aOrbitRadius', new THREE.BufferAttribute(pOrbit, 1));
  particleGeo.setAttribute('aAngle', new THREE.BufferAttribute(pAngle, 1));
  particleGeo.setAttribute('aSpeed', new THREE.BufferAttribute(pSpeed, 1));
  particleGeo.setAttribute('aHeight', new THREE.BufferAttribute(pHeight, 1));
  particleGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1));
  particleGeo.setAttribute('aColor', new THREE.BufferAttribute(pColor, 3));

  const particleMat = createQuantumParticleMaterial();
  particleMat.uniforms.uPixelRatio.value = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
  const particlePoints = new THREE.Points(particleGeo, particleMat);
  particlePoints.frustumCulled = false;
  coreCenter.add(particlePoints);
  disposables.push(particleGeo, particleMat);

  // 6 Superposition Outcome Beacons hovering at R = 6.2m
  const beaconGeo = new THREE.OctahedronGeometry(0.18, 0);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: new THREE.Color('#facc15'),
    emissiveIntensity: 1.6,
    roughness: 0.25,
    metalness: 0.8,
  });
  const beacons: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const bm = new THREE.Mesh(beaconGeo, beaconMat);
    const a = (i * Math.PI * 2) / 6;
    bm.position.set(Math.cos(a) * 6.2, Math.sin(i * 1.4) * 0.9, Math.sin(a) * 6.2);
    coreCenter.add(bm);
    beacons.push(bm);
  }
  disposables.push(beaconGeo, beaconMat);

  let collapseProgress = 0;
  let collapseAngle = 0;
  let syncPulse = 0;

  const triggerCollapse = (angleRad: number) => {
    collapseProgress = 0.02;
    collapseAngle = angleRad;
  };

  const triggerSyncPulse = () => {
    syncPulse = 1.0;
  };

  const update = (delta: number, elapsed: number, activity: number, containment: number) => {
    const rate = containment > 0.5 ? 0.18 : 0.65 + activity * 1.35 + syncPulse * 1.2;

    plasmaMat.uniforms.uTime.value = elapsed;
    plasmaMat.uniforms.uActivity.value = Math.min(1.5, activity + syncPulse * 0.5);
    plasmaMat.uniforms.uContainment.value = containment;

    const pulseScale = 1 + Math.sin(elapsed * 2.4) * 0.03 + activity * 0.08 + syncPulse * 0.14;
    plasmaMesh.scale.setScalar(pulseScale);

    cageLines.rotation.y = elapsed * 0.16;
    cageLines.rotation.x = Math.sin(elapsed * 0.3) * 0.25;
    cageMat.color.set(containment > 0.5 ? '#ef4444' : '#fef08a');

    for (const r of rings) {
      r.group.rotation.y += delta * r.speedY * rate;
      r.group.rotation.x += delta * r.speedX * rate;
    }

    // ZEAUA neural cortex rotation & synaptic wave propagation
    neuralNodes.rotation.y = -elapsed * 0.18 * rate;
    synapseLines.rotation.y = -elapsed * 0.18 * rate;
    synapseMat.opacity = containment > 0.5 ? 0.18 : 0.35 + Math.sin(elapsed * 4.0) * 0.15 + syncPulse * 0.4;

    // Update orbital beacons
    for (let i = 0; i < beacons.length; i++) {
      const a = (i * Math.PI * 2) / 6 + elapsed * 0.18;
      beacons[i].position.set(
        Math.cos(a) * 6.2,
        Math.sin(elapsed * 1.5 + i) * 0.9,
        Math.sin(a) * 6.2,
      );
      beacons[i].rotation.y = elapsed * 1.2;
      beacons[i].scale.setScalar(collapseProgress > 0.05 && i === 0 ? 1.8 : 1.0);
    }

    // Update quantum particles & wave interference floor
    particleMat.uniforms.uTime.value = elapsed;
    particleMat.uniforms.uActivity.value = activity + syncPulse * 0.5;
    particleMat.uniforms.uContainment.value = containment;

    if (collapseProgress > 0) {
      collapseProgress += delta * 0.85;
      if (collapseProgress > 1.25) collapseProgress = 0;
    }
    if (syncPulse > 0) {
      syncPulse = Math.max(0, syncPulse - delta * 0.8);
    }

    waveFieldMat.uniforms.uTime.value = elapsed;
    waveFieldMat.uniforms.uActivity.value = activity + syncPulse * 0.6;
    waveFieldMat.uniforms.uCollapseProgress.value = collapseProgress;
    waveFieldMat.uniforms.uCollapseAngle.value = collapseAngle;
    waveFieldMat.uniforms.uContainment.value = containment;

    filamentGlowMat.emissive.set(containment > 0.5 ? '#dc2626' : '#facc15');
    filamentGlowMat.emissiveIntensity = containment > 0.5 ? 0.9 : 1.8 + activity * 1.1;
  };

  const dispose = () => {
    for (const d of disposables) {
      d.dispose();
    }
  };

  // Suppress unused vector warnings if compiler checks
  void _vecA;
  void _vecB;

  return { group, hitProxy, triggerCollapse, triggerSyncPulse, update, dispose };
}
