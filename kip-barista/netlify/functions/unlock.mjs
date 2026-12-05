// Kip the Barista: checks a Lemon Squeezy licence key and unlocks the full game.
// Netlify environment variables (Site settings > Environment variables):
//   KIP_LS_STORE_ID    your Lemon Squeezy store id (a number)
//   KIP_LS_PRODUCT_ID  the Kip the Barista product id (a number)
// No secret API key is needed: Lemon Squeezy's licence endpoints are public,
// and the ids stop keys from other stores or products unlocking the game.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });

export default async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'invalid' }, 405);
  const storeId = process.env.KIP_LS_STORE_ID, productId = process.env.KIP_LS_PRODUCT_ID;
  if (!storeId || !productId) return json({ ok: false, error: 'not_configured' }, 500);
  let key = '';
  try { key = String((await req.json()).key || '').trim(); } catch (e) {}
  if (key.length < 8 || key.length > 100) return json({ ok: false, error: 'invalid' }, 400);

  const call = (path, params) => fetch('https://api.lemonsqueezy.com/v1/licenses/' + path, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  }).then(r => r.json()).catch(() => null);

  // activate counts this device against the key's activation limit (set on the product in Lemon Squeezy)
  const d = await call('activate', { license_key: key, instance_name: 'Kip the Barista (web)' });
  if (!d) return json({ ok: false, error: 'net' }, 502);
  const m = d.meta || {};
  if (m.store_id != null && (String(m.store_id) !== String(storeId) || String(m.product_id) !== String(productId)))
    return json({ ok: false, error: 'wrong_product' });
  if (!d.activated) {
    const err = String(d.error || '');
    return json({ ok: false, error: /limit/i.test(err) ? 'limit' : 'invalid' });
  }
  if (!d.license_key || d.license_key.status === 'disabled' || d.license_key.status === 'expired')
    return json({ ok: false, error: 'invalid' });
  return json({ ok: true, instance: d.instance ? d.instance.id : '' });
};
