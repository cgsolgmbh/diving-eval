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

  sendResponse(res, 404, { status: 'error', detail: 'Not found' });
}

const PORT = 8000;
const server = http.createServer(handleRequest);
server.listen(PORT, () => {
  console.log(`✓ Mock Backend läuft auf http://localhost:${PORT}`);
  console.log('✓ People (6 Daten): 2 Judges, 1 Coach, 3 Athletes');
  console.log('✓ Clubs (7 Daten)');
});
