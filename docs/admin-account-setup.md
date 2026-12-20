# PAWJAI admin accounts

## First sign-in

1. Open [PawJai Admin](https://www.pawjaipet.com/admin/login) and choose **First time or forgot your password?**
2. Use the existing owner mailbox for initial setup. Enter the one-time code on that same page. If you receive a verification link, open it in the same browser.
3. Choose a private passphrase with at least 15 characters and at most 72 UTF-8 bytes. Use a password manager. Sign in with the new password.

This sets the password for the Supabase account associated with that address. If you use the same email on the public PawJai site, its password changes too. Your Google account password stays unchanged.

## Add or remove a founder

The owner opens **My account → Founder access**, enters a founder’s individual email, confirms the owner password and selects **Approve founder**. Approval allows full HQ access once setup is complete. It sends no email. Have the founder follow the first sign-in steps with their own mailbox. Use a new email or a verified personal PawJai account. Keep partner shelter accounts separate.

To remove someone, choose **Remove access** beside their email, enter the owner password and confirm. The next server check denies their existing admin sessions. Their public PawJai account remains intact.

## Passwords and accountability

- Each founder can change their own password under **My account** using their current password. Forgotten passwords use the same email-code flow as initial setup.
- Changing or resetting a password requires signing in again. **Sign out** ends the current session. The existing Supabase refresh flow keeps valid sessions active between visits.
- [Audit log](https://www.pawjaipet.com/admin/audit) shows admin sign-ins, password events, access changes and other recorded actions in Bangkok time. Use individual addresses for attribution.

## Operations

- The server reads the owner email from `PAWJAI_ADMIN_EMAIL`, then the previous `PAWJAI_ADMIN_GOOGLE_EMAIL`, with the existing PawJai mailbox as the default. Keep ownership of that inbox protected.
- Email delivery uses the existing Resend key and verified PawJai sender. If the key is absent, Supabase sends a code or link using its configured template. Allow the production /auth/callback redirect for email links. The public response is intentionally identical for approved and unknown addresses. For missing codes, check the spam folder, Resend delivery events and server logs. Do not forward codes.
- Additional founder approvals and activation versions live in Supabase Auth server-managed app metadata, bound to the verified mailbox. The app does not promote public profile roles. Signing in on the public site does not open HQ. A successful admin password login writes a session reference in `admin_audit_events`. Removing that event ends HQ access for that session.
- Keep the audit and rate-limit tables available. Login fails closed when those checks fail. Never restore founder metadata from cached account objects.
- Partner shelter access is managed separately in **Accounts → Shelter accounts**. Shelter staff use [the Shelter Portal](https://www.pawjaipet.com/shelter).
