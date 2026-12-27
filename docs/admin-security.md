# Admin sign-in and roles

## Sign-in

1. Email and password (Supabase Auth).
2. The account must have a row in `public.admins`. Anyone else is signed straight back out, with the same message as a wrong password. If a real admin sees that message with the right password, check their `admins` row.
3. After 15 minutes without activity (warning at 13) the admin is signed out. The time is remembered in the browser, so it also applies after the tab or browser was closed. The Account page lists the places a person is signed in and can sign out all other devices (`admin_my_sessions()`, migration 0022).

## Keeping the site private

- Every page says `noindex` (`X-Robots-Tag` header and a meta tag), so search engines do not list it. `robots.txt` must keep allowing crawlers, or they never read that. `npm run check:site` guards this.
- Hiding is not protection. To stop strangers opening the site at all: Vercel → the admin project → Settings → Deployment Protection → Vercel Authentication, scope **All Deployments** (free on every plan). Visitors must then be signed in to your Vercel account before the admin sign-in page loads.
- In Supabase → Authentication: turn off "Allow new users to sign up" (the apps never sign people up from the browser), and use a long password that is used nowhere else.
- Check who is an admin: `select email, role from public.admins;` Delete any row you do not recognise.

## Roles

`public.admins.role` is one of `owner`, `reviewer`, `finance`, `support`. The owner can do everything.
The database and the edge functions enforce the rules (`has_role()` and `requireAdmin()`); the screens in
`admin/src/auth/permissions.js` mirror them so a person is never shown a button that will be refused.

| Action | Roles besides owner |
|---|---|
| Open and decide applications, view documents | reviewer |
| See businesses | reviewer, finance, support |
| Hide or show a business, bulk actions (suspend, tag, feature, message, export) | reviewer, support |
| Extend subscriptions in bulk | finance |
| See payments | reviewer, finance, support |
| Confirm, reject, assign payments, handle M-Pesa callbacks | finance |
| Seller messages (read, send, start a conversation, mark resolved or reopen: `admin_set_conversation_resolved()`, migration 0067) | reviewer, support |
| Cancel a broadcast that has not gone out yet (`admin_cancel_broadcast()`, migration 0072; it only takes messages the dispatcher has not claimed) | reviewer, support |
| Flash sales (view, end) | reviewer, support |
| Live activity feed on the Command Center | reviewer |
| Delete or clear items in the live activity feed (`activity.manage`, `admin_delete_activity()`, migration 0059) | reviewer |
| Message templates: edit, disable, enable, delete (`admin_set_template_enabled()`, `admin_delete_template()`, migration 0073; templates the system writes cannot be deleted) | owner only |
| Read the message log and open one message in full (`admin_message_detail()`, migration 0074) | reviewer, support |
| Settings, categories, plans, content, admin accounts | owner only |

Deleting from the live activity feed never changes the audit log. A notification row is deleted for good; an audit row is only hidden from the feed of the admin who deleted it (`admin_activity_dismissals`, one private list per admin), so the Audit page and every other admin still see it.

`admin/src/auth/permissions.test.js` pins these rules. If a migration changes who may call a function, change the table and the test together.
