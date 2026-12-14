import express from 'express';
import { createServer } from 'http';
import { PeerServer } from 'peer';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import os from 'os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 9000;

const app = express();

// Serve the Vite build
app.use(express.static(join(__dirname, 'dist')));

// SPA fallback — all non-asset routes serve index.html
app.get('*', (req, res) => {
  res.sendFile(join(__dirname, 'dist', 'index.html'));
});

const httpServer = createServer(app);

// Mount PeerJS signaling on /peerjs
const peerServer = PeerServer({
  server: httpServer,
  path: '/peerjs',
  allow_discovery: false,
});

peerServer.on('connection', (client) => {
  console.log(`[peer] connected: ${client.getId()}`);
});
peerServer.on('disconnect', (client) => {
  console.log(`[peer] disconnected: ${client.getId()}`);
});

httpServer.listen(PORT, '0.0.0.0', () => {
  // Print all LAN addresses so you can share the URL with other devices
  const nets = os.networkInterfaces();
  console.log(`\n✓ US is running on your local network\n`);
  Object.values(nets).forEach(addrs => {
    addrs?.forEach(addr => {
      if (addr.family === 'IPv4' && !addr.internal) {
        console.log(`  http://${addr.address}:${PORT}`);
      }
    });
  });
  console.log(`  http://localhost:${PORT}`);
  console.log(`\nOpen any of the above URLs on devices connected to the same WiFi.\n`);
});
