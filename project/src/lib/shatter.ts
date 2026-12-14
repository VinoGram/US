import { gsap } from 'gsap';

interface Point { x: number; y: number; }

// Generate a set of irregular Voronoi-like polygons that tile a rectangle.
// We use a relaxed random seed grid + clipping to keep it simple and dependency-free.
function generateShards(w: number, h: number, count = 18): Point[][] {
  // Seed points — slightly randomised grid
  const cols = Math.ceil(Math.sqrt(count * (w / h)));
  const rows = Math.ceil(count / cols);
  const seeds: Point[] = [];

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const jx = (Math.random() - 0.5) * (w / cols) * 0.7;
      const jy = (Math.random() - 0.5) * (h / rows) * 0.7;
      seeds.push({
        x: Math.max(0, Math.min(w, (c / cols) * w + jx)),
        y: Math.max(0, Math.min(h, (r / rows) * h + jy)),
      });
    }
  }

  // For each seed, build a convex polygon by finding the region closer to it
  // than any other seed — approximated by sampling a fine grid.
  const cellSize = 4; // px per sample
  const assignment: number[] = new Array((Math.ceil(w / cellSize) + 1) * (Math.ceil(h / cellSize) + 1)).fill(-1);
  const gw = Math.ceil(w / cellSize) + 1;

  for (let py = 0; py * cellSize <= h; py++) {
    for (let px = 0; px * cellSize <= w; px++) {
      const wx = px * cellSize;
      const wy = py * cellSize;
      let best = -1, bestD = Infinity;
      for (let i = 0; i < seeds.length; i++) {
        const dx = seeds[i].x - wx, dy = seeds[i].y - wy;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
      assignment[py * gw + px] = best;
    }
  }

  // Collect boundary pixels per seed → convex hull
  const pointsPerSeed: Map<number, Point[]> = new Map();
  for (let py = 0; py * cellSize <= h; py++) {
    for (let px = 0; px * cellSize <= w; px++) {
      const id = assignment[py * gw + px];
      if (!pointsPerSeed.has(id)) pointsPerSeed.set(id, []);
      pointsPerSeed.get(id)!.push({ x: px * cellSize, y: py * cellSize });
    }
  }

  const shards: Point[][] = [];
  pointsPerSeed.forEach(pts => {
    if (pts.length < 3) return;
    shards.push(convexHull(pts));
  });
  return shards;
}

function convexHull(points: Point[]): Point[] {
  const pts = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0)
      lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0)
      upper.pop();
    upper.push(p);
  }
  upper.pop(); lower.pop();
  return [...lower, ...upper];
}

function centroid(pts: Point[]): Point {
  const x = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const y = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return { x, y };
}

function polygonToClipPath(pts: Point[]): string {
  return 'polygon(' + pts.map(p => `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`).join(', ') + ')';
}

export function shatter(cardEl: HTMLElement, onComplete: () => void) {
  const rect = cardEl.getBoundingClientRect();
  const { left, top, width: w, height: h } = rect;

  // Container that sits exactly over the card
  const container = document.createElement('div');
  Object.assign(container.style, {
    position: 'fixed',
    left: `${left}px`,
    top: `${top}px`,
    width: `${w}px`,
    height: `${h}px`,
    pointerEvents: 'none',
    zIndex: '9999',
    overflow: 'visible',
  });
  document.body.appendChild(container);

  // Hide the real card immediately
  cardEl.style.visibility = 'hidden';

  const shards = generateShards(w, h, 20);
  const cardBg = getComputedStyle(cardEl).background;
  const cardBorder = getComputedStyle(cardEl).boxShadow;

  const shardEls: HTMLElement[] = shards.map(pts => {
    const el = document.createElement('div');
    Object.assign(el.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: `${w}px`,
      height: `${h}px`,
      background: cardBg,
      boxShadow: cardBorder,
      clipPath: polygonToClipPath(pts),
      willChange: 'transform, opacity',
      borderRadius: '28px',
    });
    container.appendChild(el);
    return el;
  });

  // Flash burst at impact
  const flash = document.createElement('div');
  Object.assign(flash.style, {
    position: 'absolute',
    left: '50%', top: '50%',
    transform: 'translate(-50%, -50%)',
    width: `${Math.max(w, h) * 2}px`,
    height: `${Math.max(w, h) * 2}px`,
    borderRadius: '50%',
    background: 'radial-gradient(circle, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 65%)',
    pointerEvents: 'none',
    animation: 'shard-flash 0.35s ease-out forwards',
  });
  container.appendChild(flash);

  // Animate each shard outward from its centroid
  const cx = w / 2, cy = h / 2;
  const tl = gsap.timeline({
    onComplete: () => {
      container.remove();
      cardEl.style.visibility = '';
      onComplete();
    },
  });

  shardEls.forEach((el, i) => {
    const pts = shards[i];
    const c = centroid(pts);
    const dx = (c.x - cx) * (1.8 + Math.random() * 2.5);
    const dy = (c.y - cy) * (1.8 + Math.random() * 2.5) + (Math.random() - 0.3) * 180;
    const rot = (Math.random() - 0.5) * 140;

    tl.to(el, {
      x: dx,
      y: dy,
      rotation: rot,
      opacity: 0,
      scale: 0.6 + Math.random() * 0.5,
      duration: 0.55 + Math.random() * 0.2,
      ease: 'power2.in',
    }, Math.random() * 0.08); // slight stagger
  });
}
