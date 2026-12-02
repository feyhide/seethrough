# Frontend structure

The frontend uses React feature folders, shared UI components, and React Router. Keep route composition in `frontend/src/router.jsx`; the shared shell in `frontend/src/App.jsx` owns session, theme, search, and toast state.

```text
frontend/src/
  App.jsx                         shared application shell
  router.jsx                      URL routes
  main.jsx                        React entry point
  components/
    layout/                       header and sidebar
    ui/                           icons, logo, avatars, thumbnails
  data/                           demo catalogue and static options
  features/
    auth/                         registration and login dialog
    home/                         catalogue and category filtering
    network/                      network lab and simulation
    studio/                       API-backed creator library/uploads
    watch/                        playback interface and ABR demo
  hooks/                          reusable React hooks
  lib/
    api/                          HTTP client and endpoint functions
    validation/                   client-side form and upload checks
  styles.css                      global tokens, reference styles, responsive rules
```

Endpoint functions live under `lib/api`; components should not build fetch requests themselves. Client validation improves feedback but does not replace backend validation. The Go service remains authoritative for credentials, roles, file type, file size, and upload ownership.
