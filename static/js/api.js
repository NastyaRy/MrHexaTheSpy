/**
 * Обёртки для REST API.
 */
const Api = (() => {
  async function post(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
    });
    if (!res.ok && res.status !== 401) throw new Error(`API ${res.status}`);
    return res.json();
  }

  async function get(url) {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok && res.status !== 401) throw new Error(`API ${res.status}`);
    return res.json();
  }

  async function put(url, body) {
    const res = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
    });
    if (!res.ok && res.status !== 401) throw new Error(`API ${res.status}`);
    return res.json();
  }

  async function postRaw(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
    });
    return { status: res.status, data: await res.json() };
  }

  return {
    login:    (u, p) => post('/api/login', { username: u, password: p }),
    loginRaw: (u, p) => postRaw('/api/login', { username: u, password: p }),
    logout:   ()     => post('/api/logout', {}),
    me:       ()     => get('/api/me'),
    levels:   ()     => get('/api/levels'),
    level:    (id)   => get(`/api/levels/${id}`),
    start:    (id)   => post('/api/game/start', { level_id: id }),
    complete: (id, moves, timeS, movesJson) =>
      post('/api/game/complete', { level_id: id, moves, time_s: timeS, moves_json: movesJson || [] }),
    records: (levelId, my) =>
      get(`/api/records/${levelId}${my ? '?my=1' : ''}`),
    run:     (runId) => get(`/api/runs/${runId}`),
    profile: ()     => get('/api/profile'),
    updateProfile: (data) => put('/api/profile', data),
    register: (username, email, password, displayName) =>
      postRaw('/api/register', { username, email, password, display_name: displayName }),
  };
})();
