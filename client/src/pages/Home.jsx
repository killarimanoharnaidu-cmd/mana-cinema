import { useEffect, useState } from 'react';
import Header from '../components/Header.jsx';
import Footer from '../components/Footer.jsx';
import SearchBar from '../components/SearchBar.jsx';
import MovieCard from '../components/MovieCard.jsx';
import useMovieFeed from '../useMovieFeed.js';

const PAGE_SIZE = 12;

function GridSkeleton({ count = 8 }) {
  return (
    <div className="movie-grid" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div className="skeleton-card" key={index}>
          <div className="skeleton-poster" />
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 200);
    return () => clearTimeout(timer);
  }, [query]);

  const { movies, total, hasMore, state, error, loadingMore, loadMore } = useMovieFeed({
    query: debounced,
    pageSize: PAGE_SIZE,
  });

  return (
    <div className="page">
      <Header />
      <main className="container">
        <SearchBar
          value={query}
          onChange={setQuery}
          onClear={() => setQuery('')}
          autoFocus={false}
        />

        {debounced && state === 'ready' ? (
          <p className="result-line" role="status">
            {total} {total === 1 ? 'movie' : 'movies'} found for “{debounced}”
          </p>
        ) : null}

        {state === 'loading' ? <GridSkeleton /> : null}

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
            <h2>{debounced ? 'No movies found' : 'No movies published yet'}</h2>
            <p>
              {debounced
                ? `Nothing matches “${debounced}”. Try another movie title.`
                : 'Published Telugu movies will appear here as soon as the admin publishes them.'}
            </p>
            {debounced ? (
              <button type="button" className="btn btn-primary" onClick={() => setQuery('')}>
                Clear search
              </button>
            ) : null}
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
