import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/utils/cn';
import toast from 'react-hot-toast';

// ---------------------------------------------------------------------------
// Staff Login Page
// ---------------------------------------------------------------------------
// Handles email/password login for drivers, zonal officers, and super admins.
// On success the user is redirected to the dashboard matching their role.
// ---------------------------------------------------------------------------

interface FormErrors {
  email?: string;
  password?: string;
}

const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isLoading, setIsLoading] = useState(false);

  // ---- validation --------------------------------------------------------

  const validate = (): boolean => {
    const next: FormErrors = {};

    if (!email.trim()) {
      next.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      next.email = 'Enter a valid email address';
    }

    if (!password) {
      next.password = 'Password is required';
    } else if (password.length < 8) {
      next.password = 'Password must be at least 8 characters';
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  // ---- submit -------------------------------------------------------------

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);

    try {
      // TODO: Replace with real API call – POST /api/auth/login
      const result = await login(email, password);

      toast.success('Welcome back!');

      // Redirect based on role
      switch (result.role) {
        case 'admin':
          navigate('/admin', { replace: true });
          break;
        case 'zonal_officer':
          navigate('/zonal', { replace: true });
          break;
        case 'driver':
          navigate('/driver', { replace: true });
          break;
        default:
          navigate('/', { replace: true });
      }
    } catch (err: any) {
      toast.error(err?.message ?? 'Invalid email or password');
    } finally {
      setIsLoading(false);
    }
  };

  // ---- render -------------------------------------------------------------

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 px-4 py-12">
      <Card className="w-full max-w-md p-8 shadow-lg rounded-2xl bg-white">
        {/* Branding */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-civic-800 tracking-tight">
            NAMMA NAGARA
          </h1>
          <p className="text-sm text-civic-600 mt-1 font-medium">ನಮ್ಮ ನಗರ</p>
        </div>

        {/* Title */}
        <h2 className="text-xl font-semibold text-neutral-800 text-center mb-6">
          Staff Login
        </h2>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {/* Email */}
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-neutral-700 mb-1.5"
            >
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
              }}
              className={cn(
                'w-full rounded-lg border px-4 py-2.5 text-sm outline-none transition',
                'focus:ring-2 focus:ring-civic-500 focus:border-civic-500',
                errors.email
                  ? 'border-red-400 focus:ring-red-400'
                  : 'border-neutral-300',
              )}
              placeholder="you@bbmp.gov.in"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-500">{errors.email}</p>
            )}
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-neutral-700 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password)
                    setErrors((p) => ({ ...p, password: undefined }));
                }}
                className={cn(
                  'w-full rounded-lg border px-4 py-2.5 pr-11 text-sm outline-none transition',
                  'focus:ring-2 focus:ring-civic-500 focus:border-civic-500',
                  errors.password
                    ? 'border-red-400 focus:ring-red-400'
                    : 'border-neutral-300',
                )}
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 transition"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {errors.password && (
              <p className="mt-1 text-xs text-red-500">{errors.password}</p>
            )}
          </div>

          {/* Submit */}
          <Button
            type="submit"
            disabled={isLoading}
            className="w-full h-11 text-sm font-semibold"
          >
            {isLoading ? (
              <LoadingSpinner className="w-5 h-5" />
            ) : (
              <>
                <LogIn size={18} className="mr-2" />
                Sign In
              </>
            )}
          </Button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 my-6">
          <span className="flex-1 h-px bg-neutral-200" />
          <span className="text-xs text-neutral-400 uppercase tracking-wider">
            or
          </span>
          <span className="flex-1 h-px bg-neutral-200" />
        </div>

        {/* Citizen link */}
        <Link
          to="/auth/citizen"
          className="block text-center text-sm font-medium text-civic-700 hover:text-civic-900 transition"
        >
          Continue as Citizen →
        </Link>
      </Card>
    </div>
  );
};

export default LoginPage;
