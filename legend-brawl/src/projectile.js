import * as THREE from 'three';

const pGeo = new THREE.SphereGeometry(4, 8, 8);
const pMat = new THREE.MeshBasicMaterial({ color: 0x4facfe });

export class Projectile {
  constructor(scene, x, z, direction, damage, owner, speed = 8) {
    this.mesh = new THREE.Mesh(pGeo, pMat.clone());
    this.mesh.position.set(x, 20, z);
    scene.add(this.mesh);

    const glowGeo = new THREE.SphereGeometry(6, 8, 8);
    const glowMat = new THREE.MeshBasicMaterial({
      color: owner.playerId === 0 ? 0x4facfe : 0xff6b6b,
      transparent: true,
      opacity: 0.3
    });
    this.glow = new THREE.Mesh(glowGeo, glowMat);
    this.mesh.add(this.glow);

    this.dir = direction.clone();
    this.speed = speed;
    this.damage = damage;
    this.owner = owner;
    this.alive = true;
    this.life = 2000;
  }

  update(dt) {
    if (!this.alive) return;
    const s = this.speed * (dt / 16);
    this.mesh.position.x += this.dir.x * s;
    this.mesh.position.z += this.dir.z * s;
    this.life -= dt;

    const half = 510;
    if (Math.abs(this.mesh.position.x) > half || Math.abs(this.mesh.position.z) > half) {
      this.alive = false;
    }
    if (this.life <= 0) this.alive = false;
  }

  dispose(scene) {
    scene.remove(this.mesh);
  }
}
