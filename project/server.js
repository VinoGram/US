import express from 'express';
import { createServer } from 'http';
import { PeerServer } from 'peer';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import os from 'os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 9000;

const app = express();

// Static assets from the Vite build
app.use(express.static(join(__dirname, 'dist')));

// SPA fallback — must NOT intercept /peerjs (WebSocket upgrade handled by PeerServer)
app.get(/^(?!\/peerjs).*$/, (_req, res) => {
  res.sendFile(join(__dirname, 'dist', 'index.html'));
});

const httpServer = createServer(app);

// PeerJS signaling server mounted on the same HTTP server
PeerServer({
  server: httpServer,
  path: '/peerjs',
  allow_discovery: false,
});

httpServer.listen(PORT, '0.0.0.0', () => {
  const nets = os.networkInterfaces();
  console.log('\n✓ US is running on your local network\n');
  Object.values(nets).forEach(addrs => {
    addrs?.forEach(addr => {
      if (addr.family === 'IPv4' && !addr.internal) {
        console.log(`  http://${addr.address}:${PORT}`);
      }
    });
  });
  console.log(`  http://localhost:${PORT}`);
  console.log('\nShare any address above with devices on the same WiFi.\n');
});
