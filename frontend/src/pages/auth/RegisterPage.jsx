import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import './AuthPages.css';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function evaluatePassword(password) {
  const rules = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
  };
  const score = Object.values(rules).filter(Boolean).length;
  let label = 'Enter password';
  let tone = '';

  if (password.length > 0) {
    if (score <= 2) {
      label = 'Weak';
      tone = 'is-weak';
    } else if (score === 3) {
      label = 'Fair';
      tone = 'is-fair';
    } else {
      label = 'Strong';
      tone = 'is-strong';
    }
  }

  return { rules, score, label, tone };
}

export function RegisterPage() {
  const { register, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const strength = useMemo(() => evaluatePassword(password), [password]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/profile', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  function validate() {
    const errors = {};
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      errors.fullName = 'Full name is required.';
    } else if (trimmedName.length < 2) {
      errors.fullName = 'Full name must be at least 2 characters.';
    }

    if (!trimmedEmail) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (strength.score < 4) {
      errors.password = 'Use at least 8 characters with uppercase, lowercase, and a number.';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Confirm your password.';
    } else if (confirmPassword !== password) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');
    setSuccessMessage('');

    if (!validate()) {
      return;
    }

    setSubmitting(true);
    try {
      const created = await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      });

      setSuccessMessage('Account created! Redirecting to sign in...');
      setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: { registeredEmail: created?.email || email.trim() },
        });
      }, 650);
    } catch (error) {
      if (error.details && error.details.length > 0) {
        setServerError(error.details.join(' '));
      } else {
        setServerError(error.message || 'Unable to register account. Please try again.');
      }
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
              <span className="rw-auth-aside__kicker">Get Started</span>
              <h2 className="rw-auth-aside__title">Built for efficient multi-stop delivery</h2>
              <p className="rw-auth-aside__desc">
                Create your RouteWise account to organize delivery stops and reduce wasted travel
                time, distance, and fuel costs.
              </p>

              <ul className="rw-auth-aside__list">
                <li>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Prioritize shortest routes, fastest arrival, or lower cost.</span>
                </li>
                <li>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Tailored planning for car, bike, and walking runs.</span>
                </li>
                <li>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Clear visit order breakdowns for every shift.</span>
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
              <h1>Create your account</h1>
              <p>Enter your details to get started with RouteWise.</p>
            </div>

            {successMessage && (
              <div className="rw-auth-alert rw-auth-alert--success" role="status">
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>{successMessage}</span>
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
                <label htmlFor="register-fullname" className="rw-field__label">
                  Full name
                </label>
                <div className="rw-field__control">
                  <User size={16} className="rw-field__icon" aria-hidden="true" />
                  <input
                    id="register-fullname"
                    type="text"
                    autoComplete="name"
                    className={`rw-field__input ${fieldErrors.fullName ? 'is-invalid' : ''}`}
                    placeholder="Alex Rivera"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (fieldErrors.fullName) {
                        setFieldErrors((prev) => ({ ...prev, fullName: '' }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    disabled={submitting}
                  />
                </div>
                {fieldErrors.fullName && (
                  <span className="rw-field__error">{fieldErrors.fullName}</span>
                )}
              </div>

              <div className="rw-field">
                <label htmlFor="register-email" className="rw-field__label">
                  Email address
                </label>
                <div className="rw-field__control">
                  <Mail size={16} className="rw-field__icon" aria-hidden="true" />
                  <input
                    id="register-email"
                    type="email"
                    autoComplete="email"
                    className={`rw-field__input ${fieldErrors.email ? 'is-invalid' : ''}`}
                    placeholder="alex@company.com"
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
                <label htmlFor="register-password" className="rw-field__label">
                  Password
                </label>
                <div className="rw-field__control">
                  <Lock size={16} className="rw-field__icon" aria-hidden="true" />
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className={`rw-field__input rw-field__input--password ${
                      fieldErrors.password ? 'is-invalid' : ''
                    }`}
                    placeholder="At least 8 characters"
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

                <div className="rw-strength">
                  <div className="rw-strength__bars" aria-hidden="true">
                    {[1, 2, 3, 4].map((index) => (
                      <span
                        key={index}
                        className={`rw-strength__bar ${
                          strength.score >= index ? strength.tone : ''
                        }`}
                      />
                    ))}
                  </div>
                  <div className="rw-strength__meta">
                    <span>Strength</span>
                    <strong>{strength.label}</strong>
                  </div>
                  <div className="rw-password-rules">
                    <span className={`rw-password-rule ${strength.rules.length ? 'is-met' : ''}`}>
                      <Check size={11} aria-hidden="true" />
                      8+ chars
                    </span>
                    <span className={`rw-password-rule ${strength.rules.upper ? 'is-met' : ''}`}>
                      <Check size={11} aria-hidden="true" />
                      Uppercase
                    </span>
                    <span className={`rw-password-rule ${strength.rules.lower ? 'is-met' : ''}`}>
                      <Check size={11} aria-hidden="true" />
                      Lowercase
                    </span>
                    <span className={`rw-password-rule ${strength.rules.digit ? 'is-met' : ''}`}>
                      <Check size={11} aria-hidden="true" />
                      Number
                    </span>
                  </div>
                </div>

                {fieldErrors.password && (
                  <span className="rw-field__error">{fieldErrors.password}</span>
                )}
              </div>

              <div className="rw-field">
                <label htmlFor="register-confirm-password" className="rw-field__label">
                  Confirm password
                </label>
                <div className="rw-field__control">
                  <Lock size={16} className="rw-field__icon" aria-hidden="true" />
                  <input
                    id="register-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className={`rw-field__input rw-field__input--password ${
                      fieldErrors.confirmPassword ? 'is-invalid' : ''
                    }`}
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (fieldErrors.confirmPassword) {
                        setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.confirmPassword)}
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="rw-field__toggle"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <span className="rw-field__error">{fieldErrors.confirmPassword}</span>
                )}
              </div>

              <button type="submit" className="btn btn-primary rw-auth-submit" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 size={16} className="rw-spin" aria-hidden="true" />
                    Creating account...
                  </>
                ) : (
                  <>
                    Create Account
                    <ArrowRight size={15} aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            <p className="rw-auth-switch">
              Already have an account? <Link to="/login">Sign in</Link>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
