import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  ShieldCheck,
  Zap,
} from 'lucide-react';

import { useAuth, isAppIdConfigured } from '../Authentication/AuthContext';
import Background from '../../assets/bg.jpg';

/* ============================================================
   The login form asks for exactly two things now.
   The CPO is selected by the configured App ID header, never by
   a UUID the user pastes in.
   ============================================================ */

const OTP_LENGTH = 6;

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

/* ------------------------------------------------------------
   Message strip
   ------------------------------------------------------------ */

const Notice = ({ tone = 'error', children }) => {
  if (!children) return null;

  const tones = {
    error: 'border-rose-200 bg-rose-50 text-rose-700',
    info: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  };

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`mb-5 flex items-start gap-2 rounded-lg border px-3.5 py-3 text-sm ${tones[tone]}`}
    >
      {tone === 'error' ? (
        <AlertCircle size={16} className="mt-0.5 shrink-0" />
      ) : (
        <ShieldCheck size={16} className="mt-0.5 shrink-0" />
      )}
      <span>{String(children)}</span>
    </div>
  );
};

/* ------------------------------------------------------------
   Six-box code entry, with paste support
   ------------------------------------------------------------ */

const CodeInput = ({ value, onChange, disabled, onComplete }) => {
  const inputsRef = useRef([]);

  const setDigit = (index, digit) => {
    const next = value.split('');
    next[index] = digit;
    const joined = next.join('').slice(0, OTP_LENGTH);
    onChange(joined);
    return joined;
  };

  const handleChange = (index) => (event) => {
    const digit = event.target.value.replace(/\D/g, '').slice(-1);
    if (!digit) return;

    const joined = setDigit(index, digit);

    if (index < OTP_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus();
    } else if (joined.length === OTP_LENGTH) {
      onComplete?.(joined);
    }
  };

  const handleKeyDown = (index) => (event) => {
    if (event.key === 'Backspace') {
      event.preventDefault();

      if (value[index]) {
        setDigit(index, '');
        return;
      }

      if (index > 0) {
        setDigit(index - 1, '');
        inputsRef.current[index - 1]?.focus();
      }
      return;
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus();
    }

    if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;

    event.preventDefault();

    const joined = pasted.slice(0, OTP_LENGTH);
    onChange(joined);

    const focusIndex = Math.min(joined.length, OTP_LENGTH - 1);
    inputsRef.current[focusIndex]?.focus();

    if (joined.length === OTP_LENGTH) onComplete?.(joined);
  };

  return (
    <div className="flex justify-between gap-2" onPaste={handlePaste}>
      {Array.from({ length: OTP_LENGTH }).map((_, index) => (
        <input
          // eslint-disable-next-line react/no-array-index-key
          key={index}
          ref={(element) => {
            inputsRef.current[index] = element;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          disabled={disabled}
          value={value[index] || ''}
          onChange={handleChange(index)}
          onKeyDown={handleKeyDown(index)}
          onFocus={(event) => event.target.select()}
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus={index === 0}
          aria-label={`Digit ${index + 1}`}
          className="h-14 w-full rounded-lg border border-slate-300 bg-white text-center text-xl font-semibold text-slate-900 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:bg-slate-100"
        />
      ))}
    </div>
  );
};

/* ------------------------------------------------------------
   Page
   ------------------------------------------------------------ */

const SignIn = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { startLogin, verifyOtp, resendOtp } = useAuth();

  const [step, setStep] = useState('credentials'); // 'credentials' | 'code'

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState('');

  const [resendIn, setResendIn] = useState(0);
  const [expiresIn, setExpiresIn] = useState(0);

  const appIdMissing = !isAppIdConfigured();
  const redirectTo = location.state?.from?.pathname || '/dashboard';

  /* One ticker drives both countdowns. They are UI guidance only —
     the server decides whether a resend is actually allowed. */
  useEffect(() => {
    if (!challenge) return undefined;

    const tick = () => {
      setResendIn(secondsUntil(challenge.resendAvailableAt));
      setExpiresIn(secondsUntil(challenge.expiresAt));
    };

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [challenge]);

  const applyChallenge = useCallback((next) => {
    setChallenge(next);
    setCode('');
    setResendIn(secondsUntil(next.resendAvailableAt));
    setExpiresIn(secondsUntil(next.expiresAt));
  }, []);

  /* ---------------- step 1 ---------------- */

  const handleCredentials = async (event) => {
    event.preventDefault();
    setError('');
    setNotice('');

    const cleanEmail = email.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    if (!password) {
      setError('Enter your password.');
      return;
    }

    setSubmitting(true);

    try {
      const next = await startLogin({ email: cleanEmail, password });

      /* The password is not needed again — drop it. */
      setPassword('');
      applyChallenge(next);
      setStep('code');
      setNotice('We sent a 6-digit code to your email.');
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------------- step 2 ---------------- */

  const submitCode = useCallback(
    async (candidate) => {
      const value = (candidate || code).trim();

      if (value.length !== OTP_LENGTH || !challenge) return;

      setError('');
      setNotice('');
      setVerifying(true);

      try {
        const { mustChangePassword } = await verifyOtp({
          challengeId: challenge.challengeId,
          code: value,
        });

        navigate(mustChangePassword ? '/change-password' : redirectTo, {
          replace: true,
        });
      } catch (apiError) {
        setCode('');
        setError(apiError.message);

        /* A dead challenge means starting over. */
        if (apiError.code === 'invalid_challenge' || expiresIn === 0) {
          setChallenge(null);
          setStep('credentials');
        }
      } finally {
        setVerifying(false);
      }
    },
    [challenge, code, expiresIn, navigate, redirectTo, verifyOtp],
  );

  const handleResend = async () => {
    if (!challenge || resending) return;

    setError('');
    setNotice('');
    setResending(true);

    try {
      const next = await resendOtp({ challengeId: challenge.challengeId });
      applyChallenge(next);
      setNotice('A new code is on its way.');
    } catch (apiError) {
      setError(apiError.message);
    } finally {
      setResending(false);
    }
  };

  const backToCredentials = () => {
    setStep('credentials');
    setChallenge(null);
    setCode('');
    setError('');
    setNotice('');
  };

  const maskedEmail = useMemo(() => {
    const [name, domain] = email.trim().split('@');
    if (!domain) return email.trim();
    const head = name.slice(0, 2);
    return `${head}${'•'.repeat(Math.max(name.length - 2, 1))}@${domain}`;
  }, [email]);

  /* ---------------- render ---------------- */

  return (
    <div className="flex min-h-screen bg-white">
      {/* Brand panel */}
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
              Every charger, every session, one console.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              Sign in to monitor your network, manage tariffs and keep drivers
              moving.
            </p>
          </div>

          <p className="text-xs text-slate-400">
            Charge point operator console
          </p>
        </div>
      </div>

      {/* Form panel */}
      <div className="flex flex-1 items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm">
          {/* Mobile brand */}
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <span className="rounded-lg bg-slate-900 p-2">
              <Zap className="h-5 w-5 text-emerald-400" />
            </span>
            <span className="text-xl font-semibold tracking-tight">
              <span className="text-orange-500">Trans</span>
              <span className="text-emerald-600">EV</span>
            </span>
          </div>

          {appIdMissing && (
            <Notice tone="error">
              This app has no CPO App ID configured, so sign-in will fail. Set
              REACT_APP_CPO_APP_ID and rebuild.
            </Notice>
          )}

          {step === 'credentials' ? (
            <>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Sign in
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                Use the email address registered with your operator account.
              </p>

              <form onSubmit={handleCredentials} className="mt-8 space-y-5">
                <Notice tone="error">{error}</Notice>

                <div>
                  <label
                    htmlFor="email"
                    className="mb-1.5 block text-sm font-medium text-slate-700"
                  >
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@operator.com"
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    required
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-baseline justify-between">
                    <label
                      htmlFor="password"
                      className="text-sm font-medium text-slate-700"
                    >
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-sm text-emerald-700 underline-offset-4 hover:underline"
                    >
                      Forgot password
                    </Link>
                  </div>

                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-11 text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((previous) => !previous)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition hover:text-slate-600"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 font-medium text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/30 focus:ring-offset-2 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Checking
                    </>
                  ) : (
                    'Continue'
                  )}
                </button>
              </form>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={backToCredentials}
                className="mb-6 flex items-center gap-1.5 text-sm text-slate-500 transition hover:text-slate-900"
              >
                <ArrowLeft size={16} />
                Back
              </button>

              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Enter your code
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-500">
                We sent six digits to{' '}
                <span className="font-medium text-slate-700">{maskedEmail}</span>.
                {expiresIn > 0 && (
                  <>
                    {' '}
                    It expires in{' '}
                    <span className="tabular-nums font-medium text-slate-700">
                      {formatClock(expiresIn)}
                    </span>
                    .
                  </>
                )}
              </p>

              <div className="mt-8 space-y-5">
                <Notice tone="error">{error}</Notice>
                {!error && <Notice tone="info">{notice}</Notice>}

                <CodeInput
                  value={code}
                  onChange={setCode}
                  disabled={verifying || expiresIn === 0}
                  onComplete={submitCode}
                />

                {expiresIn === 0 && challenge && (
                  <p className="text-sm text-rose-600">
                    That code expired. Send a new one to continue.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => submitCode()}
                  disabled={verifying || code.length !== OTP_LENGTH}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 font-medium text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/30 focus:ring-offset-2 disabled:opacity-60"
                >
                  {verifying ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Verifying
                    </>
                  ) : (
                    'Verify and sign in'
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 text-sm text-slate-500">
                  <Mail size={15} />
                  {resendIn > 0 ? (
                    <span>
                      Send a new code in{' '}
                      <span className="tabular-nums">{resendIn}s</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={resending}
                      className="font-medium text-emerald-700 underline-offset-4 hover:underline disabled:opacity-60"
                    >
                      {resending ? 'Sending' : 'Send a new code'}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          <p className="mt-10 border-t border-slate-200 pt-5 text-center text-xs text-slate-400">
            Protected by two-step verification
          </p>
        </div>
      </div>
    </div>
  );
};

export default SignIn;
