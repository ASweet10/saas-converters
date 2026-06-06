const express = require('express')
const cors = require('cors')
const multer = require('multer')
const sharp = require('sharp')
const path = require('path')
const fs = require('fs')
const archiver = require('archiver')

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ dest: 'uploads/' }) // Temporarily store uploaded images

app.use('/output', express.static(path.join(__dirname, 'uploads/processed')));

if (!fs.existsSync('uploads/processed')){
    fs.mkdirSync('uploads/processed', { recursive: true });
}

// Updated to take a single file ('image') per request
app.post('/compress-single', upload.single('image'), async (req, res) => {
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: "No file uploaded." });
  }

  const originalSize = file.size;
  const outputFilename = `compressed-${Date.now()}-${file.originalname.split('.')[0]}.webp`;
  const outputPath = path.join(__dirname, 'uploads/processed', outputFilename);

  try {
    // 1. Process the image file
    await sharp(file.path)
      .webp({ quality: 60 })
      .toFile(outputPath);

    const compressedSize = fs.statSync(outputPath).size;

    // 2. Use safe asynchronous deletion to allow Windows to cleanly release file locks
    fs.unlink(file.path, (err) => {
      if (err) console.error("Minor warning cleaning up temp file:", err);
    });

    // 3. Return the single file metadata back to the client immediately
    res.json({
      file: {
        originalName: file.originalname,
        url: `http://localhost:5000/output/${outputFilename}`,
        originalSize: (originalSize / 1024).toFixed(2) + ' KB',
        compressedSize: (compressedSize / 1024).toFixed(2) + ' KB',
        savings: (((originalSize - compressedSize) / originalSize) * 100).toFixed(0) + '%'
      }
    });

  } catch (error) {
    console.error(error);
    // Cleanup even if sharp crashes
    fs.unlink(file.path, () => {});
    res.status(500).json({ error: "Compression failed." });
  }
});


// New endpoint to bundle all processed files into one ZIP archive
app.get('/download-zip', (req, res) => {
  const processedDir = path.join(__dirname, 'uploads/processed');

  // 1. Read the processed directory to see what files are inside
  fs.readdir(processedDir, (err, files) => {
    if (err || files.length === 0) {
      return res.status(404).json({ error: "No optimized files found to download." });
    }

    // 2. Set HTTP headers telling the browser to expect a binary ZIP file download
    res.setHeader('Content-Disposition', 'attachment; filename="optimized_assets.zip"');
    res.setHeader('Content-Type', 'application/zip');

    // 3. Create our archiver instance targeting ZIP format
    const archive = archiver('zip', {
      zlib: { level: 5 } // Compression level from 0 (none) to 9 (maximum). 5 is a good balance of speed vs size.
    });

    // Catch any archiving errors
    archive.on('error', (archiveErr) => {
      throw archiveErr;
    });

    // 4. Pipe the archive data directly into the Express response stream ('res')
    // As archiver bundles files, it pours the data straight to the browser connection bit-by-bit
    archive.pipe(res);

    // 5. Loop through the files on our disk and add them to the zip package
    files.forEach((filename) => {
      const filePath = path.join(processedDir, filename);
      
      // Only zip actual files (ignore directories if any exist)
      if (fs.statSync(filePath).isFile()) {
        // archive.file(physical_path_on_disk, { name: name_inside_the_zip_file })
        archive.file(filePath, { name: filename });
      }
    });

    // 6. Finalize the archive. This tells Node we are done adding files and closes the data stream.
    archive.finalize();
  })
})

app.listen(5000, () => console.log("Backend listening natively on port 5000"));