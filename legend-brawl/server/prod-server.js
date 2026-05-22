import http from 'http';
import fs from 'fs';
import path from 'path';
import { WebSocketServer } from 'ws';
import { createGameState, spawnTeam, updateGame, getSnapshot } from '../src/game-sim.js';

const PORT = process.env.PORT || 3000;
const DIST_DIR = path.resolve('dist');

const MIME = {
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.map': 'application/json'
};

const httpServer = http.createServer((req, res) => {
  let p = req.url === '/' ? '/index.html' : req.url.split('?')[0];
  const filePath = path.join(DIST_DIR, p);
  const ext = path.extname(filePath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      fs.readFile(path.join(DIST_DIR, 'index.html'), (e2, d2) => {
        if (e2) { res.writeHead(500); res.end('Error'); return; }
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(d2);
      });
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

const TICK_MS = 1000 / 60;
const rooms = {};
let nextPlayerId = 0;

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {
    code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  } while (rooms[code]);
  return code;
}

function broadcast(room, data) {
  const msg = JSON.stringify(data);
  [room.host, room.joiner].forEach(c => {
    if (c && c.ws.readyState === 1) c.ws.send(msg);
  });
}

function broadcastState(room) {
  if (!room.game) return;
  broadcast(room, { type: 'state', ...getSnapshot(room.game) });
}

function startGame(room) {
  room.game = createGameState();
  room.game.p1Chars = spawnTeam(room.game, room.host.chars, 0);
  room.game.p2Chars = spawnTeam(room.game, room.joiner.chars, 1);
  room.gameRunning = true;
  broadcast(room, { type: 'start' });
  room.tickInterval = setInterval(() => {
    updateGame(room.game, TICK_MS);
    broadcastState(room);
    if (room.game.winner !== null) {
      room.gameRunning = false;
      clearInterval(room.tickInterval);
      broadcast(room, { type: 'gameover', winner: room.game.winner });
      setTimeout(() => delete rooms[room.code], 10000);
    }
  }, TICK_MS);
}

function applyInput(game, playerId, input) {
  const team = playerId === 0 ? game.p1Chars : game.p2Chars;
  const activeKey = playerId === 0 ? 'p1Active' : 'p2Active';
  const activeIdx = game[activeKey];
  const battler = team[activeIdx];
  if (battler && battler.alive) {
    battler.input.forward = !!input.forward;
    battler.input.backward = !!input.backward;
    battler.input.left = !!input.left;
    battler.input.right = !!input.right;
    battler.input.attack = !!input.attack;
    battler.input.ability = !!input.ability;
    battler.input.switch = !!input.switch;
  }
}

const wss = new WebSocketServer({ server: httpServer });

wss.on('connection', (ws) => {
  const playerId = nextPlayerId++;
  ws.playerId = playerId;
  ws.send(JSON.stringify({ type: 'welcome', playerId }));

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw);

      if (msg.type === 'host') {
        if (msg.p1Chars && msg.p2Chars) {
          const game = createGameState();
          game.p1Chars = spawnTeam(game, msg.p1Chars, 0);
          game.p2Chars = spawnTeam(game, msg.p2Chars, 1);
          const room = { code: 'LOCAL', host: { ws, playerId }, joiner: null, game, gameRunning: true, tickInterval: null };
          rooms['LOCAL'] = room;
          ws.roomCode = 'LOCAL';
          ws.send(JSON.stringify({ type: 'start' }));
          room.tickInterval = setInterval(() => {
            updateGame(game, TICK_MS);
            ws.send(JSON.stringify({ type: 'state', ...getSnapshot(game) }));
            if (game.winner !== null) {
              game.gameRunning = false;
              clearInterval(room.tickInterval);
              ws.send(JSON.stringify({ type: 'gameover', winner: game.winner }));
              setTimeout(() => delete rooms['LOCAL'], 10000);
            }
          }, TICK_MS);
          return;
        }
        const code = generateCode();
        rooms[code] = {
          code, host: { ws, playerId, chars: null, ready: false },
          joiner: null, game: null, gameRunning: false, tickInterval: null
        };
        ws.roomCode = code;
        console.log(`Room ${code} created`);
        ws.send(JSON.stringify({ type: 'room_created', code }));
        return;
      }

      if (msg.type === 'join') {
        const code = (msg.code || '').toUpperCase().trim();
        const room = rooms[code];
        if (!room) { ws.send(JSON.stringify({ type: 'error', message: 'Invalid room code' })); return; }
        if (room.joiner) { ws.send(JSON.stringify({ type: 'error', message: 'Room is full' })); return; }
        room.joiner = { ws, playerId, chars: null, ready: false };
        ws.roomCode = code;
        console.log(`Player joined room ${code}`);
        ws.send(JSON.stringify({ type: 'room_joined' }));
        if (room.host.ready) room.host.ws.send(JSON.stringify({ type: 'opponent_ready' }));
        broadcast(room, { type: 'opponent_connected' });
        return;
      }

      if (msg.type === 'chars') {
        const room = rooms[ws.roomCode];
        if (!room) return;
        const who = room.host.ws === ws ? room.host : (room.joiner && room.joiner.ws === ws ? room.joiner : null);
        if (!who) return;
        who.chars = msg.chars;
        who.ready = true;
        if (room.host.ready && room.joiner && room.joiner.ready) startGame(room);
        else if (who === room.host) {
          ws.send(JSON.stringify({ type: room.joiner ? 'waiting_for_opponent_confirm' : 'waiting_for_opponent' }));
        }
        return;
      }

      if (msg.type === 'input') {
        const room = rooms[ws.roomCode];
        if (!room || !room.game || !room.gameRunning) return;
        if (msg.p1 && msg.p2) {
          applyInput(room.game, 0, msg.p1);
          applyInput(room.game, 1, msg.p2);
        } else {
          const pid = room.host.ws === ws ? 0 : (room.joiner && room.joiner.ws === ws ? 1 : -1);
          if (pid < 0) return;
          applyInput(room.game, pid, msg);
        }
        return;
      }
    } catch (e) {
      console.error('Message error:', e);
    }
  });

  ws.on('close', () => {
    const room = rooms[ws.roomCode];
    if (!room) return;
    if (room.host.ws === ws) {
      console.log(`Host left room ${room.code}`);
      if (room.joiner) { try { room.joiner.ws.send(JSON.stringify({ type: 'gameover', winner: 2 })); } catch {} try { room.joiner.ws.close(); } catch {} }
      if (room.tickInterval) clearInterval(room.tickInterval);
      delete rooms[room.code];
    } else if (room.joiner && room.joiner.ws === ws) {
      console.log(`Joiner left room ${room.code}`);
      try { room.host.ws.send(JSON.stringify({ type: 'opponent_disconnected' })); } catch {}
      if (room.tickInterval) clearInterval(room.tickInterval);
      delete rooms[room.code];
    }
  });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`Production server running on port ${PORT}`);
});
