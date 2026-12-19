const { Buffer } = require('node:buffer');
const express = require('express');
const { randomUUID } = require('node:crypto');
const { mkdirSync } = require('node:fs');
const { writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const { requireThat } = require('./validation');

const maxBytes = 10 * 1024 * 1024;
const png = Buffer.from('89504e470d0a1a0a', 'hex');
const jpeg = Buffer.from('ffd8ff', 'hex');

// Public found-item images only. Private claim evidence is text, never served here.
function installUploads(app, api, { dataDir, publicBaseUrl }) {
  const directory = join(dataDir, 'uploads');
  mkdirSync(directory, { recursive: true });
  app.use('/uploads', express.static(directory, {
    index: false, redirect: false, maxAge: '7d', immutable: true,
    setHeaders(res) { res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox"); },
  }));

  // Bound the entire multipart request before parsing, including form metadata.
  api.post('/upload', express.raw({
    type: 'multipart/form-data', limit: maxBytes + 16 * 1024, inflate: false,
  }), async (req, res) => {
    requireThat(Buffer.isBuffer(req.body), 415, 'Cần multipart/form-data.');
    let form;
    try {
      form = await new Response(req.body, {
        headers: { 'Content-Type': req.get('content-type') },
      }).formData();
    } catch {
      requireThat(false, 400, 'Form tải ảnh không hợp lệ.');
    }
    const file = form.get('file');
    requireThat(file instanceof File && file.size && Array.from(form).length === 1,
      400, 'Cần đúng một ảnh ở trường file.');
    requireThat(file.size <= maxBytes, 413, 'Ảnh tối đa 10 MiB.');
    const bytes = Buffer.from(await file.arrayBuffer());
    const isPng = file.type === 'image/png' && bytes.subarray(0, 8).equals(png)
      && bytes.toString('ascii', 12, 16) === 'IHDR' && bytes.subarray(-8, -4).toString('ascii') === 'IEND';
    const isJpeg = ['image/jpeg', 'image/jpg'].includes(file.type) && bytes.subarray(0, 3).equals(jpeg)
      && bytes.readUInt16BE(bytes.length - 2) === 0xffd9;
    requireThat(isPng || isJpeg, 415, 'Chỉ nhận tệp PNG hoặc JPEG hợp lệ.');
    const fileId = randomUUID();
    const name = fileId + (isPng ? '.png' : '.jpg');
    await writeFile(join(directory, name), bytes, { flag: 'wx' });
    res.status(201).json({ success: true, data: {
      fileId, imageUrl: publicBaseUrl + '/uploads/' + name,
    } });
  });
}
module.exports = { installUploads };
