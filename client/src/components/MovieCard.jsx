import { Link } from 'react-router-dom';

export default function MovieCard({ movie }) {
  const meta = [movie.releaseYear, movie.language].filter(Boolean).join(' • ');
  const initials = movie.title
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

  return (
    <Link to={`/movie/${movie.id}`} className="movie-card">
      <div className="poster-frame">
        {movie.posterUrl ? (
          <img
            className="poster-img"
            src={movie.posterUrl}
            alt={`${movie.title} poster`}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="poster-placeholder" aria-hidden="true">
            {initials || 'MTC'}
          </div>
        )}
        <span className="poster-overlay">
          <span className="poster-play" aria-hidden="true">
            ▶
          </span>
        </span>
      </div>
      <h3 className="movie-card-title" title={movie.title}>
        {movie.title}
      </h3>
      <p className="movie-card-meta">{meta || 'Telugu'}</p>
    </Link>
  );
}
