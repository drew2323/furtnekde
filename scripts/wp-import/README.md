# WordPress content import

One-off migration of the old furtnekde.cz WordPress (Elementor) site into Payload CMS (issue #11).

1. `python3 scripts/wp-import/extract.py fetch` downloads pages, posts, media metadata and the
   per-page Elementor CSS (section background photos) into `scripts/wp-import/.cache/` (git-ignored).
2. `python3 scripts/wp-import/extract.py build` converts them into `content/wp-snapshot.json`
   (committed, reviewable). Elementor template/lorem content and hidden elements are dropped.
3. `pnpm import:wp` prints a dry run; `WP_IMPORT_APPLY=1 pnpm import:wp` writes pages, posts,
   media (downloaded from the old site), navigation and footer into the database from `DATABASE_URL`.
   The import is idempotent: pages/posts match by slug, media by file name.

After the import, content is edited only in the Payload admin; the snapshot is not a source of truth.

Not migrated on purpose: `kurz-letadlem-s-detmi` (duplicate of `letadlem-s-miminky-a-malymi-detmi`,
301 in `next.config.ts`). Old post URLs at the site root redirect to `/blog/<slug>`.

Sign-up forms (Elementor) are imported as `leadForm` placeholders that send nothing; FAPI order forms
are imported as `fapiForm` blocks with the original form ID.

Running the import against production requires the separate launch issue, a fresh backup and a
rollback plan (see `docs/OPERATIONS.md`).
