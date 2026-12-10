export const getFirebaseBrowserConfig = (value) => {
  const apiKey = value?.trim();
  return /^AIza[\w-]{35}$/.test(apiKey ?? '') ? { apiKey } : null;
};

export default (request) => {
  const headers = { 'Cache-Control': 'no-store' };
  if (request.method !== 'GET') {
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
  }

  const config = getFirebaseBrowserConfig(process.env.FIREBASE_WEB_API_KEY);
  return config
    ? Response.json(config, { headers })
    : new Response(null, { status: 503, headers });
};
