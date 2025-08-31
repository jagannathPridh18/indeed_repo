import fs from 'fs/promises';
import http from 'http';

const SYSTEM_PROMPT = `
SYSTEM: You will receive UNSTRUCTURED RESUME TEXT.
Your ONLY task: produce a clean, human-readable RESUME in MARKDOWN (plain text, no code fences).
Use plain ALL-CAPS section headers (no punctuation except & and /).
Allowed headers (include only if present in input):

NAME & TITLE
CONTACT
PROFESSIONAL SUMMARY
EXPERIENCE
EDUCATION
SKILLS
PROJECTS
CERTIFICATIONS / AWARDS
ADDITIONAL

if the above headers are present, Get all the information within the text that is relevant to header and provide in a readable format. 
`;

async function callOllama(content) {
    const payload = {
        model: 'phi3:3.8b',
        messages: [
            {
                role: 'system',
                content: SYSTEM_PROMPT
            },
            {
                role: 'user',
                content: content
            }
        ],
        stream: false // we’ll still handle if it chunks
    };

    return new Promise((resolve, reject) => {
        const postData = JSON.stringify(payload);
        
        const options = {
            hostname: '127.0.0.1',   // instead of 'localhost'
            port: 11434,
            path: '/api/chat',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            
            res.on('data', (chunk) => {
                data += chunk;
            });
            
            res.on('end', () => {
                try {
                    let content = '';
                    const lines = data.split('\n').filter(line => line.trim() !== '');
                    for (const line of lines) {
                        const parsed = JSON.parse(line);
                        if (parsed.message && parsed.message.content) {
                            content += parsed.message.content;
                        }
                    }
                    if (content) {
                        resolve(content.trim());
                    } else {
                        reject(new Error('No content returned from Ollama. Raw response: ' + data));
                    }
                } catch (error) {
                    reject(new Error(`Failed to parse Ollama response: ${error.message}\nRaw response: ${data}`));
                }
            });
        });

        req.on('error', (error) => {
            reject(new Error(`Request failed: ${error.message}`));
        });

        req.write(postData);
        req.end();
    });
}

async function processResume(inputFile, outputFile) {
    try {
        const inputContent = await fs.readFile(inputFile, 'utf8');
        const processedContent = await callOllama(inputContent);
        await fs.writeFile(outputFile, processedContent, 'utf8');
        console.log(`Resume processing completed. Output written to: ${outputFile}`);
    } catch (error) {
        console.error(`Error processing resume: ${error.message}`);
        process.exit(1);
    }
}

// Main execution
if (import.meta.url === `file://${process.argv[1]}`) {
    const args = process.argv.slice(2);

    if (args.length !== 2) {
        console.error('Usage: node script.js <input_txt_file> <output_txt_file>');
        process.exit(1);
    }

    const [inputFile, outputFile] = args;
    processResume(inputFile, outputFile);
}

export { processResume, callOllama };
