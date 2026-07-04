/**
 * iCloud Hide My Email API client (Node.js port).
 * Requires a valid iCloud cookie string for authentication.
 */

const REGION_CONFIG = {
  global: {
    maildomain_host: 'p68-maildomainws.icloud.com',
    web_origin: 'https://www.icloud.com',
  },
  china: {
    maildomain_host: 'p217-maildomainws.icloud.com.cn',
    web_origin: 'https://www.icloud.com.cn',
  },
};

const PARAMS = {
  clientBuildNumber: '2536Project32',
  clientMasteringNumber: '2536B20',
  clientId: '',
  dsid: '',
};

const TIMEOUT_MS = 30000;
const RETRIES = 2;

class HideMyEmail {
  constructor(cookies, region = 'china') {
    if (!REGION_CONFIG[region]) throw new Error(`Unsupported region: ${region}`);
    const cfg = REGION_CONFIG[region];
    this.baseV1 = `https://${cfg.maildomain_host}/v1/hme`;
    this.origin = cfg.web_origin;
    this.cookies = (cookies || '').trim();
  }

  async _request(method, url, body) {
    const qs = new URLSearchParams(PARAMS).toString();
    const fullUrl = `${url}?${qs}`;
    for (let attempt = 0; attempt < RETRIES; attempt++) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        const res = await fetch(fullUrl, {
          method,
          signal: controller.signal,
          headers: {
            'Content-Type': 'text/plain',
            Accept: '*/*',
            Origin: this.origin,
            Referer: `${this.origin}/`,
            Cookie: this.cookies,
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        clearTimeout(timer);
        return await res.json();
      } catch (err) {
        if (attempt === RETRIES - 1) return { error: 1, reason: err.message };
      }
    }
    return { error: 1, reason: 'Request failed' };
  }

  async generate() {
    return this._request('POST', `${this.baseV1}/generate`, { langCode: 'en-us' });
  }

  async reserve(email, label, note = '') {
    return this._request('POST', `${this.baseV1}/reserve`, { hme: email, label, note });
  }
}

module.exports = { HideMyEmail };
