export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(200).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }

  const { image } = req.body;
  if (!image) { res.status(400).json({ error: 'No image provided' }); return; }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) { res.status(500).json({ error: 'API key not configured' }); return; }

  const prompt = `You are a nutrition label reader. Extract the nutritional information from this food label image.

Return ONLY a JSON object with NO extra text, NO markdown, NO backticks. Just raw JSON:
{
  "name": "product name if visible, otherwise 'Scanned Food'",
  "cal100": calories per 100g as a number,
  "pro100": protein per 100g in grams as a number,
  "carb100": carbohydrates per 100g in grams as a number,
  "fat100": fat per 100g in grams as a number
}

If the label shows values per serving rather than per 100g, convert them to per 100g using the serving size shown.
If you cannot read a value clearly, use 0. Only return the JSON, nothing else.`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 500,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
            { type: 'text', text: prompt }
          ]
        }]
      })
    });

    const data = await response.json();
    if (!response.ok) {
      res.status(500).json({ error: data.error?.message || 'Anthropic API error' });
      return;
    }

    const text = data.content?.[0]?.text || '';
    const clean = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(clean);
    res.status(200).json(parsed);
  } catch (e) {
    res.status(500).json({ error: e.message || 'Failed to process image' });
  }
}
