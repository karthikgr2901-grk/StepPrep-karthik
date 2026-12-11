const multer = require('multer');
const path = require('path');
const fs = require('fs');
const ApiError = require('../utils/ApiError');

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const syllabusUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedExt = ['.pdf', '.txt', '.docx'];
    if (!allowedExt.includes(ext)) {
      return cb(new ApiError(400, 'Only PDF, TXT, and DOCX files are supported', null, 'INVALID_FILE_TYPE'));
    }
    return cb(null, true);
  },
});

const uploadsDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const attachmentStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, unique);
  },
});

const attachmentUpload = multer({
  storage: attachmentStorage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/jpg',
      'image/webp',
    ];
    if (!allowedMimes.includes(file.mimetype)) {
      return cb(
        new ApiError(400, 'Only PDF, PNG, JPG, and WEBP attachments are allowed', null, 'INVALID_FILE_TYPE')
      );
    }
    return cb(null, true);
  },
});

module.exports = {
  syllabusUpload,
  attachmentUpload,
};
