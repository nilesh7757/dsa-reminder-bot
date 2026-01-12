const https = require('https');

// --- CONFIGURATION ---
const CF_HANDLE = "nileshm7757";
const LC_HANDLE = "nileshmori7757";
const NTFY_TOPIC = "nileshmori_mastery_tracker";
const CF_GOAL = 5;
const LC_GOAL = 1; // Default daily LeetCode Goal

// --- HELPER: HTTPS REQUEST ---
function httpsRequest(url, options = {}) {
    return new Promise((resolve, reject) => {
        const req = https.request(url, options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data || '{}'));
                } catch (e) {
                    resolve({}); // Handle non-JSON response gracefully
                }
            });
        });
        req.on('error', (e) => reject(e));
        if (options.body) req.write(options.body);
        req.end();
    });
}

// --- HELPER: GET GITHUB TASKS ---
// Fetches tasks.json from the repository (raw content)
async function getCustomTasks() {
    try {
        // We fetch the raw file from the main branch
        const url = `https://raw.githubusercontent.com/nilesh7757/dsa-reminder-bot/main/tasks.json`;
        const tasks = await httpsRequest(url);
        if (!Array.isArray(tasks)) return [];
        return tasks.filter(t => t.status === 'pending');
    } catch (e) {
        console.log("No custom tasks found or error fetching tasks.json");
        return [];
    }
}

// --- CHECKER LOGIC ---
async function checkAndNotify() {
    let messages = [];

    // 1. CHECK CODEFORCES
    try {
        const cfRes = await httpsRequest(`https://codeforces.com/api/user.status?handle=${CF_HANDLE}&from=1&count=50`);
        if (cfRes.status === 'OK') {
            const now = new Date();
            const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).getTime() / 1000;
            const solved = new Set();
            cfRes.result.forEach(sub => {
                if (sub.creationTimeSeconds >= startOfDay && sub.verdict === 'OK') {
                    solved.add(`${sub.problem.contestId}${sub.problem.index}`);
                }
            });
            
            if (solved.size < CF_GOAL) {
                messages.push(`Codeforces: ${solved.size}/${CF_GOAL} solved (${CF_GOAL - solved.size} left)`);
            }
        }
    } catch (e) { console.error("CF Error", e); }

    // 2. CHECK LEETCODE (GraphQL)
    try {
        const lcQuery = JSON.stringify({
            query: `query userSessionProgress($username: String!) {
                matchedUser(username: $username) {
                    submitStats {
                        acSubmissionNum {
                            difficulty
                            count
                            submissions
                        }
                    }
                }
            }`,
            variables: { username: LC_HANDLE }
        });

        // Note: LeetCode API is tricky without a session, but 'recentSubmissionList' is public.
        // Better approach for "Daily Activity": Check recent submissions
        const lcRecentQuery = JSON.stringify({
             query: `query getRecentSubmissions($username: String!, $limit: Int!) {
                 recentAcSubmissionList(username: $username, limit: $limit) {
                     id
                     title
                     timestamp
                 }
             }`,
             variables: { username: LC_HANDLE, limit: 15 }
        });

        const lcOptions = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        };

        const lcRes = await httpsRequest('https://leetcode.com/graphql', { ...lcOptions, body: lcRecentQuery });
        
        // Calculate today's solves
        const now = new Date();
        // LeetCode uses UTC timestamps
        const startOfDaySeconds = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).getTime() / 1000;
        
        let lcSolvedToday = 0;
        if (lcRes.data && lcRes.data.recentAcSubmissionList) {
             lcSolvedToday = lcRes.data.recentAcSubmissionList.filter(s => parseInt(s.timestamp) >= startOfDaySeconds).length;
        }

        if (lcSolvedToday < LC_GOAL) {
            messages.push(`LeetCode: ${lcSolvedToday}/${LC_GOAL} solved`);
        }

    } catch (e) { console.error("LC Error", e); }


    // 3. CHECK CUSTOM TASKS
    const pendingTasks = await getCustomTasks();
    if (pendingTasks.length > 0) {
        messages.push(`Pending Tasks: ${pendingTasks.map(t => t.task).join(', ')}`);
    }

    // --- FINAL NOTIFICATION ---
    if (messages.length > 0) {
        const finalMsg = "🚨 PENDING WORK:\n" + messages.join("\n");
        console.log(finalMsg);

        const ntfyOptions = {
            method: 'POST',
            body: finalMsg,
            headers: {
                'Title': 'Growth Mindset Alert',
                'Priority': 'high',
                'Tags': 'muscle,chart_with_upwards_trend'
            }
        };
        
        const ntfyReq = https.request(`https://ntfy.sh/${NTFY_TOPIC}`, ntfyOptions);
        ntfyReq.on('error', (e) => console.error('Ntfy Error:', e));
        ntfyReq.write(finalMsg);
        ntfyReq.end();
    } else {
        console.log("All goals met! Silence is golden.");
    }
}

checkAndNotify();