import * as THREE from 'three';

const geo = new THREE.CircleGeometry(50, 24);
const mat = new THREE.MeshBasicMaterial({
  color: 0xaa44ff,
  transparent: true,
  opacity: 0.3,
  side: THREE.DoubleSide
});

export class EffectManager {
  constructor(scene) {
    this.scene = scene;
    this.effects = [];
    this.explosions = [];
    this.oilSlicks = [];
  }

  addExplosion(x, z, color = 0x4facfe) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(5, 25, 24),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 1, z);
    this.scene.add(ring);
    this.explosions.push({ mesh: ring, life: 600, maxLife: 600, color });
  }

  addOilSlick(x, z, ownerId) {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(40, 16),
      new THREE.MeshBasicMaterial({
        color: 0x444400,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide
      })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.5, z);
    this.scene.add(mesh);
    this.oilSlicks.push({ mesh, life: 3000, ownerId });
  }

  update(dt, battlers) {
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.life -= dt;
      const pct = e.life / e.maxLife;
      e.mesh.material.opacity = pct * 0.7;
      const s = 1 + (1 - pct) * 2;
      e.mesh.scale.set(s, s, s);
      if (e.life <= 0) {
        this.scene.remove(e.mesh);
        this.explosions.splice(i, 1);
      }
    }

    for (let i = this.oilSlicks.length - 1; i >= 0; i--) {
      const o = this.oilSlicks[i];
      o.life -= dt;
      o.mesh.material.opacity = 0.2 + (o.life / 3000) * 0.3;
      battlers.forEach(b => {
        if (!b.alive || b.playerId === o.ownerId) return;
        const dist = b.group.position.distanceTo(
          new THREE.Vector3(o.mesh.position.x, 0, o.mesh.position.z)
        );
        if (dist < 40) {
          b.speed = Math.min(b.speed, b.charData.speed * 0.5);
          b._oilTimer = 300;
        }
      });
      if (o.life <= 0) {
        this.scene.remove(o.mesh);
        this.oilSlicks.splice(i, 1);
      }
    }

    battlers.forEach(b => {
      if (b._oilTimer !== undefined) {
        b._oilTimer -= dt;
        if (b._oilTimer <= 0) {
          b.speed = b.charData.speed;
          b._oilTimer = undefined;
        }
      }
    });
  }

  clear() {
    this.explosions.forEach(e => this.scene.remove(e.mesh));
    this.oilSlicks.forEach(o => this.scene.remove(o.mesh));
    this.explosions = [];
    this.oilSlicks = [];
  }
}
