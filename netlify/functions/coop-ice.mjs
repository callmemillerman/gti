// Set TURN_KEY_ID and TURN_KEY_API_TOKEN in Netlify's Functions environment only.
// Cloudflare Realtime TURN issues temporary browser credentials per lobby session.
export const config = {
  path: '/api/coop-ice',
  rateLimit: { windowLimit: 12, windowSize: 60, aggregateBy: ['ip', 'domain'] }
};

export default async function handler(request) {
  if (request.method !== 'POST') return new Response(null,{status:405});
  if (request.headers.get('origin') !== new URL(request.url).origin)
    return new Response(null,{status:403});
  const id = process.env.TURN_KEY_ID;
  const token = process.env.TURN_KEY_API_TOKEN;
  if (!id || !token) return new Response(null,{status:204});
  try {
    const url = 'https://rtc.live.cloudflare.com/v1/turn/keys/' +
      encodeURIComponent(id) + '/credentials/generate-ice-servers';
    const response = await fetch(url, {
      method:'POST',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify({ttl:7200}),
      signal:AbortSignal.timeout(2500)
    });
    if (response.ok) {
      const {iceServers}=await response.json();
      if (Array.isArray(iceServers)) return Response.json({iceServers},{
        headers:{'Cache-Control':'private, no-store'}
      });
    }
  } catch (_) { /* Never include provider errors or credentials in diagnostics. */ }
  return new Response(null,{status:503});
}
