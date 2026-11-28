const asyncHandler = require('express-async-handler');
const fs = require('fs');
const models = require('../models');
const { Tender, TenderDocument, User } = models;
const { TENDER_TYPES, TENDER_STATUSES, PUBLIC_TENDER_STATUSES } = require('../config/constants');
const { writeAudit } = require('../middleware/audit');
const { UPLOAD_DIR } = require('../middleware/upload');
const path = require('path');

function generateReference() {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `AO-${year}-${rand}`;
}

const createTender = asyncHandler(async (req, res) => {
  const body = req.validated;
  if (!TENDER_TYPES.includes(body.type)) return res.status(400).json({ error: 'Type de marche invalide' });
  const tender = await Tender.create({
    reference: generateReference(),
    title: body.title,
    description: body.description,
    type: body.type,
    estimatedBudget: body.estimatedBudget,
    currency: body.currency || 'XOF',
    submissionDeadline: body.submissionDeadline,
    status: 'brouillon',
    createdBy: req.user.id,
  });
  await writeAudit({ user: req.user, action: 'CREATE_TENDER', entity: 'Tender', entityId: tender.id, req });
  res.status(201).json(tender);
});

const listTenders = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.status) where.status = req.query.status;
  const tenders = await Tender.findAll({
    where,
    include: [{ model: TenderDocument, as: 'documents' }],
    order: [['createdAt', 'DESC']],
  });
  res.json(tenders);
});

const listPublishedTenders = asyncHandler(async (req, res) => {
  const tenders = await Tender.findAll({
    where: { status: 'publie' },
    include: [{ model: TenderDocument, as: 'documents' }],
    order: [['publishedAt', 'DESC']],
  });
  res.json(tenders);
});

// Liste publique (sans authentification) : transparence de la commande publique.
const listPublicTenders = asyncHandler(async (req, res) => {
  const where = { status: PUBLIC_TENDER_STATUSES };
  if (req.query.type) where.type = req.query.type;
  const tenders = await Tender.findAll({
    where,
    include: [{ model: TenderDocument, as: 'documents' }],
    order: [['publishedAt', 'DESC']],
  });
  res.json(tenders);
});

const getPublicTender = asyncHandler(async (req, res) => {
  const tender = await Tender.findOne({
    where: { id: req.params.id, status: PUBLIC_TENDER_STATUSES },
    include: [
      { model: TenderDocument, as: 'documents' },
      { model: User, as: 'creator', attributes: ['id', 'firstName', 'lastName'] },
    ],
  });
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable ou non publie' });
  res.json(tender);
});

// Telechargement du cahier des charges : public des lors que l'appel d'offres est publie.
const downloadTenderDocument = asyncHandler(async (req, res) => {
  const doc = await TenderDocument.findOne({ where: { id: req.params.documentId, tenderId: req.params.id } });
  if (!doc) return res.status(404).json({ error: 'Document introuvable' });
  const tender = await Tender.findByPk(req.params.id);
  const isPublic = tender && PUBLIC_TENDER_STATUSES.includes(tender.status);
  if (!isPublic && !req.user) return res.status(404).json({ error: 'Document introuvable' });
  const filePath = path.resolve(doc.filePath);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Fichier introuvable sur le serveur' });
  res.download(filePath, doc.originalName || path.basename(filePath));
});

const getTender = asyncHandler(async (req, res) => {
  const tender = await Tender.findByPk(req.params.id, {
    include: [
      { model: TenderDocument, as: 'documents' },
      { model: User, as: 'creator', attributes: ['id', 'firstName', 'lastName', 'email'] },
    ],
  });
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable' });
  res.json(tender);
});

const updateTender = asyncHandler(async (req, res) => {
  const tender = await Tender.findByPk(req.params.id);
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable' });
  if (tender.status === 'publie' || tender.status === 'cloture')
    return res.status(400).json({ error: 'Appel d\'offres deja publie, modification impossible' });
  const body = req.validated;
  Object.assign(tender, body);
  await tender.save();
  await writeAudit({ user: req.user, action: 'UPDATE_TENDER', entity: 'Tender', entityId: tender.id, req });
  res.json(tender);
});

const submitValidation = asyncHandler(async (req, res) => {
  const tender = await Tender.findByPk(req.params.id);
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable' });
  if (tender.status !== 'brouillon')
    return res.status(400).json({ error: 'Seul un appel d\'offres en brouillon peut etre soumis pour validation' });
  tender.status = 'en_validation';
  await tender.save();
  await tender.reload({ include: [{ model: TenderDocument, as: 'documents' }, { model: User, as: 'creator', attributes: ['id', 'firstName', 'lastName', 'email'] }] });
  await writeAudit({ user: req.user, action: 'SUBMIT_TENDER_VALIDATION', entity: 'Tender', entityId: tender.id, req });
  res.json({ message: 'Appel d\'offres soumis pour validation', tender });
});

const publishTender = asyncHandler(async (req, res) => {
  const tender = await Tender.findByPk(req.params.id);
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable' });
  if (!['brouillon', 'en_validation'].includes(tender.status))
    return res.status(400).json({ error: 'Appel d\'offres deja publie ou cloture' });
  tender.status = 'publie';
  tender.publishedAt = new Date();
  await tender.save();
  await tender.reload({ include: [{ model: TenderDocument, as: 'documents' }, { model: User, as: 'creator', attributes: ['id', 'firstName', 'lastName', 'email'] }] });
  await writeAudit({ user: req.user, action: 'PUBLISH_TENDER', entity: 'Tender', entityId: tender.id, req });
  res.json({ message: 'Appel d\'offres publie', tender });
});

const closeTender = asyncHandler(async (req, res) => {
  const tender = await Tender.findByPk(req.params.id);
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable' });
  if (tender.status !== 'publie')
    return res.status(400).json({ error: 'Seul un appel d\'offres publie peut etre cloture' });
  tender.status = 'cloture';
  await tender.save();
  await tender.reload({ include: [{ model: TenderDocument, as: 'documents' }, { model: User, as: 'creator', attributes: ['id', 'firstName', 'lastName', 'email'] }] });
  await writeAudit({ user: req.user, action: 'CLOSE_TENDER', entity: 'Tender', entityId: tender.id, req });
  res.json({ message: 'Periode de soumission cloturee', tender });
});

// Seance d'ouverture des plis (Module 3) : verrouille les offres et ouvre la phase d'evaluation.
const openBids = asyncHandler(async (req, res) => {
  const tender = await Tender.findByPk(req.params.id);
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable' });
  if (!['publie', 'cloture'].includes(tender.status))
    return res.status(400).json({ error: 'L\'ouverture des plis n\'est possible qu\'apres publication ou cloture' });
  const deadlinePassed = tender.submissionDeadline && new Date(tender.submissionDeadline) < new Date();
  if (!deadlinePassed && !req.body.force)
    return res.status(400).json({ error: 'La date limite de soumission n\'est pas encore atteinte (forcer si necessaire)' });

  const { Bid } = models;
  await Bid.update(
    { status: 'en_evaluation' },
    { where: { tenderId: tender.id, status: 'deposee' } }
  );
  tender.status = 'en_evaluation';
  await tender.save();
  await tender.reload({ include: [{ model: TenderDocument, as: 'documents' }, { model: User, as: 'creator', attributes: ['id', 'firstName', 'lastName', 'email'] }] });
  await writeAudit({ user: req.user, action: 'OPEN_BIDS', entity: 'Tender', entityId: tender.id, req });
  res.json({ message: 'Seance d\'ouverture des plis tenue, offres deverrouillees pour evaluation', tender });
});

const cancelTender = asyncHandler(async (req, res) => {
  const tender = await Tender.findByPk(req.params.id);
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable' });
  if (['attribue', 'archive', 'annule'].includes(tender.status))
    return res.status(400).json({ error: 'Cet appel d\'offres ne peut plus etre annule' });
  tender.status = 'annule';
  await tender.save();
  await tender.reload({ include: [{ model: TenderDocument, as: 'documents' }, { model: User, as: 'creator', attributes: ['id', 'firstName', 'lastName', 'email'] }] });
  await writeAudit({
    user: req.user,
    action: 'CANCEL_TENDER',
    entity: 'Tender',
    entityId: tender.id,
    req,
    details: { reason: req.body.reason || '' },
  });
  res.json({ message: 'Appel d\'offres annule', tender });
});

const archiveTender = asyncHandler(async (req, res) => {
  const tender = await Tender.findByPk(req.params.id);
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable' });
  tender.status = 'archive';
  tender.archivedAt = new Date();
  await tender.save();
  await writeAudit({ user: req.user, action: 'ARCHIVE_TENDER', entity: 'Tender', entityId: tender.id, req });
  res.json({ message: 'Archive' });
});

const addTenderDocument = asyncHandler(async (req, res) => {
  const tender = await Tender.findByPk(req.params.id);
  if (!tender) return res.status(404).json({ error: 'Appel d\'offres introuvable' });
  if (!req.file) return res.status(400).json({ error: 'Aucun fichier envoye' });
  const doc = await TenderDocument.create({
    tenderId: tender.id,
    label: req.body.label || 'Cahier des charges',
    filePath: path.relative(process.cwd(), req.file.path),
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
  });
  await writeAudit({ user: req.user, action: 'ADD_TENDER_DOC', entity: 'TenderDocument', entityId: doc.id, req });
  res.status(201).json(doc);
});

module.exports = {
  createTender,
  listTenders,
  listPublishedTenders,
  listPublicTenders,
  getPublicTender,
  downloadTenderDocument,
  getTender,
  updateTender,
  submitValidation,
  publishTender,
  closeTender,
  openBids,
  cancelTender,
  archiveTender,
  addTenderDocument,
};
