const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

async function analyzeBillDocument(file) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'PASTE_YOUR_GEMINI_API_KEY_HERE') {
    const error = new Error('Add a valid GEMINI_API_KEY to backend/.env before analyzing bills.');
    error.code = 'AI_NOT_CONFIGURED';
    throw error;
  }

  const prompt = `Analyze this household bill or utility invoice. Extract only information visibly present in the document. Do not guess or invent missing values. Return ONLY valid JSON with this exact shape:
{
  "type": "electricity|water|gas|internet|rent|other",
  "amount": number or null,
  "dueDate": "YYYY-MM-DD" or null,
  "periodStart": "YYYY-MM-DD" or null,
  "periodEnd": "YYYY-MM-DD" or null,
  "isPaid": boolean or null,
  "provider": string or null,
  "invoiceNumber": string or null,
  "currency": string or null,
  "notes": string or null,
  "confidence": "high|medium|low",
  "missingFields": [string]
}
Use the final payable/total amount due, not a subtotal, unless clearly labeled otherwise. Distinguish due date from issue date. Map the bill to the closest allowed type. If this is not a home/utility bill, set type to "other" and explain that in notes. Dates must be ISO dates. Use null when not readable.`;

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: 'You are a careful document extraction assistant. Never fabricate bill details.' }] },
      contents: [{ role: 'user', parts: [
        { text: prompt },
        { inline_data: { mime_type: file.mimetype, data: file.buffer.toString('base64') } }
      ] }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
    })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.error?.message || `Gemini document analysis failed (${response.status}).`);
    error.status = response.status;
    error.code = payload?.error?.status || 'AI_ANALYSIS_FAILED';
    throw error;
  }
  const raw = payload?.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('').trim();
  if (!raw) throw new Error('The AI could not read this document. Try a clearer image or PDF.');
  let extracted;
  try {
    extracted = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } catch {
    throw new Error('The AI returned an unreadable extraction. Please try again.');
  }
  return extracted;
}

module.exports = { analyzeBillDocument };
