# Diving Evaluation v3 - UI/UX Design

## Visual Layout Concept

```
┌─────────────────────────────────────────────────────────────────┐
│  🤿 Diving Evaluation v3          [User: John] [Logout]         │  ← Header
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ▼ Athletes    ▼ Piste    ▼ Competitions    ▼ Judges    ▼ Admin │  ← Top Navigation (dropdowns)
│                                                                   │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│                                                                   │
│                      MAIN CONTENT AREA                           │
│                     (Page content here)                          │
│                                                                   │
│                                                                   │
│                                                                   │
├─────────────────────────────────────────────────────────────────┤
│  v3.0.0 | Last updated: 2026-12-14                              │  ← Footer
└─────────────────────────────────────────────────────────────────┘
```

## Dropdown Menu Example

**When user clicks "Athletes"**:
```
┌─────────────────────────────────────────────────┐
│ ▼ Athletes                                      │
│   ├─ View All Athletes                          │
│   ├─ Add New Athlete                            │
│   ├─ Import Athletes (CSV)                      │
│   └─ Athlete Reports                            │
└─────────────────────────────────────────────────┘
```

## Full Menu Structure (Expandable)

### Athletes (Manage athlete data)
- View All Athletes
- Add New Athlete
- Import Athletes (CSV)
- Athlete Reports
- Manage Categories

### Piste (Platform diving)
- Piste Results
- Manage Disciplines
- Scoring Tables
- Piste Reference Data

### Competitions (Manage & view)
- View All Competitions
- Create Competition
- Register Athletes
- Competition Results
- Export Results

### Judges (NEW - Judge Management)
- Manage Judges
- Judge Status
- Judge Assignments
- Judge Schedule

### Admin (System config)
- User Management
- Role Management
- System Settings
- Database Backup
- Activity Logs

---

## Design Details

### Color Scheme
- **Primary**: Modern Blue (#2563EB or similar)
- **Text**: Dark Gray (#1F2937)
- **Hover**: Light Blue (#EFF6FF)
- **Danger**: Red (#DC2626)
- **Success**: Green (#16A34A)

### Typography
- **Title**: Bold, 24px
- **Menu Items**: 14px, semi-bold
- **Body Text**: 14px, regular

### Responsive Design
- **Desktop**: Top navbar with dropdowns
- **Mobile**: Hamburger menu (☰) that expands to side drawer

---

## Component Structure (React)

```
App
├── Header (Title + User Menu)
├── TopNavbar (Dropdown menus)
│   ├── NavDropdown "Athletes"
│   ├── NavDropdown "Piste"
│   ├── NavDropdown "Competitions"
│   ├── NavDropdown "Judges"
│   └── NavDropdown "Admin"
├── MainContent (Route-based pages)
│   ├── AthletesPage
│   ├── PistePage
│   ├── CompetitionsPage
│   ├── JudgesPage
│   └── AdminPage
└── Footer (Version + Info)
```

### Styling Approach
- **Framework**: Tailwind CSS (utility-first, modern)
- **Icons**: Lucide React or Heroicons
- **Animations**: Framer Motion (smooth dropdowns)

---

## Key Features

✅ **Expandable Menus**: New items just slot in  
✅ **Role-Based Visibility**: Menus hide based on user role  
✅ **Responsive**: Works on mobile/tablet/desktop  
✅ **Fast**: No page reloads, React routing  
✅ **Accessible**: Keyboard navigation, ARIA labels  

---

## To Build (Phase 2)

1. Create `components/Layout/Header.tsx`
2. Create `components/Layout/TopNavbar.tsx`
3. Create `components/Layout/NavDropdown.tsx`
4. Create page components for each section
5. Wire up routing with React Router
6. Add role-based menu visibility
