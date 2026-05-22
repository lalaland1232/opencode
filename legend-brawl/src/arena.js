import * as THREE from 'three';

export const ARENA_SIZE = 500;

const COLORS = [
  0x4facfe, 0xff6b6b, 0x00f2fe, 0xffd93d,
  0x6bcb77, 0xff8e53, 0xaa44ff, 0xff6b9d
];

function pickColor(i) {
  return COLORS[i % COLORS.length];
}

export function createArena(scene) {
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a2e,
    roughness: 0.7,
    metalness: 0.2
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_SIZE * 2, ARENA_SIZE * 2), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1;
  ground.receiveShadow = true;
  scene.add(ground);

  for (let r = 80; r <= 400; r += 80) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 1, r + 1, 48),
      new THREE.MeshBasicMaterial({ color: pickColor(r / 80), side: THREE.DoubleSide, transparent: true, opacity: 0.3 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.5;
    scene.add(ring);
  }

  const wallHeight = 50;
  const wallThick = 8;

  function buildWall(x, z, w, ry, sideIndex) {
    const group = new THREE.Group();

    const wallMat = new THREE.MeshStandardMaterial({
      color: pickColor(sideIndex),
      roughness: 0.5,
      metalness: 0.2
    });
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallHeight, wallThick), wallMat);
    wall.position.y = wallHeight / 2 - 1;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    const trimMat = new THREE.MeshStandardMaterial({
      color: pickColor(sideIndex + 2),
      roughness: 0.3,
      metalness: 0.4
    });
    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 4, 3, wallThick + 4), trimMat);
    topTrim.position.y = wallHeight - 1;
    group.add(topTrim);

    const pillarMat = new THREE.MeshStandardMaterial({
      color: pickColor(sideIndex + 1),
      roughness: 0.4,
      metalness: 0.3
    });
    for (let side = -1; side <= 1; side += 2) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(6, wallHeight + 4, 6), pillarMat);
      pillar.position.set(side * (w / 2 - 4), wallHeight / 2, 0);
      pillar.castShadow = true;
      group.add(pillar);
    }

    group.position.set(x, 0, z);
    group.rotation.y = ry;
    scene.add(group);
  }

  const sideLen = ARENA_SIZE * 2;
  buildWall(0, -ARENA_SIZE, sideLen, 0, 0);
  buildWall(0, ARENA_SIZE, sideLen, 0, 2);
  buildWall(-ARENA_SIZE, 0, sideLen, Math.PI / 2, 4);
  buildWall(ARENA_SIZE, 0, sideLen, Math.PI / 2, 6);

  const corners = [
    [-ARENA_SIZE, -ARENA_SIZE], [-ARENA_SIZE, ARENA_SIZE],
    [ARENA_SIZE, -ARENA_SIZE], [ARENA_SIZE, ARENA_SIZE]
  ];
  corners.forEach(([x, z], i) => {
    const cMat = new THREE.MeshStandardMaterial({
      color: pickColor(i * 2),
      roughness: 0.3,
      metalness: 0.5
    });
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(14, wallHeight + 8, 14), cMat);
    pillar.position.set(x, wallHeight / 2, z);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    scene.add(pillar);

    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(10, 8, 8),
      new THREE.MeshBasicMaterial({ color: pickColor(i * 2 + 1) })
    );
    cap.position.set(x, wallHeight + 6, z);
    scene.add(cap);
  });

  const torchPositions = [
    [-ARENA_SIZE + 20, -ARENA_SIZE], [ARENA_SIZE - 20, -ARENA_SIZE],
    [-ARENA_SIZE + 20, ARENA_SIZE], [ARENA_SIZE - 20, ARENA_SIZE],
    [-ARENA_SIZE, -ARENA_SIZE + 20], [-ARENA_SIZE, ARENA_SIZE - 20],
    [ARENA_SIZE, -ARENA_SIZE + 20], [ARENA_SIZE, ARENA_SIZE - 20]
  ];
  torchPositions.forEach(([x, z], i) => {
    const color = pickColor(i + 4);

    const postMat = new THREE.MeshStandardMaterial({ color: 0x444444, roughness: 0.7 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(2, 3, 20, 6), postMat);
    post.position.set(x, 8, z);
    post.castShadow = true;
    scene.add(post);

    const flameMat = new THREE.MeshBasicMaterial({ color });
    const flame = new THREE.Mesh(new THREE.SphereGeometry(4, 6, 6), flameMat);
    flame.position.set(x, 20, z);
    scene.add(flame);

    const glowMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.2
    });
    const glow = new THREE.Mesh(new THREE.SphereGeometry(18, 8, 8), glowMat);
    glow.position.set(x, 20, z);
    scene.add(glow);

    const light = new THREE.PointLight(color, 0.6, 80);
    light.position.set(x, 22, z);
    scene.add(light);
  });

  const obsColors = [0x4facfe, 0xff6b6b, 0xffd93d, 0x6bcb77, 0xaa44ff, 0xff8e53];
  const obstacleDefs = [
    { x: -200, z: -200, type: 'pillar' },
    { x: 200, z: -200, type: 'pillar' },
    { x: -200, z: 200, type: 'pillar' },
    { x: 200, z: 200, type: 'pillar' },
    { x: 0, z: -280, type: 'block' },
    { x: 0, z: 280, type: 'block' },
    { x: -280, z: 0, type: 'block' },
    { x: 280, z: 0, type: 'block' },
    { x: -130, z: -130, type: 'pillar' },
    { x: 130, z: -130, type: 'pillar' },
    { x: -130, z: 130, type: 'pillar' },
    { x: 130, z: 130, type: 'pillar' },
  ];

  obstacleDefs.forEach((def, i) => {
    const h = 16 + Math.random() * 26;
    const col = obsColors[i % obsColors.length];

    const obsMat = new THREE.MeshStandardMaterial({
      color: col, roughness: 0.4, metalness: 0.3
    });
    let geo;
    if (def.type === 'pillar') {
      geo = new THREE.CylinderGeometry(12, 16, h, 8);
    } else {
      geo = new THREE.BoxGeometry(24, h, 24);
    }
    const obs = new THREE.Mesh(geo, obsMat);
    obs.position.set(def.x, h / 2 - 1, def.z);
    obs.castShadow = true;
    obs.receiveShadow = true;
    scene.add(obs);

    const topMat = new THREE.MeshStandardMaterial({
      color: obsColors[(i + 3) % obsColors.length],
      roughness: 0.2, metalness: 0.5
    });
    const top = new THREE.Mesh(
      def.type === 'pillar'
        ? new THREE.CylinderGeometry(14, 14, 3, 8)
        : new THREE.BoxGeometry(26, 2, 26),
      topMat
    );
    top.position.set(def.x, h - 1, def.z);
    top.castShadow = true;
    scene.add(top);
  });

  const platMat = new THREE.MeshStandardMaterial({
    color: 0x2a2a40, roughness: 0.4, metalness: 0.5
  });
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(60, 70, 6, 24), platMat);
  platform.position.set(0, 2, 0);
  platform.receiveShadow = true;
  platform.castShadow = true;
  scene.add(platform);

  const stripColors = [0x4facfe, 0xff6b6b, 0xffd93d, 0x6bcb77, 0xaa44ff, 0x00f2fe];
  const angleStep = (Math.PI * 2) / stripColors.length;
  stripColors.forEach((col, i) => {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 4),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
    );
    const a = i * angleStep;
    strip.position.set(Math.cos(a) * 45, 5, Math.sin(a) * 45);
    strip.lookAt(0, 5, 0);
    scene.add(strip);
  });

  const ambientLight = new THREE.AmbientLight(0x404060, 0.5);
  scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffeedd, 1.0);
  dirLight.position.set(200, 400, 200);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  dirLight.shadow.camera.near = 1;
  dirLight.shadow.camera.far = 800;
  dirLight.shadow.camera.left = -ARENA_SIZE;
  dirLight.shadow.camera.right = ARENA_SIZE;
  dirLight.shadow.camera.top = ARENA_SIZE;
  dirLight.shadow.camera.bottom = -ARENA_SIZE;
  scene.add(dirLight);

  scene.fog = new THREE.FogExp2(0x12121e, 0.0007);
}
