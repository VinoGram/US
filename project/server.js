import express from 'express';
import { createServer } from 'http';
import { PeerServer } from 'peer';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import os from 'os';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 9000;
const TMDB_KEY = process.env.TMDB_API_KEY ?? '';
const TMDB = 'https://api.themoviedb.org/3';

const app = express();

// ── TMDB proxy with 10-min in-memory cache ────────────────────────────────
const cache = new Map();
const CACHE_TTL = 10 * 60 * 1000;

async function tmdb(path) {
  const cached = cache.get(path);
  if (cached && Date.now() - cached.ts < CACHE_TTL) return cached.data;
  const res = await fetch(`${TMDB}${path}?api_key=${TMDB_KEY}&language=en-US`);
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  const data = await res.json();
  cache.set(path, { data, ts: Date.now() });
  return data;
}

app.get('/api/movies/trending',  async (_req, res) => { try { res.json(await tmdb('/trending/movie/week')); } catch { res.status(502).json({ error: 'upstream' }); } });
app.get('/api/movies/popular',   async (_req, res) => { try { res.json(await tmdb('/movie/popular'));          } catch { res.status(502).json({ error: 'upstream' }); } });
app.get('/api/movies/top-rated', async (_req, res) => { try { res.json(await tmdb('/movie/top_rated'));        } catch { res.status(502).json({ error: 'upstream' }); } });
app.get('/api/movies/:id', async (req, res) => {
  try {
    const path = `/movie/${req.params.id}`;
    const cached = cache.get(path);
    if (cached && Date.now() - cached.ts < CACHE_TTL) { res.json(cached.data); return; }
    const r = await fetch(`${TMDB}${path}?api_key=${TMDB_KEY}&language=en-US&append_to_response=videos`);
    if (!r.ok) throw new Error();
    const data = await r.json();
    cache.set(path, { data, ts: Date.now() });
    res.json(data);
  } catch { res.status(502).json({ error: 'upstream' }); }
});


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
