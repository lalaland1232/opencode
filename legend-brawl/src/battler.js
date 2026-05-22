import * as THREE from 'three';
import { ARENA_SIZE } from './arena.js';

function makeFaceTex(img, teamColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const hex = '#' + teamColor.toString(16).padStart(6, '0');
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fillRect(8, 8, 240, 240);

  if (img && (img.naturalWidth > 0 || img.width > 0)) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const s = Math.min(w, h);
    const sx = (w - s) / 2;
    const sy = (h - s) / 2;
    ctx.drawImage(img, sx, sy, s, s, 16, 16, 224, 224);
  } else {
    ctx.fillStyle = '#666';
    ctx.fillRect(16, 16, 224, 224);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 100px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 128, 128);
  }

  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 240);

  return new THREE.CanvasTexture(canvas);
}

export class Battler {
  constructor(scene, charData, playerId, index, input, loadedImg) {
    this.charData = charData;
    this.playerId = playerId;
    this.index = index;
    this.input = input;
    this.scene = scene;

    this.maxHp = charData.hp;
    this.hp = charData.hp;
    this.speed = charData.speed;
    this.damage = charData.damage;
    this.attackRange = charData.attackRange;
    this.attackCooldown = charData.attackCooldown;
    this.lastAttack = 0;
    this.lastAbility = 0;
    this.active = true;
    this.alive = true;

    this.overcharge = false;
    this.ironHide = false;
    this.ironHideTimer = 0;
    this.healAura = false;
    this.healAuraTimer = 0;
    this.rageActive = false;
    this.rageTimer = 0;
    this.rageBonus = 0;
    this.invisible = false;
    this.invisibleTimer = 0;
    this.stunned = false;
    this.stunTimer = 0;

    this.facing = new THREE.Vector3(0, 0, -1);
    this.targetAngle = 0;
    this.walkCycle = 0;

    this.group = new THREE.Group();
    this.buildMesh(loadedImg);
    scene.add(this.group);
  }

  buildMesh(loadedImg) {
    const spread = 60;
    const offset = this.index === 0 ? -spread : spread;
    const zOffset = this.playerId === 0 ? 150 : -150;
    this.group.position.set(offset, 0, zOffset);

    const teamColor = this.playerId === 0 ? 0x4facfe : 0xff6b6b;
    const darkColor = this.playerId === 0 ? 0x2a5a8a : 0x8a3333;
    const accentColor = this.playerId === 0 ? 0x6ab0ff : 0xff8888;

    const fTex = makeFaceTex(loadedImg, teamColor);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: teamColor, roughness: 0.4, metalness: 0.3
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: darkColor, roughness: 0.6, metalness: 0.1
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor, roughness: 0.3, metalness: 0.4
    });

    this.allParts = [];

    const legGeo = new THREE.CylinderGeometry(3.5, 4.5, 13, 8);
    this.leftLeg = new THREE.Mesh(legGeo, darkMat);
    this.leftLeg.position.set(-4, 6.5, 0);
    this.leftLeg.castShadow = true;
    this.group.add(this.leftLeg);
    this.allParts.push(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, darkMat);
    this.rightLeg.position.set(4, 6.5, 0);
    this.rightLeg.castShadow = true;
    this.group.add(this.rightLeg);
    this.allParts.push(this.rightLeg);

    const bodyGeo = new THREE.CylinderGeometry(8, 10, 18, 10);
    this.body = new THREE.Mesh(bodyGeo, bodyMat);
    this.body.position.set(0, 22, 0);
    this.body.castShadow = true;
    this.group.add(this.body);
    this.allParts.push(this.body);

    const beltGeo = new THREE.TorusGeometry(9, 1.5, 6, 16);
    this.belt = new THREE.Mesh(beltGeo, accentMat);
    this.belt.position.set(0, 14, 0);
    this.belt.rotation.x = Math.PI / 2;
    this.group.add(this.belt);
    this.allParts.push(this.belt);

    const shGeo = new THREE.SphereGeometry(9, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    this.shoulders = new THREE.Mesh(shGeo, accentMat);
    this.shoulders.position.set(0, 31, 0);
    this.shoulders.scale.set(1, 1, 0.6);
    this.group.add(this.shoulders);
    this.allParts.push(this.shoulders);

    const armGeo = new THREE.CylinderGeometry(2.5, 3, 12, 6);
    this.leftArm = new THREE.Mesh(armGeo, accentMat);
    this.leftArm.position.set(-9, 24, 0);
    this.leftArm.castShadow = true;
    this.group.add(this.leftArm);
    this.allParts.push(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, accentMat);
    this.rightArm.position.set(9, 24, 0);
    this.rightArm.castShadow = true;
    this.group.add(this.rightArm);
    this.allParts.push(this.rightArm);

    this.head = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 8), new THREE.MeshStandardMaterial({ color: 0xffccaa, roughness: 0.5 }));
    this.head.position.set(0, 38, 0);
    this.head.castShadow = true;
    this.group.add(this.head);
    this.allParts.push(this.head);

    const faceMat2 = new THREE.SpriteMaterial({ map: fTex, transparent: true, depthTest: true, depthWrite: false });
    this.faceSprite = new THREE.Sprite(faceMat2);
    this.faceSprite.scale.set(14, 14, 1);
    this.faceSprite.position.set(0, 38, 5);
    this.group.add(this.faceSprite);

    const ringMat = new THREE.MeshBasicMaterial({
      color: teamColor, transparent: true, opacity: 0.1, side: THREE.DoubleSide
    });
    const glowRing = new THREE.Mesh(new THREE.RingGeometry(13, 18, 24), ringMat);
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.2;
    this.group.add(glowRing);
    this.glowRing = glowRing;

    this.healthBarBg = this.makeBar(0x333333, 34, 5);
    this.healthBarBg.position.y = 56;
    this.group.add(this.healthBarBg);

    this.healthBar = this.makeBar(teamColor, 32, 3);
    this.healthBar.position.y = 56;
    this.group.add(this.healthBar);

    this.nameLabel = this.makeTextSprite(this.charData.name, teamColor);
    this.nameLabel.position.y = 50;
    this.group.add(this.nameLabel);
  }

  makeBar(color, w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    const hex = '#' + color.toString(16).padStart(6, '0');
    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.roundRect(0, 0, 64, 8, 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(w, h, 1);
    return sprite;
  }

  makeTextSprite(text, color) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 20px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.strokeText(text, 64, 16);
    ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
    ctx.fillText(text, 64, 16);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(40, 10, 1);
    return sprite;
  }

  clampToArena() {
    const half = ARENA_SIZE - 20;
    this.group.position.x = Math.max(-half, Math.min(half, this.group.position.x));
    this.group.position.z = Math.max(-half, Math.min(half, this.group.position.z));
  }

  update(dt, game) {
    if (!this.alive) return;

    if (this.ironHideTimer > 0) {
      this.ironHideTimer -= dt;
      if (this.ironHideTimer <= 0) this.ironHide = false;
    }
    if (this.healAuraTimer > 0) {
      this.healAuraTimer -= dt;
      this.hp = Math.min(this.maxHp, this.hp + 6 * (dt / 1000));
      if (this.healAuraTimer <= 0) this.healAura = false;
      game.battlers.forEach(other => {
        if (other !== this && other.playerId === this.playerId && other.alive) {
          const dist = this.group.position.distanceTo(other.group.position);
          if (dist < 100) {
            other.hp = Math.min(other.maxHp, other.hp + 4 * (dt / 1000));
          }
        }
      });
    }
    if (this.rageTimer > 0) {
      this.rageTimer -= dt;
      const bonus = Math.max(0, (1 - this.hp / this.maxHp) * 1.5);
      this.rageBonus = bonus;
      if (this.rageTimer <= 0) this.rageActive = false;
    }
    if (this.invisibleTimer > 0) {
      this.invisibleTimer -= dt;
      if (this.invisibleTimer <= 0) {
        this.invisible = false;
      }
    }
    const targetVis = this.invisible ? 0.3 : 1;
    if (targetVis !== this._currentOpacity) {
      this.setOpacity(targetVis);
      this._currentOpacity = targetVis;
    }
    if (this.stunTimer > 0) {
      this.stunTimer -= dt;
      if (this.stunTimer <= 0) this.stunned = false;
    }

    if (this.stunned) return;

    let dx = 0, dz = 0;
    if (this.input.forward) dz -= 1;
    if (this.input.backward) dz += 1;
    if (this.input.left) dx -= 1;
    if (this.input.right) dx += 1;

    const moving = dx !== 0 || dz !== 0;
    const s = this.speed * (dt / 16);
    if (moving) {
      const len = Math.sqrt(dx * dx + dz * dz);
      dx /= len; dz /= len;
      this.group.position.x += dx * s;
      this.group.position.z += dz * s;
      this.clampToArena();

      this.facing.set(dx, 0, dz);
      this.targetAngle = Math.atan2(dx, dz);

      this.walkCycle += dt * 0.008;
    }

    this.group.rotation.y += (this.targetAngle - this.group.rotation.y) * 0.15;

    const bob = Math.sin(Date.now() * 0.005) * 1.2;
    this.body.position.y = 22 + bob;
    this.belt.position.y = 14 + bob;
    this.shoulders.position.y = 31 + bob;
    this.head.position.y = 38 + bob;
    if (this.faceSprite) this.faceSprite.position.y = 38 + bob;
    this.leftArm.position.y = 24 + bob;
    this.rightArm.position.y = 24 + bob;

    if (moving) {
      const swing = Math.sin(this.walkCycle) * 0.5;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.7;
      this.rightArm.rotation.x = swing * 0.7;
    } else {
      this.leftLeg.rotation.x *= 0.85;
      this.rightLeg.rotation.x *= 0.85;
      this.leftArm.rotation.x *= 0.85;
      this.rightArm.rotation.x *= 0.85;
    }

    const hpPct = Math.max(0, this.hp / this.maxHp);
    this.healthBar.scale.x = 32 * hpPct;
    this.healthBar.position.x = -16 * (1 - hpPct);

    const hpColor = hpPct > 0.5 ? (this.playerId === 0 ? 0x4facfe : 0xff6b6b) : hpPct > 0.25 ? 0xffaa00 : 0xff4444;
    this.healthBar.material.color.setHex(hpColor);

    const ringPulse = 0.08 + Math.sin(Date.now() * 0.003) * 0.03;
    this.glowRing.material.opacity = ringPulse;
  }

  setOpacity(val) {
    const isTransparent = val < 1;
    this.allParts.forEach(p => {
      p.material.transparent = isTransparent;
      p.material.opacity = val;
    });
    if (this.faceSprite) this.faceSprite.material.opacity = val;
  }

  flashEffect(color) {
    this.allParts.forEach(p => {
      const orig = p.material.color.getHex();
      p.material.color.setHex(color);
      setTimeout(() => {
        if (p.material) p.material.color.setHex(orig);
      }, 200);
    });
    if (this.faceSprite) {
      this.faceSprite.material.color.setHex(0xffffff);
      setTimeout(() => {
        if (this.faceSprite) this.faceSprite.material.color.setHex(0xffffff);
      }, 200);
    }
  }

  takeDamage(amount, attacker) {
    if (!this.alive) return;
    let dmg = amount;
    if (this.ironHide) dmg *= 0.5;
    if (attacker && attacker.overcharge) {
      dmg *= 2;
      attacker.overcharge = false;
    }
    this.hp -= dmg;
    this.flashEffect(0xff0000);
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
  }

  die() {
    this.alive = false;
    this.active = false;
    const fallTimer = setInterval(() => {
      this.group.rotation.x += 0.05;
      if (this.group.rotation.x > Math.PI / 2) {
        clearInterval(fallTimer);
        this.group.visible = false;
      }
    }, 16);
  }

  getEffectiveDamage() {
    let dmg = this.damage;
    if (this.rageActive) dmg *= (1 + this.rageBonus);
    return dmg;
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
