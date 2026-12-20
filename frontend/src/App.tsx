/**
 * Main App Component - Routing & Setup
 */

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute } from './components/Auth/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { PeoplePage } from './pages/PeoplePage';
import { ClubsPage } from './pages/ClubsPage';
import { PisteResultsPage } from './pages/PisteResultsPage';
import { PisteCompetitionPage } from './pages/PisteCompetitionPage';
import { PisteInputsPage } from './pages/PisteInputsPage';
import { PisteSocPage } from './pages/PisteSocPage';
import { CompetitionsPage } from './pages/CompetitionsPage';
import { JudgesPage } from './pages/JudgesPage';
import { AdminPage } from './pages/AdminPage';
import './styles/index.css';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/people"
            element={
              <ProtectedRoute>
                <PeoplePage />
              </ProtectedRoute>
            }
          />

          {/* Menu entry "Add Person": People list with the add form opened */}
          <Route
            path="/people/new"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <PeoplePage openAddForm />
              </ProtectedRoute>
            }
          />

          <Route
            path="/clubs"
            element={
              <ProtectedRoute allowedRoles={['admin', 'federation']}>
                <ClubsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/piste/results"
            element={
              <ProtectedRoute>
                <PisteResultsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/piste/competitions"
            element={
              <ProtectedRoute>
                <PisteCompetitionPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/piste/inputs"
            element={
              <ProtectedRoute allowedRoles={['admin', 'federation']}>
                <PisteInputsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/piste/soc"
            element={
              <ProtectedRoute allowedRoles={['admin', 'federation']}>
                <PisteSocPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/competitions"
            element={
              <ProtectedRoute>
                <CompetitionsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/judges"
            element={
              <ProtectedRoute allowedRoles={['admin', 'federation', 'club']}>
                <JudgesPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/settings"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminPage />
              </ProtectedRoute>
            }
          />

          {/* Redirect unknown routes to home */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
