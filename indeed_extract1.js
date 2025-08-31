import { connect } from 'puppeteer-real-browser';
import { getLatestIndeedOTP } from './extract_otp.js';
import {fetchInboundSMSReport} from './vonage-sms-report-fetcher.js'
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { writeFileSync } from 'fs';
import {processInput} from './Structured_OCR_pdf.js';
import FormData from "form-data";
import fetch from "node-fetch";
import { clear } from 'console';

async function send_resume_to_api(resumePath, applicantId, sourceType = "INBOUND") {
  try {
    const form = new FormData();
    form.append("resume", fs.createReadStream(resumePath));
    form.append("applicantId", applicantId);
    form.append("sourceType", sourceType);

    const response = await fetch(
      "https://kwal-dashboard-api-service-production.up.railway.app/api/prospects/upload-resume",
      {
        method: "POST",
        body: form,
        headers: form.getHeaders(),
      }
    );

    const result = await response.json();

    if (result?.data?.publicUrl) {
      console.log("✅ Resume uploaded successfully. Public URL:", result.data.publicUrl);
      return result.data.publicUrl;
    } else {
      throw new Error("⚠️ Upload succeeded but no publicUrl found in response.");
    }

  } catch (err) {
    console.error("❌ Error uploading resume:", err);
    throw err;
  }
}

async function send_candidate_to_api(account_key, resume_url) {
  const payload = {
    tenant_id: "4b4de26a-a205-416b-a7c8-651eed4a5ff2",
    job_id: "87dabb56-89c0-4836-85b5-c06d1620b4bd",
    job_search_criteria_id: "d5c78ac2-2d1f-4d63-bb6f-a962c4968ff7",
    data: [
      {
        email: "N/A",
        city: "N/A",
        created_at: "N/A",
        resume_url: `${resume_url}`,
        first_name: "N/A",
        last_name: "N/A",
        phone_no: "N/A",
        source_id: `${account_key}`,
        annual_rate: "N/A",
        availability: "N/A",
        experience: "N/A",
        hourly_rate: "N/A",
        jobsearch_status: "N/A",
        opento_relocation: "N/A",
        rating: "N/A",
        resume_filename: "N/A",
        source: "Indeed",
        state_code: "N/A",
        state_name: "N/A",
        state: "N/A",
        work_status: "N/A",
        updated_at: "N/A",
        blacklisted: false,
        source_filename: "N/A",
        is_phone_valid: false,
        address: "N/A",
        country: "N/A",
        is_deleted: false,
        other_details: {},
        timezone: "N/A",
        zipcode: "N/A",
        country_code: "N/A",
        ats_platform: "custom",
        integration_platform: "INDEED",
        parsed_phone_no: "N/A",
        insert_trigger_status: false,
        is_trial: false
      }
    ]
  };
  

  const response = await fetch(
    "https://find-candidates-api-production.up.railway.app/api/ceipal/save",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload) 
    }
  );

  const result = await response.json();
  return result;
}

// Helper function to poll for OTP
async function fetchLatestOTP({ maxAttempts = 12, delayMs = 5000 } = {}) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const otp = await getLatestIndeedOTP();
    if (otp) return otp;
    if (attempt < maxAttempts) await new Promise(res => setTimeout(res, delayMs));
  }
  throw new Error("OTP not found in email after waiting.");
}

function waitFor (ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function handleGotItPopup(page, timeout = 5000) {
  try {
    // Wait until the "Got it" button is visible in the DOM
    await page.waitForSelector('button span', { timeout });

    // Query all spans inside buttons
    const buttons = await page.$$('button span');
    for (const span of buttons) {
      const text = await span.evaluate(el => el.textContent.trim());
      if (text === 'Got it') {
        const button = await span.evaluateHandle(el => el.closest('button'));
        await button.click();
        console.log("✅ Clicked 'Got it!' button.");
        return;
      }
    }

    console.warn("⚠️ 'Got it!' button not found.");
  } catch (err) {
    console.error("❌ Error while handling 'Got it' popup:", err.message);
  }
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

async function saveCanvases(page, candidate_name) {
  // wait until canvases have non-zero size
  await page.waitForFunction(() => {
    const canvases = document.querySelectorAll("canvas");
    return Array.from(canvases).some(c => c.width > 0 && c.height > 0);
  }, { timeout: 15000 });

  const canvases = await page.$$("canvas");
  console.log(`Found ${canvases.length} canvas pages for ${candidate_name}`);

  const candidateDir = path.join(process.cwd(), "Resumes_screenshots", candidate_name);
  ensureDir(candidateDir);

  for (let i = 0; i < canvases.length; i++) {
    const canvas = canvases[i];

    // Get size of the canvas
    const { width, height } = await page.evaluate(c => ({ width: c.width, height: c.height }), canvas);

    if (width === 0 || height === 0) {
      console.warn(`⚠️ Skipping resume_page_${i+1}.png — canvas not rendered yet.`);
      continue;
    }

    // Scale it up for better quality
    const dataUrl = await page.evaluate(c => {
      const scale = 2; // or 3 for higher res
      const tmpCanvas = document.createElement("canvas");
      tmpCanvas.width = c.width * scale;
      tmpCanvas.height = c.height * scale;

      const ctx = tmpCanvas.getContext("2d");
      ctx.scale(scale, scale);
      ctx.drawImage(c, 0, 0);

      return tmpCanvas.toDataURL("image/png");
    }, canvas);

    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, "");
    const filename = path.join(candidateDir, `resume_page_${i + 1}.png`);
    fs.writeFileSync(filename, base64Data, "base64");

    console.log(`✅ Saved ${filename}`);
    await new Promise(r => setTimeout(r, 500));
  }
}
// async function random_click(page){
//   const viewport = page.viewport(); // Get current viewport size

//   const randomX = Math.floor(Math.random() * viewport.width);
//   const randomY = Math.floor(Math.random() * viewport.height);
//   console.log("clicked at random location")
//   await page.mouse.click(randomX, randomY);
// } 

// Helper to wait for a specific Turnstile iframe to disappear
async function waitForTurnstileSuccess(page, timeout = 60000) {
    
    await page.waitForFunction(() => {
        const el = document.querySelector('input[name="cf-turnstile-response"], input[id$="_response"]');
        return el && el.value.trim().length > 0;  // Means it's filled
      }, { timeout: 120000 });
      
      // Extract the token
      const token = await page.$eval(
        'input[name="cf-turnstile-response"], input[id$="_response"]',
        el => el.value
      );
      
      // console.log("✅ Cloudflare Turnstile solved! Token:", token);
      console.log("✅ Cloudflare Turnstile solved!")
    }

function getRandomFloat(min, max) {
    return Math.random() * (max - min) + min;
  }

(async () => {
    const { browser, page } = await connect({
        headless: 'auto',
        args: ['--start-maximized'],
        fingerprint: true,
        turnstile: true,
        tf: true,
    });

    await page.setViewport({ width: 1530, height: 750, deviceScaleFactor:3});

    await page.goto('https://www.indeed.com/employers/login', {
        waitUntil: "networkidle2"
    });
    // After any navigation, always reacquire the page or frame context
    await page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 10000 }).catch(() => {}); // Ignore timeout if no navigation

    try {
      await waitFor(5000)
      const buttonXPath = "//a[normalize-space(text())='Sign in']";
      await page.waitForSelector(`xpath/${buttonXPath}`);
      const signIn = await page.$(`xpath/${buttonXPath}`);
        if (signIn) {
            await signIn.click();
            await new Promise(resolve => setTimeout(resolve, 5000));
        } else {
            throw new Error('sign in not found after wait');
        }
    } catch (err) {
        console.error('Error finding/clicking #sign in:', err);
        throw err;
    }
    await waitFor(5000);

    // Wait for the email input inside the iframe to be available
    await page.waitForSelector('input[type="email"]', { visible: true, timeout: 10000 });

    // Now interact with the input (slow typing)
    await page.focus('input[type="email"]');
    await page.evaluate(() => { 
        const input = document.querySelector('input[type="email"]');
        if (input) {
            input.value = '';
            input.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
        }
    });
    await waitFor(10000)
    await page.type('input[type="email"]', 'agent@plugscale.com', { delay: getRandomFloat(200, 350), timeout: 10000 });
    await waitFor(3000)

    await page.waitForSelector('button[type="submit"]', { visible: true, timeout: 12000 });

    const buttonLocator = await page.$('button[type="submit"]');
    if (!buttonLocator) {
        throw new Error('Continue button not found on attempt 1');
    }

    await waitFor(5000)
    console.log("Clicking first continue button...");
    await Promise.all([
        page.click('button[type="submit"]'),
    ]);

    //  ****************** MAIL CODE *********************
    await waitFor(5000)
    try {
      async function waitForOTP(timeout = 60000, interval = 10000) {
        const start = Date.now();
        while (Date.now() - start < timeout) {
          const otp = await fetchLatestOTP();
          if (otp && typeof otp === "string") return otp;
          console.log("OTP not yet available, retrying...");
          await new Promise(r => setTimeout(r, interval));
        }
        throw new Error("OTP did not arrive in time!");
      }
      
      await waitFor(5000)
      const otp = await waitForOTP();
      console.log("DEBUG OTP:", otp);
    
      if (!otp || typeof otp !== "string") {
        throw new Error(`Invalid OTP: ${otp}`);
      }
    
      // Wait for input field
      await page.waitForSelector('#passcode-input', { timeout: 10000 });
        
      console.log("Typing MAIL OTP...");
      for (let i = 0; i < otp.length; i++) {
        await page.click('#passcode-input');
        await page.type('#passcode-input', otp.charAt(i))
        console.log(`Index ${i}:`, otp.charAt(i));
      }

      // await page.type('#passcode-input', otp, { delay: 300 });
    
      // Verify typed value
      const typedValue = await page.$eval('#passcode-input', el => el.value);
      console.log("Typed value:", typedValue);
      
      await waitFor(1000) 
      // Now click sign-in button
      const signXpath = "//button[contains(., 'Sign in')]";
      await page.waitForSelector(`xpath/${signXpath}`);
      const mail_signIn = await page.$(`xpath/${signXpath}`);
      await mail_signIn.click();
      console.log("Sign-in clicked! 1st time");

      await waitFor(10000)
      if(mail_signIn){
        await mail_signIn.click();
        console.log("Sign-in clicked! 2st time");
      }
    
    } catch (err) {
      console.error("Error entering OTP:", err.message);
    }

    // ******************* SMS OTP ***********************

    await waitFor(10000)
    try {
      function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
      }
      
    async function waitForSMSOTP(timeout = 120000, interval = 5000) {
      const start = Date.now();
      const startISO = new Date(start).toISOString(); // if your API uses ISO dates
    
      while (Date.now() - start < timeout) {
        try {
          await waitFor(5000)
          const smsResponse = await fetchInboundSMSReport();

          if (!smsResponse) {
            console.warn(`[${new Date().toISOString()}] ⚠️ No response or undefined data from fetchInboundSMSReport`);
          } else {
            console.log(`[${new Date().toISOString()}] ✅ Raw SMS response:`, JSON.stringify(smsResponse, null, 2));
          }
    
          // Adjust this depending on actual structure of `smsResponse`
          if (Array.isArray(smsResponse)) {
            const recent = smsResponse.find(msg => {
              const msgTime = new Date(msg.timestamp || msg.date || msg.received_at);
              return msgTime.getTime() > start;
            });
    
            if (recent && recent.otp) {
              console.log("✅ OTP found:", recent.otp);
              return recent.otp;
            }
          } else if (typeof smsResponse === "string" && /\d{4,8}/.test(smsResponse)) {
            console.log("✅ OTP (string format):", smsResponse);
            return smsResponse;
          }
        } catch (err) {
          console.error("❌ Error while fetching OTP:", err);
        }
    
        await waitFor(interval);
      }
    
      throw new Error("⏰ Timeout: OTP not received within the given time.");
    }
    
    const sms_otp = await waitForSMSOTP();
    console.log("DEBUG OTP:", sms_otp);
    
    if (!sms_otp || typeof sms_otp !== "string") {
      throw new Error(`Invalid OTP: ${sms_otp}`);
      }

    await page.waitForSelector("#verification_input", {timeout : 10000})

    console.log("Typing OTP...");
    for (let i = 0; i < sms_otp.length; i++) {
      await page.click('#verification_input');
      await page.type('#verification_input', sms_otp.charAt(i), {delay:getRandomFloat(200, 350) })
      console.log(`Index ${i}:`, sms_otp.charAt(i));
    }

    const typedValue = await page.$eval('#verification_input', el => el.value);
    console.log("Typed value:", typedValue);
  } catch(err){
    console.error("Error entering OTP: ", err.message) 
  }

    const turnstilePresent_smsOTP = await page.evaluate(() => {
      const submit_btnSpan = document.querySelector('#submit-code > span');
      return submit_btnSpan && submit_btnSpan.innerText === "Submit";
    });

    await waitFor(3000)
    if (turnstilePresent_smsOTP) {
      console.log("✅ Turnstile triggered — button still shows 'submit'");
      await page.click('#submit-code > span');

  } else {
      console.log("✅ No Turnstile detected — continuing flow");
  }

  // ------------------------------------------------------

  await page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 10000 }).catch(() => {});
  const url = 'https://resumes.indeed.com/search?co=US&hl=en'
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    console.log("✅ Successfully navigated to the page");
  } catch (err) {
    console.error("❌ Navigation failed:", err);
    return;
  }
  console.log("timeout for 30sec")
  await new Promise(resolve => setTimeout(resolve, 30000));
  console.log("waited 30sec")
  
  console.log("✅ Done");

  await handleGotItPopup(page);

  await page.type("#location_input", "Austin, TX", {delay:getRandomFloat(200, 350) })
  await page.type("#keywords_input", "Engineering Manager OR Engineering Lead", {delay:getRandomFloat(200, 350) })
  await waitFor(3000) 
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')]
      .find(b => b.textContent.trim() === 'Find');
    if (btn) btn.click();
  });
  console.log("Searched for candidates 1")
  await waitFor(5000) 
  await page.reload()
  await waitFor(10000)

  await waitFor(3000) 
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')]
      .find(b => b.textContent.trim() === 'Find');
    if (btn) btn.click();
  });
  console.log("Searched for candidates 2")
// ********** Distance slider *************
  
  await handleGotItPopup(page);

  await waitFor(10000);
  const grid = await page.$('[data-cauto-id="Grid view"]');
  if (grid) {
    await grid.click();
    console.log("clicked on grid button")
  }
  await waitFor(10000);
  
  async function processCandidates(page, browser) {
    let pageIndex = 1;
  
    while (true) {
      console.log(`📄 Processing page ${pageIndex}...`);
  
      // Wait for candidates to load
      await page.waitForSelector('[data-cauto-id="candidate-collection-grid"] > div > li');
  
      // Grab candidate elements and names
      const candidates = await page.$$('[data-cauto-id="candidate-collection-grid"] > div > li');
      const candidateNames = await page.$$eval(
        '[data-cauto-id="candidate-name"]',
        els => els.map(el => el.innerText.trim())
      );
  
      if (!candidates.length) {
        console.log("⚠️ No candidates found on this page.");
        break;
      }
  
      // Loop through candidates
      for (let i = 1; i <= candidates.length; i++) {
        await waitFor(5000)
        // await waitFor(candidates[i])
        const selector = `[data-cauto-id="candidate-collection-grid"] > div:nth-child(${i}) > li`;

        await page.focus(selector);
        await page.click(selector, { visible: true });

        
        await waitFor(10000);
  
        await page.waitForSelector('[data-cauto-id="resume"]', { timeout: 10000 });
        const accountKey = await page.$eval('[data-cauto-id="resume"]', el => el.getAttribute('accountKey'));
  
        const newPage = await browser.newPage();
        await newPage.setViewport({ width: 1530, height: 750, deviceScaleFactor: 3 });
        await waitFor(2000);
        await newPage.goto(`https://resumes.indeed.com/resume/${accountKey}?from=forwardResumeEmailV2`, { waitUntil: 'load' });
        await waitFor(12000);

        const candidate_fullName = candidateNames[i].replace(/[^\w\s-]/g, '').replace(/\s+/g, '_');
  
        // Check if iframe exists
        const iframeElement = await newPage.$('[data-cauto-id="resume"] iframe');

        if (iframeElement) {
          // Iframe case
          const frame = await iframeElement.contentFrame();

          // Scroll inside the iframe to load content
          await frame.evaluate(async () => {
            for (let y = 0; y < document.body.scrollHeight; y += 500) {
              window.scrollTo(0, y);
              await new Promise(res => setTimeout(res, 500));
            }
          });

          // Take screenshot of the iframe
          const screenshotPath = `./Resumes_screenshots/${candidate_fullName}_resume_iframe.png`;
          await iframeElement.screenshot({ path: screenshotPath });
          await newPage.close();
          await waitFor(2000)
          await page.click('button[aria-label="Close"]')
          // Run OCR + structuring pipeline on the screenshot
          const structured_file = await processInput(screenshotPath);
          
          const publicUrl = await send_resume_to_api(structured_file, accountKey, "INBOUND");
          console.log("🌐 Public resume URL:", publicUrl);


        } else {
          // No iframe case
          await waitFor(5000)
          const resumeSection = await newPage.$('[data-cauto-id="pdf-resume-container"]');
          await waitFor(5000);
          await saveCanvases(newPage, candidate_fullName);
          await newPage.close();
          await waitFor(2000)
          await page.click('button[aria-label="Close"]')

          // If saveCanvases saves images into a folder, pass that folder instead
          const folderPath = `./Resumes_screenshots/${candidate_fullName}`;
          const structured_file = await processInput(folderPath);

          const publicUrl = await send_resume_to_api(structured_file, accountKey, "INBOUND");
          console.log("🌐 Public resume URL:", publicUrl);
          const candidate_json = await send_candidate_to_api(accountKey, publicUrl)
          console.log("candidate data : \n", candidate_json)
        }
  
        // ✅ If last candidate, check for "Next" button
        if (i === candidates.length - 1) {
          const nextButton = await page.$x("//button[contains(., 'Next')]");
          if (nextButton.length > 0) {
            console.log("➡️ Clicking Next to load new candidates...");
            await nextButton[0].click();
            await waitFor(5000); // wait for new list
          } else {
            console.log("✅ No Next button found. Pagination finished.");
            return; // Exit the loop
          }
        }
      }
  
      pageIndex++;
    }
  }
      // await newPage.close();
      // await waitFor(1000);

      await page.keyboard.press('Escape');
  //   }
  // }
  await processCandidates(page, browser);
  // ********************************************
  
  })();