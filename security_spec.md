# Folio Security Specification

## Data Invariants
1. **Strict Owner Isolation**: Every path lives under `/users/{userId}`. Only the authenticated user with `request.auth.uid == userId` and `request.auth.token.email_verified == true` may read or write their own profile, documents, pages, bookmarks, or flashcards.
2. **Parent Existence (Master Gate)**: A page (`/pages/{pageId}`) or bookmark (`/bookmarks/{bookmarkId}`) cannot be created or updated unless its parent `/users/{userId}/documents/{docId}` exists.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `id`, `docId`, and `createdAt` can never change after creation; `createdAt` must equal `request.time` on create and `updatedAt` must equal `request.time` on create/update.
4. **No Shadow Fields**: Every `create` checks `hasAll` + `hasOnly`; every `update` checks `affectedKeys().hasOnly(...)` inside named action gates and runs the full `isValid[Entity](incoming())` validator.
5. **Bounded Payloads**: Every string and array enforces strict `.size()` caps to prevent denial-of-wallet resource exhaustion.

## Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1/documents/d1`.
2. Authenticated user `u2` reading `/users/u1` (PII isolation breach).
3. Authenticated user `u1` with `email_verified: false` writing `/users/u1/documents/d1`.
4. Creating a document with `ownerId: "u2"` inside `/users/u1/documents/d1` (identity spoofing).
5. Creating a document with a ghost field `isAdmin: true` (shadow field).
6. Updating a document title to a 50,000-character string (value poisoning).
7. Updating a document to change immutable `ownerId` or `createdAt`.
8. Creating a document with a client-supplied `createdAt` timestamp instead of `request.time`.
9. Creating a page `/users/u1/documents/missing_doc/pages/p_1` when parent document does not exist (orphaned write).
10. Using an invalid document ID containing invalid characters or length > 128 (`isValidId` poisoning).
11. Sending 1,000 strokes in a single page write (array size > 600).
12. Listing `/users/u1/documents` as user `u2` (`allow list` enforcement).
