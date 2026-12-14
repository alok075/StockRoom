import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import { LoadingSpinner } from './components/ui/LoadingSpinner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { DashboardPage } from './pages/DashboardPage';
import { DataLoadPage } from './pages/dataLoad/DataLoadPage';
import { LoginPage } from './pages/LoginPage';
import { CompaniesPage } from './pages/organisation/CompaniesPage';
import { EmployeesPage } from './pages/organisation/EmployeesPage';
import { LocationsPage } from './pages/organisation/LocationsPage';
import { RolesPage } from './pages/organisation/RolesPage';
import { SitesPage } from './pages/organisation/SitesPage';
import { TransferPlaceholderPage } from './pages/transfers/TransferPlaceholderPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingSpinner label="Verifying session..." />
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoadingSpinner label="Loading..." />
      </div>
    );
  }
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="data-load" element={<DataLoadPage />} />
              <Route path="organisation/companies" element={<CompaniesPage />} />
              <Route path="organisation/sites" element={<SitesPage />} />
              <Route path="organisation/locations" element={<LocationsPage />} />
              <Route path="organisation/employees" element={<EmployeesPage />} />
              <Route path="organisation/roles" element={<RolesPage />} />

              <Route path="transfers" element={<TransferPlaceholderPage title="All Transfers" />} />
              <Route
                path="transfers/new"
                element={<TransferPlaceholderPage title="Create Transfer" />}
              />
              <Route
                path="transfers/pending-dispatch"
                element={<TransferPlaceholderPage title="Pending Dispatch" />}
              />
              <Route
                path="transfers/incoming"
                element={<TransferPlaceholderPage title="Incoming Transfers" />}
              />
              <Route
                path="transfers/history"
                element={<TransferPlaceholderPage title="Transfer History" />}
              />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
