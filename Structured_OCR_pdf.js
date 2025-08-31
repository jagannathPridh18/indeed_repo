// ocr_pipeline.js
import { createWorker } from "tesseract.js";
import { stat, readdir, writeFile, appendFile, mkdir } from "fs/promises";
import path from "path";
import { processResume } from "./ollama_test.js";
import { txtToPdf } from './text_to_pdf.js';

/**
 * OCR a single image and return the text.
 * Reuses a single worker instance for speed.
 */
async function ocrImage(worker, filePath) {
  const {
    data: { text },
  } = await worker.recognize(filePath);
  return text;
}

/**
 * Process either a single image file or a folder of images.
 * - If file: OCR -> save text -> structure -> pdf
 * - If folder: OCR all -> merge into one text file -> structure -> pdf
 */
export async function processInput(inputPath) {
  const stats = await stat(inputPath);
  const worker = await createWorker("eng");

  try {
    // ensure output folder exists (safe place for all generated PDFs)
    const outDir = path.resolve("Output_PDF");
    await mkdir(outDir, { recursive: true });

    if (stats.isFile()) {
      console.log("📄 Single file detected.");
      const rawTextFile = `${path.basename(inputPath)}_raw.txt`;
      const text = await ocrImage(worker, inputPath);

      await writeFile(rawTextFile, text, "utf8");
      console.log(`✅ OCR text saved to: ${rawTextFile}`);

      const structuredFile = `structured_${rawTextFile}`;
      const md = await processResume(rawTextFile, structuredFile);

      console.log("✅ Resume structuring complete.");
      return structuredFile

      // Create a safe PDF filename derived from the original input filename
      // const baseName = path.parse(inputPath).name; // e.g. "Zachary_Davis"
      // const outputPdfPath = path.join(outDir, `${baseName}.pdf`);

    //   // Try converting to PDF, but don't crash the whole pipeline if it fails
    //   try {
    //     if (md) {
    //       await txtToPdf(structuredFile, outputPdfPath);
    //       console.log(`✅ PDF created: ${outputPdfPath}`);
    //     } else {
    //       console.warn("⚠️ No structured output to convert to PDF.");
    //     }
    //   } catch (pdfErr) {
    //     console.error("❌ Failed to create PDF for single file:", pdfErr);
    //   }
    }

    else if (stats.isDirectory()) {
      console.log("📁 Folder detected. Processing all images inside...");

      const rawTextFile = path.join(inputPath, "combined_ocr_text.txt");
      await writeFile(rawTextFile, ""); // reset file

      const files = await readdir(inputPath);
      let imageCount = 0;

      for (const file of files) {
        if (!/\.(png|jpg|jpeg)$/i.test(file)) {
          console.log(`⏭️ Skipping non-image: ${file}`);
          continue;
        }
        const filePath = path.join(inputPath, file);
        const text = await ocrImage(worker, filePath);

        // Append file separator + OCR text
        await appendFile(rawTextFile, `\n\n===== OCR from ${file} =====\n\n${text}\n`);
        console.log(`✅ OCR done: ${file}`);
        imageCount++;
      }

      if (imageCount === 0) {
        console.warn("⚠️ No images found in folder.");
        return;
      }

      // Now structure the combined file
      const structuredFile = path.join(inputPath, "structured_combined_resume.txt");
      const md = await processResume(rawTextFile, structuredFile);

      console.log("✅ All resumes structured into:", structuredFile);
      return structuredFile

      // if (md) {
      //   // Use the folder's basename for the PDF filename (safe, no slashes)
      //   const folderBase = path.basename(inputPath);
      //   const outputPdfPath = path.join(outDir, `${folderBase}.pdf`);
      //   try {
      //     await txtToPdf(structuredFile, outputPdfPath);
      //     console.log(`✅ PDF created: ${outputPdfPath}`);
      //   } catch (pdfErr) {
      //     console.error("❌ Failed to create PDF for folder:", pdfErr);
      //   }
      // }
    }

    else {
      throw new Error("❌ Input path is neither a file nor a folder.");
    }
  } 
  finally {
    await worker.terminate();
  }
}

/**
//  * Main entry point
//  */
// async function main() {
//   const inputPath = "./Resumes_screenshots/JENNIFER_YIEN";

//   try {
//     await processInput(inputPath);
//   } catch (e) {
//     console.error("❌ Pipeline failed:", e);
//   }
// }

// main();
