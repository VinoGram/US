import { useState, useEffect } from 'react';
import MovieCard, { type Movie } from './MovieCard';

interface Props {
  title: string;
  endpoint: string;
  onCardClick: (movie: Movie) => void;
}

export default function MovieRow({ title, endpoint, onCardClick }: Props) {
  const [movies, setMovies] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = () => {
    setLoading(true);
    setError(false);
    fetch(endpoint)
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(d => { setMovies(d.results ?? []); setLoading(false); })
      .catch(() => { setError(true); setLoading(false); });
  };

  useEffect(() => { load(); }, [endpoint]);

  return (
    <div style={mr.section}>
      <h3 style={mr.heading}>{title}</h3>
      {error ? (
        <div style={mr.errorRow}>
          <span style={mr.errorText}>Failed to load</span>
          <button style={mr.retryBtn} onClick={load}>Retry</button>
        </div>
      ) : (
        <div style={mr.grid}>
          {loading
            ? Array.from({ length: 6 }).map((_, i) => <div key={i} style={mr.skeletonCard} aria-hidden />)
            : movies.slice(0, 12).map((m, i) => (
                <MovieCard key={m.id} movie={m} onClick={onCardClick} animDelay={i * 40} />
              ))
          }
        </div>
      )}
    </div>
  );
}

const mr: Record<string, React.CSSProperties> = {
  section: { marginBottom: 28 },
  heading: {
    margin: '0 0 12px',
    fontSize: 11, fontWeight: 700,
    color: '#9B111E',
    letterSpacing: '0.1em', textTransform: 'uppercase',
  },
  grid: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 10,
  },
  skeletonCard: {
    width: 130,
    aspectRatio: '2/3',
    borderRadius: 12,
    background: 'linear-gradient(90deg, rgba(255,255,255,0.04) 25%, rgba(255,255,255,0.08) 50%, rgba(255,255,255,0.04) 75%)',
    backgroundSize: '200% 100%',
    animation: 'glass-shimmer 1.4s infinite',
    flexShrink: 0,
  },
  errorRow: { display: 'flex', alignItems: 'center', gap: 10 },
  errorText: { fontSize: 12, color: 'rgba(255,255,240,0.4)' },
  retryBtn: {
    background: 'none', border: '1px solid rgba(155,17,30,0.5)',
    color: '#9B111E', fontSize: 11, fontWeight: 700,
    padding: '4px 10px', borderRadius: 6, cursor: 'pointer',
    letterSpacing: '0.05em',
  },
};
