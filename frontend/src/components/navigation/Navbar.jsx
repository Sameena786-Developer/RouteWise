import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, User, X } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import './Navbar.css';

export function Navbar({ activePanel, onOpenPanel }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  function handleSectionNav(panelKey) {
    setMobileOpen(false);
    if (location.pathname !== '/') {
      navigate(panelKey === 'home' ? '/' : `/?panel=${panelKey}`);
      return;
    }
    if (onOpenPanel) {
      onOpenPanel(panelKey === 'home' ? null : panelKey);
    }
  }

  async function handleLogout() {
    setMobileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <header className="rw-navbar">
      <div className="container rw-navbar__inner">
        <Link
          to="/"
          className="rw-navbar__brand"
          aria-label="RouteWise Home"
          onClick={() => onOpenPanel && onOpenPanel(null)}
        >
          <BrandLogo variant="dark" />
        </Link>

        <nav className="rw-navbar__links" aria-label="Primary navigation">
          <button
            type="button"
            className={`rw-navbar__link ${location.pathname === '/' && !activePanel ? 'is-active' : ''}`}
            onClick={() => handleSectionNav('home')}
          >
            Home
          </button>
          <button
            type="button"
            className={`rw-navbar__link ${activePanel === 'features' ? 'is-active' : ''}`}
            onClick={() => handleSectionNav('features')}
          >
            Features
          </button>
          <button
            type="button"
            className={`rw-navbar__link ${activePanel === 'about' ? 'is-active' : ''}`}
            onClick={() => handleSectionNav('about')}
          >
            About
          </button>
          {isAuthenticated && (
            <>
              <Link
                to="/planner"
                className={`rw-navbar__link ${location.pathname === '/planner' ? 'is-active' : ''}`}
              >
                Plan route
              </Link>
              <Link
                to="/assistant"
                className={`rw-navbar__link ${location.pathname === '/assistant' ? 'is-active' : ''}`}
              >
                Assistant
              </Link>
              <Link
                to="/trips"
                className={`rw-navbar__link ${location.pathname.startsWith('/trips') ? 'is-active' : ''}`}
              >
                My trips
              </Link>
            </>
          )}
        </nav>

        <div className="rw-navbar__actions">
          {isAuthenticated ? (
            <>
              <Link to="/profile" className="btn btn-ghost rw-navbar__profile">
                <User size={15} aria-hidden="true" />
                <span>{user?.fullName || 'Profile'}</span>
              </Link>
              <button
                type="button"
                className="btn btn-secondary rw-navbar__cta"
                onClick={handleLogout}
              >
                <LogOut size={14} aria-hidden="true" />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost rw-navbar__login">
                Login
              </Link>
              <Link to="/register" className="btn btn-primary rw-navbar__cta">
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="rw-navbar__toggle"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="rw-mobile-menu"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {mobileOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {mobileOpen && (
        <div id="rw-mobile-menu" className="rw-mobile-menu">
          <div className="container rw-mobile-menu__inner">
            <nav className="rw-mobile-menu__links" aria-label="Mobile navigation">
              <button
                type="button"
                className="rw-mobile-menu__link"
                onClick={() => handleSectionNav('home')}
              >
                Home
              </button>
              <button
                type="button"
                className="rw-mobile-menu__link"
                onClick={() => handleSectionNav('features')}
              >
                Features
              </button>
              <button
                type="button"
                className="rw-mobile-menu__link"
                onClick={() => handleSectionNav('about')}
              >
                About
              </button>
              {isAuthenticated && (
                <>
                  <Link to="/planner" className="rw-mobile-menu__link">
                    Plan route
                  </Link>
                  <Link to="/assistant" className="rw-mobile-menu__link">
                    Assistant
                  </Link>
                  <Link to="/trips" className="rw-mobile-menu__link">
                    My trips
                  </Link>
                </>
              )}
            </nav>
            <div className="rw-mobile-menu__actions">
              {isAuthenticated ? (
                <>
                  <Link to="/profile" className="btn btn-secondary">
                    <User size={15} aria-hidden="true" />
                    {user?.fullName || 'Profile'}
                  </Link>
                  <button type="button" className="btn btn-navy" onClick={handleLogout}>
                    <LogOut size={15} aria-hidden="true" />
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn-secondary">
                    Login
                  </Link>
                  <Link to="/register" className="btn btn-primary">
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
