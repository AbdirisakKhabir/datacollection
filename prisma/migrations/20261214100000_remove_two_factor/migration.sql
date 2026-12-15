-- Authenticator-app (TOTP) two-step login removed; SMS codes will replace it later.
ALTER TABLE `users`
  DROP COLUMN `twoFactorEnabled`,
  DROP COLUMN `twoFactorSecret`,
  DROP COLUMN `recoveryCodes`,
  DROP COLUMN `twoFactorResetAt`;

ALTER TABLE `user_sessions` DROP COLUMN `exportStepUpAt`;

DELETE FROM `settings` WHERE `key` = 'security.twoFactorRoles';
