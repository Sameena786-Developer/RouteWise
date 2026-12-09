import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './AuthPages.css';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const registeredEmail = location.state?.registeredEmail || '';
  const redirectTarget = location.state?.from || '/profile';

  const [email, setEmail] = useState(registeredEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTarget, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTarget]);

  function validate() {
    const errors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    if (!validate()) {
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      setServerError(error.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rw-auth-page">
      <div className="container">
        <div className="rw-auth-shell animate-enter">
          <aside className="rw-auth-aside">
            <div>
              <span className="rw-auth-aside__kicker">RouteWise Workspace</span>
              <h2 className="rw-auth-aside__title">Sign in to manage your delivery routes</h2>
              <p className="rw-auth-aside__desc">
                Access your RouteWise account to organize multi-stop runs and keep your transport
                preferences ready.
              </p>

              <ul className="rw-auth-aside__list">
                <li>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Sequence multiple destinations from one origin.</span>
                </li>
                <li>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Optimize by distance, travel time, or estimated cost.</span>
                </li>
                <li>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Switch across car, bike, and walking profiles.</span>
                </li>
              </ul>
            </div>

            <div className="rw-auth-aside__route">
              <Compass size={15} aria-hidden="true" />
              <span>Plan Smarter. Deliver Faster.</span>
            </div>
          </aside>

          <div className="rw-auth-form-wrap">
            <div className="rw-auth-header">
              <h1>Welcome back</h1>
              <p>Enter your email and password to sign in to RouteWise.</p>
            </div>

            {registeredEmail && !serverError && (
              <div className="rw-auth-alert rw-auth-alert--success" role="status">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Account created successfully. Sign in below to continue.</span>
              </div>
            )}

            {serverError && (
              <div className="rw-auth-alert rw-auth-alert--error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{serverError}</span>
              </div>
            )}

            <form className="rw-auth-form" onSubmit={handleSubmit} noValidate>
              <div className="rw-field">
                <label htmlFor="login-email" className="rw-field__label">
                  Email address
                </label>
                <div className="rw-field__control">
                  <Mail size={16} className="rw-field__icon" aria-hidden="true" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    className={`rw-field__input ${fieldErrors.email ? 'is-invalid' : ''}`}
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: '' }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.email)}
                    disabled={submitting}
                  />
                </div>
                {fieldErrors.email && <span className="rw-field__error">{fieldErrors.email}</span>}
              </div>

              <div className="rw-field">
                <label htmlFor="login-password" className="rw-field__label">
                  Password
                </label>
                <div className="rw-field__control">
                  <Lock size={16} className="rw-field__icon" aria-hidden="true" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className={`rw-field__input rw-field__input--password ${
                      fieldErrors.password ? 'is-invalid' : ''
                    }`}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: '' }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.password)}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="rw-field__toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <span className="rw-field__error">{fieldErrors.password}</span>
                )}
              </div>

              <button type="submit" className="btn btn-primary rw-auth-submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 size={16} className="rw-spin" aria-hidden="true" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In
                    <ArrowRight size={15} aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            <p className="rw-auth-switch">
              New to RouteWise? <Link to="/register">Create an account</Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
