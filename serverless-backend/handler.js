import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from 'sharp';

const s3 = new S3Client({ region: "us-east-1" });
const BUCKET_NAME = process.env.ASSET_BUCKET_NAME;

// --- LAMBDA FUNCTION 1: The S3 Presigned URL Token Generator ---
export const getPresignedUrl = async (event) => {
  try {
    const { filename, contentType } = JSON.parse(event.body);
    const uniqueKey = `raw/${Date.now()}-${filename}`;

    // Configure a command stating intent to PUT (upload) an object into S3
    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: uniqueKey,
      ContentType: contentType
    });

    // Create a secure URL string that expires completely in 300 seconds (5 mins)
    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });

    return {
      statusCode: 200,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ uploadUrl, s3Key: uniqueKey })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ error: err.message })
    };
  }
};

// --- LAMBDA FUNCTION 2: The Polymorphic File Engine ---
export const convertProcessor = async (event) => {
  try {
    const { operation, s3Key, quality } = JSON.parse(event.body);

    // 1. Download the raw file directly from S3 storage into memory
    const s3Response = await s3.send(new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: s3Key
    }));
    const fileBuffer = await streamToBuffer(s3Response.Body);

    let outputFiles = [];
    const baseFilename = s3Key.split('/').pop().split('.')[0];

    // 2. Route the operations natively
    switch (operation) {
      case 'image-compress': {
        const compressedBuffer = await sharp(fileBuffer)
          .webp({ quality: parseInt(quality) || 75 })
          .toBuffer();

        const outputKey = `processed/${baseFilename}.webp`;
        
        await s3.send(new PutObjectCommand({
          Bucket: BUCKET_NAME,
          Key: outputKey,
          Body: compressedBuffer,
          ContentType: 'image/webp'
        }));

        outputFiles.push({
          originalName: `${baseFilename}.webp`,
          // Generate a public URL pointing to our newly processed asset
          url: `https://${BUCKET_NAME}.s3.amazonaws.com/${outputKey}`
        });
        break;
      }
      
      default:
        return { statusCode: 400, body: JSON.stringify({ error: "Operation unsupported." }) };
    }

    return {
      statusCode: 200,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ success: true, files: outputFiles })
    };

  } catch (error) {
    return {
      statusCode: 500,
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({ error: error.message })
    };
  }
};

// Stream parsing helper utility
const streamToBuffer = (stream) => new Promise((resolve, reject) => {
  const chunks = [];
  stream.on('data', (chunk) => chunks.push(chunk));
  stream.on('error', reject);
  stream.on('end', () => resolve(Buffer.concat(chunks)));
});