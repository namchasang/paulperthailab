// Kip the Barista: checks a Payhip licence key and unlocks the full game.
// (Lemon Squeezy closed to new stores in Nov 2026, so the shop is Payhip.)
// Netlify environment variable (Site configuration > Environment variables):
//   KIP_PAYHIP_SECRET   the product's secret key from the Kip product's edit page on Payhip
//                       (License keys section). Keep it secret: it lives only in Netlify.
//   KIP_MAX_DEVICES     optional, default 3: how many phones/browsers one key may unlock.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const API = 'https://payhip.com/api/v2/license/';

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'invalid' }, 405);
  const secret = process.env.KIP_PAYHIP_SECRET;
  const max = parseInt(process.env.KIP_MAX_DEVICES || '3', 10);
  if (!secret) return json({ ok: false, error: 'not_configured' }, 500);
  let key = '';
  try { key = String((await req.json()).key || '').trim(); } catch (e) {}
  if (key.length < 8 || key.length > 100) return json({ ok: false, error: 'invalid' }, 400);
  const headers = { 'product-secret-key': secret };

  // verify: the key must belong to this product (the secret is per product) and still be enabled
  let d = null;
  try {
    const r = await fetch(API + 'verify?license_key=' + encodeURIComponent(key), { headers });
    const t = await r.text();
    d = t ? JSON.parse(t) : {};
  } catch (e) { return json({ ok: false, error: 'net' }, 502); }
  const lic = (d && d.data) || d || {};
  if (!lic.license_key || lic.enabled === false) return json({ ok: false, error: 'invalid' });
  const uses = Number(lic.uses || 0);
  if (uses >= max) return json({ ok: false, error: 'limit' });

  // count this device
  try {
    await fetch(API + 'usage', { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ license_key: key }) });
  } catch (e) {}
  return json({ ok: true, instance: 'payhip-' + (uses + 1) });
};
