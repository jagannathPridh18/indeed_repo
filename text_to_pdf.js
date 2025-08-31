import fs from "fs";
import PDFDocument from "pdfkit";

export async function txtToPdf(inputFile, outputFile) {
  // Create a new PDF document
  const doc = new PDFDocument({ margin: 50 });
  const writeStream = fs.createWriteStream(outputFile);
  doc.pipe(writeStream);

  // Read file
  const text = fs.readFileSync(inputFile, "utf8");

  // Split by lines and add to PDF
  text.split("\n").forEach(line => {
    if (line.trim() !== "") {
      doc.text(line.trim(), { align: "left" });
      doc.moveDown(0.5); // add spacing between lines
    } else {
      doc.moveDown(); // add blank line for empty lines
    }
  });

  // Finalize PDF file
  doc.end();

  writeStream.on("finish", () => {
    console.log(`✅ PDF saved as: ${outputFile}`);
  });
}

// Example usage
// txtToPdf("structured_extracted_text.txt", "output.pdf");
