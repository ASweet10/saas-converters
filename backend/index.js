import express from 'express';
import cors from 'cors';
import multer from 'multer';
import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import archiver from 'archiver';
import { pdfToPng } from 'pdf-to-png-converter';

const app = express();
app.use(cors());
app.use(express.json());

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const upload = multer({ dest: 'uploads/' });

app.use('/output', express.static(path.join(__dirname, 'uploads/processed')));

// Ensure directories exist cleanly
if (!fs.existsSync('uploads/processed')){
    fs.mkdirSync('uploads/processed', { recursive: true });
}

// 1. Unified Polymorphic Converter Endpoint
app.post('/api/convert', upload.single('file'), async (req, res) => {
  const file = req.file;
  const { operation, quality } = req.body;

  if (!file) {
    return res.status(400).json({ error: "No file uploaded." });
  }

  try {
    switch (operation) {
      case 'image-compress': {
        const compressionQuality = parseInt(quality) || 60;
        const outputFilename = `compressed-${Date.now()}-${file.originalname.split('.')[0]}.webp`;
        const outputPath = path.join(__dirname, 'uploads/processed', outputFilename);

        await sharp(file.path).webp({ quality: compressionQuality }).toFile(outputPath);
        const compressedSize = fs.statSync(outputPath).size;

        fs.unlink(file.path, () => {});

        return res.json({
          files: [{
            originalName: file.originalname,
            url: `http://localhost:5000/output/${outputFilename}`,
            originalSize: (file.size / 1024).toFixed(2) + ' KB',
            compressedSize: (compressedSize / 1024).toFixed(2) + ' KB',
            savings: (((file.size - compressedSize) / file.size) * 100).toFixed(0) + '%'
          }]
        });
      }

      case 'pdf-to-png': {
        const fileBuffer = fs.readFileSync(file.path);
        const outputFolder = path.join(__dirname, 'uploads/processed');
        const fileBaseName = file.originalname.split('.')[0];
        
        // Convert PDF pages to sequential PNG files
        const pngPages = await pdfToPng(fileBuffer, {
          outputFolder: outputFolder,
          outputFileMaskFunc: (pageNumber) => `page-${Date.now()}-${fileBaseName}-${pageNumber}.png`
        });

        fs.unlink(file.path, () => {});

        // Map converted pages back into our universal frontend grid layout
        const results = pngPages.map((page) => {
          const stats = fs.statSync(page.path);
          return {
            originalName: page.name,
            url: `http://localhost:5000/output/${path.basename(page.path)}`,
            originalSize: (file.size / 1024).toFixed(2) + ' KB (Total PDF)',
            compressedSize: (stats.size / 1024).toFixed(2) + ' KB',
            savings: 'Extracted'
          };
        });

        return res.json({ files: results });
      }

      default:
        fs.unlink(file.path, () => {});
        return res.status(400).json({ error: "Unsupported conversion operation specified." });
    }
  } catch (error) {
    console.error("Conversion fault:", error);
    if (file) fs.unlink(file.path, () => {});
    return res.status(500).json({ error: "Processing pipeline structural crash." });
  }
});

// 2. Targeted POST Session Zipping Endpoint
app.post('/download-zip', (req, res) => {
  const { filesToZip } = req.body;

  if (!filesToZip || filesToZip.length === 0) {
    return res.status(400).json({ error: "No files selected." });
  }

  res.setHeader('Content-Disposition', 'attachment; filename="converted_assets.zip"');
  res.setHeader('Content-Type', 'application/zip');

  // Fix: Safe instance generation resolving cross-environment construction signatures
  const archive = (typeof archiver === 'function') ? archiver('zip', { zlib: { level: 5 } }) : archiver.default('zip', { zlib: { level: 5 } });

  archive.on('error', (err) => res.status(500).send({ error: err.message }));
  archive.pipe(res);

  filesToZip.forEach((filename) => {
    const filePath = path.join(__dirname, 'uploads/processed', filename);
    if (fs.existsSync(filePath)) {
      archive.file(filePath, { name: filename });
    }
  });

  archive.finalize();
});

app.listen(5000, () => console.log("Polymorphic Engine running on port 5000"));