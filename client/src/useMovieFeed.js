import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/** Loads published movies with paging so the grid can offer "Load More". */
export default function useMovieFeed({ query = '', pageSize = 12 } = {}) {
  const [movies, setMovies] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    const id = requestId.current + 1;
    requestId.current = id;
    setState('loading');
    setError('');
    api
      .listMovies({ q: query, page: 1, limit: pageSize })
      .then((data) => {
        if (requestId.current !== id) return;
        setMovies(data.movies);
        setTotal(data.total);
        setPage(1);
        setHasMore(data.hasMore);
        setState('ready');
      })
      .catch((err) => {
        if (requestId.current !== id) return;
        setError(err.message);
        setState('error');
      });
  }, [query, pageSize]);

  const loadMore = useCallback(async () => {
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const data = await api.listMovies({ q: query, page: nextPage, limit: pageSize });
      setMovies((prev) => [...prev, ...data.movies]);
      setPage(nextPage);
      setHasMore(data.hasMore);
      setTotal(data.total);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMore(false);
    }
  }, [page, query, pageSize]);

  return { movies, total, hasMore, state, error, loadingMore, loadMore };
}
