import imaps from 'imap-simple';
import { simpleParser } from 'mailparser';

const config = {
  imap: {
    user: 'jagannathprudhviraj@gmail.com',
    password: 'mbwjpglnsexphdmc',
    host: 'imap.gmail.com',
    port: 993,
    tls: true,
    authTimeout: 10000, // 10 seconds
    connTimeout: 10000, // 10 seconds
    tlsOptions: { rejectUnauthorized: false }
  }
};

async function getLatestIndeedOTP() {
  const connection = await imaps.connect(config);
  await connection.openBox('INBOX');

  const today = new Date().toISOString().slice(0, 10);
  const searchCriteria = [
    'UNSEEN',
    ['FROM', 'agent@plugscale.com'],
    ['SINCE', today]
  ];

  const fetchOptions = { bodies: [''], markSeen: true };

  const results = await connection.search(searchCriteria, fetchOptions);

  if (!results.length) {
    connection.end();
    return null;
  }

  // 🔽 Sort by UID descending to get newest email first
  results.sort((a, b) => b.attributes.uid - a.attributes.uid);

  for (const res of results) {
    const raw = res.parts.find(p => p.which === '').body;
    const parsed = await simpleParser(raw);

    const emailBody = parsed.text || parsed.html || '';

    let match = emailBody.match(/code to sign in to your Indeed account:\s*([\d]{6})/i);

    if (!match) {
      const matches = emailBody.match(/\b\d{6}\b/g);
      if (matches) {
        match = [null, matches[matches.length - 1]];
      }
    }

    if (match) {
      const otp = match[1];
      connection.end();
      return otp;
    }
  }

  connection.end();
  return null;
}

export { getLatestIndeedOTP };

// (async () => {
//   const otp = await getLatestIndeedOTP();
//   if (otp) {
//     console.log("Latest OTP:", otp);
//   } else {
//     console.log("No new OTP found.");
//   }
// })();
