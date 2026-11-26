import * as THREE from 'three';

const NOISE_GLSL = `
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  float noise3D(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
          mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
          mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3D(p);
      p = p * 2.03 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return v;
  }
`;

export function createCorePlasmaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uActivity: { value: 0.7 },
      uContainment: { value: 0 },
      uCoreColor: { value: new THREE.Color('#facc15') },
      uHotColor: { value: new THREE.Color('#fef9c3') },
      uAlertColor: { value: new THREE.Color('#dc2626') },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uActivity;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vNoise;

      ${NOISE_GLSL}

      void main() {
        float speed = 0.55 + uActivity * 1.1;
        float n = fbm3(position * 1.65 + vec3(uTime * speed * 0.4, -uTime * speed * 0.3, uTime * 0.25));
        vNoise = n;

        vec3 displaced = position + normal * ((n - 0.5) * (0.18 + uActivity * 0.22));
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uActivity;
      uniform float uContainment;
      uniform vec3 uCoreColor;
      uniform vec3 uHotColor;
      uniform vec3 uAlertColor;

      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      varying float vNoise;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, dot(viewDir, normalize(vNormalW))), 2.4);

        float plasmaBand = smoothstep(0.28, 0.78, vNoise);
        vec3 activeCol = mix(uCoreColor * 0.45, uHotColor, plasmaBand);
        activeCol += uCoreColor * fresnel * (1.25 + uActivity * 0.8);

        float pulse = 0.88 + 0.12 * sin(uTime * 3.5 + vNoise * 6.0);
        vec3 alertCol = mix(uAlertColor * 0.35, vec3(1.0, 0.45, 0.15), fresnel);

        vec3 finalCol = mix(activeCol * pulse, alertCol, uContainment);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

export function createQuantumWaveFieldMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uActivity: { value: 0.75 },
      uCollapseProgress: { value: 0 },
      uCollapseAngle: { value: 0 },
      uContainment: { value: 0 },
      uWaveColor: { value: new THREE.Color('#facc15') },
      uWhiteColor: { value: new THREE.Color('#fef08a') },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uActivity;
      uniform float uCollapseProgress;
      varying vec2 vUv;
      varying vec3 vLocalPos;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float dist = length(pos.xy);
        float wave1 = sin(dist * 1.65 - uTime * (1.8 + uActivity)) * 0.14;
        float wave2 = cos(dist * 2.8 + uTime * 1.1) * 0.06;
        float collapseRing = exp(-pow((dist - uCollapseProgress * 18.0) * 0.55, 2.0)) * 0.45 * step(0.01, uCollapseProgress);
        pos.z += (wave1 + wave2 + collapseRing) * smoothstep(22.0, 2.0, dist);
        vLocalPos = pos;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uActivity;
      uniform float uCollapseProgress;
      uniform float uCollapseAngle;
      uniform float uContainment;
      uniform vec3 uWaveColor;
      uniform vec3 uWhiteColor;

      varying vec2 vUv;
      varying vec3 vLocalPos;

      void main() {
        float dist = length(vLocalPos.xy);
        float angle = atan(vLocalPos.y, vLocalPos.x);

        // Superposition interference pattern from 3 harmonic emitters
        float r1 = sin(dist * 2.4 - uTime * 2.2);
        float r2 = sin(dist * 2.4 + cos(angle * 3.0) * 2.1 - uTime * 1.5);
        float interference = smoothstep(0.35, 0.98, abs(r1 + r2) * 0.5);

        // Concentric calibration rings
        float rings = smoothstep(0.92, 0.99, abs(sin(dist * 1.25)));

        // Collapse shockwave highlight along selected angle
        float shockBand = exp(-pow((dist - uCollapseProgress * 18.0) * 0.7, 2.0)) * step(0.01, uCollapseProgress);
        float angleAlign = pow(max(0.0, cos(angle - uCollapseAngle)), 8.0) * step(0.01, uCollapseProgress);

        float edgeFade = smoothstep(20.0, 12.0, dist) * smoothstep(1.2, 2.8, dist);
        float alpha = (interference * 0.34 + rings * 0.22 + shockBand * 0.75 + angleAlign * 0.35) * edgeFade;

        vec3 col = mix(uWaveColor, uWhiteColor, shockBand + rings * 0.35);
        col = mix(col, vec3(0.95, 0.22, 0.12), uContainment * 0.85);

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
      }
    `,
  });
}

export function createLightShaftMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#facc15') },
      uIntensity: { value: 0.24 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float edge = pow(abs(dot(viewDir, normalize(vNormalW))), 1.8);
        float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float shimmer = 0.85 + 0.15 * sin(vUv.x * 24.0 + uTime * 1.4);
        float alpha = edge * verticalFade * shimmer * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export function createEnergyConduitMaterial(colorHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSpeed: { value: 1.4 },
      uIntensity: { value: 0.7 },
      uReverse: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSpeed;
      uniform float uIntensity;
      uniform float uReverse;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float dir = mix(1.0, -1.0, uReverse);
        float flow = fract(vUv.x * 3.0 - uTime * uSpeed * dir);
        float pulse = smoothstep(0.0, 0.2, flow) * smoothstep(0.55, 0.2, flow);
        float base = 0.18 + pulse * 0.82;
        gl_FragColor = vec4(uColor * (0.7 + pulse * 1.1), base * uIntensity);
      }
    `,
  });
}

export function createQuantumParticleMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uActivity: { value: 0.7 },
      uContainment: { value: 0 },
      uPixelRatio: { value: 1 },
    },
    vertexShader: `
      attribute float aOrbitRadius;
      attribute float aAngle;
      attribute float aSpeed;
      attribute float aHeight;
      attribute float aPhase;
      attribute vec3 aColor;

      uniform float uTime;
      uniform float uActivity;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        float speedMult = 0.6 + uActivity * 1.4;
        float theta = aAngle + uTime * aSpeed * speedMult;
        float rad = aOrbitRadius + sin(uTime * 1.4 + aPhase) * 0.35;
        float y = aHeight + cos(uTime * 1.1 + aPhase * 1.7) * 0.45;

        vec3 pos = vec3(cos(theta) * rad, y, sin(theta) * rad);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = clamp((24.0 / max(1.0, -mvPos.z)) * uPixelRatio, 1.5, 9.0);
        vAlpha = 0.45 + 0.55 * sin(uTime * 2.5 + aPhase) * 0.5 + 0.25;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uContainment;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d = length(c);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.05, d);
        vec3 col = mix(vColor, vec3(0.95, 0.22, 0.12), uContainment * 0.8);
        gl_FragColor = vec4(col, soft * vAlpha);
      }
    `,
  });
}
