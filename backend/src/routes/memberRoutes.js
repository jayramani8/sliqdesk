const express = require('express');
const Joi = require('joi');
const { memberController } = require('../controllers/memberController');
const authenticate = require('../middleware/authenticate');
const tenantGuard = require('../middleware/tenantGuard');
const authorizeRoles = require('../middleware/authorizeRoles');
const validate = require('../middleware/validate');
const { ROLES, ROLE_VALUES } = require('../config/constants');

const router = express.Router();

const addMemberSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(80).required(),
    email: Joi.string().trim().email().required(),
    password: Joi.string().min(8).max(128).required(),
    role: Joi.string()
      .valid(...ROLE_VALUES)
      .required(),
  }),
};

const updateRoleSchema = {
  body: Joi.object({
    role: Joi.string()
      .valid(...ROLE_VALUES)
      .required(),
  }),
};

router.use(authenticate, tenantGuard);

// All authenticated org members can list members (needed for assignee dropdowns & display)
router.get('/', memberController.listMembers);

// Only Admin can add, update role, or remove organization members
router.post('/', authorizeRoles(ROLES.ADMIN), validate(addMemberSchema), memberController.addMember);
router.patch(
  '/:memberId/role',
  authorizeRoles(ROLES.ADMIN),
  validate(updateRoleSchema),
  memberController.updateMemberRole
);
router.delete('/:memberId', authorizeRoles(ROLES.ADMIN), memberController.removeMember);

module.exports = router;
