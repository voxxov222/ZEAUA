import * as THREE from 'three';
import type { ArchonRecord, SwarmAgentRecord } from '../engine/types';
import type { ArchonChamberInstance } from './archonChambers';

export interface SwarmSystemRig {
  group: THREE.Group;
  update: (
    delta: number,
    elapsed: number,
    archons: ArchonRecord[],
    swarmAgents: SwarmAgentRecord[],
    chambers: ArchonChamberInstance[],
    containment: number,
  ) => void;
  dispose: () => void;
}

const MAX_DRONES = 160;
const MAX_SIGNAL_LINES = 96;

// Pre-allocated scratch math helpers (zero GC inside requestAnimationFrame)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _posA = new THREE.Vector3();
const _posB = new THREE.Vector3();
const _dronePositions: THREE.Vector3[] = Array.from(
  { length: MAX_DRONES },
  () => new THREE.Vector3(),
);

export function createSwarmSystem(): SwarmSystemRig {
  const group = new THREE.Group();

  const droneGeo = new THREE.OctahedronGeometry(0.14, 0);
  const droneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color('#facc15'),
    emissiveIntensity: 1.1,
    roughness: 0.25,
    metalness: 0.75,
  });

  const drones = new THREE.InstancedMesh(droneGeo, droneMat, MAX_DRONES);
  drones.frustumCulled = false;
  drones.count = 0;
  group.add(drones);

  // Inter-agent & parent communication signal arcs
  const linePositions = new Float32Array(MAX_SIGNAL_LINES * 2 * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
  });
  const signalLines = new THREE.LineSegments(lineGeo, lineMat);
  signalLines.frustumCulled = false;
  group.add(signalLines);

  const slotColors = [
    new THREE.Color('#facc15'),
    new THREE.Color('#f59e0b'),
    new THREE.Color('#fef08a'),
  ];
  const alertColor = new THREE.Color('#ef4444');

  const update = (
    _delta: number,
    elapsed: number,
    archons: ArchonRecord[],
    swarmAgents: SwarmAgentRecord[],
    chambers: ArchonChamberInstance[],
    containment: number,
  ) => {
    const activeSwarm = swarmAgents.filter((s) => s.status !== 'TERMINATED');
    // Render 4 visual swarm intelligence drones per active DB swarm agent (plus baseline scouts)
    const targetCount = Math.min(
      MAX_DRONES,
      Math.max(activeSwarm.length * 6, archons.filter((a) => a.status === 'ACTIVE').length * 8),
    );
    drones.count = targetCount;

    let lineIdx = 0;

    for (let i = 0; i < targetCount; i++) {
      const agent = activeSwarm.length > 0 ? activeSwarm[i % activeSwarm.length] : null;
      const parentArchon = agent
        ? archons.find((a) => a.id === agent.archonId)
        : archons[i % Math.max(1, archons.length)];
      const slot = parentArchon ? parentArchon.slotIndex : ((i % 3) as 0 | 1 | 2);
      const chamber = chambers.find((c) => c.slotIndex === slot);
      const cx = chamber ? chamber.worldPosition.x : 0;
      const cz = chamber ? chamber.worldPosition.z : 0;

      // Deployed agents occasionally sweep outward toward the central core & opportunity perimeter
      const isDeployed = agent?.status === 'DEPLOYED' || agent?.status === 'ANALYZING';
      const deployWave = isDeployed ? Math.max(0, Math.sin(elapsed * 0.45 + i * 0.7)) : 0;

      const orbitRadius = 2.4 + (i % 5) * 0.55 + deployWave * 3.4;
      const speed = (0.65 + (i % 4) * 0.22) * (containment > 0.5 ? 0.15 : 1.0);
      const theta = elapsed * speed + i * 1.13;
      const y = 2.6 + Math.sin(elapsed * 1.8 + i * 0.9) * 1.15;

      // Lerp slightly toward center core when transmitting intelligence
      const px = THREE.MathUtils.lerp(cx + Math.cos(theta) * orbitRadius, 0, deployWave * 0.28);
      const pz = THREE.MathUtils.lerp(cz + Math.sin(theta) * orbitRadius, 0, deployWave * 0.28);

      _dronePositions[i].set(px, y, pz);
      _dummy.position.set(px, y, pz);
      _dummy.rotation.set(elapsed * 1.4 + i, elapsed * 1.1, 0);
      const scale = isDeployed ? 1.15 : 0.85;
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      drones.setMatrixAt(i, _dummy.matrix);

      _color.copy(containment > 0.5 ? alertColor : slotColors[slot]);
      drones.setColorAt(i, _color);

      // Connect subset of drones into live local network structures
      if (lineIdx < MAX_SIGNAL_LINES && i > 0 && i % 2 === 0 && containment < 0.5) {
        _posA.copy(_dronePositions[i]);
        if (i % 4 === 0 && chamber) {
          // Connect back to parent Archon nucleus
          _posB.set(cx, 2.85, cz);
        } else {
          // Connect to neighbor drone
          _posB.copy(_dronePositions[i - 1]);
        }
        const offset = lineIdx * 6;
        linePositions[offset] = _posA.x;
        linePositions[offset + 1] = _posA.y;
        linePositions[offset + 2] = _posA.z;
        linePositions[offset + 3] = _posB.x;
        linePositions[offset + 4] = _posB.y;
        linePositions[offset + 5] = _posB.z;
        lineIdx++;
      }
    }

    drones.instanceMatrix.needsUpdate = true;
    if (drones.instanceColor) drones.instanceColor.needsUpdate = true;

    lineGeo.setDrawRange(0, lineIdx * 2);
    lineGeo.attributes.position.needsUpdate = true;
    lineMat.color.set(containment > 0.5 ? '#ef4444' : '#fef08a');
  };

  const dispose = () => {
    droneGeo.dispose();
    droneMat.dispose();
    lineGeo.dispose();
    lineMat.dispose();
  };

  return { group, update, dispose };
}
