const asyncHandler = require('express-async-handler');
const { verifyToken } = require('../utils/security');
const models = require('../models');
const { User } = models;

// Comme `authenticate`, mais ne bloque jamais la requete : utile pour les routes
// publiques (transparence des marches publics) qui veulent neanmoins savoir
// si un utilisateur est connecte (ex: telechargement de document).
const optionalAuthenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next();

  try {
    const payload = verifyToken(token);
    const user = await User.findByPk(payload.sub, {
      include: [{ model: User.associations.role.target, as: 'role' }],
    });
    if (user && user.isActive) {
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role ? user.role.name : null,
        permissions: user.role ? JSON.parse(user.role.permissions || '[]') : [],
        firstName: user.firstName,
        lastName: user.lastName,
      };
    }
  } catch (e) {
    // token invalide : on continue en visiteur anonyme
  }
  next();
});

module.exports = optionalAuthenticate;
