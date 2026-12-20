/**
 * Login Page – Microsoft (Entra) sign-in in production, mock e-mail login in local development
 */

import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Logo } from '../components/Layout/Logo';

export const LoginPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login, loginWithMicrosoft, logout, authMode, isAuthenticated, hasNoAccess, user, isLoading } = useAuth();
  const navigate = useNavigate();

  if (!isLoading && isAuthenticated) return <Navigate to="/" replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError('Login failed. Please check your credentials.');
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center px-4">
      <div className="bg-white rounded-lg shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center">
            <Logo size={64} />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mt-3">Diving Evaluation</h1>
          <p className="text-gray-600 mt-2">Swiss Aquatics · v3</p>
        </div>

        {isLoading ? (
          <p className="text-center text-gray-500">Loading...</p>
        ) : authMode === 'easyauth' ? (
          <div className="space-y-4">
            {hasNoAccess ? (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded text-sm">
                You are signed in as <strong>{user?.email}</strong>, but this account has no access to Diving Evaluation yet.
                Please ask an administrator to add you.
                <button onClick={logout} className="block mt-3 text-amber-900 underline">Sign out / use another account</button>
              </div>
            ) : (
              <button
                onClick={loginWithMicrosoft}
                className="w-full flex items-center justify-center gap-3 bg-white border border-gray-300 text-gray-800 py-2.5 rounded-lg font-medium hover:bg-gray-50 transition"
              >
                <svg width="20" height="20" viewBox="0 0 21 21" aria-hidden="true">
                  <rect x="1" y="1" width="9" height="9" fill="#f25022" />
                  <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
                  <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
                  <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
                </svg>
                Sign in with Microsoft
              </button>
            )}
            <p className="text-center text-xs text-gray-500">Access is granted by the Diving Evaluation administrators.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">{error}</div>}
            <div>
              <label className="block text-sm font-medium text-gray-700">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                placeholder="admin@example.com"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Password (ignored in dev mode)</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-400 transition"
            >
              {isSubmitting ? 'Logging in...' : 'Login (development)'}
            </button>
            <p className="text-center text-xs text-gray-500">Development mode – in production you sign in with Microsoft.</p>
          </form>
        )}
      </div>
    </div>
  );
};
