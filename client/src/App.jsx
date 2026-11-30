import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PrivacyProvider } from './context/PrivacyContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './layouts/AppLayout';
import ErrorBoundary from './components/common/ErrorBoundary';
import RouteLoading from './components/common/RouteLoading';
import ServerHealthBanner from './components/common/ServerHealthBanner';

// Code-split pages with React.lazy
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage'));
const SavingsPage = lazy(() => import('./pages/SavingsPage'));
const IncomePage = lazy(() => import('./pages/IncomePage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const RecurringPage = lazy(() => import('./pages/RecurringPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const ExportPage = lazy(() => import('./pages/ExportPage'));
const CategoryPage = lazy(() => import('./pages/CategoryPage'));

function App() {
  return (
    <ErrorBoundary>
      <ServerHealthBanner />
      <BrowserRouter>
        <ToastProvider>
          <PrivacyProvider>
            <AuthProvider>
              <Suspense fallback={<RouteLoading />}>
                <Routes>
                  {/* Public Auth Routes */}
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />

                  {/* Protected Application Routes */}
                  <Route element={<ProtectedRoute />}>
                    <Route element={<AppLayout />}>
                      <Route path="/" element={<DashboardPage />} />
                      <Route path="/expenses" element={<ExpensesPage />} />
                      <Route path="/savings" element={<SavingsPage />} />
                      <Route path="/income" element={<IncomePage />} />
                      <Route path="/analytics" element={<AnalyticsPage />} />
                      <Route path="/calendar" element={<CalendarPage />} />
                      <Route path="/recurring" element={<RecurringPage />} />
                      <Route path="/search" element={<SearchPage />} />
                      <Route path="/export" element={<ExportPage />} />
                      <Route path="/categories" element={<CategoryPage />} />
                      <Route path="/settings" element={<SettingsPage />} />
                    </Route>
                  </Route>

                  {/* Catch-all redirect */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </AuthProvider>
          </PrivacyProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
