/**
 * src/middleware/upload.js
 * ------------------------------------------------------------------
 * Optional item image upload with multer.
 *
 * Safety measures:
 *   - files are written to disk with a generated name (never the user's
 *     filename), so a name like "../../server.js" cannot escape the folder
 *   - only image mimetypes are accepted
 *   - only known image extensions are allowed
 *   - a hard size limit stops large payloads
 *   - multer errors are translated into clean 400 responses
 * ------------------------------------------------------------------
 */

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'public', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_EXT = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXT.includes(ext) ? ext : '.jpg';
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `${unique}${safeExt}`);
  },
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_MIME.includes(file.mimetype) || !ALLOWED_EXT.includes(ext)) {
    return cb(new ApiError(400, 'Only JPG, PNG, WEBP or GIF images are allowed.'));
  }
  return cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: env.UPLOAD_MAX_MB * 1024 * 1024, files: 1 },
});

/**
 * Wrap multer so its errors become normal 400 responses instead of
 * a generic 500 from the global error handler.
 */
function singleImage(fieldName = 'image') {
  const middleware = upload.single(fieldName);

  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (!err) return next();

      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new ApiError(400, `Image is too large. Maximum size is ${env.UPLOAD_MAX_MB} MB.`));
        }
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(new ApiError(400, `Unexpected file field "${err.field}". Use "${fieldName}".`));
        }
        return next(new ApiError(400, err.message));
      }
      return next(err);
    });
  };
}

/** Delete an uploaded file when its item is removed or its image replaced. */
function removeUploadedFile(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;
  const filename = path.basename(imageUrl);
  const fullPath = path.join(UPLOAD_DIR, filename);
  fs.promises.unlink(fullPath).catch(() => {
    /* file already gone - nothing to do */
  });
}

module.exports = { singleImage, removeUploadedFile, UPLOAD_DIR };
