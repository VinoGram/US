import { useEffect, useState } from 'react';
import { type Movie } from './MovieCard';

interface Detail extends Movie {
  genres?: { id: number; name: string }[];
  runtime?: number;
  videos?: { results: { key: string; site: string; type: string }[] };
}

interface Props {
  movie: Movie;
  onClose: () => void;
}

export default function MovieModal({ movie, onClose }: Props) {
  const [detail, setDetail] = useState<Detail | null>(null);

  useEffect(() => {
    fetch(`/api/movies/${movie.id}`)
      .then(r => r.json())
      .then(setDetail)
      .catch(() => setDetail(movie as Detail));

    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [movie.id]);

  const d = detail ?? movie as Detail;
  const trailer = d.videos?.results.find(v => v.site === 'YouTube' && v.type === 'Trailer');
  const year = d.release_date?.slice(0, 4) ?? '—';
  const runtime = d.runtime ? `${Math.floor(d.runtime / 60)}h ${d.runtime % 60}m` : null;
  const poster = d.poster_path ? `https://image.tmdb.org/t/p/w342${d.poster_path}` : null;

  return (
    <div style={mm.overlay} onClick={onClose} role="dialog" aria-modal aria-label={d.title}>
      <div style={mm.modal} onClick={e => e.stopPropagation()}>
        <button style={mm.closeBtn} onClick={onClose} aria-label="Close">✕</button>

        {trailer ? (
          <div style={mm.trailerWrap}>
            <iframe
              src={`https://www.youtube.com/embed/${trailer.key}?autoplay=1&mute=1`}
              style={mm.iframe}
              allow="autoplay; encrypted-media"
              allowFullScreen
              title={`${d.title} trailer`}
            />
          </div>
        ) : poster ? (
          <img src={poster} alt={d.title} style={mm.posterFull} />
        ) : null}

        <div style={mm.body}>
          <h2 style={mm.title}>{d.title}</h2>
          <div style={mm.meta}>
            <span style={mm.metaChip}>{year}</span>
            {runtime && <span style={mm.metaChip}>{runtime}</span>}
            {d.vote_average ? <span style={mm.metaChip}>⭐ {d.vote_average.toFixed(1)}</span> : null}
          </div>
          {d.genres && (
            <div style={mm.genres}>
              {d.genres.map(g => <span key={g.id} style={mm.genre}>{g.name}</span>)}
            </div>
          )}
          {d.overview && <p style={mm.overview}>{d.overview}</p>}
        </div>
      </div>
    </div>
  );
}

const mm: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed', inset: 0, zIndex: 100,
    background: 'rgba(10,0,5,0.85)',
    backdropFilter: 'blur(8px)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: 16,
    animation: 'fade-in 0.2s ease both',
  },
  modal: {
    position: 'relative',
    width: '100%', maxWidth: 560,
    maxHeight: '90dvh',
    overflowY: 'auto',
    background: 'rgba(255,255,255,0.07)',
    backdropFilter: 'blur(28px) saturate(180%)',
    WebkitBackdropFilter: 'blur(28px) saturate(180%)',
    border: '1px solid rgba(255,255,255,0.14)',
    borderRadius: 20,
    boxShadow: '0 8px 32px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.12)',
    animation: 'fade-in 0.25s ease both',
  },
  closeBtn: {
    position: 'absolute', top: 12, right: 12, zIndex: 2,
    background: 'rgba(155,17,30,0.7)', border: 'none',
    color: '#FFFFF0', width: 30, height: 30, borderRadius: '50%',
    fontSize: 13, cursor: 'pointer', display: 'flex',
    alignItems: 'center', justifyContent: 'center',
  },
  trailerWrap: {
    width: '100%', aspectRatio: '16/9',
    borderRadius: '20px 20px 0 0', overflow: 'hidden',
    background: '#000',
  },
  iframe: { width: '100%', height: '100%', border: 'none', display: 'block' },
  posterFull: {
    width: '100%', maxHeight: 280,
    objectFit: 'cover',
    borderRadius: '20px 20px 0 0',
    display: 'block',
  },
  body: { padding: '20px 24px 24px' },
  title: {
    margin: '0 0 10px',
    fontSize: 20, fontWeight: 800,
    color: '#FFFFF0', lineHeight: 1.2,
  },
  meta: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 },
  metaChip: {
    fontSize: 11, fontWeight: 600,
    color: 'rgba(255,255,240,0.6)',
    background: 'rgba(255,255,255,0.07)',
    border: '1px solid rgba(255,255,255,0.1)',
    padding: '3px 8px', borderRadius: 6,
  },
  genres: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 },
  genre: {
    fontSize: 10, fontWeight: 700,
    color: '#9B111E',
    background: 'rgba(155,17,30,0.15)',
    border: '1px solid rgba(155,17,30,0.3)',
    padding: '2px 8px', borderRadius: 20,
    letterSpacing: '0.05em', textTransform: 'uppercase',
  },
  overview: {
    margin: 0, fontSize: 13, lineHeight: 1.65,
    color: 'rgba(255,255,240,0.65)',
  },
};
