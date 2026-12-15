import http from 'http';
import url from 'url';

console.log('🚀 Starting NEW Mock Backend...');

// Mock Data
const MOCK_PEOPLE = [
  { id: 1, first_name: 'Alice', last_name: 'Müller', email: 'alice@thun.ch', sex: 'F', birth_date: '2008-08-15', vintage: 2008, category: 'Jugend A', club: 'Schwimmklub Thun', role: 'Athlete' },
  { id: 2, first_name: 'Bob', last_name: 'Schmidt', email: 'bob@vzw.ch', sex: 'M', birth_date: '1980-05-22', vintage: 1980, category: 'Elite', club: 'Verein Zürcher Wasserspringer', role: 'Coach', judge_level: 'Level 2', last_course_date: '2026-01-15', certifications: 'Platform Diving, Springboard 3m' },
  { id: 3, first_name: 'Celia', last_name: 'Keller', email: '', sex: 'F', birth_date: '2009-03-10', vintage: 2009, category: 'Jugend B', club: 'Schwimmklub Bern', role: 'Athlete' },
  { id: 4, first_name: 'David', last_name: 'Weber', email: 'david@geneve.ch', sex: 'M', birth_date: '1975-11-30', vintage: 1975, category: 'Elite', club: 'Genève Natation', role: 'Judge', judge_level: 'Level 3', last_course_date: '2025-11-20', certifications: 'All Disciplines' },
  { id: 5, first_name: 'Emma', last_name: 'Schmid', email: '', sex: 'F', birth_date: '2010-06-18', vintage: 2010, category: 'Jugend C', club: 'Lausanne Aquatics', role: 'Athlete' },
  { id: 6, first_name: 'Franz', last_name: 'Mueller', email: 'franz@la.ch', sex: 'M', birth_date: '1970-01-01', vintage: 1970, category: 'Elite', club: 'Lausanne Aquatics', role: 'Judge', judge_level: 'Level 1', last_course_date: '2026-02-01', certifications: 'Platform 10m' },
];

const MOCK_CLUBS = [
  { id: 1, fullName: 'Schwimmklub Thun', shortName: 'SKT' },
  { id: 2, fullName: 'Schwimmklub Bern', shortName: 'SKBE' },
  { id: 3, fullName: 'Verein Zürcher Wasserspringer', shortName: 'VZW' },
  { id: 4, fullName: 'Fribourg Natation', shortName: 'FRI' },
  { id: 5, fullName: 'Lausanne Aquatics', shortName: 'LA' },
  { id: 6, fullName: 'Genève Natation', shortName: 'GEN' },
  { id: 7, fullName: 'Red-Fish Neuchâtel', shortName: 'RFN' },
];

const MOCK_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
const MOCK_USER = {
  user_id: 'user-123',
  email: 'admin@example.com',
  role: 'admin',
  is_guest: false,
};

function sendResponse(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(data));
}

function handleRequest(req, res) {
  console.log(`${req.method} ${req.url}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(200, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end();
    return;
  }

  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // Auth
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    sendResponse(res, 200, { status: 'success', data: { token: MOCK_TOKEN, user: MOCK_USER } });
    return;
  }

  if (pathname === '/api/auth/me' && req.method === 'GET') {
    sendResponse(res, 200, { status: 'success', data: MOCK_USER });
    return;
  }

  // People
  if (pathname === '/api/people' && req.method === 'GET') {
    console.log('✓ Returning MOCK_PEOPLE:', MOCK_PEOPLE.length);
    sendResponse(res, 200, { status: 'success', count: MOCK_PEOPLE.length, data: MOCK_PEOPLE });
    return;
  }

  if (pathname === '/api/people' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const newPerson = { id: Math.max(...MOCK_PEOPLE.map(p => p.id), 0) + 1, ...JSON.parse(body) };
      MOCK_PEOPLE.push(newPerson);
      sendResponse(res, 201, { status: 'success', message: 'Person created', data: newPerson });
    });
    return;
  }

  // People Update
  if (pathname.match(/^\/api\/people\/\d+$/) && req.method === 'PUT') {
    const id = parseInt(pathname.split('/')[3]);
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const person = MOCK_PEOPLE.find(p => p.id === id);
      if (!person) return sendResponse(res, 404, { status: 'error', detail: 'Person not found' });
      Object.assign(person, JSON.parse(body));
      sendResponse(res, 200, { status: 'success', message: 'Person updated', data: person });
    });
    return;
  }

  // People Delete
  if (pathname.match(/^\/api\/people\/\d+$/) && req.method === 'DELETE') {
    const id = parseInt(pathname.split('/')[3]);
    const idx = MOCK_PEOPLE.findIndex(p => p.id === id);
    if (idx === -1) return sendResponse(res, 404, { status: 'error', detail: 'Person not found' });
    MOCK_PEOPLE.splice(idx, 1);
    sendResponse(res, 200, { status: 'success', message: 'Person deleted' });
    return;
  }

  // Clubs
  if (pathname === '/api/clubs' && req.method === 'GET') {
    sendResponse(res, 200, { status: 'success', count: MOCK_CLUBS.length, data: MOCK_CLUBS });
    return;
  }

  if (pathname === '/api/clubs' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const newClub = { id: Math.max(...MOCK_CLUBS.map(c => c.id), 0) + 1, ...JSON.parse(body) };
      MOCK_CLUBS.push(newClub);
      sendResponse(res, 201, { status: 'success', message: 'Club created', data: newClub });
    });
    return;
  }

  if (pathname.match(/^\/api\/clubs\/\d+$/) && req.method === 'PUT') {
    const id = parseInt(pathname.split('/')[3]);
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const club = MOCK_CLUBS.find(c => c.id === id);
      if (!club) return sendResponse(res, 404, { status: 'error', detail: 'Club not found' });
      Object.assign(club, JSON.parse(body));
      sendResponse(res, 200, { status: 'success', message: 'Club updated', data: club });
    });
    return;
  }

  if (pathname.match(/^\/api\/clubs\/\d+$/) && req.method === 'DELETE') {
    const id = parseInt(pathname.split('/')[3]);
    const idx = MOCK_CLUBS.findIndex(c => c.id === id);
    if (idx === -1) return sendResponse(res, 404, { status: 'error', detail: 'Club not found' });
    MOCK_CLUBS.splice(idx, 1);
    sendResponse(res, 200, { status: 'success', message: 'Club deleted' });
    return;
  }

  // Competitions
  if (pathname === '/api/competitions' && req.method === 'GET') {
    const mockComps = [
      { id: 1, name: 'Swiss National Championship', year: 2026, pisteyear: 2026, location: 'Zurich', start_date: '2026-06-15', type: 'National', qual_regional: false, qual_national: true, qual_jem: false, qual_em: false, qual_wm: false, qual_piste: true, counts_for_piste: true },
      { id: 2, name: 'Regional Championships East', year: 2026, pisteyear: 2026, location: 'St. Gallen', start_date: '2026-05-20', type: 'National', qual_regional: true, qual_national: false, qual_jem: false, qual_em: false, qual_wm: false, qual_piste: true, counts_for_piste: true },
      { id: 3, name: 'Youth Cup Finals', year: 2026, pisteyear: 2026, location: 'Bern', start_date: '2026-07-10', type: 'National', qual_regional: false, qual_national: false, qual_jem: true, qual_em: false, qual_wm: false, qual_piste: true, counts_for_piste: true },
      { id: 4, name: 'Winter Invitational', year: 2026, pisteyear: 2027, location: 'Basel', start_date: '2026-02-28', type: 'International', qual_regional: false, qual_national: false, qual_jem: false, qual_em: true, qual_wm: false, qual_piste: true, counts_for_piste: true },
      { id: 5, name: 'Spring Series', year: 2026, pisteyear: 2026, location: 'Lucerne', start_date: '2026-04-05', type: 'National', qual_regional: false, qual_national: false, qual_jem: false, qual_em: false, qual_wm: false, qual_piste: true, counts_for_piste: true },
    ];
    sendResponse(res, 200, { status: 'success', count: mockComps.length, data: mockComps });
    return;
  }

  // Competition Results (corrected structure)
  if (pathname === '/api/competition-results' && req.method === 'GET') {
    const mockResults = [
      // Alice Müller - 5 competitions with multiple disciplines
      { id: 1, athlete_id: 1, competition_id: 1, athlete_name: 'Alice Müller', discipline: 'Springbrett 1m', kategorie: 'Jugend A', prefin: 'Vorkampf', points: 425, percentage_to_limit: 95.0 },
      { id: 2, athlete_id: 1, competition_id: 1, athlete_name: 'Alice Müller', discipline: 'Springbrett 3m', kategorie: 'Jugend A', prefin: 'Vorkampf', points: 480, percentage_to_limit: 107.0 },
      { id: 3, athlete_id: 1, competition_id: 2, athlete_name: 'Alice Müller', discipline: 'Springbrett 1m', kategorie: 'Jugend A', prefin: '1/2 Finale', points: 465, percentage_to_limit: 104.0 },
      { id: 4, athlete_id: 1, competition_id: 2, athlete_name: 'Alice Müller', discipline: 'Plattform', kategorie: 'Jugend A', prefin: 'Vorkampf', points: 455, percentage_to_limit: 102.0 },
      { id: 5, athlete_id: 1, competition_id: 3, athlete_name: 'Alice Müller', discipline: 'Springbrett 3m', kategorie: 'Jugend A', prefin: 'Finale', points: 490, percentage_to_limit: 110.0 },
      { id: 6, athlete_id: 1, competition_id: 4, athlete_name: 'Alice Müller', discipline: 'Springbrett 1m', kategorie: 'Jugend A', prefin: 'Vorkampf', points: 410, percentage_to_limit: 92.0 },
      { id: 7, athlete_id: 1, competition_id: 5, athlete_name: 'Alice Müller', discipline: 'Synchro 1m', kategorie: 'Jugend A', prefin: '1/2 Finale', points: 470, percentage_to_limit: 105.0 },

      // Bob Schmidt - 5 competitions
      { id: 8, athlete_id: 2, competition_id: 1, athlete_name: 'Bob Schmidt', discipline: 'Springbrett 1m', kategorie: 'Elite', prefin: 'Vorkampf', points: 445, percentage_to_limit: 85.0 },
      { id: 9, athlete_id: 2, competition_id: 1, athlete_name: 'Bob Schmidt', discipline: 'Plattform', kategorie: 'Elite', prefin: 'Vorkampf', points: 505, percentage_to_limit: 115.0 },
      { id: 10, athlete_id: 2, competition_id: 2, athlete_name: 'Bob Schmidt', discipline: 'Springbrett 3m', kategorie: 'Elite', prefin: '1/2 Finale', points: 455, percentage_to_limit: 87.0 },
      { id: 11, athlete_id: 2, competition_id: 3, athlete_name: 'Bob Schmidt', discipline: 'Springbrett 1m', kategorie: 'Elite', prefin: 'Finale', points: 480, percentage_to_limit: 92.0 },
      { id: 12, athlete_id: 2, competition_id: 4, athlete_name: 'Bob Schmidt', discipline: 'Plattform', kategorie: 'Elite', prefin: 'Vorkampf', points: 520, percentage_to_limit: 118.0 },
      { id: 13, athlete_id: 2, competition_id: 5, athlete_name: 'Bob Schmidt', discipline: 'Springbrett 3m', kategorie: 'Elite', prefin: 'Finale', points: 500, percentage_to_limit: 109.0 },

      // Celia Keller - 4 competitions
      { id: 14, athlete_id: 3, competition_id: 1, athlete_name: 'Celia Keller', discipline: 'Springbrett 1m', kategorie: 'Jugend B', prefin: 'Vorkampf', points: 410, percentage_to_limit: 92.0 },
      { id: 15, athlete_id: 3, competition_id: 2, athlete_name: 'Celia Keller', discipline: 'Springbrett 3m', kategorie: 'Jugend B', prefin: '1/2 Finale', points: 445, percentage_to_limit: 99.5 },
      { id: 16, athlete_id: 3, competition_id: 3, athlete_name: 'Celia Keller', discipline: 'Plattform', kategorie: 'Jugend B', prefin: 'Vorkampf', points: 430, percentage_to_limit: 96.0 },
      { id: 17, athlete_id: 3, competition_id: 5, athlete_name: 'Celia Keller', discipline: 'Springbrett 1m', kategorie: 'Jugend B', prefin: 'Finale', points: 450, percentage_to_limit: 101.0 },
    ];
    sendResponse(res, 200, { status: 'success', count: mockResults.length, data: mockResults });
    return;
  }

  sendResponse(res, 404, { status: 'error', detail: 'Not found' });
}

const PORT = 9003;
const server = http.createServer(handleRequest);
server.listen(PORT, () => {
  console.log(`✓ Mock Backend läuft auf http://localhost:${PORT}`);
  console.log('✓ People (6 Daten): 2 Judges, 1 Coach, 3 Athletes');
  console.log('✓ Clubs (7 Daten)');
});
