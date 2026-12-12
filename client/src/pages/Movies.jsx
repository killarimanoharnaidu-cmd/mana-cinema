import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import MovieCard from '../components/MovieCard.jsx';
import useMovieFeed from '../useMovieFeed.js';

const PAGE_SIZE = 18;

export default function Movies() {
  const { movies, total, hasMore, state, error, loadingMore, loadMore } = useMovieFeed({
    query: '',
    pageSize: PAGE_SIZE,
  });

  return (
    <div className="page">
      <Header />
      <main className="container">
        <div className="section-head">
          <h1 className="section-title">TELUGU MOVIES</h1>
          {state === 'ready' && total > 0 ? (
            <span className="section-count">
              {total} {total === 1 ? 'movie' : 'movies'}
            </span>
          ) : null}
        </div>

        {state === 'loading' ? (
          <div className="movie-grid" aria-hidden="true">
            {Array.from({ length: 9 }).map((_, index) => (
              <div className="skeleton-card" key={index}>
                <div className="skeleton-poster" />
                <div className="skeleton-line" />
                <div className="skeleton-line short" />
              </div>
            ))}
          </div>
        ) : null}

        {state === 'error' ? (
          <div className="state-card">
            <h2>Could not load movies</h2>
            <p>{error}</p>
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        ) : null}

        {state === 'ready' && movies.length === 0 ? (
          <div className="state-card">
            <span className="state-icon" aria-hidden="true">
              🎬
            </span>
            <h2>No movies published yet</h2>
            <p>Published Telugu movies will appear here as soon as the admin publishes them.</p>
          </div>
        ) : null}

        {state === 'ready' && movies.length > 0 ? (
          <>
            <div className="movie-grid">
              {movies.map((movie) => (
                <MovieCard key={movie.id} movie={movie} />
              ))}
            </div>
            {hasMore ? (
              <div className="load-more-wrap">
                <button
                  type="button"
                  className="btn btn-ghost load-more"
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Loading…' : 'Load More'}
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}
