import { Link, NavLink } from 'react-router-dom';

export default function Header() {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="brand" aria-label="MANA TELUGU CINEMA home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
          <span className="brand-text">
            <span className="brand-accent">MANA</span> TELUGU CINEMA
          </span>
        </Link>

        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/" end className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}>
            HOME
          </NavLink>
          <NavLink
            to="/movies"
            className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
          >
            TELUGU MOVIES
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
