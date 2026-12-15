---
title: The Security Center
description: Alerts, sessions, access reviews and approvals.
audience: admins
---

# The Security Center

**Administration › Security** (*Security › View*; changes need *Security › Update*).

## Overview

Open alerts by severity, active sessions, unused accounts soon deactivated, the last access review, key rotation, log chain check and security scan, emergency switches, the **security checklist score**, and the **security routine** (mark tasks done with a note).

## Alerts

Suspicious activity found automatically, for example:

| Alert | Severity |
|---|---|
| An account locked by failed sign-ins | Medium |
| Failed sign-ins on 10+ accounts from one address | High |
| Admin signing in between 23:00 and 05:00 | Low |
| Someone given Admin/Super Admin or powerful permissions | High |
| Large or many exports | Medium |
| More than 50 responses deleted in an hour | High |
| Security, retention or email settings changed | Medium |
| A blocked phone still connecting, or one phone in two far places | High |
| Public survey flooding or many bot-check failures | Medium |
| Activity log chain broken | Critical |
| Scheduled jobs called with a wrong secret | High |

High and Critical alerts email the security contacts at once and notify Super Admins; Medium ones go into the 08:00 daily summary. Set each alert to *Investigating*, then *Resolved* or *False alarm*, with notes.

## Sessions

Every active session in the system. End one or many (password confirmation).

## Access

- **Access review** every 3 months: Keep, Change or Deactivate each active user, then complete it and keep the PDF.
- **Who can do what**: by user, by sensitive permission, and recent changes; Excel export.
- **Approvals**: exports with phone numbers and admin role changes waiting for a second person.

## Settings

Opens **Settings › Security+**.
