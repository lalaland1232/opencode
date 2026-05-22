import * as THREE from 'three';

export const CHARACTERS = [
  {
    id: 'character', name: 'Skylark', type: 'Speed',
    image: '/images/character.png',
    hp: 80, speed: 5.5, damage: 12, attackRange: 200, attackCooldown: 500,
    ability: {
      name: 'Feather Dash', cooldown: 4000,
      desc: 'Quick teleport in movement direction',
      effect: (battler) => {
        const dir = new THREE.Vector2(0, 0);
        if (battler.input.forward) dir.y -= 1;
        if (battler.input.backward) dir.y += 1;
        if (battler.input.left) dir.x -= 1;
        if (battler.input.right) dir.x += 1;
        if (dir.length() === 0) dir.y = -1;
        dir.normalize();
        battler.mesh.position.x += dir.x * 120;
        battler.mesh.position.z += dir.y * 120;
        battler.clampToArena();
        battler.flashEffect(0x4facfe);
      }
    }
  },
  {
    id: 'activa', name: 'Vespa', type: 'Balanced',
    image: '/images/activa.png',
    hp: 100, speed: 4.2, damage: 14, attackRange: 180, attackCooldown: 600,
    ability: {
      name: 'Oil Slick', cooldown: 5000,
      desc: 'Drop oil that slows enemies',
      effect: (battler, game) => {
        const pos = battler.mesh.position.clone();
        game.effects.push({
          type: 'oil', x: pos.x, z: pos.z,
          radius: 50, duration: 3000, life: 3000,
          owner: battler.playerId
        });
      }
    }
  },
  {
    id: 'splendor', name: 'Thunder', type: 'Attacker',
    image: '/images/splendor.png',
    hp: 90, speed: 4.0, damage: 18, attackRange: 160, attackCooldown: 700,
    ability: {
      name: 'Overcharge', cooldown: 6000,
      desc: 'Next attack does 2x damage',
      effect: (battler) => {
        battler.overcharge = true;
        battler.flashEffect(0xffff00);
      }
    }
  },
  {
    id: 'alto', name: 'Boulder', type: 'Tank',
    image: '/images/alto.png',
    hp: 160, speed: 2.8, damage: 10, attackRange: 140, attackCooldown: 800,
    ability: {
      name: 'Iron Hide', cooldown: 7000,
      desc: '50% damage reduction for 3s',
      effect: (battler) => {
        battler.ironHide = true;
        battler.ironHideTimer = 3000;
        battler.flashEffect(0x8888ff);
      }
    }
  },
  {
    id: 'amit', name: 'Mystic', type: 'Mage',
    image: '/images/amit.jpg',
    hp: 75, speed: 3.8, damage: 20, attackRange: 220, attackCooldown: 900,
    ability: {
      name: 'Arcane Blast', cooldown: 5000,
      desc: 'AoE damage around self',
      effect: (battler, game) => {
        const pos = battler.mesh.position;
        const radius = 60;
        battler.flashEffect(0xaa44ff);
        game.battlers.forEach(other => {
          if (other === battler || other.hp <= 0) return;
          const dist = pos.distanceTo(other.mesh.position);
          if (dist < radius + 20) {
            game.damageBattler(other, battler.damage * 1.2, battler);
          }
        });
        game.addExplosion(pos.x, pos.z, 0xaa44ff);
      }
    }
  },
  {
    id: 'atharva', name: 'Shadow', type: 'Assassin',
    image: '/images/atharva.jpg',
    hp: 70, speed: 5.0, damage: 22, attackRange: 150, attackCooldown: 700,
    ability: {
      name: 'Backstab', cooldown: 5000,
      desc: 'Teleport behind nearest enemy & strike',
      effect: (battler, game) => {
        let nearest = null, minDist = 250;
        game.battlers.forEach(other => {
          if (other === battler || other.hp <= 0 || other.playerId === battler.playerId) return;
          const d = battler.mesh.position.distanceTo(other.mesh.position);
          if (d < minDist) { minDist = d; nearest = other; }
        });
        if (nearest) {
          const dir = new THREE.Vector3().subVectors(battler.mesh.position, nearest.mesh.position).normalize();
          battler.mesh.position.copy(nearest.mesh.position).add(dir.multiplyScalar(30));
          battler.clampToArena();
          game.damageBattler(nearest, battler.damage * 2.5, battler);
          battler.flashEffect(0x00ff88);
          game.addExplosion(nearest.mesh.position.x, nearest.mesh.position.z, 0x00ff88);
        }
      }
    }
  },
  {
    id: 'dev', name: 'Paladin', type: 'Healer',
    image: '/images/dev.jpg',
    hp: 110, speed: 3.5, damage: 10, attackRange: 170, attackCooldown: 600,
    ability: {
      name: 'Heal Aura', cooldown: 6000,
      desc: 'Heal self and teammate 30 HP over time',
      effect: (battler) => {
        battler.healAura = true;
        battler.healAuraTimer = 3000;
        battler.flashEffect(0x44ff44);
      }
    }
  },
  {
    id: 'jaimin', name: 'Berserker', type: 'Warrior',
    image: '/images/jaimin.jpg',
    hp: 120, speed: 3.8, damage: 15, attackRange: 150, attackCooldown: 600,
    ability: {
      name: 'Rage', cooldown: 5000,
      desc: 'More damage as HP drops (passive)',
      effect: (battler) => {
        battler.rageActive = true;
        battler.rageTimer = 4000;
        const bonus = (1 - battler.hp / battler.maxHp) * 1.5;
        battler.rageBonus = bonus;
        battler.flashEffect(0xff4400);
      }
    }
  },
  {
    id: 'mann', name: 'Ranger', type: 'Ranged',
    image: '/images/mann.jpg',
    hp: 80, speed: 4.0, damage: 16, attackRange: 300, attackCooldown: 550,
    ability: {
      name: 'Snipe', cooldown: 4000,
      desc: 'Long range high damage shot',
      effect: (battler, game) => {
        let nearest = null, minDist = 500;
        game.battlers.forEach(other => {
          if (other === battler || other.hp <= 0 || other.playerId === battler.playerId) return;
          const d = battler.mesh.position.distanceTo(other.mesh.position);
          if (d < minDist) { minDist = d; nearest = other; }
        });
        if (nearest) {
          const dir = new THREE.Vector3().subVectors(nearest.mesh.position, battler.mesh.position).normalize();
          game.addProjectile(battler.mesh.position.x, battler.mesh.position.z, dir, battler.damage * 2, battler, 12);
          battler.flashEffect(0x00ff00);
        }
      }
    }
  },
  {
    id: 'shiv', name: 'Ninja', type: 'Stealth',
    image: '/images/shiv.jpg',
    hp: 75, speed: 5.2, damage: 14, attackRange: 160, attackCooldown: 500,
    ability: {
      name: 'Smoke Bomb', cooldown: 6000,
      desc: 'Become invisible for 2s',
      effect: (battler) => {
        battler.invisible = true;
        battler.invisibleTimer = 2000;
        battler.flashEffect(0x666666);
      }
    }
  },
  {
    id: 'trishul', name: 'Titan', type: 'Heavy',
    image: '/images/trishul.jpg',
    hp: 180, speed: 2.5, damage: 25, attackRange: 130, attackCooldown: 1000,
    ability: {
      name: 'Earthquake', cooldown: 8000,
      desc: 'Stun nearby enemies',
      effect: (battler, game) => {
        const pos = battler.mesh.position;
        battler.flashEffect(0x8B4513);
        game.battlers.forEach(other => {
          if (other === battler || other.hp <= 0 || other.playerId === battler.playerId) return;
          const dist = pos.distanceTo(other.mesh.position);
          if (dist < 80) {
            other.stunned = true;
            other.stunTimer = 1500;
            game.damageBattler(other, battler.damage * 0.5, battler);
          }
        });
        game.addExplosion(pos.x, pos.z, 0x8B4513);
      }
    }
  }
];
