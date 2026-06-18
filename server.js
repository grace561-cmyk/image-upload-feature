const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 4000;

const UPLOAD_DIR = path.join(__dirname, 'uploads');
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB per file
const MAX_FILES = 10;

// Make sure the uploads folder exists before anything tries to write to it
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.use(cors());
app.use(express.json());

// Serve uploaded files so the frontend can render them by URL
app.use('/uploads', express.static(UPLOAD_DIR));

// --- Multer configuration ---------------------------------------------

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('UNSUPPORTED_FILE_TYPE'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES
  }
});

// --- Helpers -------------------------------------------------------------

function toPublicFile(req, file) {
  return {
    filename: file.filename,
    originalName: file.originalname,
    size: file.size,
    mimeType: file.mimetype,
    url: `${req.protocol}://${req.get('host')}/uploads/${file.filename}`
  };
}

// --- Routes ----------------------------------------------------------------

// Upload a single image. Field name: "image"
app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file was uploaded.' });
  }
  res.status(201).json({ file: toPublicFile(req, req.file) });
});

// Upload multiple images at once. Field name: "images"
app.post('/api/upload/multiple', upload.array('images', MAX_FILES), (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'No files were uploaded.' });
  }
  const files = req.files.map((file) => toPublicFile(req, file));
  res.status(201).json({ files });
});

// List every image currently stored on the server
app.get('/api/images', (req, res) => {
  fs.readdir(UPLOAD_DIR, (err, filenames) => {
    if (err) {
      return res.status(500).json({ error: 'Could not read uploads folder.' });
    }
    const images = filenames
      .filter((name) => !name.startsWith('.'))
      .map((filename) => ({
        filename,
        url: `${req.protocol}://${req.get('host')}/uploads/${filename}`
      }));
    res.json({ images });
  });
});

// Delete a single uploaded image
app.delete('/api/images/:filename', (req, res) => {
  const filename = path.basename(req.params.filename); // prevents path traversal
  const filePath = path.join(UPLOAD_DIR, filename);

  fs.unlink(filePath, (err) => {
    if (err) {
      if (err.code === 'ENOENT') {
        return res.status(404).json({ error: 'File not found.' });
      }
      return res.status(500).json({ error: 'Could not delete file.' });
    }
    res.json({ deleted: filename });
  });
});

// --- Error handling ----------------------------------------------------------

// Multer raises errors via next(err); this catches them and responds with
// a clean JSON message instead of leaking a stack trace.
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: `File too large. Max size is ${MAX_FILE_SIZE / (1024 * 1024)}MB.` });
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: `Too many files. Max is ${MAX_FILES} per upload.` });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err && err.message === 'UNSUPPORTED_FILE_TYPE') {
    return res.status(400).json({ error: 'Only JPEG, PNG, GIF, and WEBP images are allowed.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

app.listen(PORT, () => {
  console.log(`Image upload server running at http://localhost:${PORT}`);
});
