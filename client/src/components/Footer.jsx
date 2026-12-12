import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <p>
          <span className="brand-accent">MANA</span> TELUGU CINEMA
        </p>
        <p className="footer-note">Streaming only authorised Telugu movie content.</p>
        <Link to="/admin/login" className="footer-admin-link">
          Admin
        </Link>
      </div>
    </footer>
  );
}
