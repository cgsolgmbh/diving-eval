/**
 * Top Navigation with Dropdown Menus
 */

import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';

interface NavItem {
  label: string;
  href: string;
  roles?: string[];
}

interface NavMenu {
  title: string;
  icon?: string;
  roles?: string[];
  items: NavItem[];
}

const menus: NavMenu[] = [
  {
    title: 'People',
    icon: '👥',
    roles: ['admin', 'federation', 'club', 'athlete'],
    items: [
      { label: 'View All People', href: '/people', roles: ['admin', 'federation', 'club'] },
      { label: 'Add Person', href: '/people/new', roles: ['admin', 'federation', 'club'] },
      { label: 'Edit Person', href: '/people/edit', roles: ['admin', 'federation', 'club'] },
      { label: 'Manage Clubs', href: '/clubs', roles: ['admin', 'federation'] },
      { label: 'Import People', href: '/people/import', roles: ['admin', 'federation'] },
      { label: 'My Profile', href: '/people/me', roles: ['athlete'] },
    ],
  },
  {
    title: 'Piste',
    icon: '🏊',
    roles: ['admin', 'federation', 'club', 'athlete'],
    items: [
      { label: 'Piste Results', href: '/piste/results', roles: ['admin', 'federation', 'club', 'athlete'] },
      { label: 'Record Results', href: '/piste/results/new', roles: ['admin', 'federation'] },
      { label: 'Edit Results', href: '/piste/results/edit', roles: ['admin', 'federation'] },
      { label: 'Reference Data', href: '/piste/reference', roles: ['admin', 'federation'] },
    ],
  },
  {
    title: 'Competitions',
    icon: '🏆',
    roles: ['admin', 'federation', 'club', 'athlete'],
    items: [
      { label: 'View All Competitions', href: '/competitions', roles: ['admin', 'federation', 'club', 'athlete'] },
      { label: 'Create Competition', href: '/competitions/new', roles: ['admin', 'federation'] },
      { label: 'Add Results', href: '/competitions/results/new', roles: ['admin', 'federation', 'club'] },
      { label: 'Edit Results', href: '/competitions/results/edit', roles: ['admin', 'federation', 'club'] },
    ],
  },
  {
    title: 'Judges',
    icon: '👨‍⚖️',
    roles: ['admin', 'federation', 'club'],
    items: [
      { label: 'All Judges', href: '/judges', roles: ['admin', 'federation'] },
      { label: 'Add Judge', href: '/judges/new', roles: ['admin', 'federation'] },
      { label: 'Judge Status', href: '/judges/status', roles: ['admin', 'federation'] },
      { label: 'Training Records', href: '/judges/training', roles: ['admin', 'federation'] },
    ],
  },
  {
    title: 'Admin',
    icon: '⚙️',
    roles: ['admin'],
    items: [
      { label: 'User Management', href: '/admin/users', roles: ['admin'] },
      { label: 'Settings', href: '/admin/settings', roles: ['admin'] },
      { label: 'Activity Logs', href: '/admin/logs', roles: ['admin'] },
      { label: 'Invite Guest', href: '/admin/guests', roles: ['admin'] },
    ],
  },
];

export const TopNavbar: React.FC = () => {
  const { hasRole } = useAuth();
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  const visibleMenus = menus.filter(menu =>
    menu.roles?.some(role => hasRole(role as any)) ?? true
  );

  const handleMenuClick = (title: string) => {
    setOpenMenu(openMenu === title ? null : title);
  };

  return (
    <nav className="bg-white border-b border-gray-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-start gap-1 py-0">
          {visibleMenus.map(menu => (
            <div key={menu.title} className="relative group">
              <button
                onClick={() => handleMenuClick(menu.title)}
                className="px-4 py-3 text-sm font-medium text-gray-700 hover:text-blue-600 hover:bg-blue-50 flex items-center gap-2 transition"
              >
                {menu.icon} {menu.title}
                <ChevronDown size={16} className="group-hover:rotate-180 transition" />
              </button>

              {/* Dropdown Menu */}
              <div className="hidden group-hover:block absolute left-0 w-48 bg-white rounded-b-lg shadow-lg border border-gray-200 border-t-0 z-40">
                {menu.items
                  .filter(item => item.roles?.some(role => hasRole(role as any)) ?? true)
                  .map(item => (
                    <Link
                      key={item.href}
                      to={item.href}
                      onClick={() => setOpenMenu(null)}
                      className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 hover:text-blue-600 first:pt-2 last:pb-2"
                    >
                      {item.label}
                    </Link>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </nav>
  );
};
