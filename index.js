const https = require('https');

const CF_HANDLE = "nileshm7757";
const GOAL = 5;
const NTFY_TOPIC = "nileshmori_mastery_tracker";

// Helper to make HTTP requests
function httpsRequest(url, options = {}) {
    return new Promise((resolve, reject) => {
        const req = https.request(url, options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => resolve(JSON.parse(data || '{}')));
        });
        req.on('error', (e) => reject(e));
        if (options.body) req.write(options.body);
        req.end();
    });
}

async function checkAndNotify() {
    try {
        console.log(`Checking progress for ${CF_HANDLE}...`);
        
        // 1. Fetch Codeforces Submissions
        const response = await httpsRequest(`https://codeforces.com/api/user.status?handle=${CF_HANDLE}&from=1&count=50`);
        
        if (response.status !== 'OK') {
            console.error("Error fetching Codeforces API");
            return;
        }

        // 2. Count today's solved problems
        const now = new Date();
        const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).getTime() / 1000;
        
        const solvedToday = new Set();
        
        response.result.forEach(submission => {
            if (submission.creationTimeSeconds >= startOfDay && submission.verdict === 'OK') {
                // Create a unique key for the problem (contestId + index)
                solvedToday.add(`${submission.problem.contestId}${submission.problem.index}`);
            }
        });

        const count = solvedToday.size;
        console.log(`Solved Today: ${count}/${GOAL}`);

        // 3. Notify if Goal NOT Met
        if (count < GOAL) {
            const debt = GOAL - count;
            const message = `🚨 LAZY ALERT: You have only solved ${count}/${GOAL} problems. You are ${debt} problems behind! The cloud is watching...`;
            
            console.log("Goal not met. Sending notification...");
            
            // Send to Ntfy.sh
            const ntfyOptions = {
                method: 'POST',
                body: message,
                headers: {
                    'Title': 'Codeforces Mastery Alert',
                    'Priority': 'high',
                    'Tags': 'warning,computer'
                }
            };
            
            const ntfyReq = https.request(`https://ntfy.sh/${NTFY_TOPIC}`, ntfyOptions);
            ntfyReq.on('error', (e) => console.error('Ntfy Error:', e));
            ntfyReq.write(message);
            ntfyReq.end();
        } else {
            console.log("Goal met! No notification needed.");
        }

    } catch (error) {
        console.error("Script Error:", error);
    }
}

checkAndNotify();
