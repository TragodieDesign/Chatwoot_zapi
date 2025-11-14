// server.js
// Adapter Z-API -> Chatwoot
// Usa só o http/https nativo do Node

const http = require('http');
const https = require('https');

const PORT = process.env.PORT || 3002;

// Config Chatwoot
const CHATWOOT_BASE_URL = process.env.CHATWOOT_BASE_URL; // ex: "https://atendimento-contjet-chatwoot.q2pesn.easypanel.host"
const CHATWOOT_ACCOUNT_ID = process.env.CHATWOOT_ACCOUNT_ID; // ex: "1"
const CHATWOOT_INBOX_ID = process.env.CHATWOOT_INBOX_ID; // ex: "3"
const CHATWOOT_API_TOKEN = process.env.CHATWOOT_API_TOKEN;

// helper básico pra fazer POST no Chatwoot
function postToChatwoot(path, data) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data);

    const url = new URL(CHATWOOT_BASE_URL + path);
    const options = {
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname + (url.search || ''),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        'api_access_token': CHATWOOT_API_TOKEN,
      },
    };

    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          const json = body ? JSON.parse(body) : null;
          resolve({ statusCode: res.statusCode, body: json });
        } catch (e) {
          resolve({ statusCode: res.statusCode, body: body });
        }
      });
    });

    req.on('error', (err) => reject(err));
    req.write(payload);
    req.end();
  });
}

// Função que converte o payload da Z-API em chamada pro Chatwoot
async function handleZapiInbound(zapiPayload, res) {
  try {
    // Ajuste de acordo com o payload REAL da sua Z-API
    // Vou assumir algo assim:
    // {
    //   "phone":"5511999999999",
    //   "message":"Oi",
    //   "pushName":"Fulano",
    //   "type":"TEXT"
    // }

    const phone = zapiPayload.phone;
    const text =
      zapiPayload.message ||
      (zapiPayload.text && zapiPayload.text.message) ||
      '';
    const name = zapiPayload.pushName || phone || 'WhatsApp User';

    if (!phone || !text) {
      console.log('Payload inválido da Z-API:', zapiPayload);
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Missing phone or message' }));
    }

    const sourceId = `whatsapp-${phone}`;

    const chatwootBody = {
      source_id: sourceId,
      inbox_id: Number(CHATWOOT_INBOX_ID),
      contact: {
        name: name,
        phone_number: phone,
      },
      message: {
        content: text,
        message_type: 'incoming',
      },
    };

    const result = await postToChatwoot(
      `/api/v1/accounts/${CHATWOOT_ACCOUNT_ID}/conversations`,
      chatwootBody
    );

    console.log('Chatwoot response:', result.statusCode, result.body);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  } catch (err) {
    console.error('Erro ao enviar para Chatwoot:', err);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Internal error' }));
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/zapi-inbound') {
    let body = '';
    req.on('data', (chunk) => (body += chunk.toString()));
    req.on('end', () => {
      try {
        const json = JSON.parse(body);
        handleZapiInbound(json, res);
      } catch (e) {
        console.error('JSON inválido:', e);
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON' }));
      }
    });
  } else {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('Adapter Z-API -> Chatwoot OK');
  }
});

server.listen(PORT, () => {
  console.log(`Adapter rodando na porta ${PORT}`);
});

