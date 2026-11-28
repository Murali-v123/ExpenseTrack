import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, Loader2, ArrowRight, AlertCircle, Eye, EyeOff } from 'lucide-react';

const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Please enter both email and password');
      return;
    }

    try {
      setIsSubmitting(true);
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Login failed. Please verify credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#141414] flex flex-col justify-center items-center px-4 py-12 select-none relative">
      <div className="w-full max-w-sm relative z-10">
        {/* Brand Geometric Glyph & Headline */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#1c1c1c] border border-[#333333] mb-3 shadow-md">
            <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7">
              <path d="M4 17L11 6H15L8 17H4Z" fill="#10b981" />
              <path d="M10 18L17 7H21L14 18H10Z" fill="#10b981" fillOpacity="0.75" />
              <circle cx="19" cy="5" r="1.5" fill="#10b981" />
            </svg>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Expense<span className="text-[#10b981]">Track</span>
          </h2>
          <p className="text-xs text-[#9ca3af] mt-1">
            Sign in to access your personal finance account
          </p>
        </div>

        {/* Card */}
        <div className="bg-[#1c1c1c] border border-[#2a2a2a] rounded-xl p-6 sm:p-7 shadow-lg">
          {error && (
            <div className="mb-5 p-3 rounded-lg bg-[#241414] border border-[#ef4444]/30 flex items-center gap-2.5 text-[#ef4444] text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6b7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                  className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#6b7280] focus:outline-none focus:border-[#10b981] transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#9ca3af] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6b7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg pl-10 pr-11 py-2.5 text-sm text-white placeholder-[#6b7280] focus:outline-none focus:border-[#10b981] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6b7280] hover:text-[#9ca3af] focus:outline-none transition-colors cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#0b1f17] font-semibold text-xs tracking-wide transition-colors disabled:opacity-50 active:scale-[0.99] shadow-sm cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-[#262626] text-center">
            <p className="text-xs text-[#808080]">
              Don't have an account?{' '}
              <Link to="/register" className="text-[#10b981] hover:text-[#34d399] font-semibold transition-colors">
                Register
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
