const CHAR_STATS = {
  character: { hp: 80, speed: 5.5, damage: 12, attackRange: 200, attackCooldown: 500 },
  activa: { hp: 100, speed: 4.2, damage: 14, attackRange: 180, attackCooldown: 600 },
  splendor: { hp: 90, speed: 4.0, damage: 18, attackRange: 160, attackCooldown: 700 },
  alto: { hp: 160, speed: 2.8, damage: 10, attackRange: 140, attackCooldown: 800 },
  amit: { hp: 75, speed: 3.8, damage: 20, attackRange: 220, attackCooldown: 900 },
  atharva: { hp: 70, speed: 5.0, damage: 22, attackRange: 150, attackCooldown: 700 },
  dev: { hp: 110, speed: 3.5, damage: 10, attackRange: 170, attackCooldown: 600 },
  jaimin: { hp: 120, speed: 3.8, damage: 15, attackRange: 150, attackCooldown: 600 },
  mann: { hp: 80, speed: 4.0, damage: 16, attackRange: 300, attackCooldown: 550 },
  shiv: { hp: 75, speed: 5.2, damage: 14, attackRange: 160, attackCooldown: 500 },
  trishul: { hp: 180, speed: 2.5, damage: 25, attackRange: 130, attackCooldown: 1000 }
};

const ABILITY_CD = {
  character: 4000, activa: 5000, splendor: 6000, alto: 7000,
  amit: 5000, atharva: 5000, dev: 6000, jaimin: 5000,
  mann: 4000, shiv: 6000, trishul: 8000
};

const ARENA_SIZE = 500;

function dist(x1, z1, x2, z2) {
  return Math.sqrt((x2 - x1) ** 2 + (z2 - z1) ** 2);
}

function normalize(dx, dz) {
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len === 0) return { x: 0, z: 0 };
  return { x: dx / len, z: dz / len };
}

export function createGameState() {
  return {
    battlers: [],
    projectiles: [],
    effects: [],
    p1Active: 0,
    p2Active: 0,
    p1Chars: [],
    p2Chars: [],
    winner: null,
    gameTime: 0,
    switchCooldown: [0, 0],
    abilityCooldown: [0, 0],
    lastAttack: [-9999, -9999],
    lastAbility: [-9999, -9999],
    oilSlicks: []
  };
}

export function spawnTeam(game, charIds, playerId) {
  const team = [];
  charIds.forEach((cid, idx) => {
    const s = CHAR_STATS[cid];
    if (!s) return;
    const b = {
      id: `${playerId}-${idx}`,
      playerId,
      index: idx,
      charId: cid,
      hp: s.hp,
      maxHp: s.hp,
      speed: s.speed,
      baseSpeed: s.speed,
      damage: s.damage,
      attackRange: s.attackRange,
      attackCooldown: s.attackCooldown,
      alive: true,
      overcharge: false,
      ironHide: false,
      ironHideTimer: 0,
      healAura: false,
      healAuraTimer: 0,
      rageActive: false,
      rageTimer: 0,
      rageBonus: 0,
      invisible: false,
      invisibleTimer: 0,
      stunned: false,
      stunTimer: 0,
      lastAttack: 0,
      lastAbility: 0,
      facingX: 0,
      facingZ: playerId === 0 ? -1 : 1,
      walkCycle: 0,
      input: { forward: false, backward: false, left: false, right: false, attack: false, ability: false, switch: false },
      _oilTimer: undefined
    };
    const spread = 120;
    b.x = -spread + idx * spread * 2;
    b.z = playerId === 0 ? 120 : -120;
    game.battlers.push(b);
    team.push(b);
  });
  return team;
}

export function updateGame(game, dt) {
  const { battlers, projectiles } = game;
  game.gameTime += dt;

  game.switchCooldown[0] = Math.max(0, game.switchCooldown[0] - dt);
  game.switchCooldown[1] = Math.max(0, game.switchCooldown[1] - dt);

  for (let pid = 0; pid < 2; pid++) {
    const chars = pid === 0 ? game.p1Chars : game.p2Chars;
    const activeIdx = pid === 0 ? game.p1Active : game.p2Active;
    const battler = chars[activeIdx];
    const inp = battler ? battler.input : null;
    if (!inp) continue;

    if (inp.switch && game.switchCooldown[pid] <= 0) {
      const alive = chars.filter(c => c.alive);
      if (alive.length > 1) {
        const idx = alive.indexOf(battler);
        const next = alive[(idx + 1) % alive.length];
        if (pid === 0) game.p1Active = next.index;
        else game.p2Active = next.index;
        game.switchCooldown[pid] = 500;
      }
    }
  }

  for (let pid = 0; pid < 2; pid++) {
    const chars = pid === 0 ? game.p1Chars : game.p2Chars;
    const activeIdx = pid === 0 ? game.p1Active : game.p2Active;
    const battler = chars[activeIdx];
    if (!battler || !battler.alive || battler.stunned) continue;
    const inp = battler.input;

    const cdKey = pid;

    if (inp.attack && game.lastAttack[cdKey] + battler.attackCooldown <= game.gameTime) {
      let target = null, minDist = battler.attackRange;
      battlers.forEach(other => {
        if (other === battler || !other.alive || other.playerId === battler.playerId) return;
        const d = dist(battler.x, battler.z, other.x, other.z);
        if (d < minDist) { minDist = d; target = other; }
      });
      if (target) {
        const dx = target.x - battler.x, dz = target.z - battler.z;
        const dir = normalize(dx, dz);
        let dmg = battler.damage;
        if (battler.rageActive) dmg *= (1 + battler.rageBonus);
        projectiles.push({
          x: battler.x, z: battler.z,
          dirX: dir.x, dirZ: dir.z,
          speed: 8, damage: dmg,
          ownerPlayerId: battler.playerId,
          ownerId: battler.id,
          alive: true, life: 2000
        });
        game.lastAttack[cdKey] = game.gameTime;
      }
    }

    if (inp.ability && game.lastAbility[cdKey] + ABILITY_CD[battler.charId] <= game.gameTime) {
      const ok = applyAbility(battler, game);
      if (ok) game.lastAbility[cdKey] = game.gameTime;
    }
  }

  battlers.forEach(b => updateBattler(b, dt, game));

  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    const s = p.speed * (dt / 16);
    p.x += p.dirX * s;
    p.z += p.dirZ * s;
    p.life -= dt;

    if (Math.abs(p.x) > ARENA_SIZE - 10 || Math.abs(p.z) > ARENA_SIZE - 10 || p.life <= 0) {
      projectiles.splice(i, 1);
      continue;
    }

    let hit = false;
    for (const b of battlers) {
      if (!b.alive || b.playerId === p.ownerPlayerId) continue;
      if (dist(p.x, p.z, b.x, b.z) < 22) {
        let dmg = p.damage;
        if (b.ironHide) dmg *= 0.5;
        const attacker = battlers.find(x => x.id === p.ownerId);
        if (attacker && attacker.overcharge) {
          dmg *= 2;
          attacker.overcharge = false;
        }
        b.hp -= dmg;
        if (b.hp <= 0) { b.hp = 0; b.alive = false; }
        p.alive = false;
        hit = true;
        break;
      }
    }
    if (hit) { projectiles.splice(i, 1); }
  }

  for (let i = game.oilSlicks.length - 1; i >= 0; i--) {
    const o = game.oilSlicks[i];
    o.life -= dt;
    battlers.forEach(b => {
      if (!b.alive || b.playerId === o.ownerId) return;
      if (dist(b.x, b.z, o.x, o.z) < 40) {
        b.speed = b.baseSpeed * 0.5;
        b._oilTimer = 300;
      }
    });
    battlers.forEach(b => {
      if (b._oilTimer !== undefined) {
        b._oilTimer -= dt;
        if (b._oilTimer <= 0) {
          b.speed = b.baseSpeed;
          b._oilTimer = undefined;
        }
      }
    });
    if (o.life <= 0) game.oilSlicks.splice(i, 1);
  }

  for (let i = battlers.length - 1; i >= 0; i--) {
    const b = battlers[i];
    if (!b.alive) {
      const activeKey = b.playerId === 0 ? 'p1Active' : 'p2Active';
      const chars = b.playerId === 0 ? game.p1Chars : game.p2Chars;
      if (b.index === game[activeKey]) {
        const alive = chars.filter(c => c.alive);
        if (alive.length > 0) game[activeKey] = alive[0].index;
      }
    }
  }

  const p1Alive = game.p1Chars.filter(b => b.alive).length;
  const p2Alive = game.p2Chars.filter(b => b.alive).length;
  if (p2Alive === 0) game.winner = 1;
  if (p1Alive === 0) game.winner = 2;
}

function updateBattler(b, dt, game) {
  if (!b.alive) return;

  if (b.ironHideTimer > 0) { b.ironHideTimer -= dt; if (b.ironHideTimer <= 0) b.ironHide = false; }
  if (b.healAuraTimer > 0) {
    b.healAuraTimer -= dt;
    b.hp = Math.min(b.maxHp, b.hp + 6 * (dt / 1000));
    if (b.healAuraTimer <= 0) b.healAura = false;
    game.battlers.forEach(other => {
      if (other !== b && other.playerId === b.playerId && other.alive) {
        if (dist(b.x, b.z, other.x, other.z) < 100) {
          other.hp = Math.min(other.maxHp, other.hp + 4 * (dt / 1000));
        }
      }
    });
  }
  if (b.rageTimer > 0) {
    b.rageTimer -= dt;
    b.rageBonus = Math.max(0, (1 - b.hp / b.maxHp) * 1.5);
    if (b.rageTimer <= 0) b.rageActive = false;
  }
  if (b.invisibleTimer > 0) { b.invisibleTimer -= dt; if (b.invisibleTimer <= 0) b.invisible = false; }
  if (b.stunTimer > 0) { b.stunTimer -= dt; if (b.stunTimer <= 0) b.stunned = false; }
  if (b.stunned) return;

  let dx = 0, dz = 0;
  if (b.input.forward) dz -= 1;
  if (b.input.backward) dz += 1;
  if (b.input.left) dx -= 1;
  if (b.input.right) dx += 1;

  const moving = dx !== 0 || dz !== 0;
  if (moving) {
    const n = normalize(dx, dz);
    const s = b.speed * (dt / 16);
    b.x += n.x * s;
    b.z += n.z * s;
    b.x = Math.max(-(ARENA_SIZE - 20), Math.min(ARENA_SIZE - 20, b.x));
    b.z = Math.max(-(ARENA_SIZE - 20), Math.min(ARENA_SIZE - 20, b.z));
    b.facingX = n.x;
    b.facingZ = n.z;
    b.walkCycle += dt * 0.008;
  }
}

function applyAbility(battler, game) {
  const cid = battler.charId;
  const abilityEffects = {
    character(b, game) {
      let dx = 0, dz = 0;
      if (b.input.forward) dz -= 1;
      if (b.input.backward) dz += 1;
      if (b.input.left) dx -= 1;
      if (b.input.right) dx += 1;
      if (dx === 0 && dz === 0) dz = -1;
      const n = normalize(dx, dz);
      b.x += n.x * 120;
      b.z += n.z * 120;
      b.x = Math.max(-(ARENA_SIZE - 20), Math.min(ARENA_SIZE - 20, b.x));
      b.z = Math.max(-(ARENA_SIZE - 20), Math.min(ARENA_SIZE - 20, b.z));
    },
    activa(b, game) {
      game.oilSlicks.push({ x: b.x, z: b.z, ownerId: b.playerId, life: 3000 });
    },
    splendor(b, game) {
      b.overcharge = true;
    },
    alto(b, game) {
      b.ironHide = true;
      b.ironHideTimer = 3000;
    },
    amit(b, game) {
      const radius = 60;
      game.battlers.forEach(other => {
        if (other === b || !other.alive || other.playerId === b.playerId) return;
        if (dist(b.x, b.z, other.x, other.z) < radius + 20) {
          let dmg = b.damage * 1.2;
          if (b.rageActive) dmg *= (1 + b.rageBonus);
          if (other.ironHide) dmg *= 0.5;
          const attacker = game.battlers.find(x => x.id === b.id);
          if (attacker && attacker.overcharge) { dmg *= 2; attacker.overcharge = false; }
          other.hp -= dmg;
          if (other.hp <= 0) { other.hp = 0; other.alive = false; }
        }
      });
    },
    atharva(b, game) {
      let nearest = null, minDist = 250;
      game.battlers.forEach(other => {
        if (other === b || !other.alive || other.playerId === b.playerId) return;
        const d = dist(b.x, b.z, other.x, other.z);
        if (d < minDist) { minDist = d; nearest = other; }
      });
      if (nearest) {
        const dx = b.x - nearest.x, dz = b.z - nearest.z;
        const n = normalize(dx, dz);
        b.x = nearest.x + n.x * 30;
        b.z = nearest.z + n.z * 30;
        b.x = Math.max(-(ARENA_SIZE - 20), Math.min(ARENA_SIZE - 20, b.x));
        b.z = Math.max(-(ARENA_SIZE - 20), Math.min(ARENA_SIZE - 20, b.z));
        let dmg = b.damage * 2.5;
        if (b.rageActive) dmg *= (1 + b.rageBonus);
        if (nearest.ironHide) dmg *= 0.5;
        const attacker = game.battlers.find(x => x.id === b.id);
        if (attacker && attacker.overcharge) { dmg *= 2; attacker.overcharge = false; }
        nearest.hp -= dmg;
        if (nearest.hp <= 0) { nearest.hp = 0; nearest.alive = false; }
      }
    },
    dev(b, game) {
      b.healAura = true;
      b.healAuraTimer = 3000;
    },
    jaimin(b, game) {
      b.rageActive = true;
      b.rageTimer = 4000;
      b.rageBonus = Math.max(0, (1 - b.hp / b.maxHp) * 1.5);
    },
    mann(b, game) {
      let nearest = null, minDist = 500;
      game.battlers.forEach(other => {
        if (other === b || !other.alive || other.playerId === b.playerId) return;
        const d = dist(b.x, b.z, other.x, other.z);
        if (d < minDist) { minDist = d; nearest = other; }
      });
      if (nearest) {
        const dx = nearest.x - b.x, dz = nearest.z - b.z;
        const dir = normalize(dx, dz);
        let dmg = b.damage * 2;
        if (b.rageActive) dmg *= (1 + b.rageBonus);
        game.projectiles.push({
          x: b.x, z: b.z,
          dirX: dir.x, dirZ: dir.z,
          speed: 12, damage: dmg,
          ownerPlayerId: b.playerId,
          ownerId: b.id,
          alive: true, life: 2000
        });
      }
    },
    shiv(b, game) {
      b.invisible = true;
      b.invisibleTimer = 2000;
    },
    trishul(b, game) {
      game.battlers.forEach(other => {
        if (other === b || !other.alive || other.playerId === b.playerId) return;
        if (dist(b.x, b.z, other.x, other.z) < 80) {
          other.stunned = true;
          other.stunTimer = 1500;
          let dmg = b.damage * 0.5;
          if (b.rageActive) dmg *= (1 + b.rageBonus);
          if (other.ironHide) dmg *= 0.5;
          const attacker = game.battlers.find(x => x.id === b.id);
          if (attacker && attacker.overcharge) { dmg *= 2; attacker.overcharge = false; }
          other.hp -= dmg;
          if (other.hp <= 0) { other.hp = 0; other.alive = false; }
        }
      });
    }
  };
  const fn = abilityEffects[cid];
  if (fn) { fn(battler, game); return true; }
  return false;
}

export function getSnapshot(game) {
  return {
    battlers: game.battlers.map(b => ({
      id: b.id, playerId: b.playerId, index: b.index, charId: b.charId,
      hp: Math.ceil(b.hp), maxHp: b.maxHp, speed: b.speed,
      damage: b.damage, attackRange: b.attackRange, attackCooldown: b.attackCooldown,
      alive: b.alive,
      x: Math.round(b.x * 10) / 10, z: Math.round(b.z * 10) / 10,
      facingX: b.facingX, facingZ: b.facingZ, walkCycle: b.walkCycle,
      overcharge: b.overcharge, ironHide: b.ironHide,
      healAura: b.healAura, rageActive: b.rageActive,
      invisible: b.invisible, stunned: b.stunned
    })),
    projectiles: game.projectiles.map(p => ({
      x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10,
      dirX: p.dirX, dirZ: p.dirZ, alive: p.alive,
      ownerPlayerId: p.ownerPlayerId
    })),
    oilSlicks: game.oilSlicks.map(o => ({
      x: o.x, z: o.z, life: o.life, ownerId: o.ownerId
    })),
    p1Active: game.p1Active,
    p2Active: game.p2Active,
    gameTime: game.gameTime,
    winner: game.winner
  };
}
