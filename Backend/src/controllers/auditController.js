const asyncHandler = require('express-async-handler');
const models = require('../models');
const { AuditLog, User, Role } = models;

const listAuditLogs = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.action) where.action = req.query.action;
  if (req.query.entity) where.entity = req.query.entity;
  const logs = await AuditLog.findAll({
    where,
    include: [{
      model: User,
      as: 'user',
      attributes: ['id', 'firstName', 'lastName', 'email'],
      include: [{ model: Role, as: 'role', attributes: ['id', 'name', 'label'] }],
    }],
    order: [['createdAt', 'DESC']],
    limit: parseInt(req.query.limit || '200', 10),
    offset: parseInt(req.query.offset || '0', 10),
  });
  res.json(logs);
});

// Note manuelle d'audit (ex: observation de l'auditeur lors d'un controle).
const createManualLog = asyncHandler(async (req, res) => {
  const description = (req.body.description || '').trim();
  if (!description) return res.status(400).json({ error: 'Description requise' });
  const log = await AuditLog.create({
    userId: req.user.id,
    action: 'MANUAL_NOTE',
    entity: 'Note',
    details: JSON.stringify({ description }),
  });
  const withUser = await AuditLog.findByPk(log.id, {
    include: [{
      model: User,
      as: 'user',
      attributes: ['id', 'firstName', 'lastName', 'email'],
      include: [{ model: Role, as: 'role', attributes: ['id', 'name', 'label'] }],
    }],
  });
  res.status(201).json(withUser);
});

module.exports = { listAuditLogs, createManualLog };
