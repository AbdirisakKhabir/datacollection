---
title: Users and roles
description: Adding users, roles and permissions, region access.
audience: admins
---

# Users and roles

## Users

**Administration › Users**.

- **Add user**: name, email, phone, language, role, region access, and a password (or *Generate a temporary password*, shown once). Creating users asks you to confirm your password.
- **Region access**: *All regions* or *Selected regions*.
- Row actions: edit, reset password (ends all their sessions), deactivate/activate, unlock, delete.
- The user's page has tabs for permissions, activity and **Sessions** (with *Security › View*): you can end their sessions (*Security › Update*).

There is always at least one active Super Admin, and nobody can change their own role or deactivate themselves.

## Roles and permissions

**Administration › Roles & Permissions**: a matrix of modules × actions (View, Create, Edit, Delete, Export, Publish, Approve). Changing permissions, creating or deleting roles, and giving the Admin or Super Admin role ask for your password.

| Default role | Typical use |
|---|---|
| Super Admin | IT and the system owner (everything) |
| Admin | Marketing managers (everything except roles; Security: view only) |
| Survey Manager | Builds and publishes surveys, reads results |
| Field Agent | Collects interviews with the field app |
| Viewer | Reads dashboards and results |

## Unused accounts

Accounts not used for 90 days (field agents: not synced for 90 days), and accounts never used within 14 days, are deactivated automatically. The user and their admins are notified; an admin can activate the account again.
