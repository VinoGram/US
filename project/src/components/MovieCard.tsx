import { useState } from 'react';

export interface Movie {
  id: number;
  title: string;
  poster_path: string | null;
  release_date: string;
  vote_average: number;
  overview: string;
  genre_ids?: number[];
}

interface Props {
  movie: Movie;
  onClick: (movie: Movie) => void;
  animDelay?: number;
}

export default function MovieCard({ movie, onClick, animDelay = 0 }: Props) {
  const [imgLoaded, setImgLoaded] = useState(false);
  const year = movie.release_date?.slice(0, 4) ?? '—';
  const rating = movie.vote_average ? movie.vote_average.toFixed(1) : '—';
  const poster = movie.poster_path
    ? `https://image.tmdb.org/t/p/w342${movie.poster_path}`
    : null;

  return (
    <button
      onClick={() => onClick(movie)}
      className="movie-card"
      style={{
        ...mc.card,
        animation: `fade-in 0.4s ease both`,
        animationDelay: `${animDelay}ms`,
      }}
      aria-label={`${movie.title}, ${year}, rated ${rating}`}
    >
      <div style={mc.posterWrap}>
        {!imgLoaded && <div style={mc.skeleton} aria-hidden />}
        {poster ? (
          <img
            src={poster}
            alt={movie.title}
            loading="lazy"
            onLoad={() => setImgLoaded(true)}
            style={{ ...mc.poster, opacity: imgLoaded ? 1 : 0 }}
          />
        ) : (
          <div style={mc.noPoster}>🎬</div>
        )}
        <div style={mc.ratingBadge}>{rating}</div>
      </div>
      <div style={mc.info}>
        <p style={mc.title}>{movie.title}</p>
        <p style={mc.year}>{year}</p>
      </div>
    </button>
  );
}

const mc: Record<string, React.CSSProperties> = {
  card: {
    width: 130,
    flexShrink: 0,
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 12,
    overflow: 'hidden',
    cursor: 'pointer',
    padding: 0,
    textAlign: 'left',
    transition: 'transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease',
  },
  posterWrap: {
    position: 'relative',
    width: '100%',
    aspectRatio: '2/3',
    background: 'rgba(155,17,30,0.15)',
    overflow: 'hidden',
  },
  skeleton: {
    position: 'absolute', inset: 0,
    background: 'linear-gradient(90deg, rgba(255,255,255,0.04) 25%, rgba(255,255,255,0.09) 50%, rgba(255,255,255,0.04) 75%)',
    backgroundSize: '200% 100%',
    animation: 'glass-shimmer 1.4s infinite',
  },
  poster: {
    width: '100%', height: '100%',
    objectFit: 'cover',
    display: 'block',
    transition: 'opacity 0.3s ease',
  },
  noPoster: {
    width: '100%', height: '100%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 32,
  },
  ratingBadge: {
    position: 'absolute', top: 6, right: 6,
    background: 'rgba(155,17,30,0.9)',
    color: '#FFFFF0',
    fontSize: 10, fontWeight: 700,
    padding: '2px 6px', borderRadius: 6,
    backdropFilter: 'blur(4px)',
  },
  info: { padding: '8px 10px 10px' },
  title: {
    margin: 0, fontSize: 11, fontWeight: 600,
    color: '#FFFFF0',
    overflow: 'hidden', textOverflow: 'ellipsis',
    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
    lineHeight: 1.35,
  },
  year: {
    margin: '4px 0 0', fontSize: 10,
    color: 'rgba(255,255,240,0.4)',
  },
};
