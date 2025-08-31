import fetch from 'node-fetch';

const VONAGE_API_KEY = '67a76581';
const VONAGE_API_SECRET = 'ppTULPLjhSkgRUs4';

async function fetchInboundSMSReport() {
    // 💡 Move date calculation inside the function
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 5 * 60 * 1000); // 5 min ago

    const date_start = oneHourAgo.toISOString();
    const date_end = now.toISOString();

    const url = `https://api.nexmo.com/v2/reports/records?account_id=${VONAGE_API_KEY}&product=SMS&direction=inbound&include_message=true&date_start=${encodeURIComponent(date_start)}&date_end=${encodeURIComponent(date_end)}`;

    const response = await fetch(url, {
        method: 'GET',
        headers: {
            'Authorization': 'Basic ' + Buffer.from(`${VONAGE_API_KEY}:${VONAGE_API_SECRET}`).toString('base64'),
            'Accept': 'application/json'
        }
    });

    if (!response.ok) {
        console.error('Failed to fetch report:', response.status, await response.text());
        return;
    }

    const data = await response.json();

    if (Array.isArray(data.records) && data.records.length > 0 && data.records[0].message_body) {
        const otpMatch = data.records[0].message_body.match(/\b\d{4,8}\b/);
        console.log(`OTP extracted: ${otpMatch ? otpMatch[0] : 'No OTP found'}`);
        return otpMatch ? otpMatch[0] : undefined;
    } else {
        console.log('No inbound SMS records found in the last 5 minutes.');
        return undefined;
    }
}

export { fetchInboundSMSReport };
fetchInboundSMSReport()