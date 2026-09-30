# CleanLens website

Marketing landing page for the CleanLens VS Code extension. Next.js 16 (App Router), React 19, Tailwind 4, i18next, Three.js, GSAP.

```bash
npm install
npm run dev     # http://localhost:3000 → redirects to /ar, /en or /tr
npm run build
```

- **Languages:** `app/i18n/locales/{ar,en,tr}/translation.json`, settings in `app/i18n/settings.js` (Arabic is the fallback and the only RTL language). Rich text in translations uses tags mapped in `components/Global/RichText/RichText.tsx` (`<hl>`, `<code>`, `<kbd>`, `<mk>` for the Marketplace link, …).
- **Locale routing:** `proxy.ts` redirects `/` using the `i18next` cookie, then `Accept-Language`, then Arabic.
- **Extension version / Marketplace link:** `lib/constants.ts`. Bump `EXTENSION_VERSION` when releasing.
- Needs Node ≥ 20.9.
