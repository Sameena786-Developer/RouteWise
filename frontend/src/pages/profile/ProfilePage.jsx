import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Calendar, CheckCircle2, Home, LogOut, Mail, RefreshCw, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './ProfilePage.css';

export function ProfilePage() {
  const { user, logout, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await refreshUser();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <section className="rw-profile-page">
      <div className="container">
        <div className="rw-profile-card animate-enter">
          <div className="rw-profile-card__top">
            <div className="rw-profile-identity">
              <div className="rw-profile-avatar" aria-hidden="true">
                {user?.fullName?.charAt(0)?.toUpperCase() || 'R'}
              </div>
              <div>
                <span className="rw-profile-badge">
                  <CheckCircle2 size={12} aria-hidden="true" />
                  Signed In
                </span>
                <h1 className="rw-profile-name">{user?.fullName}</h1>
                <p className="rw-profile-email">
                  <Mail size={14} aria-hidden="true" />
                  {user?.email}
                </p>
              </div>
            </div>

            <div className="rw-profile-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleRefresh}
                disabled={refreshing}
              >
                <RefreshCw size={14} className={refreshing ? 'rw-spin' : ''} aria-hidden="true" />
                Refresh
              </button>
              <button type="button" className="btn btn-navy" onClick={handleLogout}>
                <LogOut size={14} aria-hidden="true" />
                Logout
              </button>
            </div>
          </div>

          <div className="rw-profile-grid">
            <div className="rw-profile-item">
              <span className="rw-profile-item__label">
                <User size={13} aria-hidden="true" />
                Account Name
              </span>
              <strong className="rw-profile-item__value">{user?.fullName}</strong>
            </div>

            <div className="rw-profile-item">
              <span className="rw-profile-item__label">
                <Mail size={13} aria-hidden="true" />
                Email Address
              </span>
              <strong className="rw-profile-item__value">{user?.email}</strong>
            </div>

            <div className="rw-profile-item">
              <span className="rw-profile-item__label">
                <Calendar size={13} aria-hidden="true" />
                Member Since
              </span>
              <strong className="rw-profile-item__value">
                {user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}
              </strong>
            </div>
          </div>

          <div className="rw-profile-footer">
            <Link to="/" className="btn btn-ghost">
              <Home size={14} aria-hidden="true" />
              Back to Home
            </Link>
            <Link to="/planner-preview" className="btn btn-primary">
              Route Planner Preview
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
