import multer from "multer";

const allowedExtensions = new Set([
  ".ai",
  ".css",
  ".docx",
  ".epub",
  ".eps",
  ".fig",
  ".html",
  ".jpeg",
  ".jpg",
  ".js",
  ".json",
  ".pdf",
  ".png",
  ".pptx",
  ".psd",
  ".sketch",
  ".svg",
  ".txt",
  ".xd",
  ".zip",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
  fileFilter(_req, file, callback) {
    const extension = file.originalname
      .slice(file.originalname.lastIndexOf("."))
      .toLowerCase();
    if (!allowedExtensions.has(extension)) {
      callback(new Error("Unsupported file type."));
      return;
    }
    callback(null, true);
  },
});

export const uploadProductFile = (req, res, next) => {
  upload.single("productFile")(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      res.status(status).json({
        success: false,
        message:
          error.code === "LIMIT_FILE_SIZE"
            ? "Product files must be 10 MB or smaller."
            : "Invalid product file upload.",
      });
      return;
    }

    if (error) {
      res.status(400).json({
        success: false,
        message: error.message,
      });
      return;
    }

    next();
  });
};
