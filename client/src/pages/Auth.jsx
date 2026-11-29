import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { Logo } from '../components/Brand.jsx';
import { Button, Input } from '../components/ui.jsx';
import Icon from '../components/Icon.jsx';

function AuthShell({ title, subtitle, children, footer, signup = false }) {
  return (
    <main className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(380px,0.94fr)_minmax(510px,1.06fr)]">
      <aside className="site-photo auth-photo sticky top-0 hidden h-dvh flex-col justify-between p-10 text-white lg:flex xl:p-14">
        <div><Logo light /></div>
        <div className="max-w-xl pb-3">
          <h2 className="font-display text-[clamp(3.5rem,6.6vw,7rem)] leading-[0.9] font-extrabold uppercase">
            Keep your gym <span className="text-signal">moving.</span>
          </h2>
          <p className="mt-5 max-w-sm text-lg leading-relaxed text-slate-200">Manage memberships, payments and check-ins in one place.</p>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-gray-200 bg-white px-5 py-4 sm:px-8 lg:justify-end lg:border-0 lg:bg-transparent">
          <div className="lg:hidden"><Logo /></div>
          <Link to="/" className="shrink-0 text-sm font-semibold text-muted hover:text-brand-700">Back to home</Link>
        </header>
        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8 sm:py-10">
          <div className={`w-full ${signup ? 'max-w-lg' : 'max-w-md'}`}>
            <div className="rounded-[24px] border border-gray-200 bg-white p-6 shadow-sm sm:p-9">
              <h1 className="text-3xl leading-tight font-extrabold tracking-tight sm:text-[2.25rem]">{title}</h1>
              <p className="mt-2 leading-relaxed text-muted">{subtitle}</p>
              <div className="auth-form mt-6">{children}</div>
            </div>
            <p className="mt-5 text-center text-sm text-muted">{footer}</p>
          </div>
        </div>
      </div>
    </main>
  );
}

function PasswordField(props) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      {...props}
      label="Password"
      type={visible ? 'text' : 'password'}
      suffix={
        <button type="button" className="grid size-9 place-items-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-ink" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
          <Icon name={visible ? 'eyeOff' : 'eye'} className="size-5" />
        </button>
      }
    />
  );
}

export function Login() {
  const [params] = useSearchParams();
  const demo = params.get('demo') === '1';
  return <LoginForm key={demo ? 'demo' : 'standard'} demo={demo} />;
}

function LoginForm({ demo }) {
  const { login, user, loading: restoring } = useAuth();
  const [form, setForm] = useState({ email: demo ? 'demo@gymsaathi.in' : '', password: demo ? 'demo12345' : '' });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  if (user && !demo) return <Navigate to={location.state?.from || '/app'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(form.email, form.password);
      navigate(demo ? '/app' : location.state?.from || '/app', { replace: true });
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={demo ? 'Log in to the demo gym' : 'Welcome back'}
      subtitle={demo ? 'Use the prefilled login to explore a gym with sample members, payments and attendance.' : 'Log in to your gym dashboard.'}
      footer={
        <>
          New to GymSaathi?{' '}
          <Link to="/signup" className="font-semibold text-brand-700 hover:underline">
            Create your gym account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        {error ? <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div> : null}
        <Input label="Email address" type="email" placeholder="you@yourgym.in" autoComplete={demo ? 'off' : 'email'} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <PasswordField autoComplete={demo ? 'off' : 'current-password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <Button type="submit" size="lg" loading={loading || restoring} className="mt-2 w-full">
          Log in
        </Button>
      </form>
    </AuthShell>
  );
}

export function Signup() {
  const { signup, user, gym, loading: restoring } = useAuth();
  const [form, setForm] = useState({ gymName: '', ownerName: '', phone: '', email: '', city: '', password: '' });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  if (user && !gym?.is_demo) return <Navigate to="/app" replace />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await signup(form);
      navigate('/app', { replace: true });
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <AuthShell
      signup
      title="Create your gym account"
      subtitle="Start your free trial with membership plans you can edit any time."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-700 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        {error ? <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{error}</div> : null}
        <Input label="Gym name" value={form.gymName} onChange={set('gymName')} required autoComplete="organization" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Your name" value={form.ownerName} onChange={set('ownerName')} required autoComplete="name" />
          <Input label="City (optional)" value={form.city} onChange={set('city')} autoComplete="address-level2" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Mobile number" type="tel" value={form.phone} onChange={set('phone')} required autoComplete="tel" />
          <Input label="Email address" type="email" value={form.email} onChange={set('email')} required autoComplete="email" />
        </div>
        <PasswordField value={form.password} onChange={set('password')} required minLength={8} autoComplete="new-password" hint="At least 8 characters" />
        <Button type="submit" size="lg" loading={loading || restoring} className="mt-2 w-full">
          Create account
        </Button>
      </form>
    </AuthShell>
  );
}
