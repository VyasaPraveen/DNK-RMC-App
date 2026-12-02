# DNK RMC — Open Items

## 1. Security fix ready but NOT live (2026-12-02)

Branch `fix/lock-cloud-data-to-staff`. Tested on local Firebase emulators: 16 rules
checks + 21 browser checks pass; the same rules checks fail on the old rules (control).

**Blocked:** the Google account on this machine (Firebase CLI / gcloud) has no
access to Firebase project `dnk-rmc` (403). Needs the project owner to add it as
Owner, or a deploy from the owner's account.

**Rollout, in this exact order (live client data; no step may lose it):**

1. **Backup** `app/main` via the Firestore REST API with an owner token. Save the
   JSON outside the repo and record its SHA-256 and invoice count.
2. **Read users** from that JSON. Every active Admin must have an email. If one does
   not, STOP and ask which email to use. Confirm each listed email has a Firebase
   Auth account (accounts:lookup); never create one with a guessed password.
3. **Write `access/staff`** with `{emails:[active user emails], admins:[active Admin
   emails]}`, all lower-case, using the owner token (bypasses rules).
4. **Deploy hosting first:** `cd deploy && firebase deploy --only hosting:app --project dnk-rmc`.
   The new app also works under the old rules.
5. **Then deploy rules:** `firebase deploy --only firestore:rules --project dnk-rmc`.
   Do this outside plant working hours, so no old open tab is mid-entry.
6. **Verify on the served site:** an anonymous REST read of `app/main` returns 403.
   An admin sign-in works. The `app/main` invoice count and record ids match the step-1 backup.
7. **Revert if anything is wrong:** redeploy the previous `deploy/firestore.rules`
   from `main`, and roll hosting back in Firebase console > Hosting > previous release.
   The step-1 backup restores data through Settings > Restore.

**Client impact:** users with no email on their account can no longer sign in. The
admin must add an email and password for them in Users & Permissions. Password
resets are now by email link only.

## 2. Pre-existing: whole-document "last write wins" sync (not caused by the fix)

The app stores all data as one cloud document. If two devices save within the
same moment, or a device's queued offline write lands after another device's save,
the later write replaces the earlier one. The security fix adds a guard: records
entered while unsynced are merged back on next sign-in, and a local safety copy is
kept. But edits (not additions) can still be overwritten in that race. A proper fix
means per-record documents or transactions; that is a re-architecture, not done.
