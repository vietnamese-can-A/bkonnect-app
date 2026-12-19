// Browser clients use explicit Bearer tokens. Only allow known development hosts or named sites.
function browserAccess({ publicBaseUrl, webOrigins = [], production = false }) {
  const trusted = new Set(webOrigins);
  const api = new URL(publicBaseUrl);
  trusted.add(api.origin);
  const devHosts = new Set(['localhost', '127.0.0.1', '[::1]', api.hostname]);
  return (req, res, next) => {
    const origin = req.get('Origin');
    res.vary('Origin');
    if (!origin) return next();
    const url = URL.parse(origin);
    const local = !production && url && url.origin === origin &&
      ['http:', 'https:'].includes(url.protocol) && devHosts.has(url.hostname);
    if (!trusted.has(origin) && !local) {
      return res.status(403).json({ success: false, message: 'Địa chỉ web chưa được phép truy cập API.' });
    }
    res.set('Access-Control-Allow-Origin', origin);
    if (req.method !== 'OPTIONS') return next();
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    return res.sendStatus(204);
  };
}
module.exports = { browserAccess };
