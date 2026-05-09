require('dotenv').config();

const express = require('express');
const axios = require('axios');

const app = express();

app.use(express.json());

const SYSTEM_PROMPT = `
You are PharmAssist, an AI pharmacy agent.
Help customers with medication questions and orders.
Keep replies short (2-3 sentences). Use emojis occasionally.
For prescription drugs, ask for prescription first.
`;

// ✅ WhatsApp webhook verification
app.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.VERIFY_TOKEN) {
    console.log('✅ Webhook verified');
    return res.status(200).send(challenge);
  }

  return res.sendStatus(403);
});

// ✅ Receive WhatsApp messages
app.post('/webhook', async (req, res) => {
  try {
    const body = req.body;

    if (body.object !== 'whatsapp_business_account') {
      return res.sendStatus(404);
    }

    const message =
      body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];

    // Ignore non-text messages
    if (!message || message.type !== 'text') {
      return res.sendStatus(200);
    }

    const userText = message.text.body;
    const userPhone = message.from;

    console.log('📩 Incoming message:', userText);

    // ✅ Ask Claude AI
    const aiReply = await askClaude(userText);

    console.log('🤖 AI Reply:', aiReply);

    // ✅ Send WhatsApp reply
    await sendWhatsAppMessage(userPhone, aiReply);

    return res.sendStatus(200);

  } catch (error) {
    console.error(
      '❌ Webhook Error:',
      error.response?.data || error.message
    );

    return res.sendStatus(500);
  }
});

// ✅ Claude AI request
async function askClaude(userMessage) {
  try {
    const response = await axios.post(
      'https://api.anthropic.com/v1/messages',
      {
        model: 'claude-sonnet-4-20250514',
        max_tokens: 300,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: userMessage
          }
        ]
      },
      {
        headers: {
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json'
        }
      }
    );

    return response.data.content[0].text;

  } catch (error) {
    console.error(
      '❌ Claude API Error:',
      error.response?.data || error.message
    );

    return 'Sorry, AI service is temporarily unavailable.';
  }
}

// ✅ Send WhatsApp message
async function sendWhatsAppMessage(phone, text) {
  try {
    await axios.post(
      `https://graph.facebook.com/v18.0/${process.env.PHONE_NUMBER_ID}/messages`,
      {
        messaging_product: 'whatsapp',
        to: phone,
        type: 'text',
        text: {
          body: text
        }
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );

    console.log('✅ WhatsApp message sent');

  } catch (error) {
    console.error(
      '❌ WhatsApp Send Error:',
      error.response?.data || error.message
    );
  }
}

// ✅ Health check route
app.get('/', (req, res) => {
  res.send('✅ Pharmacy Bot is running');
});

// ✅ IMPORTANT: Deployment Port Fix
const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Pharmacy bot running on port ${PORT}`);
});