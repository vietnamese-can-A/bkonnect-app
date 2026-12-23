const express = require('express');
const { mkdirSync } = require('node:fs');
const { writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { photoBody, readPhoto } = require('./photos');

// Public item images only. Private claim photos are in claim-photos.js and never served here.
function installUploads(app, api, { dataDir, publicBaseUrl }) {
  const directory = join(dataDir, 'uploads');
  mkdirSync(directory, { recursive: true });
  app.use('/uploads', express.static(directory, {
    index: false, redirect: false, maxAge: '7d', immutable: true,
    setHeaders(res) { res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox"); },
  }));

  api.post('/upload', photoBody, async (req, res) => {
    const { bytes, fileId, name } = await readPhoto(req);
    await writeFile(join(directory, name), bytes, { flag: 'wx' });
    res.status(201).json({ success: true, data: {
      fileId, imageUrl: publicBaseUrl + '/uploads/' + name,
    } });
  });
}
module.exports = { installUploads };
