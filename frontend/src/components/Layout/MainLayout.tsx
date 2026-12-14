/**
 * Main Layout Component
 */

import React from 'react';
import { Header } from './Header';
import { TopNavbar } from './TopNavbar';

interface MainLayoutProps {
  children: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  return (
    <div className="min-h-screen bg-gray-50">
      <Header />
      <TopNavbar />
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
      <footer className="bg-white border-t border-gray-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 text-center text-sm text-gray-500">
          Diving Evaluation v3.0.0 | © 2026 Swiss Aquatics
        </div>
      </footer>
    </div>
  );
};
