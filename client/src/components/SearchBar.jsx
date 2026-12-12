import { useEffect, useRef } from 'react';

export default function SearchBar({ value, onChange, onClear, autoFocus = false }) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  return (
    <div className="search-wrap">
      <div className="search-bar">
        <span className="search-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.2-3.2" strokeLinecap="round" />
          </svg>
        </span>
        <input
          ref={inputRef}
          type="search"
          className="search-input"
          placeholder="Search movies here..."
          aria-label="Search movies by title"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete="off"
          spellCheck="false"
        />
        {value ? (
          <button type="button" className="search-clear" onClick={onClear} aria-label="Clear search">
            ✕
          </button>
        ) : null}
      </div>
    </div>
  );
}
