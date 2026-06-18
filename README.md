# Image Upload Feature

A Multer-based upload API plus a React component for selecting, previewing, and
managing the uploaded images.

## Server (`server/`)

```bash
cd server
npm install
npm start        # runs at http://localhost:4000
```

Endpoints:

| Method | Path                      | Description                                |
|--------|---------------------------|---------------------------------------------|
| POST   | `/api/upload`              | Single image, field name `image`            |
| POST   | `/api/upload/multiple`     | Up to 10 images, field name `images`        |
| GET    | `/api/images`              | List every uploaded image                   |
| DELETE | `/api/images/:filename`    | Delete one uploaded image                    |

Files are saved to `server/uploads/` (created automatically) and served back at
`http://localhost:4000/uploads/<filename>`. Limits: 5MB per file, JPEG/PNG/GIF/WEBP
only, 10 files per request — adjust `MAX_FILE_SIZE`, `MAX_FILES`, and
`ALLOWED_MIME_TYPES` in `server.js` as needed.

## Client (`client/`)

Drop `ImageUpload.jsx` and `ImageUpload.css` into your React app, then:

```jsx
import ImageUpload from './ImageUpload';

function App() {
  return <ImageUpload />;
}
```

The component talks to the server at `http://localhost:4000` by default. To point
it elsewhere (e.g. a deployed API), set `REACT_APP_API_URL` in your app's `.env`:

```
REACT_APP_API_URL=https://your-api.example.com
```

### What it does

- Drag-and-drop or click-to-browse file picker, with client-side validation
  (type and size) before anything is sent to the server.
- Instant local previews using `URL.createObjectURL`, cleaned up on removal/unmount.
- Batch upload with a live progress percentage via `XMLHttpRequest`.
- A gallery of everything already on the server, loaded on mount, with per-image
  delete buttons.

No extra packages are required beyond React itself — fetch and XMLHttpRequest are
both built into the browser.
