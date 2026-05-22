import * as THREE from 'three';
import { CHARACTERS } from './characters.js';
import { createArena, ARENA_SIZE } from './arena.js';
import { Battler } from './battler.js';
import { EffectManager } from './effects.js';
import { InputManager } from './input.js';

const WS_URL = location.port === '3000' || location.port === '5173'
  ? `ws://${location.hostname}:3001`
  : `ws://${location.host}`;

const imgCache = {};
let scene, renderer, camera1, camera2;
let gameState = 'menu';
let playerId = 0;
let isLocal = false;
let ws = null;
let input = null;
let battlerMeshes = {};
let projectileMeshes = [];
let effectsMgr = null;

function loadImage(src) {
  return new Promise((resolve) => {
    if (imgCache[src]) { resolve(imgCache[src]); return; }
    const img = new Image();
    img.onload = () => { imgCache[src] = img; resolve(img); };
    img.onerror = () => {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#444'; x.fillRect(0, 0, 64, 64);
      imgCache[src] = c; resolve(c);
    };
    img.src = src;
  });
}

function connect(joinCode) {
  isLocal = false;
  ws = new WebSocket(WS_URL);
  input.ws = ws;

  ws.onopen = () => {
    document.getElementById('connecting').style.display = 'none';
    if (joinCode) {
      ws.send(JSON.stringify({ type: 'join', code: joinCode }));
    } else {
      ws.send(JSON.stringify({ type: 'host' }));
    }
  };

  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    handleMessage(msg);
  };

  ws.onclose = () => {
    if (gameState === 'playing' || gameState === 'waiting') {
      document.getElementById('game-over').style.display = 'block';
      document.getElementById('winner-text').textContent = 'Disconnected';
      document.getElementById('winner-text').style.color = '#ff4444';
      document.getElementById('game-over-sub').textContent = 'Connection to server lost';
      gameState = 'over';
    }
  };
}

function handleMessage(msg) {
  switch (msg.type) {
    case 'welcome':
      playerId = msg.playerId;
      if (input) input.setPlayerId(playerId);
      break;
    case 'room_created':
      showCodeDisplay(msg.code);
      break;
    case 'room_joined':
      document.getElementById('code-input').style.display = 'none';
      document.getElementById('connecting').style.display = 'none';
      showOnlineTeamSelect('Pick 2 Champions');
      break;
    case 'opponent_connected':
      if (document.getElementById('code-display').style.display === 'flex') {
        showOnlineTeamSelect('Pick 2 Champions');
      }
      break;
    case 'opponent_ready':
      document.getElementById('online-select-title').textContent = 'Opponent Ready! Pick your champions';
      break;
    case 'waiting_for_opponent':
      document.getElementById('code-display').style.display = 'flex';
      document.getElementById('team-select-online').style.display = 'none';
      document.getElementById('room-status').textContent = 'Waiting for opponent to pick...';
      break;
    case 'waiting_for_opponent_confirm':
      document.getElementById('room-status').textContent = 'Waiting for opponent to pick...';
      break;
    case 'opponent_disconnected':
      document.getElementById('game-over').style.display = 'block';
      document.getElementById('winner-text').textContent = 'Opponent Disconnected';
      document.getElementById('winner-text').style.color = '#ff4444';
      document.getElementById('game-over-sub').textContent = 'You win!';
      gameState = 'over';
      break;
    case 'start':
      startGame();
      break;
    case 'state':
      applyState(msg);
      break;
    case 'gameover':
      gameState = 'over';
      showGameOver(msg.winner);
      break;
    case 'error':
      if (document.getElementById('code-input').style.display === 'flex') {
        document.getElementById('code-error').style.display = 'block';
        document.getElementById('connecting').style.display = 'none';
      }
      break;
  }
}

function showCodeDisplay(code) {
  document.getElementById('connecting').style.display = 'none';
  document.getElementById('code-display').style.display = 'flex';
  document.getElementById('room-code-text').textContent = code;
  document.getElementById('room-status').textContent = 'Waiting for opponent...';
  document.getElementById('room-status').className = 'status';
}

function showOnlineTeamSelect(title) {
  document.getElementById('code-display').style.display = 'none';
  document.getElementById('code-input').style.display = 'none';
  document.getElementById('team-select-online').style.display = 'flex';
  document.getElementById('online-select-title').textContent = title;
}

function initOnlineTeamSelect() {
  const grid = document.getElementById('grid-online');
  const startBtn = document.getElementById('online-start-btn');
  const picks = [];

  CHARACTERS.forEach((ch) => {
    const wrapper = document.createElement('div');
    wrapper.className = 'char-card-wrapper';
    const card = document.createElement('div');
    card.className = 'char-card';
    const img = document.createElement('img');
    img.src = ch.image;
    card.appendChild(img);
    card.addEventListener('click', () => {
      const i = picks.indexOf(ch.id);
      if (i >= 0) picks.splice(i, 1);
      else { if (picks.length >= 2) picks.shift(); picks.push(ch.id); }
      grid.querySelectorAll('.char-card').forEach((c, j) => {
        c.classList.toggle('picked', picks.includes(CHARACTERS[j].id));
      });
      startBtn.classList.toggle('active', picks.length === 2);
    });
    wrapper.appendChild(card);
    grid.appendChild(wrapper);
  });

  startBtn.addEventListener('click', () => {
    if (picks.length === 2 && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chars', chars: picks }));
      startBtn.disabled = true;
      startBtn.textContent = 'Waiting...';
    }
  });
}

function initLocalTeamSelect() {
  const gridP1 = document.getElementById('grid-host-p1');
  const gridP2 = document.getElementById('grid-host-p2');
  const startBtn = document.getElementById('host-start-btn');
  const picks = { p1: [], p2: [] };

  function renderGrid(container, picksArr) {
    container.innerHTML = '';
    CHARACTERS.forEach((ch) => {
      const wrapper = document.createElement('div');
      wrapper.className = 'char-card-wrapper';
      const card = document.createElement('div');
      card.className = 'char-card';
      if (picksArr.includes(ch.id)) card.classList.add('picked');
      const img = document.createElement('img');
      img.src = ch.image;
      card.appendChild(img);
      card.addEventListener('click', () => {
        const i = picksArr.indexOf(ch.id);
        if (i >= 0) picksArr.splice(i, 1);
        else { if (picksArr.length >= 2) picksArr.shift(); picksArr.push(ch.id); }
        renderGrid(container, picksArr);
        updateBtn();
      });
      wrapper.appendChild(card);
      container.appendChild(wrapper);
    });
  }

  function updateBtn() {
    const ok = picks.p1.length === 2 && picks.p2.length === 2;
    startBtn.classList.toggle('active', ok);
  }

  renderGrid(gridP1, picks.p1);
  renderGrid(gridP2, picks.p2);
  updateBtn();

  startBtn.addEventListener('click', () => {
    if (picks.p1.length === 2 && picks.p2.length === 2 && ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'host', p1Chars: picks.p1, p2Chars: picks.p2 }));
      startBtn.disabled = true;
      startBtn.textContent = 'Starting...';
    }
  });
}

function startGame() {
  document.getElementById('code-display').style.display = 'none';
  document.getElementById('team-select-online').style.display = 'none';
  document.getElementById('team-select-host').style.display = 'none';
  document.getElementById('hud').style.display = 'block';
  document.getElementById('game-over').style.display = 'none';
  gameState = 'playing';

  if (!effectsMgr) effectsMgr = new EffectManager(scene);
}

function applyState(data) {
  if (gameState !== 'playing') return;
  const { battlers, projectiles, p1Active, p2Active } = data;

  battlers.forEach(bd => {
    if (battlerMeshes[bd.id]) {
      syncBattlerMesh(battlerMeshes[bd.id], bd);
    } else {
      const chData = CHARACTERS.find(c => c.id === bd.charId);
      if (!chData) return;
      const loadedImg = imgCache[chData.image];
      const b = new Battler(scene, chData, bd.playerId, bd.index, null, loadedImg);
      b.id = bd.id;
      battlerMeshes[bd.id] = b;
    }
  });

  Object.keys(battlerMeshes).forEach(id => {
    if (!battlers.find(b => b.id === id)) {
      battlerMeshes[id].dispose();
      delete battlerMeshes[id];
    }
  });

  while (projectileMeshes.length > projectiles.length) {
    const p = projectileMeshes.pop();
    scene.remove(p);
  }
  while (projectileMeshes.length < projectiles.length) {
    const geo = new THREE.SphereGeometry(4, 8, 8);
    const mat = new THREE.MeshBasicMaterial({ color: 0x4facfe });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 20;
    scene.add(mesh);
    projectileMeshes.push(mesh);
  }
  projectiles.forEach((pd, i) => {
    const mesh = projectileMeshes[i];
    mesh.position.set(pd.x, 20, pd.z);
    mesh.material.color.setHex(pd.ownerPlayerId === 0 ? 0x4facfe : 0xff6b6b);
  });

  if (isLocal) {
    updateHUDLocal(battlers, p1Active, p2Active);
  } else {
    updateHUDOnline(battlers, p1Active, p2Active);
  }
  updateCameras(battlers, p1Active, p2Active);
}

function syncBattlerMesh(b, data) {
  b.alive = data.alive;
  if (!data.alive) {
    if (!b._dead) { b._dead = true; b.die(); }
    return;
  }
  b._dead = false;
  b.group.position.set(data.x, 0, data.z);
  b.group.visible = true;
  b.group.rotation.x = 0;

  const angle = Math.atan2(data.facingX, data.facingZ);
  b.targetAngle = angle;
  b.group.rotation.y += (angle - b.group.rotation.y) * 0.15;

  b.hp = data.hp;
  b.invisible = data.invisible;
  b.stunned = data.stunned;

  const hpPct = Math.max(0, data.hp / data.maxHp);
  if (b.healthBar) {
    b.healthBar.scale.x = 32 * hpPct;
    b.healthBar.position.x = -16 * (1 - hpPct);
    const hpColor = hpPct > 0.5 ? (data.playerId === 0 ? 0x4facfe : 0xff6b6b) : hpPct > 0.25 ? 0xffaa00 : 0xff4444;
    b.healthBar.material.color.setHex(hpColor);
  }

  b.walkCycle = data.walkCycle;
  const moving = data.facingX !== 0 || data.facingZ !== 0;
  if (moving) {
    const swing = Math.sin(data.walkCycle) * 0.5;
    if (b.leftLeg) b.leftLeg.rotation.x = swing;
    if (b.rightLeg) b.rightLeg.rotation.x = -swing;
    if (b.leftArm) b.leftArm.rotation.x = -swing * 0.7;
    if (b.rightArm) b.rightArm.rotation.x = swing * 0.7;
  }

  const targetVis = data.invisible ? 0.3 : 1;
  if (targetVis !== b._currentOpacity) {
    b.setOpacity(targetVis);
    b._currentOpacity = targetVis;
  }

  const bob = Math.sin(Date.now() * 0.005) * 1.2;
  if (b.body) b.body.position.y = 22 + bob;
  if (b.belt) b.belt.position.y = 14 + bob;
  if (b.shoulders) b.shoulders.position.y = 31 + bob;
  if (b.head) b.head.position.y = 38 + bob;
  if (b.faceSprite) b.faceSprite.position.y = 38 + bob;
  if (b.leftArm) b.leftArm.position.y = 24 + bob;
  if (b.rightArm) b.rightArm.position.y = 24 + bob;

  if (b.glowRing) {
    b.glowRing.material.opacity = 0.08 + Math.sin(Date.now() * 0.003) * 0.03;
  }
}

function updateHUDOnline(battlersData, p1Active, p2Active) {
  const hudContainer = document.getElementById('team-hud');
  const myTeam = battlersData.filter(b => b.playerId === playerId);
  const activeIdx = playerId === 0 ? p1Active : p2Active;

  let html = '<div class="hud-team">';
  myTeam.forEach(bd => {
    const chData = CHARACTERS.find(c => c.id === bd.charId);
    const isActive = bd.index === activeIdx;
    html += `
      <div class="char-hud${bd.alive ? '' : ' dead'}${isActive ? ' active' : ''}">
        <div class="avatar"><img src="${chData ? chData.image : ''}"></div>
        <div class="info">
          <div class="name">${chData ? chData.name : ''}</div>
          <div class="hp-row">
            <div class="hp-bar-bg"><div class="hp-bar" style="width:${Math.max(0, (bd.hp / bd.maxHp) * 100)}%"></div></div>
            <span class="hp-text">${Math.floor(bd.hp)}</span>
          </div>
        </div>
      </div>`;
  });
  html += '</div>';
  hudContainer.innerHTML = html;
}

function updateHUDLocal(battlersData, p1Active, p2Active) {
  const hudContainer = document.getElementById('team-hud');
  let html = '';

  [0, 1].forEach(pid => {
    const teamData = battlersData.filter(b => b.playerId === pid);
    const activeIdx = pid === 0 ? p1Active : p2Active;
    html += `<div class="hud-team ${pid === 0 ? 'p1' : 'p2'}">`;
    teamData.forEach(bd => {
      const isActive = bd.index === activeIdx;
      const chData = CHARACTERS.find(c => c.id === bd.charId);
      html += `
        <div class="char-hud${bd.alive ? '' : ' dead'}${isActive ? ' active' : ''}">
          <div class="avatar"><img src="${chData ? chData.image : ''}"></div>
          <div class="info">
            <div class="name">${chData ? chData.name : ''}</div>
            <div class="hp-row">
              <div class="hp-bar-bg"><div class="hp-bar" style="width:${Math.max(0, (bd.hp / bd.maxHp) * 100)}%"></div></div>
              <span class="hp-text">${Math.floor(bd.hp)}</span>
            </div>
          </div>
        </div>`;
    });
    html += '</div>';
  });

  hudContainer.innerHTML = html;
}

function followCamera(cam, target, isP1) {
  const behind = isP1 ? 1 : -1;
  const idealX = target.x;
  const idealZ = target.z + behind * 320;
  const idealY = 260;

  cam.position.x += (idealX - cam.position.x) * 0.06;
  cam.position.z += (idealZ - cam.position.z) * 0.06;
  cam.position.y += (idealY - cam.position.y) * 0.06;
  cam.lookAt(target.x, 20, target.z);
}

function updateCameras(battlers, p1Active, p2Active) {
  if (camera1) {
    const p1b = battlers.find(b => b.playerId === 0 && b.index === p1Active);
    if (p1b) followCamera(camera1, new THREE.Vector3(p1b.x, 0, p1b.z), true);
  }
  if (camera2) {
    const p2b = battlers.find(b => b.playerId === 1 && b.index === p2Active);
    if (p2b) followCamera(camera2, new THREE.Vector3(p2b.x, 0, p2b.z), false);
  }
}

function showGameOver(winner) {
  if (isLocal) {
    const name = winner === 1 ? 'Player 1' : 'Player 2';
    document.getElementById('winner-text').textContent = `${name} Wins!`;
    document.getElementById('winner-text').style.color = winner === 1 ? '#4facfe' : '#ff6b6b';
  } else {
    document.getElementById('winner-text').textContent = winner === playerId ? 'You Win!' : 'You Lose!';
    document.getElementById('winner-text').style.color = winner === playerId ? '#4facfe' : '#ff6b6b';
  }
  document.getElementById('game-over-sub').textContent = 'Great battle! Play again?';
  document.getElementById('game-over').style.display = 'block';
}

function renderSplitScreen() {
  const w = window.innerWidth;
  const h = window.innerHeight;

  renderer.setScissorTest(true);

  renderer.setViewport(0, 0, w / 2, h);
  renderer.setScissor(0, 0, w / 2, h);
  renderer.render(scene, camera1);

  renderer.setViewport(w / 2, 0, w / 2, h);
  renderer.setScissor(w / 2, 0, w / 2, h);
  renderer.render(scene, camera2);

  renderer.setScissorTest(false);
}

function gameLoop(time) {
  requestAnimationFrame(gameLoop);
  if (isLocal && camera1 && camera2) {
    renderSplitScreen();
  } else if (camera1) {
    renderer.render(scene, playerId === 0 ? camera1 : camera2);
  }
}

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a12);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.prepend(renderer.domElement);

  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);

  camera1 = new THREE.PerspectiveCamera(38, w / h, 1, 2000);
  camera2 = new THREE.PerspectiveCamera(38, w / h, 1, 2000);

  createArena(scene);

  const centerLight = new THREE.PointLight(0x4facfe, 0.4, ARENA_SIZE * 2);
  centerLight.position.set(0, 200, 0);
  scene.add(centerLight);

  for (const ch of CHARACTERS) {
    loadImage(ch.image);
  }

  input = new InputManager();

  initOnlineTeamSelect();
  initLocalTeamSelect();

  document.getElementById('host-online-btn').addEventListener('click', () => {
    document.getElementById('mode-select').style.display = 'none';
    document.getElementById('connecting').style.display = 'flex';
    setTimeout(() => connect(null), 100);
  });

  document.getElementById('join-online-btn').addEventListener('click', () => {
    document.getElementById('mode-select').style.display = 'none';
    document.getElementById('code-input').style.display = 'flex';
  });

  document.getElementById('local-btn').addEventListener('click', () => {
    isLocal = true;
    document.getElementById('mode-select').style.display = 'none';
    document.getElementById('connecting').style.display = 'flex';
    setTimeout(() => {
      ws = new WebSocket(WS_URL);
      input.ws = ws;
      ws.onopen = () => {
        document.getElementById('connecting').style.display = 'none';
        document.getElementById('team-select-host').style.display = 'flex';
      };
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        if (msg.type === 'welcome') { playerId = msg.playerId; }
        if (msg.type === 'start') startGame();
        if (msg.type === 'state') applyState(msg);
        if (msg.type === 'gameover') { gameState = 'over'; showGameOver(msg.winner); }
      };
      ws.onclose = () => {
        if (gameState === 'playing') {
          document.getElementById('game-over').style.display = 'block';
          document.getElementById('winner-text').textContent = 'Disconnected';
          document.getElementById('winner-text').style.color = '#ff4444';
          document.getElementById('game-over-sub').textContent = 'Connection lost';
          gameState = 'over';
        }
      };
    }, 100);
  });

  document.getElementById('code-join-btn').addEventListener('click', () => {
    const code = document.getElementById('code-input-field').value.trim().toUpperCase();
    if (code.length === 4) {
      document.getElementById('code-input').style.display = 'none';
      document.getElementById('connecting').style.display = 'flex';
      document.getElementById('code-error').style.display = 'none';
      setTimeout(() => connect(code), 100);
    }
  });

  document.getElementById('code-input-field').addEventListener('input', () => {
    const code = document.getElementById('code-input-field').value.trim();
    document.getElementById('code-join-btn').classList.toggle('active', code.length === 4);
    document.getElementById('code-error').style.display = 'none';
  });

  document.getElementById('code-input-field').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('code-join-btn').click();
  });

  document.getElementById('code-display-back').addEventListener('click', () => {
    if (ws) { ws.close(); ws = null; }
    document.getElementById('code-display').style.display = 'none';
    document.getElementById('mode-select').style.display = 'flex';
    gameState = 'menu';
  });

  document.getElementById('code-input-back').addEventListener('click', () => {
    document.getElementById('code-input').style.display = 'none';
    document.getElementById('mode-select').style.display = 'flex';
  });

  gameLoop(0);
}

document.getElementById('restart-btn').addEventListener('click', () => location.reload());

init();
