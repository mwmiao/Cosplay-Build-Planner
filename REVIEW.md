# Review instructions

The worst failure here is a self-hoster losing data or a private project becoming public. Always mark these Important:
- A migration that drops, renames or rewrites existing data, or isn't backwards-compatible.
- Recalculated historical payments, or a money record missing currency, rate or base amount.
- Unpublished projects or unchosen fields reachable by other users or guests.
- Photos stored with location data; account deletion or export that misses some of the user's data.

Every finding needs a file and line as evidence. When a bug pattern appears, list every place it occurs.
Skip `package-lock.json`, `prisma/migrations/*` formatting, screenshots and anything `scripts/check.sh` or CI already checks.
Style issues are Nits, at most 5.
