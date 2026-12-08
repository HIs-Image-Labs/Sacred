# Sacred website

Next.js, exported as static files.

    npm ci
    npm run dev     # http://localhost:3000
    npm run build   # writes out/

The privacy policy and FAQ are imported from `../lib/legal.ts`. Edit them there.

Set the support address in `site.ts`. On Vercel, set the project's Root
Directory to `website` and leave "include files outside the root directory" on.
