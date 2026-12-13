const WebSocket = require('ws');
const port = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port });

const rooms = new Map();

wss.on('connection', (ws) => {
  ws.roomCode = null;
  ws.peerId = Math.floor(100000 + Math.random() * 899999);

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'create') {
      let code = String(Math.floor(1000 + Math.random() * 9000));
      while (rooms.has(code)) {
        code = String(Math.floor(1000 + Math.random() * 9000));
      }
      rooms.set(code, new Set([ws]));
      ws.roomCode = code;
      ws.isHost = true;
      ws.send(JSON.stringify({ type: 'created', code, peerId: ws.peerId }));
    }
    else if (msg.type === 'join') {
      const code = String(msg.code || '').trim();
      const room = rooms.get(code);
      if (!room || room.size >= 5) {
        ws.send(JSON.stringify({ type: 'error', text: 'Кімнату не знайдено або вона повна!' }));
        return;
      }
      room.add(ws);
      ws.roomCode = code;
      ws.isHost = false;
      ws.send(JSON.stringify({ type: 'joined', code, peerId: ws.peerId }));
      room.forEach((client) => {
        if (client !== ws && client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify({ type: 'peer_joined', peerId: ws.peerId }));
        }
      });
    }
    else if (msg.type === 'relay' && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      msg.from = ws.peerId;
      const out = JSON.stringify(msg);
      room.forEach((client) => {
        if (client !== ws && client.readyState === WebSocket.OPEN) {
          if (!msg.to || client.peerId === msg.to) {
            client.send(out);
          }
        }
      });
    }
  });

  ws.on('close', () => {
    if (!ws.roomCode) return;
    const room = rooms.get(ws.roomCode);
    if (!room) return;
    room.delete(ws);
    if (room.size === 0) {
      rooms.delete(ws.roomCode);
    } else {
      room.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify({ type: 'peer_left', peerId: ws.peerId }));
        }
      });
    }
  });
});

console.log('GTZ Relay listening on port ' + port);
