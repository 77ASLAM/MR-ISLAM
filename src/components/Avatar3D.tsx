import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AssistantState } from '../types/assistant';

interface Avatar3DProps {
  state: AssistantState;
  audioLevelRef: React.MutableRefObject<number>;
  onTapAvatar?: () => void;
}

const _tmpVec = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _blueColor = new THREE.Color(0x38bdf8);
const _purpleColor = new THREE.Color(0xa855f7);
const _indigoColor = new THREE.Color(0x6366f1);
const _emeraldColor = new THREE.Color(0x22d3ee);

export const Avatar3D: React.FC<Avatar3DProps> = ({
  state,
  audioLevelRef,
  onTapAvatar,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<AssistantState>(state);
  const pointerRef = useRef({ x: 0, y: 0, dragX: 0, dragY: 0, isDragging: false, lastX: 0, lastY: 0 });
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 320, mount.clientHeight || 320);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070e, 0.045);

    const camera = new THREE.PerspectiveCamera(
      38,
      (mount.clientWidth || 320) / (mount.clientHeight || 320),
      0.1,
      50
    );
    camera.position.set(0, 0.25, 5.2);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Three-point futuristic studio lighting rig
    const hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x3b0764, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 2.2);
    keyLight.position.set(3.2, 4.5, 4.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -2.5;
      keyLight.shadow.camera.right = 2.5;
      keyLight.shadow.camera.top = 2.5;
      keyLight.shadow.camera.bottom = -2.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimBlue = new THREE.PointLight(0x38bdf8, 4.2, 10, 1.5);
    rimBlue.position.set(-2.6, 1.6, -1.8);
    scene.add(rimBlue);

    const rimPurple = new THREE.PointLight(0xa855f7, 4.2, 10, 1.5);
    rimPurple.position.set(2.6, -0.5, -1.5);
    scene.add(rimPurple);

    // Track disposable resources
    const disposables: Array<{ dispose: () => void }> = [envTarget];
    const track = <T extends { dispose: () => void }>(res: T): T => {
      disposables.push(res);
      return res;
    };

    // PBR Materials
    const darkTitaniumMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        metalness: 0.9,
        roughness: 0.22,
        clearcoat: 0.75,
        clearcoatRoughness: 0.15,
      })
    );

    const brushedObsidianMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x161e38,
        metalness: 0.75,
        roughness: 0.45,
      })
    );

    const chromeAccentMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.95,
        roughness: 0.15,
      })
    );

    const visorGlassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x050b1f,
        metalness: 0.15,
        roughness: 0.08,
        clearcoat: 1.0,
        ior: 1.6,
        thickness: 0.6,
        transmission: isSoftwareGl ? 0 : 0.65,
        transparent: true,
        opacity: isSoftwareGl ? 0.55 : 0.92,
        depthWrite: false,
      })
    );

    const energyBlueMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.0,
        roughness: 0.2,
        metalness: 0.2,
      })
    );

    const energyPurpleMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xa855f7,
        emissive: 0x9333ea,
        emissiveIntensity: 1.8,
        roughness: 0.2,
        metalness: 0.2,
      })
    );

    const eyeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.6,
        roughness: 0.1,
      })
    );

    // Root Avatar Group
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Head & Sentient Core Group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.35, 0);
    rootGroup.add(headGroup);

    // Inner glowing neural core
    const innerCoreGeo = track(new THREE.OctahedronGeometry(0.42, 1));
    const innerCoreMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x6366f1,
        emissive: 0x4f46e5,
        emissiveIntensity: 1.6,
        wireframe: true,
      })
    );
    const innerCore = new THREE.Mesh(innerCoreGeo, innerCoreMat);
    innerCore.position.set(0, 0.05, -0.04);
    headGroup.add(innerCore);

    // Sculpted outer cranial dome (LatheGeometry for sleek futuristic silhouette)
    const domePoints = [
      new THREE.Vector2(0.0, -0.62),
      new THREE.Vector2(0.48, -0.58),
      new THREE.Vector2(0.72, -0.32),
      new THREE.Vector2(0.8, 0.05),
      new THREE.Vector2(0.76, 0.44),
      new THREE.Vector2(0.55, 0.72),
      new THREE.Vector2(0.24, 0.84),
      new THREE.Vector2(0.0, 0.86),
    ];
    const craniumGeo = track(new THREE.LatheGeometry(domePoints, 24));
    craniumGeo.scale(0.92, 1.0, 0.96);
    const craniumMesh = new THREE.Mesh(craniumGeo, darkTitaniumMat);
    craniumMesh.castShadow = !isSoftwareGl;
    craniumMesh.receiveShadow = !isSoftwareGl;
    headGroup.add(craniumMesh);

    // Crown Crest Fin (ExtrudeGeometry)
    const crestShape = new THREE.Shape();
    crestShape.moveTo(-0.08, 0.52);
    crestShape.lineTo(0.08, 0.52);
    crestShape.lineTo(0.04, 0.98);
    crestShape.lineTo(-0.04, 0.98);
    crestShape.closePath();
    const crestGeo = track(
      new THREE.ExtrudeGeometry(crestShape, {
        depth: 0.55,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.02,
        bevelSegments: 2,
      })
    );
    crestGeo.translate(0, 0, -0.28);
    const crestMesh = new THREE.Mesh(crestGeo, brushedObsidianMat);
    headGroup.add(crestMesh);

    // Crown Luminous Spine Strip
    const spineGeo = track(new THREE.BoxGeometry(0.035, 0.42, 0.62));
    const spineMesh = new THREE.Mesh(spineGeo, energyPurpleMat);
    spineMesh.position.set(0, 0.76, 0.0);
    headGroup.add(spineMesh);

    // Front Visor Glass Shield
    const visorGeo = track(
      new THREE.CylinderGeometry(0.76, 0.68, 0.46, 24, 1, true, -Math.PI * 0.36, Math.PI * 0.72)
    );
    const visorMesh = new THREE.Mesh(visorGeo, visorGlassMat);
    visorMesh.position.set(0, 0.08, 0.06);
    visorMesh.renderOrder = 3;
    headGroup.add(visorMesh);

    // Visor Metallic Rim Frame
    const visorRimGeo = track(new THREE.TorusGeometry(0.75, 0.028, 12, 32, Math.PI * 0.76));
    const visorTopRim = new THREE.Mesh(visorRimGeo, chromeAccentMat);
    visorTopRim.rotation.x = Math.PI / 2;
    visorTopRim.rotation.z = -Math.PI * 0.88;
    visorTopRim.position.set(0, 0.31, 0.06);
    headGroup.add(visorTopRim);

    const visorBottomRim = new THREE.Mesh(visorRimGeo, chromeAccentMat);
    visorBottomRim.rotation.x = Math.PI / 2;
    visorBottomRim.rotation.z = -Math.PI * 0.88;
    visorBottomRim.scale.set(0.92, 0.92, 1);
    visorBottomRim.position.set(0, -0.15, 0.06);
    headGroup.add(visorBottomRim);

    // Expressive Optical Eyes (Left & Right)
    const eyesGroup = new THREE.Group();
    eyesGroup.position.set(0, 0.14, 0.74);
    headGroup.add(eyesGroup);

    const eyeGeo = track(new THREE.CapsuleGeometry(0.055, 0.11, 8, 16));
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.22, 0, -0.03);
    leftEye.rotation.z = Math.PI / 2;
    leftEye.rotation.y = 0.25;
    eyesGroup.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.22, 0, -0.03);
    rightEye.rotation.z = Math.PI / 2;
    rightEye.rotation.y = -0.25;
    eyesGroup.add(rightEye);

    // Vocal Equalizer Bars inside lower visor
    const voiceBars: THREE.Mesh[] = [];
    const barGeo = track(new THREE.BoxGeometry(0.032, 0.14, 0.03));
    const voiceBarGroup = new THREE.Group();
    voiceBarGroup.position.set(0, -0.05, 0.72);
    headGroup.add(voiceBarGroup);
    for (let i = 0; i < 7; i++) {
      const bar = new THREE.Mesh(barGeo, i % 2 === 0 ? energyBlueMat : energyPurpleMat);
      bar.position.set((i - 3) * 0.068, 0, -Math.abs(i - 3) * 0.014);
      voiceBarGroup.add(bar);
      voiceBars.push(bar);
    }

    // Cybernetic Ear / Audio Transducer Pods
    const earPodGeo = track(new THREE.CylinderGeometry(0.22, 0.18, 0.16, 18));
    const earRingGeo = track(new THREE.TorusGeometry(0.17, 0.02, 10, 24));
    [-1, 1].forEach((side) => {
      const pod = new THREE.Mesh(earPodGeo, brushedObsidianMat);
      pod.rotation.z = Math.PI / 2;
      pod.position.set(side * 0.75, 0.08, 0);
      headGroup.add(pod);

      const glowRing = new THREE.Mesh(earRingGeo, side < 0 ? energyBlueMat : energyPurpleMat);
      glowRing.rotation.y = Math.PI / 2;
      glowRing.position.set(side * 0.83, 0.08, 0);
      headGroup.add(glowRing);
    });

    // 2. Futuristic Floating Bust / Collar Mantle
    const collarPoints = [
      new THREE.Vector2(0.32, -0.35),
      new THREE.Vector2(0.56, -0.22),
      new THREE.Vector2(0.84, -0.08),
      new THREE.Vector2(0.95, 0.04),
      new THREE.Vector2(0.62, 0.14),
      new THREE.Vector2(0.38, 0.12),
    ];
    const collarGeo = track(new THREE.LatheGeometry(collarPoints, 24));
    collarGeo.scale(1.1, 1.0, 0.82);
    const collarMesh = new THREE.Mesh(collarGeo, darkTitaniumMat);
    collarMesh.position.set(0, -0.68, 0);
    collarMesh.castShadow = !isSoftwareGl;
    rootGroup.add(collarMesh);

    const collarAccentGeo = track(new THREE.TorusGeometry(0.46, 0.025, 10, 32));
    const collarAccent = new THREE.Mesh(collarAccentGeo, energyBlueMat);
    collarAccent.rotation.x = Math.PI / 2;
    collarAccent.position.set(0, -0.53, 0.02);
    rootGroup.add(collarAccent);

    // 3. Articulated Orbital Gyro Rings
    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, 0.25, 0);
    rootGroup.add(haloGroup);

    const ring1Geo = track(new THREE.TorusGeometry(1.38, 0.018, 12, 64));
    const ring1 = new THREE.Mesh(ring1Geo, energyBlueMat);
    ring1.rotation.x = Math.PI * 0.36;
    ring1.rotation.y = Math.PI * 0.18;
    haloGroup.add(ring1);

    const ring2Geo = track(new THREE.TorusGeometry(1.54, 0.015, 12, 64));
    const ring2 = new THREE.Mesh(ring2Geo, energyPurpleMat);
    ring2.rotation.x = -Math.PI * 0.34;
    ring2.rotation.y = -Math.PI * 0.22;
    haloGroup.add(ring2);

    const ring3Geo = track(new THREE.TorusGeometry(1.72, 0.012, 10, 64));
    const ring3 = new THREE.Mesh(ring3Geo, chromeAccentMat);
    ring3.rotation.x = Math.PI * 0.48;
    haloGroup.add(ring3);

    // 4. Instanced Acoustic Waveform Base Ring (36 harmonic pillars)
    const waveCount = 36;
    const waveBarGeo = track(new THREE.BoxGeometry(0.05, 0.18, 0.05));
    const waveMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.2,
        roughness: 0.25,
        metalness: 0.5,
      })
    );
    const waveInstanced = new THREE.InstancedMesh(waveBarGeo, waveMat, waveCount);
    waveInstanced.frustumCulled = false;
    waveInstanced.position.set(0, -1.25, 0);
    rootGroup.add(waveInstanced);

    // 5. Instanced Orbital Energy Nodes (24 floating particles)
    const nodeCount = 24;
    const nodeGeo = track(new THREE.OctahedronGeometry(0.032, 0));
    const nodeMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0x818cf8,
        emissiveIntensity: 1.8,
      })
    );
    const nodeInstanced = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    nodeInstanced.frustumCulled = false;
    rootGroup.add(nodeInstanced);

    // 6. Soft Radial Ground Glow Disc (No floating void feel)
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const ctx = glowCanvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
      grad.addColorStop(0.45, 'rgba(139, 92, 246, 0.14)');
      grad.addColorStop(1, 'rgba(5, 7, 14, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
    }
    const glowTex = track(new THREE.CanvasTexture(glowCanvas));
    glowTex.colorSpace = THREE.SRGBColorSpace;
    const groundGeo = track(new THREE.PlaneGeometry(3.4, 3.4));
    const groundMat = track(
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    const groundDisc = new THREE.Mesh(groundGeo, groundMat);
    groundDisc.rotation.x = -Math.PI / 2;
    groundDisc.position.set(0, -1.36, 0);
    rootGroup.add(groundDisc);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Resize observer
    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 320;
      const h = mount.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    // Pointer interaction for subtle gaze & touch tilt
    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      pointerRef.current.isDragging = true;
      pointerRef.current.lastX = e.clientX;
      pointerRef.current.lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = dom.getBoundingClientRect();
      pointerRef.current.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerRef.current.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (pointerRef.current.isDragging) {
        const dx = e.clientX - pointerRef.current.lastX;
        const dy = e.clientY - pointerRef.current.lastY;
        pointerRef.current.dragY += dx * 0.008;
        pointerRef.current.dragX = THREE.MathUtils.clamp(
          pointerRef.current.dragX + dy * 0.005,
          -0.35,
          0.35
        );
        pointerRef.current.lastX = e.clientX;
        pointerRef.current.lastY = e.clientY;
      }
    };
    const onPointerUp = () => {
      pointerRef.current.isDragging = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    // Context loss safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    dom.addEventListener('webglcontextlost', onContextLost);

    // Animation loop
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let smoothAudio = 0;
    let blinkTimer = 3.2;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();
      const currentState = stateRef.current;

      // Smooth audio level
      const targetAudio = prefersReducedMotion
        ? 0
        : currentState === 'speaking'
          ? Math.max(audioLevelRef.current, 0.28 + Math.sin(t * 14) * 0.14)
          : currentState === 'listening' || currentState === 'live'
            ? Math.max(audioLevelRef.current, 0.14)
            : 0.05;
      smoothAudio = THREE.MathUtils.damp(smoothAudio, targetAudio, 12, delta);

      // Motion speed multiplier based on assistant state
      const speedMul =
        currentState === 'thinking'
          ? 2.4
          : currentState === 'speaking' || currentState === 'live'
            ? 1.75
            : currentState === 'listening'
              ? 1.35
              : 0.65;

      if (!prefersReducedMotion) {
        // Gentle hover levitation
        rootGroup.position.y = Math.sin(t * 1.4) * 0.06;

        // Return drag slowly when released
        if (!pointerRef.current.isDragging) {
          pointerRef.current.dragX = THREE.MathUtils.damp(pointerRef.current.dragX, 0, 3, delta);
          pointerRef.current.dragY = THREE.MathUtils.damp(pointerRef.current.dragY, 0, 2, delta);
        }

        // Head gaze tracking + subtle breathing tilt
        const targetHeadY = pointerRef.current.x * 0.24 + pointerRef.current.dragY;
        const targetHeadX =
          -pointerRef.current.y * 0.14 +
          pointerRef.current.dragX +
          (currentState === 'listening' ? -0.06 : 0);
        headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadY, 6, delta);
        headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadX, 6, delta);

        // Inner neural core rotation
        innerCore.rotation.y += delta * 1.1 * speedMul;
        innerCore.rotation.x += delta * 0.6 * speedMul;

        // Orbital gyro rings
        ring1.rotation.z += delta * 0.55 * speedMul;
        ring1.rotation.y += delta * 0.22 * speedMul;
        ring2.rotation.z -= delta * 0.45 * speedMul;
        ring2.rotation.x += delta * 0.18 * speedMul;
        ring3.rotation.y -= delta * 0.32 * speedMul;

        // Eye blink + state responsiveness
        blinkTimer -= delta;
        let eyeScaleY = 1;
        if (blinkTimer <= 0) {
          eyeScaleY = 0.12;
          if (blinkTimer <= -0.13) {
            blinkTimer = 2.6 + Math.random() * 2.5;
          }
        }
        const targetEyeScaleX = currentState === 'thinking' ? 0.82 : 1.0 + smoothAudio * 0.22;
        leftEye.scale.y = THREE.MathUtils.damp(leftEye.scale.y, eyeScaleY, 22, delta);
        rightEye.scale.y = THREE.MathUtils.damp(rightEye.scale.y, eyeScaleY, 22, delta);
        leftEye.scale.x = THREE.MathUtils.damp(leftEye.scale.x, targetEyeScaleX, 12, delta);
        rightEye.scale.x = THREE.MathUtils.damp(rightEye.scale.x, targetEyeScaleX, 12, delta);

        // State color shifts
        if (currentState === 'thinking') {
          _tmpColor.copy(_purpleColor);
        } else if (currentState === 'listening' || currentState === 'live') {
          _tmpColor.copy(_emeraldColor);
        } else if (currentState === 'speaking') {
          _tmpColor.copy(_blueColor).lerp(_purpleColor, 0.35 + Math.sin(t * 6) * 0.2);
        } else {
          _tmpColor.copy(_blueColor).lerp(_indigoColor, 0.3);
        }
        eyeMat.emissive.lerp(_tmpColor, 0.12);
        energyBlueMat.emissive.lerp(_tmpColor, 0.08);

        // Visor voice bars
        for (let i = 0; i < voiceBars.length; i++) {
          const phase = t * 11 + i * 0.9;
          const amp =
            currentState === 'speaking' || currentState === 'listening' || currentState === 'live'
              ? 0.35 + Math.abs(Math.sin(phase)) * (0.6 + smoothAudio * 1.8)
              : currentState === 'thinking'
                ? 0.25 + (Math.sin(t * 7 + i * 0.8) + 1) * 0.28
                : 0.18 + Math.sin(t * 2 + i * 0.5) * 0.08;
          voiceBars[i].scale.y = THREE.MathUtils.damp(voiceBars[i].scale.y, amp, 18, delta);
        }

        // Instanced base acoustic ring
        for (let i = 0; i < waveCount; i++) {
          const angle = (i / waveCount) * Math.PI * 2 + t * 0.25;
          const radius = 1.18;
          const h =
            0.25 +
            Math.abs(Math.sin(angle * 4 - t * 5)) * (0.25 + smoothAudio * 1.9);
          _tmpVec.set(Math.cos(angle) * radius, h * 0.09, Math.sin(angle) * radius);
          _tmpQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -angle);
          _tmpScale.set(1, h, 1);
          _tmpMat.compose(_tmpVec, _tmpQuat, _tmpScale);
          waveInstanced.setMatrixAt(i, _tmpMat);
          _tmpColor.copy(_blueColor).lerp(_purpleColor, (Math.sin(angle + t) + 1) * 0.5);
          waveInstanced.setColorAt(i, _tmpColor);
        }
        waveInstanced.instanceMatrix.needsUpdate = true;
        if (waveInstanced.instanceColor) waveInstanced.instanceColor.needsUpdate = true;

        // Instanced orbital particles
        for (let i = 0; i < nodeCount; i++) {
          const baseA = (i / nodeCount) * Math.PI * 2;
          const orbitSpeed = 0.28 * speedMul + (i % 3) * 0.08;
          const a = baseA + t * orbitSpeed;
          const r = 1.45 + (i % 4) * 0.14;
          const y = Math.sin(t * 1.4 + i * 1.3) * 0.72 + 0.2;
          _tmpVec.set(Math.cos(a) * r, y, Math.sin(a) * r);
          _tmpQuat.setFromEuler(new THREE.Euler(t + i, t * 0.7, 0));
          const s = 0.7 + (i % 3) * 0.25 + smoothAudio * 0.45;
          _tmpScale.set(s, s, s);
          _tmpMat.compose(_tmpVec, _tmpQuat, _tmpScale);
          nodeInstanced.setMatrixAt(i, _tmpMat);
        }
        nodeInstanced.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('webglcontextlost', onContextLost);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [audioLevelRef]);

  if (webglFailed) {
    return (
      <div
        onClick={onTapAvatar}
        className="w-full h-full flex items-center justify-center bg-gradient-to-b from-blue-950/30 via-indigo-950/20 to-transparent rounded-3xl border border-indigo-500/20 cursor-pointer"
      >
        <div className="relative flex flex-col items-center gap-3 p-6 text-center">
          <div className="w-28 h-28 rounded-full bg-gradient-to-tr from-blue-600/30 to-purple-600/30 border border-blue-400/40 flex items-center justify-center shadow-[0_0_50px_rgba(56,189,248,0.25)]">
            <div className="w-14 h-6 rounded-full bg-[#05070E] border border-blue-400/60 flex items-center justify-around px-2">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-purple-400" />
            </div>
          </div>
          <span className="text-sm font-medium text-slate-300">MR ISLAM</span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onClick={onTapAvatar}
      role="img"
      aria-label="شخصية مساعد الذكاء الاصطناعي ثلاثية الأبعاد MR ISLAM"
      className="w-full h-full relative select-none cursor-grab active:cursor-grabbing"
    />
  );
};
