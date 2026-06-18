import { useCallback, useEffect, useRef, useState } from 'react';
import './ImageUpload.css';

// Point this at wherever the Express + Multer server from server.js is running.
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:4000';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB, matches the server limit

let idCounter = 0;
const nextId = () => `pending-${Date.now()}-${idCounter++}`;

export default function ImageUpload() {
  const [pendingFiles, setPendingFiles] = useState([]); // files chosen but not yet uploaded
  const [gallery, setGallery] = useState([]); // files already on the server
  const [isDragActive, setIsDragActive] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const inputRef = useRef(null);

  // Load whatever is already on the server when the component mounts
  useEffect(() => {
    fetchGallery();
  }, []);

  // Revoke local preview URLs when the component unmounts to avoid leaking memory
  useEffect(() => {
    return () => {
      pendingFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function fetchGallery() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/images`);
      if (!response.ok) throw new Error('Failed to load images');
      const data = await response.json();
      setGallery(data.images || []);
    } catch (err) {
      setStatusMessage('Could not load existing images from the server.');
    }
  }

  function validateFile(file) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      return 'Only JPEG, PNG, GIF, and WEBP images are allowed.';
    }
    if (file.size > MAX_FILE_SIZE) {
      return 'File is larger than 5MB.';
    }
    return null;
  }

  const addFiles = useCallback((fileList) => {
    const incoming = Array.from(fileList).map((file) => {
      const error = validateFile(file);
      return {
        id: nextId(),
        file,
        previewUrl: URL.createObjectURL(file),
        status: error ? 'invalid' : 'pending',
        error
      };
    });
    setPendingFiles((prev) => [...prev, ...incoming]);
  }, []);

  function handleInputChange(e) {
    if (e.target.files?.length) {
      addFiles(e.target.files);
    }
    e.target.value = ''; // allow re-selecting the same file later
  }

  function handleDrop(e) {
    e.preventDefault();
    setIsDragActive(false);
    if (e.dataTransfer.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  }

  function handleDragOver(e) {
    e.preventDefault();
    setIsDragActive(true);
  }

  function handleDragLeave() {
    setIsDragActive(false);
  }

  function removePendingFile(id) {
    setPendingFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  function uploadFiles() {
    const validFiles = pendingFiles.filter((item) => item.status === 'pending');
    if (validFiles.length === 0) return;

    const formData = new FormData();
    validFiles.forEach((item) => formData.append('images', item.file));

    setIsUploading(true);
    setStatusMessage('Uploading…');

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}/api/upload/multiple`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        setStatusMessage(`Uploading… ${percent}%`);
      }
    };

    xhr.onload = () => {
      setIsUploading(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        const data = JSON.parse(xhr.responseText);
        setStatusMessage(`Uploaded ${data.files.length} image${data.files.length === 1 ? '' : 's'}.`);
        // Clear the uploaded items out of the pending list and refresh the gallery
        validFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl));
        setPendingFiles((prev) => prev.filter((item) => item.status !== 'pending'));
        fetchGallery();
      } else {
        const data = JSON.parse(xhr.responseText || '{}');
        setStatusMessage(data.error || 'Upload failed. Please try again.');
      }
    };

    xhr.onerror = () => {
      setIsUploading(false);
      setStatusMessage('Upload failed. Check your connection and try again.');
    };

    xhr.send(formData);
  }

  async function deleteImage(filename) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/images/${encodeURIComponent(filename)}`, {
        method: 'DELETE'
      });
      if (!response.ok) throw new Error('Delete failed');
      setGallery((prev) => prev.filter((img) => img.filename !== filename));
    } catch (err) {
      setStatusMessage('Could not delete that image.');
    }
  }

  const hasPendingUploads = pendingFiles.some((item) => item.status === 'pending');

  return (
    <div className="image-upload">
      <div
        className={`drop-zone ${isDragActive ? 'drop-zone--active' : ''}`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_TYPES.join(',')}
          multiple
          onChange={handleInputChange}
          className="drop-zone__input"
        />
        <p className="drop-zone__title">Drag images here or click to browse</p>
        <p className="drop-zone__hint">JPEG, PNG, GIF, or WEBP — up to 5MB each</p>
      </div>

      {pendingFiles.length > 0 && (
        <div className="pending-section">
          <h3 className="section-label">Ready to upload</h3>
          <ul className="preview-grid">
            {pendingFiles.map((item) => (
              <li key={item.id} className={`preview-card ${item.status === 'invalid' ? 'preview-card--invalid' : ''}`}>
                <img src={item.previewUrl} alt={item.file.name} className="preview-card__image" />
                <button
                  type="button"
                  className="preview-card__remove"
                  onClick={() => removePendingFile(item.id)}
                  aria-label={`Remove ${item.file.name}`}
                >
                  ×
                </button>
                <span className="preview-card__name">{item.file.name}</span>
                {item.error && <span className="preview-card__error">{item.error}</span>}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="upload-button"
            onClick={uploadFiles}
            disabled={!hasPendingUploads || isUploading}
          >
            {isUploading ? 'Uploading…' : 'Upload'}
          </button>
        </div>
      )}

      {statusMessage && (
        <p className="status-message" role="status" aria-live="polite">
          {statusMessage}
        </p>
      )}

      <div className="gallery-section">
        <h3 className="section-label">Uploaded images</h3>
        {gallery.length === 0 ? (
          <p className="gallery-empty">No images uploaded yet.</p>
        ) : (
          <ul className="gallery-grid">
            {gallery.map((img) => (
              <li key={img.filename} className="gallery-card">
                <img src={img.url} alt={img.filename} className="gallery-card__image" />
                <button
                  type="button"
                  className="gallery-card__delete"
                  onClick={() => deleteImage(img.filename)}
                  aria-label={`Delete ${img.filename}`}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
