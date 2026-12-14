# Frontend - Diving Evaluation v3

Modern React frontend with TypeScript, Tailwind CSS, and role-based access control.

## Quick Start

### 1. Install Dependencies

```bash
cd frontend
npm install
```

### 2. Configure Environment

```bash
# Create .env.local
echo "VITE_API_URL=http://localhost:8000/api" > .env.local
```

### 3. Run Dev Server

```bash
npm run dev
```

Frontend runs on: `http://localhost:5173`

---

## Project Structure

```
frontend/
├── src/
│   ├── components/
│   │   ├── Layout/
│   │   │   ├── Header.tsx       # Top header with user menu
│   │   │   ├── TopNavbar.tsx    # Dropdown menus (Athletes, Piste, etc)
│   │   │   └── MainLayout.tsx   # Main layout wrapper
│   │   └── Auth/
│   │       └── ProtectedRoute.tsx # Route guard for authentication
│   ├── pages/
│   │   ├── LoginPage.tsx        # Login form
│   │   └── DashboardPage.tsx    # Home/dashboard
│   ├── services/
│   │   ├── api.ts               # Axios client with interceptors
│   │   ├── authService.ts       # Auth API calls
│   │   ├── athleteService.ts    # Athletes API calls
│   │   └── pisteService.ts      # Piste API calls
│   ├── context/
│   │   └── AuthContext.tsx      # Global auth state
│   ├── types/
│   │   └── index.ts             # TypeScript interfaces
│   ├── styles/
│   │   └── index.css            # Tailwind setup
│   ├── App.tsx                  # Main component with routing
│   └── main.tsx                 # Entry point
├── package.json
├── vite.config.ts
├── tsconfig.json
├── tailwind.config.js
├── postcss.config.js
└── README.md                    # This file
```

---

## Key Features

### 1. Modern UI with Tailwind CSS
- Clean, responsive design
- Mobile-friendly
- Dark mode ready

### 2. Role-Based UI
- Menus hide/show based on user role
- Endpoints protected by role
- Flexible RBAC matrix

### 3. TypeScript
- Full type safety
- Better IDE support
- Catch bugs at compile time

### 4. Authentication
- JWT token stored in localStorage
- Auto-refresh on page load
- Logout on 401 response

### 5. API Integration
- Axios client with request/response interceptors
- Error handling
- Base URL configuration

---

## Development Workflow

### Add a New Page

1. Create component in `src/pages/MyPage.tsx`:
```typescript
import React from 'react';
import { MainLayout } from '../components/Layout/MainLayout';

export const MyPage: React.FC = () => {
  return (
    <MainLayout>
      <h1>My Page</h1>
    </MainLayout>
  );
};
```

2. Add route in `src/App.tsx`:
```typescript
<Route path="/my-page" element={<ProtectedRoute><MyPage /></ProtectedRoute>} />
```

3. Add menu item in `src/components/Layout/TopNavbar.tsx`:
```typescript
{
  label: 'My Page',
  href: '/my-page',
  roles: ['admin'],
}
```

### Add a New Service

1. Create `src/services/myService.ts`:
```typescript
import { api } from './api';

export const myService = {
  async getData() {
    return await api.get('/my-endpoint');
  },
};
```

2. Use in component:
```typescript
import { myService } from '../services/myService';

const data = await myService.getData();
```

### Add a New API Call

The API client (`src/services/api.ts`) automatically:
- Adds JWT token to every request
- Handles 401 (token expired) errors
- Sets correct headers

---

## Styling

### Tailwind CSS
All styling uses Tailwind utility classes. No CSS files needed unless absolutely necessary.

**Example button**:
```typescript
<button className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
  Click me
</button>
```

---

## Building for Production

```bash
npm run build
# Output in: dist/
```

Deploy `dist/` folder to Azure Static Web App or App Service.

---

## Environment Variables

```
VITE_API_URL=http://localhost:8000/api  # Backend URL
```

(In production, this should point to your deployed backend)

---

## Troubleshooting

### "Cannot find module" errors
```bash
npm install
npm run type-check
```

### CORS errors
- Backend `CORS_ORIGINS` must include frontend URL
- Check `.env` files match

### Token errors
- Clear localStorage: `localStorage.clear()`
- Login again

---

## Next Steps

- [ ] Create Pages for each menu section (Athletes, Piste, etc)
- [ ] Integrate with backend APIs
- [ ] Add data tables with filtering
- [ ] Add forms for creating/editing data
- [ ] Add error boundaries
- [ ] Add loading states
- [ ] Add notifications/toasts
- [ ] Add dark mode support
- [ ] Deploy to Azure Static Web App

---

## Resources

- [React Docs](https://react.dev/)
- [TypeScript Docs](https://www.typescriptlang.org/docs/)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [Vite](https://vitejs.dev/)
- [React Router](https://reactrouter.com/)
