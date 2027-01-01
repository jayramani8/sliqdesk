const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { ROLES } = require('../config/constants');
const Organization = require('../models/Organization');
const User = require('../models/User');
const AppError = require('../utils/AppError');

const slugify = (text) => {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'org';
};

const generateUniqueSlug = async (name) => {
  const base = slugify(name);
  const existing = await Organization.exists({ slug: base });
  if (!existing) {
    return base;
  }
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
};

const signToken = (user) => {
  return jwt.sign(
    {
      sub: user._id.toString(),
      orgId: user.organizationId.toString(),
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
};

const formatUser = (user) => ({
  id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  organizationId: user.organizationId.toString(),
  createdAt: user.createdAt,
});

const formatOrganization = (org) => ({
  id: org._id.toString(),
  name: org.name,
  slug: org.slug,
  createdAt: org.createdAt,
});

const signup = async ({ organizationName, name, email, password }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const existingUser = await User.exists({ email: normalizedEmail });
  if (existingUser) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
  }

  const slug = await generateUniqueSlug(organizationName);
  const organization = await Organization.create({
    name: organizationName.trim(),
    slug,
  });

  try {
    const passwordHash = await bcrypt.hash(password, env.bcryptSaltRounds);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: ROLES.ADMIN,
      organizationId: organization._id,
    });

    const token = signToken(user);

    return {
      token,
      user: formatUser(user),
      organization: formatOrganization(organization),
    };
  } catch (err) {
    // Roll back organization creation if user creation fails
    await Organization.deleteOne({ _id: organization._id });
    throw err;
  }
};

const login = async ({ email, password }) => {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const organization = await Organization.findById(user.organizationId).lean();
  if (!organization) {
    throw new AppError('Organization not found', 404, 'ORGANIZATION_NOT_FOUND');
  }

  const token = signToken(user);

  return {
    token,
    user: formatUser(user),
    organization: formatOrganization(organization),
  };
};

const getProfile = async (userContext) => {
  const [user, organization] = await Promise.all([
    User.findOne({
      _id: userContext.id,
      organizationId: userContext.organizationId,
    }).lean(),
    Organization.findById(userContext.organizationId).lean(),
  ]);

  if (!user || !organization) {
    throw new AppError('Account not found', 404, 'NOT_FOUND');
  }

  return {
    user: formatUser(user),
    organization: formatOrganization(organization),
  };
};

module.exports = {
  signup,
  login,
  getProfile,
  signToken,
  formatUser,
};
