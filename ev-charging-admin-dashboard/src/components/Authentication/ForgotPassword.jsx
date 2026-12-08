import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Zap,
} from 'lucide-react';

import { API_BASE_URL, describeError } from '../Authentication/AuthContext';
import Background from '../../assets/forgot.jpg';

const ENDPOINTS = {
  forgot: `${API_BASE_URL}/api/v1/auth/password/forgot`,
  reset: `${API_BASE_URL}/api/v1/auth/password/reset`,
};

const OTP_LENGTH = 6;
const MIN_PASSWORD_LENGTH = 8;

const readBody = async (response) => {
  try {
    return await response.json();
  } catch {
    return null;
  }
};

const secondsUntil = (isoString) => {
  if (!isoString) return 0;
  const target = new Date(isoString).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.max(0, Math.ceil((target - Date.now()) / 1000));
};

const formatClock = (totalSeconds) => {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

const Notice = ({ tone = 'error', children }) => {
  if (!children) return null;

  const tones = {
    error: 'border-rose-200 bg-rose-50 text-rose-700',
    info: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  };

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2 rounded-lg border px-3.5 py-3 text-sm ${tones[tone]}`}
    >
      {tone === 'error' ? (
        <AlertCircle size={16} className="mt-0.5 shrink-0" />
      ) : (
        <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
      )}
      <span>{String(children)}</span>
    </div>
  );
};

const PasswordField = ({ id, label, value, onChange, placeholder, hint }) => {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-11 text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          required
        />
        <button
          type="button"
          onClick={() => setVisible((previous) => !previous)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
};

const ForgotPassword = () => {
  const navigate = useNavigate();

  const [step, setStep] = useState('email'); // 'email' | 'reset' | 'done'

  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);

  const [challenge, setChallenge] = useState(null);
  const [manualChallengeId, setManualChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [expiresIn, setExpiresIn] = useState(0);

  /* The expiry shown here comes from the server response, never a
     hardcoded ten minutes. */
  useEffect(() => {
    if (!challenge?.expiresAt) return undefined;

    const tick = () => setExpiresIn(secondsUntil(challenge.expiresAt));
    tick();

    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [challenge]);

  const requestCode = async (event) => {
    event?.preventDefault();
    setError('');
    setNotice('');

    const cleanEmail = email.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setSending(true);

    try {
      const response = await fetch(ENDPOINTS.forgot, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const body = await readBody(response);

      if (!response.ok) {
        setError(describeError(response.status, body, 'Could not send the code.'));
        return;
      }

      setChallenge({
        challengeId: body?.challenge_id || '',
        expiresAt: body?.expires_at || null,
      });
      setCode('');
      setManualChallengeId('');
      setStep('reset');
      setNotice('If that address has an account, a code is on its way.');
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  const resetPassword = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');

    const challengeId = challenge?.challengeId || manualChallengeId.trim();

    if (!challengeId) {
      setError('Enter the reference ID from the email.');
      return;
    }

    if (code.length !== OTP_LENGTH) {
      setError('The code is six digits.');
      return;
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Both passwords must match.');
      return;
    }

    setResetting(true);

    try {
      const response = await fetch(ENDPOINTS.reset, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          challenge_id: challengeId,
          code,
          new_password: newPassword,
        }),
      });

      const body = await readBody(response);

      if (!response.ok) {
        setError(
          describeError(response.status, body, 'Could not reset the password.'),
        );
        return;
      }

      setStep('done');
      setNewPassword('');
      setConfirmPassword('');
      setCode('');

      setTimeout(() => navigate('/signin', { replace: true }), 2500);
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-white">
      <div className="relative hidden min-h-screen lg:flex lg:w-[45%]">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${Background})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/85 via-slate-950/75 to-emerald-950/80" />

        <div className="relative z-10 flex w-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg bg-white/10 p-2 ring-1 ring-white/20">
              <Zap className="h-5 w-5 text-emerald-400" />
            </span>
            <span className="text-xl font-semibold tracking-tight">
              <span className="text-orange-400">Trans</span>
              <span className="text-emerald-400">EV</span>
            </span>
          </div>

          <div className="max-w-md">
            <h1 className="text-4xl font-semibold leading-[1.15] tracking-tight">
              Locked out? It takes two minutes to get back in.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              We email a one-time code to your registered address, then you pick a
              new password.
            </p>
          </div>

          <p className="text-xs text-slate-400">Charge point operator console</p>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm">
          {step === 'done' ? (
            <div className="text-center">
              <span className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
              </span>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Password changed
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                Taking you to the sign-in page.
              </p>
              <Link
                to="/signin"
                className="mt-6 inline-block text-sm font-medium text-emerald-700 underline-offset-4 hover:underline"
              >
                Go now
              </Link>
            </div>
          ) : (
            <>
              <Link
                to="/signin"
                className="mb-6 flex items-center gap-1.5 text-sm text-slate-500 transition hover:text-slate-900"
              >
                <ArrowLeft size={16} />
                Back to sign in
              </Link>

              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                {step === 'email' ? 'Reset your password' : 'Choose a new password'}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                {step === 'email'
                  ? 'Enter your registered email and we will send a one-time code.'
                  : `Enter the code sent to ${email.trim()} and pick a new password.`}
              </p>

              {step === 'email' ? (
                <form onSubmit={requestCode} className="mt-8 space-y-5">
                  <Notice tone="error">{error}</Notice>

                  <div>
                    <label
                      htmlFor="reset-email"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Email
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="username"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@operator.com"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sending}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 font-medium text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/30 focus:ring-offset-2 disabled:opacity-60"
                  >
                    {sending ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        Sending
                      </>
                    ) : (
                      'Send code'
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={resetPassword} className="mt-8 space-y-5">
                  <Notice tone="error">{error}</Notice>
                  {!error && <Notice tone="info">{notice}</Notice>}

                  {/* Only shown if the API did not return a challenge id */}
                  {!challenge?.challengeId && (
                    <div>
                      <label
                        htmlFor="challenge"
                        className="mb-1.5 block text-sm font-medium text-slate-700"
                      >
                        Reference ID
                      </label>
                      <input
                        id="challenge"
                        type="text"
                        value={manualChallengeId}
                        onChange={(event) =>
                          setManualChallengeId(event.target.value)
                        }
                        placeholder="Paste the reference ID from the email"
                        className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                        required
                      />
                    </div>
                  )}

                  <div>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <label
                        htmlFor="reset-code"
                        className="text-sm font-medium text-slate-700"
                      >
                        Code
                      </label>
                      {expiresIn > 0 && (
                        <span className="text-xs tabular-nums text-slate-500">
                          expires in {formatClock(expiresIn)}
                        </span>
                      )}
                    </div>
                    <input
                      id="reset-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={OTP_LENGTH}
                      value={code}
                      onChange={(event) =>
                        setCode(
                          event.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH),
                        )
                      }
                      placeholder="000000"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-center text-xl font-semibold tracking-[0.4em] text-slate-900 placeholder:tracking-[0.4em] placeholder:text-slate-300 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                      required
                    />
                  </div>

                  <PasswordField
                    id="new-password"
                    label="New password"
                    value={newPassword}
                    onChange={setNewPassword}
                    placeholder="At least 8 characters"
                    hint="Mix letters, numbers and a symbol."
                  />

                  <PasswordField
                    id="confirm-password"
                    label="Confirm new password"
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    placeholder="Type it again"
                  />

                  {confirmPassword && newPassword !== confirmPassword && (
                    <p className="text-sm text-rose-600">
                      Both passwords must match.
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={resetting}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 font-medium text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/30 focus:ring-offset-2 disabled:opacity-60"
                  >
                    {resetting ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        Saving
                      </>
                    ) : (
                      'Save new password'
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={requestCode}
                    disabled={sending}
                    className="w-full text-center text-sm font-medium text-emerald-700 underline-offset-4 hover:underline disabled:opacity-60"
                  >
                    {sending ? 'Sending' : 'Send a new code'}
                  </button>
                </form>
              )}
            </>
          )}

          <p className="mt-10 border-t border-slate-200 pt-5 text-center text-xs text-slate-400">
            Codes are single use and expire on their own
          </p>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;
