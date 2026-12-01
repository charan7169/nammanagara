import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';

// ---------------------------------------------------------------------------
// Citizen Auth Page – Google Sign-In
// ---------------------------------------------------------------------------
// Citizens sign in with their Google account to report and track garbage
// collection in their locality.
//
// TODO: Integrate real Google OAuth (gapi / @react-oauth/google).
//       The current button simulates a successful Google sign-in with a demo
//       citizen session so the rest of the app can be developed end-to-end.
// ---------------------------------------------------------------------------

const GoogleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09A6.97 6.97 0 0 1 5.47 12c0-.72.13-1.43.37-2.09V7.07H2.18A11.01 11.01 0 0 0 1 12c0 1.78.43 3.46 1.18 4.93l3.66-2.84Z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      fill="#EA4335"
    />
  </svg>
);

const CitizenAuthPage: React.FC = () => {
  const navigate = useNavigate();
  const { loginWithGoogle } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setIsLoading(true);

    try {
      // TODO: Replace with real Google OAuth flow
      // e.g. const credential = await googleLogin();
      //      await loginWithGoogle(credential);
      await loginWithGoogle();

      toast.success('Welcome to Namma Nagara!');
      navigate('/', { replace: true });
    } catch (err: any) {
      toast.error(err?.message ?? 'Sign-in failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-neutral-50 px-4 py-12">
      {/* Branding */}
      <div className="text-center mb-10">
        <h1 className="text-4xl sm:text-5xl font-extrabold text-civic-800 tracking-tight">
          NAMMA NAGARA
        </h1>
        <p className="text-lg text-civic-600 mt-2 font-medium">ನಮ್ಮ ನಗರ</p>

        <p className="mt-4 text-neutral-600 text-base font-medium">
          Our City, Our Responsibility
        </p>
        <p className="text-neutral-500 text-sm mt-0.5">
          ನಮ್ಮ ನಗರ, ನಮ್ಮ ಜವಾಬ್ದಾರಿ
        </p>
      </div>

      {/* Google sign-in */}
      <div className="w-full max-w-sm space-y-6">
        <Button
          onClick={handleGoogleSignIn}
          disabled={isLoading}
          variant="outline"
          className="w-full h-14 rounded-xl border-neutral-300 bg-white text-neutral-800 font-semibold text-base shadow-sm hover:shadow-md transition flex items-center justify-center gap-3"
        >
          {isLoading ? (
            <LoadingSpinner className="w-5 h-5" />
          ) : (
            <>
              <GoogleIcon className="w-5 h-5" />
              Continue with Google
            </>
          )}
        </Button>

        <p className="text-center text-sm text-neutral-500">
          Sign in to report and track garbage collection
        </p>
      </div>

      {/* Staff link */}
      <Link
        to="/auth/login"
        className="mt-12 text-sm text-neutral-500 hover:text-civic-700 transition"
      >
        Staff Login →
      </Link>
    </div>
  );
};

export default CitizenAuthPage;
