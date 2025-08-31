import imaps from 'imap-simple';
import { simpleParser } from 'mailparser';

const config = {
  imap: {
    user: 'jagannathprudhviraj@gmail.com',
    password: 'mbwjpglnsexphdmc',
    host: 'imap.gmail.com',
    port: 993,
    tls: true,
    authTimeout: 30000, // Increased to 30 seconds
    connTimeout: 30000, // Increased to 30 seconds
    tlsOptions: { 
      rejectUnauthorized: false,
      servername: 'imap.gmail.com' // Add explicit servername
    },
    // Add these additional options
    keepalive: {
      interval: 10000,
      idleInterval: 300000,
      forceNoop: true
    }
  }
};

async function getLatestIndeedOTP() {
  let connection;
  
  try {
    console.log('Attempting to connect to Gmail IMAP...');
    
    // Add connection with retry logic
    let retries = 3;
    while (retries > 0) {
      try {
        connection = await imaps.connect(config);
        console.log('Successfully connected to Gmail IMAP');
        break;
      } catch (error) {
        retries--;
        console.log(`Connection attempt failed. Retries left: ${retries}`);
        if (retries === 0) throw error;
        
        // Wait 2 seconds before retry
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    }

    console.log('Opening INBOX...');
    await connection.openBox('INBOX');
    console.log('INBOX opened successfully');

    const today = new Date().toISOString().slice(0, 10);
    console.log(`Searching for emails from today: ${today}`);
    
    const searchCriteria = [
      'UNSEEN',
      ['FROM', 'agent@plugscale.com'],
      ['SINCE', today]
    ];

    const fetchOptions = { bodies: [''], markSeen: true };

    const results = await connection.search(searchCriteria, fetchOptions);
    console.log(`Found ${results.length} matching emails`);

    if (!results.length) {
      console.log('No matching emails found');
      return null;
    }

    // Sort by UID descending to get newest email first
    results.sort((a, b) => b.attributes.uid - a.attributes.uid);

    for (const res of results) {
      const raw = res.parts.find(p => p.which === '').body;
      const parsed = await simpleParser(raw);

      const emailBody = parsed.text || parsed.html || '';
      console.log('Processing email...');

      let match = emailBody.match(/code to sign in to your Indeed account:\s*([\d]{6})/i);

      if (!match) {
        const matches = emailBody.match(/\b\d{6}\b/g);
        if (matches) {
          match = [null, matches[matches.length - 1]];
        }
      }

      if (match) {
        const otp = match[1];
        console.log('OTP found in email');
        return otp;
      }
    }

    console.log('No OTP found in any matching emails');
    return null;

  } catch (error) {
    console.error('Error details:', error);
    
    // More specific error handling
    if (error.message.includes('Timed out')) {
      console.error('Connection timeout - possible network or firewall issue');
    } else if (error.message.includes('Invalid credentials')) {
      console.error('Authentication failed - check email/password');
    } else if (error.message.includes('ENOTFOUND')) {
      console.error('DNS resolution failed - check internet connection');
    }
    
    throw error;
  } finally {
    if (connection) {
      try {
        connection.end();
        console.log('Connection closed');
      } catch (e) {
        console.log('Error closing connection:', e.message);
      }
    }
  }
}

// Alternative configuration for troubleshooting
const alternativeConfig = {
  imap: {
    user: 'jagannathprudhviraj@gmail.com',
    password: 'mbwjpglnsexphdmc',
    host: 'imap.gmail.com',
    port: 993,
    tls: true,
    authTimeout: 60000, // 1 minute
    connTimeout: 60000, // 1 minute
    tlsOptions: { 
      rejectUnauthorized: false,
      servername: 'imap.gmail.com',
      // Try different TLS versions if needed
      secureProtocol: 'TLSv1_2_method'
    }
  }
};

// Function to test connection without searching
async function testConnection() {
  let connection;
  try {
    console.log('Testing IMAP connection...');
    connection = await imaps.connect(config);
    console.log('✅ Connection successful!');
    
    const boxes = await connection.getBoxes();
    console.log('✅ Mailbox access successful!');
    console.log('Available mailboxes:', Object.keys(boxes));
    
    return true;
  } catch (error) {
    console.error('❌ Connection test failed:', error.message);
    return false;
  } finally {
    if (connection) {
      connection.end();
    }
  }
}

// Main execution with better error handling
(async () => {
  try {
    // First test the connection
    const connectionWorks = await testConnection();
    
    if (!connectionWorks) {
      console.log('\n🔧 Troubleshooting steps:');
      console.log('1. Check your internet connection');
      console.log('2. Verify Gmail IMAP is enabled in your account settings');
      console.log('3. Make sure the app password is correct');
      console.log('4. Try disabling antivirus/firewall temporarily');
      console.log('5. Check if your ISP blocks IMAP connections');
      return;
    }
    
    console.log('\n🔍 Searching for OTP...');
    const otp = await getLatestIndeedOTP();
    
    if (otp) {
      console.log("Latest OTP:", otp);
    } else {
      console.log("No new OTP found.");
    }
    
  } catch (error) {
    console.error('Script failed:', error.message);
    
    console.log('\n🔧 Additional troubleshooting:');
    console.log('- Try running: npm install --save imap-simple@latest');
    console.log('- Check Gmail settings: https://mail.google.com/mail/#settings/fwdandpop');
    console.log('- Verify 2FA and app passwords are set up correctly');
  }
})();