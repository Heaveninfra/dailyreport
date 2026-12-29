# Security Specification — SiteLedger Firestore Rules

## 1. Data Invariants
1. **Admin Authority**: Only the bootstrapped admin (`azzaro.heaveninfra@gmail.com`, verified email) or users explicitly listed in `/managerInvites/{emailKey}` (verified email) can manage sites, contractors, labour rates, opening balances, manager invites, and edit/delete submitted labour reports.
2. **Site-Scoped Engineer Isolation**: A site engineer can ONLY read and create labour entries inside `/sites/{siteId}/entries/{entryId}` where their verified email is currently present in parent `/sites/{siteId}.assignedEmails`. Revoking them from `assignedEmails` immediately revokes subcollection access.
3. **Immutable Engineer Reports**: Once a labour entry is created (`entryLocked: true`), site engineers have NO `update` or `delete` permission on it. Only verified admins can edit entries (`editedByAdmin: true`).
4. **Rate & PII Isolation**: Labour rates and contractor phone numbers live in `/contractorRates/{contractorId}` (admin-only). `/users/{uid}` is restricted to owner or admin.
5. **No Shadow Fields & Strict Bounds**: Every create and update enforces exact key allowlists, string length limits, regex patterns, numeric range bounds, and server timestamps (`request.time`).
6. **Parent Integrity**: Every labour entry creation verifies that the parent site exists and the referenced `contractorId` exists in `/contractors`.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Request with `email: "azzaro.heaveninfra@gmail.com"` and `email_verified: false` reading `/contractorRates/c1`.
2. **Engineer Editing Own Submitted Entry**: Assigned engineer sends `update` to `/sites/site1/entries/e1` changing `skilledCount` from `2` to `5`.
3. **Engineer Deleting Submitted Entry**: Assigned engineer sends `delete` on `/sites/site1/entries/e1`.
4. **Cross-Site Submission**: Engineer assigned only to `site1` sends `create` to `/sites/site2/entries/e2`.
5. **Engineer Creating Contractor**: Engineer sends `create` to `/contractors/c9` with `{ name: "Fake", trade: "Steel", status: "active" }`.
6. **Engineer Reading Labour Rates**: Engineer sends `get` or `list` on `/contractorRates`.
7. **Shadow Field Injection**: Engineer creates entry in `/sites/site1/entries/e3` including ghost field `isApproved: true`.
8. **Forged Identity**: Engineer creates entry with `createdBy: "someone-else-uid"` instead of `request.auth.uid`.
9. **Client Timestamp Forgery**: Engineer creates entry with `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
10. **Orphan Contractor Reference**: Engineer creates entry with `contractorId: "non-existent-contractor"`.
11. **Value Poisoning / Out-of-Range Count**: Engineer creates entry with `skilledCount: 99999` or `remark: "x".repeat(500)`.
12. **Blanket List / PII Read**: Unassigned signed-in user sends `list` on `/users`, `/sites`, or `/contractors`.
