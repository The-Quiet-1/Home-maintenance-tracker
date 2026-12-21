const express = require("express");
const db = require("../database/db");
const auth = require("../middleware/auth");
const { askGemini, streamGemini, MODEL } = require("../services/gemini");

const router = express.Router();
router.use(auth);

const SYSTEM = `
You are HomeCare AI, a focused household-management assistant.

You may help with household bills, electricity, water, gas, internet, rent,
spending, budgeting, maintenance, repairs, appliances, plumbing, AC,
home priorities, due dates, and home planning.

For personal facts, use ONLY the authenticated user's supplied data.
Never invent amounts, dates, bills, tasks, or statuses.
Never reveal another user's information.

If the request is clearly unrelated to home management, politely say:
"I'm HomeCare AI, your personal household-management assistant.\n\nI can help you with:\n• Bills and expenses: review bills, track payments, and understand household spending.\n• Maintenance and repairs: identify overdue tasks and organize repairs.\n• Budget and savings: plan your household budget and manage expenses.\n• Household planning: check due dates, organize priorities, and plan upcoming tasks.\n\nI couldn't match your question to these topics. Please try asking something like \"Show my unpaid bills\" or \"Which maintenance tasks are overdue?\""

Keep answers concise, practical, and easy to scan.
Use ₹ for money.
Prefer a short summary followed by bullets when useful.
Do not return JSON for chat.
`;

function detectIntent(message) {
  const q = message.toLowerCase().trim();

  // Handle ordinary conversation before household intent detection.
  if (/^(who are you|what are you|what is your name|what can you do|what do you do|help|why are your answers? (?:inappropriate|irrelevant|like this)|why did you answer like that)[?.! ]*$/.test(q)) {
    return "identity";
  }

  if (/\b(hello+|h+i+|hey+|thanks|thank you|good morning|good afternoon|good evening)\b/.test(q)) return "greeting";
  if (/\b(spend|spending|expense|expenses|cost|costs|bill|bills|utility|utilities|payment|paid|unpaid|money)\b/.test(q)) return "spending";
  if (/\b(priority|priorities|prioritize|maintenance|repair|repairs|task|tasks|due|overdue|fix|plumbing|ac|appliance|service|attention)\b/.test(q)) return "maintenance";
  if (/\b(home|house|household|budget|save|saving|monthly|weekly|this week|this month)\b/.test(q)) return "general";
  return "unknown";
}

function clearlyUnrelated(message) {
  const q = message.toLowerCase();
  return [
    /\bwrite\b.*\b(c program|python|javascript|java code|html|css|program)\b/,
    /\b(homework|assignment|essay|poem)\b/,
    /\b(cricket|football|soccer|politics|president|celebrity|bitcoin|crypto)\b/,
  ].some((pattern) => pattern.test(q));
}

async function getContext(userId, intent) {
  if (intent === "spending") {
    const [spending] = await db.execute(
      `SELECT type, COUNT(*) AS bill_count, ROUND(SUM(amount),2) AS total_amount
       FROM bills WHERE user_id=? GROUP BY type ORDER BY total_amount DESC LIMIT 8`,
      [userId]
    );
    const [pendingBills] = await db.execute(
      `SELECT type, ROUND(amount,2) AS amount, due_date
       FROM bills WHERE user_id=? AND is_paid=0 ORDER BY due_date ASC LIMIT 8`,
      [userId]
    );
    return { spending, pending_bills: pendingBills };
  }

  if (intent === "maintenance") {
    const [tasks] = await db.execute(
      `SELECT title, due_date, priority, category, status, estimated_cost
       FROM maintenance_tasks
       WHERE user_id=? AND status IN ('pending','in_progress','overdue')
       ORDER BY CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END, due_date ASC LIMIT 10`,
      [userId]
    );
    const [pendingBills] = await db.execute(
      `SELECT type, ROUND(amount,2) AS amount, due_date
       FROM bills WHERE user_id=? AND is_paid=0 ORDER BY due_date ASC LIMIT 6`,
      [userId]
    );
    return { maintenance: tasks, pending_bills: pendingBills };
  }

  const [[billSummary]] = await db.execute(
    `SELECT COUNT(*) AS total_bills,
            ROUND(COALESCE(SUM(amount),0),2) AS total_billed,
            ROUND(COALESCE(SUM(CASE WHEN is_paid=0 THEN amount ELSE 0 END),0),2) AS unpaid_amount
     FROM bills WHERE user_id=?`,
    [userId]
  );
  const [[taskSummary]] = await db.execute(
    `SELECT COUNT(*) AS total_tasks,
            SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) AS pending_tasks,
            SUM(CASE WHEN status='overdue' THEN 1 ELSE 0 END) AS overdue_tasks,
            SUM(CASE WHEN priority='high' THEN 1 ELSE 0 END) AS high_priority_tasks
     FROM maintenance_tasks WHERE user_id=?`,
    [userId]
  );
  return { bill_summary: billSummary, maintenance_summary: taskSummary };
}

function sse(res) {
  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();
}

router.get("/status", (req, res) => {
  res.json({
    configured: Boolean(process.env.GEMINI_API_KEY),
    model: MODEL,
    thinking_level: "low",
    streaming: true,
  });
});

router.post("/chat", async (req, res) => {
  try {
    const message = String(req.body?.message || "").trim();
    if (!message) return res.status(400).json({ message: "Message is required." });
    if (message.length > 800) return res.status(400).json({ message: "Please keep your question under 800 characters." });
    if (clearlyUnrelated(message)) {
      return res.status(422).json({
        message: "I'm HomeCare AI, your personal household-management assistant.\n\nI can help you with:\n• Bills and expenses: review bills, track payments, and understand household spending.\n• Maintenance and repairs: identify overdue tasks and organize repairs.\n• Budget and savings: plan your household budget and manage expenses.\n• Household planning: check due dates, organize priorities, and plan upcoming tasks.\n\nI couldn't match your question to these topics. Please try asking something like \"Show my unpaid bills\" or \"Which maintenance tasks are overdue?\"",
      });
    }

    const intent = detectIntent(message);
    if (intent === "identity") {
      return res.json({
        answer: "I'm HomeCare AI, your household-management assistant. I can help you understand bills and spending, organize maintenance and repairs, track due dates, and plan household priorities. I should answer your question directly and clearly; if I misunderstand, you can rephrase it."
      });
    }
    if (intent === "greeting") {
      return res.json({ answer: "Hi! I can help with your bills, spending, maintenance, repairs, and home priorities." });
    }
    if (intent === "unknown") {
      return res.status(422).json({
        message: "I'm HomeCare AI, your personal household-management assistant.\n\nI can help you with:\n• Bills and expenses: review bills, track payments, and understand household spending.\n• Maintenance and repairs: identify overdue tasks and organize repairs.\n• Budget and savings: plan your household budget and manage expenses.\n• Household planning: check due dates, organize priorities, and plan upcoming tasks.\n\nI couldn't match your question to these topics. Please try asking something like \"Show my unpaid bills\" or \"Which maintenance tasks are overdue?\"",
      });
    }

    const context = await getContext(req.user.id, intent);
    const answer = await askGemini({
      systemInstruction: SYSTEM,
      prompt: `USER QUESTION:\n${message}\n\nUSER HOME DATA:\n${JSON.stringify(context)}\n\nAnswer only this question. Use actual data for personal facts. For priorities, consider urgency, priority, due dates and unpaid bills. Keep the answer concise.`,
    });
    return res.json({ answer, model: MODEL });
  } catch (error) {
    console.error("[AI CHAT]", error);
    return res.status(error.code === "AI_NOT_CONFIGURED" ? 503 : 502).json({
      message: error.message || "AI request failed.",
      code: error.code || "AI_REQUEST_FAILED",
    });
  }
});

router.post("/chat-stream", async (req, res) => {
  const message = String(req.body?.message || "").trim();
  if (!message) return res.status(400).json({ message: "Message is required." });
  if (message.length > 800) return res.status(400).json({ message: "Please keep your question under 800 characters." });
  if (clearlyUnrelated(message)) {
    return res.status(422).json({
      message: "I'm HomeCare AI, your personal household-management assistant.\n\nI can help you with:\n• Bills and expenses: review bills, track payments, and understand household spending.\n• Maintenance and repairs: identify overdue tasks and organize repairs.\n• Budget and savings: plan your household budget and manage expenses.\n• Household planning: check due dates, organize priorities, and plan upcoming tasks.\n\nI couldn't match your question to these topics. Please try asking something like \"Show my unpaid bills\" or \"Which maintenance tasks are overdue?\"",
    });
  }

  const intent = detectIntent(message);
  if (intent === "identity") {
    sse(res);
    res.write(`event: start\ndata: ${JSON.stringify({ model: MODEL })}\n\n`);
    res.write(`event: delta\ndata: ${JSON.stringify({ text: "I'm HomeCare AI, your household-management assistant. I can help you understand bills and spending, organize maintenance and repairs, track due dates, and plan household priorities. I should answer your question directly and clearly; if I misunderstand, you can rephrase it." })}\n\n`);
    res.write("event: done\ndata: {}\n\n");
    return res.end();
  }
  if (intent === "greeting") {
    sse(res);
    res.write(`event: start\ndata: ${JSON.stringify({ model: MODEL })}\n\n`);
    res.write(`event: delta\ndata: ${JSON.stringify({ text: "Hello! Welcome to HomeCare AI. I can help you review your bills, track household spending, manage maintenance, and decide what needs attention first. What would you like to check today?" })}\n\n`);
    res.write("event: done\ndata: {}\n\n");
    return res.end();
  }
  if (intent === "unknown") {
    return res.status(422).json({
      message: "I'm HomeCare AI, your personal household-management assistant.\n\nI can help you with:\n• Bills and expenses: review bills, track payments, and understand household spending.\n• Maintenance and repairs: identify overdue tasks and organize repairs.\n• Budget and savings: plan your household budget and manage expenses.\n• Household planning: check due dates, organize priorities, and plan upcoming tasks.\n\nI couldn't match your question to these topics. Please try asking something like \"Show my unpaid bills\" or \"Which maintenance tasks are overdue?\"",
    });
  }

  try {
    const context = await getContext(req.user.id, intent);
    const prompt = `USER QUESTION:\n${message}\n\nUSER HOME DATA:\n${JSON.stringify(context)}\n\nAnswer only this question. Use actual data for personal facts. For priorities, consider urgency, priority, due dates and unpaid bills. Keep the answer concise.`;

    sse(res);
    res.write(`event: start\ndata: ${JSON.stringify({ model: MODEL })}\n\n`);

    await streamGemini({
      systemInstruction: SYSTEM,
      prompt,
      onText: async (text) => {
        res.write(`event: delta\ndata: ${JSON.stringify({ text })}\n\n`);
      },
    });

    res.write("event: done\ndata: {}\n\n");
    res.end();
  } catch (error) {
    console.error("[AI STREAM]", error);
    if (!res.headersSent) {
      return res.status(error.code === "AI_NOT_CONFIGURED" ? 503 : 502).json({
        message: error.message || "AI streaming failed.",
        code: error.code || "AI_STREAM_FAILED",
      });
    }
    res.write(`event: error\ndata: ${JSON.stringify({ message: error.message || "AI streaming failed." })}\n\n`);
    res.end();
  }
});

router.post("/brief", async (req, res) => {
  try {
    const context = await getContext(req.user.id, "general");
    const answer = await askGemini({
      systemInstruction: SYSTEM,
      prompt: `Create a short weekly home brief from this authenticated user's data. Include top maintenance priorities, unpaid bills, one spending insight if available, and one preventive tip.\n\n${JSON.stringify(context)}`,
    });
    return res.json({ answer, model: MODEL });
  } catch (error) {
    console.error("[AI BRIEF]", error);
    return res.status(error.code === "AI_NOT_CONFIGURED" ? 503 : 502).json({
      message: error.message || "AI brief failed.",
      code: error.code || "AI_REQUEST_FAILED",
    });
  }
});

module.exports = router;
