# Desktop app

A change users can see also updates the user guide in `apps/web/content/docs/` in the same pull request. When a change alters what the app reads, asks for or sends, it also updates the privacy page, `apps/web/app/privacy/page.tsx`.

The permission onboarding and the in-app tutorial are generic kits that know nothing about the shelf:

- Onboarding: `src/main/permissions/`, `src/renderer/onboarding/`, `src/shared/onboarding.ts`.
- Tutorial: `src/main/tutorial/`, `src/renderer/tutorial/`, `src/shared/tutorial.ts`.

Shelf's own copy, keys, steps and `data-coach` anchors go in the adapters, `src/main/shelf-onboarding.ts` and `src/main/shelf-tutorial.ts`. Commit a fix to a kit on its own, apart from adapter or shelf changes.
