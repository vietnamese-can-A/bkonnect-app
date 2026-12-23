const { Buffer } = require('node:buffer');
const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const { existsSync } = require('node:fs');
const { mkdir, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { photoBody, readPhoto } = require('./photos');
const { requireThat } = require('./validation');

const linkSeconds = 5 * 60;

// Photos that prove ownership. Each claimant has a folder outside /uploads, so nobody can attach
// another person's photo. The app's image view cannot send a session token, so a participant of the
// claim asks for a signed link, which works for five minutes.
function claimPhotos({ dataDir, publicBaseUrl }) {
  const root = join(dataDir, 'claim-photos');
  // A new key at each start only means that links from before a restart stop working.
  const key = randomBytes(32);
  const sign = (path, expires) => createHmac('sha256', key).update(path + '?' + expires).digest('base64url');

  return {
    // Checked before the name is stored in claims.proof_image_url.
    has: (userId, name) => /^[0-9a-f-]{36}\.(png|jpg)$/.test(name) && existsSync(join(root, userId, name)),

    link(userId, name) {
      const path = userId + '/' + name;
      const expires = Math.floor(Date.now() / 1000) + linkSeconds;
      return publicBaseUrl + '/claim-photos/' + path + '?expires=' + expires + '&signature=' + sign(path, expires);
    },

    install(app, api) {
      app.get('/claim-photos/:userId/:name', (req, res) => {
        const path = req.params.userId + '/' + req.params.name;
        const { expires, signature } = req.query;
        const expected = Buffer.from(sign(path, expires));
        const given = Buffer.from(typeof signature === 'string' ? signature : '');
        requireThat(given.length === expected.length && timingSafeEqual(given, expected)
          && Number(expires) > Date.now() / 1000, 403, 'Đường dẫn ảnh đã hết hạn.');
        res.set({ 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'; sandbox" });
        res.sendFile(path, { root, cacheControl: false });
      });
      api.post('/claim-photos', photoBody, async (req, res) => {
        const { bytes, name } = await readPhoto(req);
        await mkdir(join(root, req.user.id), { recursive: true });
        await writeFile(join(root, req.user.id, name), bytes, { flag: 'wx' });
        res.status(201).json({ success: true, data: { proofPhoto: name } });
      });
    },
  };
}
module.exports = { claimPhotos };
