// Asks Warcraft Logs, with the key from the two secrets WCL_ID and WCL_SECRET.
const SITE = 'https://www.warcraftlogs.com', nap = ms => new Promise(r => setTimeout(r, ms));
let token = '';
export const count = { asked: 0 };
export async function login(id, secret) {
  const r = await fetch(SITE + '/oauth/token', { method: 'POST', headers: { authorization: 'Basic ' + Buffer.from(id.trim() + ':' + secret.trim()).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' });
  if (!r.ok) throw Error('Warcraft Logs did not accept the key (' + r.status + '). Check the secrets WCL_ID and WCL_SECRET.');
  token = (await r.json()).access_token;
}
export async function ask(query, variables = {}) {
  for (let i = 0; ; i++) {
    let r = null, err = ''; count.asked++;
    try { r = await fetch(SITE + '/api/v2/client', { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(90000) }); } catch (e) { err = String(e.message || e); }
    if (r?.ok) { const j = await r.json(); if (j.errors?.length && !j.data) throw Error(j.errors[0].message); if (j.errors?.length) console.log('  Warcraft Logs says:', String(j.errors[0].message).slice(0, 300)); return j.data; }
    if (r?.status === 429) throw Object.assign(Error('the hourly limit of the key is used up'), { limit: true });
    if (r && r.status < 500) throw Error('Warcraft Logs answered ' + r.status);
    if (i === 3) throw Error('Warcraft Logs did not answer: ' + (err || r.status));
    await nap(3000 * 2 ** i);
  }
}
export const points = async () => (await ask('{ rateLimitData { limitPerHour pointsSpentThisHour databaseLimitPerHour databasePointsSpentThisHour pointsResetIn } }')).rateLimitData;
// The key has an allowance per hour, and a smaller one for ranking lists (one point each). Waits for the next hour when the rest is too small.
export const enough = (p, lists, all) => p.databaseLimitPerHour - p.databasePointsSpentThisHour >= lists && p.limitPerHour - p.pointsSpentThisHour >= all;
export async function room(lists, all) {
  for (let i = 0; i < 3; i++) {
    const p = await points(); if (enough(p, lists, all)) return;
    console.log('  the allowance of this hour is used up, going on in', Math.ceil(p.pointsResetIn / 60), 'minutes'); await nap((p.pointsResetIn + 10) * 1000);
  }
  throw Object.assign(Error('no allowance left'), { limit: true });
}
