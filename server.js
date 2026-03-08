const WebSocket = require('ws');

const PORT = process.env.PORT || 3000;
const wss  = new WebSocket.Server({ port: PORT });

// rooms[code] = { host: WebSocket, guest: WebSocket }
const rooms = {};

console.log(`HexWarriors server running on port ${PORT}`);

wss.on('connection', (ws) => {
  let roomCode = null;
  let role     = null; // 'host' | 'guest'

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    // ---- Gracz 1: tworzy pokój ----
    if (msg.type === 'create') {
      roomCode = msg.code;

      // Usuń stary pokój z tym samym kodem jeśli istnieje
      if (rooms[roomCode]) {
        try { rooms[roomCode].host?.close(); } catch {}
        try { rooms[roomCode].guest?.close(); } catch {}
        delete rooms[roomCode];
      }

      rooms[roomCode] = { host: ws, guest: null };
      role = 'host';
      ws.send(JSON.stringify({ type: 'created', code: roomCode }));
      return;
    }

    // ---- Gracz 2: dołącza do pokoju ----
    if (msg.type === 'join') {
      roomCode     = msg.code;
      const room   = rooms[roomCode];

      if (!room || !room.host) {
        ws.send(JSON.stringify({ type: 'error', message: 'Nie znaleziono pokoju o tym kodzie.' }));
        return;
      }
      if (room.guest) {
        ws.send(JSON.stringify({ type: 'error', message: 'Pokój jest już pełny.' }));
        return;
      }

      room.guest = ws;
      role       = 'guest';

      // Powiadom obu graczy
      ws.send(JSON.stringify({ type: 'connected' }));
      room.host.send(JSON.stringify({ type: 'connected' }));
      return;
    }

    // ---- Przekaż wiadomość do drugiego gracza ----
    const room = rooms[roomCode];
    if (!room) return;
    const other = role === 'host' ? room.guest : room.host;
    if (other && other.readyState === WebSocket.OPEN) {
      other.send(raw.toString());
    }
  });

  ws.on('close', () => {
    if (!roomCode || !rooms[roomCode]) return;
    const room  = rooms[roomCode];
    const other = role === 'host' ? room.guest : room.host;
    if (other && other.readyState === WebSocket.OPEN) {
      other.send(JSON.stringify({ type: 'disconnect' }));
    }
    delete rooms[roomCode];
  });

  ws.on('error', () => {
    try { ws.close(); } catch {}
  });
});
