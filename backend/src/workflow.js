const { listLost } = require('./modules/lost-posts/lost-post.repository');
const { lostService } = require('./modules/lost-posts/lost-post.service');
const { listClaims, getClaim, getClaimPhoto } = require('./modules/claims/claim.repository');
const { createClaim, decide } = require('./modules/claims/claim.service');
const { handover } = require('./modules/handover/handover.service');

function installWorkflow(api, db, photos) {
  const lost = lostService(db);
  const ok = async (res, data, status = 200) => {
    const value = await data;
    res.status(status).json({ success: true, data: value });
  };

  api.post('/lost-posts', (req, res) => ok(res, lost.create(req.user.id, req.body), 201));
  api.get('/lost-posts', (req, res) => ok(res, listLost(db, req.user.id)));
  api.get('/lost-posts/:id', (req, res) => ok(res, lost.get(req.user.id, req.params.id)));
  api.patch('/lost-posts/:id', (req, res) => ok(res, lost.update(req.user.id, req.params.id, req.body)));
  api.delete('/lost-posts/:id', async (req, res) => {
    await lost.remove(req.user.id, req.params.id);
    res.sendStatus(204);
  });
  api.post('/lost-posts/:id/close', (req, res) => ok(res, lost.close(req.user.id, req.params.id)));

  api.post('/items/:id/claim', (req, res) => ok(res, createClaim(db, req.user.id, req.params.id, req.body, photos), 201));
  api.get('/claims', (req, res) => ok(res, listClaims(db, req.user.id)));
  api.get('/claims/:id', (req, res) => ok(res, getClaim(db, req.user.id, req.params.id)));
  api.get('/claims/:id/photo', async (req, res) => {
    const { claimantId, name } = await getClaimPhoto(db, req.user.id, req.params.id);
    await ok(res, { url: photos.link(claimantId, name) });
  });
  for (const decision of ['accept', 'reject']) {
    api.post('/claims/:id/' + decision, (req, res) => ok(res, decide(db, req.user.id, req.params.id, decision)));
  }
  api.post('/claims/:id/confirm', (req, res) => ok(res, handover(db, req.user.id, req.params.id, false)));
  api.post('/claims/:id/reopen', (req, res) => ok(res, handover(db, req.user.id, req.params.id, true)));
}

module.exports = { installWorkflow, listLost, listClaims };
