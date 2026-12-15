# Access control policy

**Status:** draft for approval by the Marketing Manager and Telesom IT security.
**Applies to:** everyone with an account in the Telesom Data Collection Tool.

## Roles

| Role | Who gets it | Approved by |
|---|---|---|
| Super Admin | IT staff who run the system (at most 3 people) | Head of IT and the Marketing Manager |
| Admin | Marketing managers who run users, surveys and settings | Marketing Manager |
| Survey Manager | Marketing staff who build surveys, send them and read results | Their line manager |
| Field Agent | Staff and contractors who interview people with the field app | The field supervisor |
| Viewer | People who only read results and reports | Their line manager |

Give the smallest role that lets the person do their job, and only the regions
they work in. Custom roles are created by a Super Admin and recorded in the
activity log.

## Requesting access

1. The line manager sends the request (name, work email, role, regions, reason) to the system admin by email or ticket.
2. Admin and Super Admin roles need the approvers in the table above. With *Settings › Security+ › Admin roles need approval* on, the system also asks a second Super Admin to approve.
3. The system admin creates the account with a temporary password; the user changes it at first sign-in.

## Reviewing access

- Every 3 months a Super Admin completes the **access review** (Security › Access): every active user is kept, changed or deactivated. The completed review is kept as a PDF.
- Accounts not used for 90 days (field agents: not synced for 90 days) are deactivated automatically; accounts never used within 14 days too.

## Removing access

- **Someone leaves Telesom**: HR or the line manager tells the system admin on the last working day; the account is deactivated that day (not deleted, so the history stays) and their field phones are signed out or blocked.
- **Someone changes job**: the role and regions are changed the same week; access they no longer need is removed.
- **A lost or stolen phone**: the agent reports it at once; the supervisor blocks the device (Field Work › Devices).
- **Suspected misuse**: the system admin deactivates the account and follows the incident response plan.
