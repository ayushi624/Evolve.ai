const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const pdfParse = require("pdf-parse");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());
const PORT = 3000;

// ================= MULTER CONFIG =================
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/");
  },
  filename: function (req, file, cb) {
    const uniqueName = Date.now() + path.extname(file.originalname);
    cb(null, uniqueName);
  },
});

const upload = multer({ storage: storage });

// ================= OLLAMA FUNCTION =================
async function analyzeResume(text) {
  const response = await fetch("http://localhost:11434/api/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "mistral",
      prompt: `
You are a professional ATS-grade resume evaluator.

Perform a deep evaluation of this resume.

Evaluate based on these dimensions:
- Technical Depth
- Impact & Measurability
- Clarity & Writing Quality
- Project Strength
- Industry Readiness

Scoring rules:
- 90+ = Industry-ready candidate with measurable impact and strong technical depth
- 75-89 = Strong student resume but lacks measurable outcomes
- 60-74 = Good fundamentals but missing impact clarity
- Below 60 = Needs significant improvement in structure and impact

Do not inflate scores.
Be critical where necessary.
Avoid overly positive tone if resume lacks impact.

Return ONLY valid JSON in this exact format:

{
  "candidate_profile": {
    "primary_domain": "",
    "experience_level": "",
    "core_strength": ""
  },
  "technical_skills": [],
  "impact_analysis": {
    "has_measurable_metrics": true/false,
    "missing_metrics_examples": [],
    "improved_bullet_suggestions": []
  },
  "content_weaknesses": [],
  "ats_optimization_tips": [],
  "score_breakdown": {
    "technical_depth": number,
    "impact": number,
    "clarity": number,
    "project_strength": number,
    "industry_readiness": number,
    "overall_score": number
  },
  "recommended_roles": []
}

Return ONLY valid JSON.
Do not include markdown.
Do not include explanation text.

Resume:
${text}
`,
      stream: false
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText);
  }

  const data = await response.json();
  return data.response;
}

function applyRuleBasedAdjustments(extractedText, aiScore) {
  let adjustment = 0;
  const lowerText = extractedText.toLowerCase();

  // Count projects
  const projectCount = (lowerText.match(/project/g) || []).length;
  if (projectCount < 2) {
    adjustment -= 10;
  }

  // Detect measurable metrics
  const metricRegex = /\d+%|\d+\+|\$\d+|\d+\s?(users|clients|ms|seconds|hours)/g;
  const metricsFound = extractedText.match(metricRegex);
  if (!metricsFound || metricsFound.length === 0) {
    adjustment -= 15;
  }

  // Detect internships
  if (!lowerText.includes("intern")) {
    adjustment -= 5;
  }

  // Final score clamp
  const finalScore = Math.max(0, Math.min(100, aiScore + adjustment));

  return {
    rule_adjustment: adjustment,
    final_score: finalScore
  };
}

// ================= ROUTES =================
app.get("/", (req, res) => {
  res.send("Server running");
});

app.post("/upload", upload.single("resume"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).send("No file uploaded");
    }

    const filePath = req.file.path;
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);

    const extractedText = data.text;

    console.log("====== EXTRACTED TEXT ======");
    console.log(extractedText);

    // 🔥 Send text to Ollama (Local AI)
    const rawAnalysis = await analyzeResume(extractedText);

let parsedAnalysis;

try {
  parsedAnalysis = JSON.parse(rawAnalysis);
} catch (err) {
  console.error("JSON Parse Error:", rawAnalysis);
  return res.status(500).json({
    message: "Model did not return valid JSON",
    raw_output: rawAnalysis
  });
}

// 🧠 Apply rule-based scoring
const aiScore = parsedAnalysis.score_breakdown.overall_score;

const ruleResult = applyRuleBasedAdjustments(extractedText, aiScore);

parsedAnalysis.score_breakdown.rule_adjustment = ruleResult.rule_adjustment;
parsedAnalysis.score_breakdown.final_score = ruleResult.final_score;

console.log("AI Score:", aiScore);
console.log("Rule Adjustment:", ruleResult.rule_adjustment);
console.log("Final Score:", ruleResult.final_score);



    console.log("====== AI ANALYSIS ======");
    console.log(parsedAnalysis);

    res.json({
  message: "Resume analyzed successfully",
  analysis: parsedAnalysis
});

  } catch (error) {
    console.error("ERROR:", error.message);
    res.status(500).json({
      message: "Error processing resume",
      error: error.message,
    });
  }
});

// ================= START SERVER =================
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});