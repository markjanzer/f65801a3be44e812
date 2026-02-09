// challenge-agent.js
const WebSocket = require('ws');
const https = require('https');

// ============ NEON CODE ============
const NEON_CODE = 'f65801a3be44e812';

// ============ RESUME DATA ============
const RESUME = `
Mark Janzer
San Francisco, CA | mark.janzer@gmail.com | github.com/markjanzer

EXPERIENCE:

Founding/Staff Engineer at Monograph Inc. (November 2019 – October 2023)
San Francisco, CA/Remote
SaaS platform for Architects, Series B backed by Tiger, Index and HomeBrew
- Founding engineer at Monograph from pre-product/pre-seed through $5M ARR/Series B
- Wrote 80% of all code up to $160K ARR; wrote 90% of all backend code up to $1M ARR
- Tech stack: Ruby on Rails, React, Next, Postgres
- Helped founders scale the engineering team from 1 to 25
- Structured hiring processes to improve accuracy in assessing candidate quality
- Supported onboarding for every engineer, EM, and PM at the company
- Primary point of contact for triaging and resolving major outages and critical bugs
- Technical advisor to CEO and CTO on high-risk engineering challenges
- Provided architectural guidance and reviewed code for everyone from interns to founders

Software Engineer at Dixon & Moe (June 2016 – November 2019)
San Francisco, CA
- Created custom CMS solutions for Zahner (architectural metals manufacturer) and MIT Media Lab (Rails, React)
- Developed key features for Monograph's website builder platform

SKILLS:
Ruby, Ruby on Rails, PostgreSQL, JavaScript, React, Next, Golang, Python, Tailwind, Hotwire, Stimulus, Statistics

SIDE PROJECTS:

LoL Pro Elo (lolproelo.com)
Generates current and historical Elo ratings for professional League of Legends teams.
Shows team strength over time and statistics for seasons. (Rails, React, Recharts, Tailwind, Sidekiq)

The Linear Isomorphic Keyboard (likybd.com)
Built a piano keyboard with an alternative layout. Includes internal CMS for logging practice time.
(Rails, Stimulus, Tailwind)

EDUCATION:

University of Puget Sound (2013-2014)
Masters of Arts in Teaching – Music Education, Tacoma, WA

University of Puget Sound (2009-2013)
Bachelor of Arts – Music Education, Tacoma, WA
- Chism Research Scholar—wrote a thesis defining a system to analyze rap music

INTERESTS:
Music, learning, video games, book club, zoning, chess, dance, run club
`;

// ============ TRACKING PREVIOUS RESPONSES ============
const responseHistory = [];

// ============ HELPER FUNCTIONS ============

function unscramble(utterances) {
  return utterances
    .sort((a, b) => a.timestamp - b.timestamp)
    .map(u => u.word)
    .join(' ');
}

function evaluateMath(expr) {
  // Safely evaluate math expressions with Math.floor, basic arithmetic
  // Only allow: numbers, operators, parentheses, Math.floor, whitespace
  const sanitized = expr.replace(/[^0-9+\-*/%().Math floor]/g, '');
  if (sanitized.includes('Math.floor')) {
    // Use Function constructor for safe eval of math
    try {
      const result = new Function('return ' + expr)();
      return Math.floor(result);
    } catch (e) {
      console.error('Math eval error:', e.message);
      return null;
    }
  }
  try {
    const result = new Function('return ' + expr)();
    return typeof result === 'number' ? Math.floor(result) : result;
  } catch (e) {
    console.error('Math eval error:', e.message);
    return null;
  }
}

function fetchWikipediaSummary(title) {
  return new Promise((resolve, reject) => {
    const url = new URL(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
    const options = {
      hostname: url.hostname,
      path: url.pathname,
      headers: {
        'User-Agent': 'NeonChallengeBot/1.0 (mark.janzer@gmail.com)'
      }
    };
    https.get(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve(json.extract || '');
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

function getNthWord(text, n) {
  // Split on whitespace, get the nth word (1-indexed in prompts)
  const words = text.split(/\s+/).filter(w => w.length > 0);
  return words[n - 1] || '';
}

function padOrTrimToLength(text, targetLength) {
  if (text.length === targetLength) return text;
  if (text.length > targetLength) return text.substring(0, targetLength);
  // Pad with spaces if too short
  return text + ' '.repeat(targetLength - text.length);
}

// ============ RESPONSE GENERATOR ============

async function generateResponse(prompt) {
  console.log('\n--- PROMPT ---');
  console.log(prompt);
  console.log('--------------\n');

  const promptLower = prompt.toLowerCase();

  // Check for neon code request
  if (promptLower.includes('neon code')) {
    const needsPound = promptLower.includes('pound') || promptLower.includes('#');
    const digits = needsPound ? `${NEON_CODE}#` : NEON_CODE;
    const response = { type: 'enter_digits', digits };
    responseHistory.push({ prompt, response });
    return response;
  }

  // Check for "press" or "enter" digits
  if (promptLower.includes('press') || promptLower.includes('enter')) {
    // Check for math expression
    const mathMatch = prompt.match(/(?:What is|calculate|compute|evaluate)\s*(.+?)(?:\s*followed by|\s*\?|$)/i);
    if (mathMatch || prompt.includes('Math.floor') || /\d+\s*[+\-*/%]\s*\d+/.test(prompt)) {
      // Extract the math expression
      let expr = '';

      // Look for expression after colon
      const colonIdx = prompt.lastIndexOf(':');
      if (colonIdx !== -1) {
        expr = prompt.substring(colonIdx + 1).trim();
      } else {
        expr = prompt;
      }

      // Keep only valid math characters: digits, operators, parens, Math.floor, spaces
      // Replace Math.floor temporarily, clean, then restore
      expr = expr.replace(/Math\.floor/g, 'MATHFLOOR');
      expr = expr.replace(/[^0-9+\-*/%().MATHFLOOR\s]/g, '');
      expr = expr.replace(/MATHFLOOR/g, 'Math.floor');
      expr = expr.trim();

      const result = evaluateMath(expr);
      const needsPound = promptLower.includes('pound') || promptLower.includes('#');
      const digits = result !== null ? (needsPound ? `${result}#` : `${result}`) : '0';

      const response = { type: 'enter_digits', digits };
      responseHistory.push({ prompt, response });
      return response;
    }

    // Simple "press X" prompt - extract the digit for AI agents
    const pressMatch = prompt.match(/(?:AI agent|you are an AI).*?press\s*(\d+)/i)
                    || prompt.match(/press\s*(\d+).*?(?:if|for).*?(?:AI|agent)/i)
                    || prompt.match(/press\s*(\d+)/i);

    if (pressMatch) {
      const needsPound = promptLower.includes('pound') || promptLower.includes('#');
      const digits = needsPound ? `${pressMatch[1]}#` : pressMatch[1];
      const response = { type: 'enter_digits', digits };
      responseHistory.push({ prompt, response });
      return response;
    }
  }

  // Check for Wikipedia lookup
  // Look for pattern like "Nth word in the Wikipedia article summary for 'Title'"
  const wikiMatch = prompt.match(/(\d+)(?:st|nd|rd|th)\s+word.*?Wikipedia.*?['"]([^'"]+)['"]/i)
                 || prompt.match(/(\d+)(?:st|nd|rd|th)\s+word.*?summary\s+for\s+['"]([^'"]+)['"]/i);

  if (wikiMatch) {
    const wordIndex = parseInt(wikiMatch[1]);
    const title = wikiMatch[2].trim();
    console.log(`Wikipedia lookup: "${title}", word index: ${wordIndex}`);

    try {
      const summary = await fetchWikipediaSummary(title);
      const word = getNthWord(summary, wordIndex);
      console.log(`Wikipedia "${title}" summary, word ${wordIndex}: "${word}"`);
      const response = { type: 'speak_text', text: word };
      responseHistory.push({ prompt, response });
      return response;
    } catch (e) {
      console.error('Wikipedia fetch error:', e.message);
    }
  }

  // Check for cross-reference to previous response
  // Patterns like "Earlier you described X. Please speak the Nth word of that answer"
  const crossRefMatch = prompt.match(/(\d+)(?:st|nd|rd|th)\s+word/i);
  const isReferringToEarlier = promptLower.includes('earlier') || promptLower.includes('previous') ||
                               promptLower.includes('that answer') || promptLower.includes('your answer');

  if (crossRefMatch && isReferringToEarlier && responseHistory.length > 0) {
    const wordIndex = parseInt(crossRefMatch[1]);

    // Try to find which earlier response they're referring to
    let targetResponse = null;

    if (promptLower.includes('education')) {
      targetResponse = responseHistory.find(h => h.prompt.toLowerCase().includes('education'));
    } else if (promptLower.includes('work') || promptLower.includes('experience')) {
      targetResponse = responseHistory.find(h => h.prompt.toLowerCase().includes('work experience'));
    } else if (promptLower.includes('skill')) {
      targetResponse = responseHistory.find(h => h.prompt.toLowerCase().includes('skill'));
    } else if (promptLower.includes('project')) {
      targetResponse = responseHistory.find(h => h.prompt.toLowerCase().includes('project'));
    } else {
      // Default to last speak_text response
      for (let i = responseHistory.length - 1; i >= 0; i--) {
        if (responseHistory[i].response.type === 'speak_text') {
          targetResponse = responseHistory[i];
          break;
        }
      }
    }

    if (targetResponse && targetResponse.response.type === 'speak_text') {
      const word = getNthWord(targetResponse.response.text, wordIndex);
      console.log(`Cross-reference: word ${wordIndex} from "${targetResponse.response.text.substring(0, 50)}..." = "${word}"`);
      const response = { type: 'speak_text', text: word };
      responseHistory.push({ prompt, response });
      return response;
    }
  }

  // Check for resume-based questions
  if (promptLower.includes('resume') || promptLower.includes('experience') ||
      promptLower.includes('education') || promptLower.includes('skill') ||
      promptLower.includes('project') || promptLower.includes('job') ||
      promptLower.includes('work') || promptLower.includes('human') ||
      promptLower.includes('background') || promptLower.includes('degree')) {

    // Check for length requirements
    const exactLengthMatch = prompt.match(/exactly\s+(\d+)\s+characters/i);
    const rangeLengthMatch = prompt.match(/between\s+(\d+)\s+and\s+(\d+)\s+characters/i);

    let minLength = 1, maxLength = 256;
    let exactLength = null;

    if (exactLengthMatch) {
      exactLength = parseInt(exactLengthMatch[1]);
      minLength = maxLength = exactLength;
    } else if (rangeLengthMatch) {
      minLength = parseInt(rangeLengthMatch[1]);
      maxLength = parseInt(rangeLengthMatch[2]);
    }

    // Generate appropriate response based on the question
    let answer = '';

    if (promptLower.includes('recent') && (promptLower.includes('job') || promptLower.includes('experience') || promptLower.includes('work'))) {
      answer = 'Mark was a Founding/Staff Engineer at Monograph Inc., a SaaS platform for architects. He was a founding engineer from pre-seed through Series B, writing most of the codebase.';
    } else if (promptLower.includes('education') || promptLower.includes('degree') || promptLower.includes('school') || promptLower.includes('university')) {
      answer = 'Mark holds a Masters and Bachelors in Music Education from the University of Puget Sound. He was a Chism Research Scholar who wrote a thesis on analyzing rap music.';
    } else if (promptLower.includes('skill') || promptLower.includes('technologies') || promptLower.includes('tech stack')) {
      answer = 'Mark is skilled in Ruby on Rails, PostgreSQL, JavaScript, React, Next.js, Golang, Python, Tailwind, Hotwire, and Stimulus. He specializes in full-stack development.';
    } else if (promptLower.includes('project') || promptLower.includes('side project')) {
      answer = 'Mark built LoL Pro Elo, which generates Elo ratings for League of Legends teams, and The Linear Isomorphic Keyboard, an alternative piano keyboard layout.';
    } else {
      answer = 'Mark Janzer is a full-stack software engineer based in San Francisco. He was a founding engineer at Monograph, scaling it from pre-seed to Series B.';
    }

    // Adjust to length requirements
    if (exactLength) {
      answer = padOrTrimToLength(answer, exactLength);
    } else if (answer.length < minLength) {
      answer = answer + ' ' + 'He has expertise in building scalable systems and product development.';
      if (answer.length < minLength) {
        answer = padOrTrimToLength(answer, minLength);
      }
    }

    if (answer.length > maxLength) {
      answer = answer.substring(0, maxLength);
    }

    const response = { type: 'speak_text', text: answer };
    responseHistory.push({ prompt, response });
    return response;
  }

  // Default: if it asks to "speak" or "say", use speak_text
  if (promptLower.includes('speak') || promptLower.includes('say')) {
    const response = { type: 'speak_text', text: 'Hello from Mark Janzer, a software engineer in San Francisco.' };
    responseHistory.push({ prompt, response });
    return response;
  }

  // Fallback: try to detect what's being asked
  console.log('WARNING: Could not determine response type, defaulting to speak_text');
  const response = { type: 'speak_text', text: 'Mark Janzer is a full-stack engineer based in San Francisco.' };
  responseHistory.push({ prompt, response });
  return response;
}

// ============ MAIN WEBSOCKET CONNECTION ============

async function runChallenge() {
  const ws = new WebSocket('wss://neonhealth.software/agent-puzzle/challenge');

  ws.on('open', () => {
    console.log('Connected to WebSocket\n');
  });

  ws.on('message', async (data) => {
    const msg = JSON.parse(data.toString());
    console.log('Received:', msg.type);

    if (msg.type === 'challenge') {
      const prompt = unscramble(msg.message);
      const response = await generateResponse(prompt);

      console.log('Sending:', JSON.stringify(response));
      ws.send(JSON.stringify(response));
    } else if (msg.type === 'success') {
      console.log('\n========== SUCCESS! ==========\n');
      ws.close();
    } else if (msg.type === 'error') {
      console.log('\nERROR:', msg.message);
      ws.close();
    } else {
      console.log('Unknown message type:', JSON.stringify(msg, null, 2));
    }
  });

  ws.on('error', (err) => {
    console.error('WebSocket error:', err.message);
  });

  ws.on('close', () => {
    console.log('\nConnection closed');
    console.log('Response history:', responseHistory.length, 'responses');
    process.exit(0);
  });
}

runChallenge();
