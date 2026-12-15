---
title: System page and activity log
description: Checking that everything works, and who did what.
audience: admins
---

# System page and activity log

## System

**Administration › System** refreshes every 30 seconds: app and database, scheduled jobs (red when late or failing), email, storage and queues, backups (with the activity log chain head), errors, and any **emergency switch** that is on.

## Activity log

**Administration › Activity Log** records who did what and when: sign-ins, changes to users, roles, surveys and settings, exports, security events. Filter and export to CSV (password confirmation, watermark).

The log is **tamper-evident**: each entry is chained to the previous one with a hash, the app's database user can't change old entries, and the whole chain is verified every night.
