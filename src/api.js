'use strict';

const https = require('https');
const fs = require('fs');

const CLIENT_ID = '1bb50063-6b0c-4d11-bd99-387f4a91cc46';
const TOKEN_URL = 'https://login.tado.com/oauth2/token';
const DEVICE_AUTH_URL = 'https://login.tado.com/oauth2/device_authorize';
const HOPS_BASE = 'https://hops.tado.com';
const MY_TADO_BASE = 'https://my.tado.com/api/v2';

class TadoXApi {
  constructor(homeId, tokenStoragePath, log) {
    this.homeId = homeId;
    this.tokenStoragePath = tokenStoragePath;
    this.log = log;
    this.tokens = null;
    this._refreshPromise = null;
  }

  _request(url, options) {
    options = options || {};
    return new Promise(function(resolve, reject) {
      const urlObj = new URL(url);
      const reqOptions = {
        hostname: urlObj.hostname,
        path: urlObj.pathname + urlObj.search,
        method: options.method || 'GET',
        headers: options.headers || {},
      };
      const req = https.request(reqOptions, function(res) {
        let data = '';
        res.on('data', function(chunk) { data += chunk; });
        res.on('end', function() {
          if (res.statusCode === 204 || data.trim() === '') {
            resolve({ status: res.statusCode, body: null });
            return;
          }
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch(e) {
            resolve({ status: res.statusCode, body: data });
          }
        });
      });
      req.on('error', reject);
      if (options.body) req.write(options.body);
      req.end();
    });
  }

  _postForm(url, params) {
    const self = this;
    const body = Object.keys(params).map(function(k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    }).join('&');
    return self._request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
      },
      body: body,
    });
  }

  _loadTokens() {
    try {
      if (fs.existsSync(this.tokenStoragePath)) {
        this.tokens = JSON.parse(fs.readFileSync(this.tokenStoragePath, 'utf8'));
        return true;
      }
    } catch(e) {
      this.log.error('Failed to load tokens:', e.message);
    }
    return false;
  }

  _saveTokens(tokens) {
    this.tokens = tokens;
    try {
      fs.writeFileSync(this.tokenStoragePath, JSON.stringify(tokens, null, 2));
    } catch(e) {
      this.log.error('Failed to save tokens:', e.message);
    }
  }

  _refreshTokens() {
    const self = this;
    if (self._refreshPromise) return self._refreshPromise;
    self._refreshPromise = self._postForm(TOKEN_URL, {
      client_id: CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: self.tokens.refresh_token,
    }).then(function(res) {
      if (res.status !== 200 || !res.body || !res.body.access_token) {
        throw new Error('Token refresh failed: ' + JSON.stringify(res.body));
      }
      res.body.issued_at = Date.now();
      self._saveTokens(res.body);
      self._refreshPromise = null;
      return res.body.access_token;
    }).catch(function(e) {
      self._refreshPromise = null;
      throw e;
    });
    return self._refreshPromise;
  }

  getAccessToken() {
    const self = this;
    if (!self.tokens) self._loadTokens();
    if (!self.tokens) {
      return Promise.reject(new Error(
        'No Tado X tokens found. Run the authorisation script first:\n' +
        '  node /usr/lib/node_modules/homebridge-tado-x/src/authorise.js\n' +
        'See README.md for full setup instructions.'
      ));
    }
    const expiresAt = (self.tokens.issued_at || 0) + (self.tokens.expires_in || 0) * 1000;
    if (Date.now() > expiresAt - 60000) {
      return self._refreshTokens();
    }
    return Promise.resolve(self.tokens.access_token);
  }

  _get(url) {
    const self = this;
    return self.getAccessToken().then(function(token) {
      return self._request(url, { headers: { Authorization: 'Bearer ' + token } });
    }).then(function(res) {
      if (res.status === 401) {
        return self._refreshTokens().then(function(token2) {
          return self._request(url, { headers: { Authorization: 'Bearer ' + token2 } });
        });
      }
      return res;
    });
  }

  _post(url, jsonBody) {
    const self = this;
    return self.getAccessToken().then(function(token) {
      const body = jsonBody ? JSON.stringify(jsonBody) : '';
      return self._request(url, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        body: body,
      });
    });
  }

  _delete(url) {
    const self = this;
    return self.getAccessToken().then(function(token) {
      return self._request(url, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + token },
      });
    });
  }

  // ─── Rooms ────────────────────────────────────────────────────────────────────

  getRooms() {
    return this._get(HOPS_BASE + '/homes/' + this.homeId + '/rooms').then(function(res) {
      return res.body || [];
    });
  }

  setRoomTemperature(roomId, temperature) {
    return this._post(HOPS_BASE + '/homes/' + this.homeId + '/rooms/' + roomId + '/manualControl', {
      setting: { power: 'ON', temperature: { value: temperature } },
      termination: { type: 'MANUAL' },
    });
  }

  resumeRoomSchedule(roomId) {
    return this._delete(HOPS_BASE + '/homes/' + this.homeId + '/rooms/' + roomId + '/manualControl');
  }

  setRoomPower(roomId, on) {
    return this._post(HOPS_BASE + '/homes/' + this.homeId + '/rooms/' + roomId + '/manualControl', {
      setting: { power: on ? 'ON' : 'OFF' },
      termination: { type: 'MANUAL' },
    });
  }

  // ─── Hot Water ────────────────────────────────────────────────────────────────

  getHotWaterState() {
    return this._get(
      HOPS_BASE + '/homes/' + this.homeId + '/programmer/domesticHotWater/state'
    ).then(function(res) {
      return res.body;
    });
  }

  boostHotWater() {
    return this._post(
      HOPS_BASE + '/homes/' + this.homeId + '/programmer/domesticHotWater/boost',
      { boost: 'ON' }
    );
  }

  resumeHotWaterSchedule() {
    return this._post(
      HOPS_BASE + '/homes/' + this.homeId + '/programmer/domesticHotWater/resumeSchedule'
    );
  }

  // ─── Presence ─────────────────────────────────────────────────────────────────

  getMobileDevices() {
    return this._get(MY_TADO_BASE + '/homes/' + this.homeId + '/mobileDevices').then(function(res) {
      return res.body || [];
    });
  }

  // ─── OAuth Device Auth Flow ───────────────────────────────────────────────────

  startDeviceAuth() {
    return this._postForm(DEVICE_AUTH_URL, {
      client_id: CLIENT_ID,
      scope: 'offline_access',
    }).then(function(res) { return res.body; });
  }

  pollForToken(deviceCode, interval) {
    const self = this;
    interval = interval || 5;
    return new Promise(function(resolve, reject) {
      function poll() {
        self._postForm(TOKEN_URL, {
          client_id: CLIENT_ID,
          device_code: deviceCode,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        }).then(function(res) {
          if (res.body && res.body.access_token) {
            res.body.issued_at = Date.now();
            self._saveTokens(res.body);
            resolve(res.body);
          } else if (res.body && res.body.error === 'authorization_pending') {
            setTimeout(poll, interval * 1000);
          } else {
            reject(new Error(JSON.stringify(res.body)));
          }
        }).catch(reject);
      }
      setTimeout(poll, interval * 1000);
    });
  }
}

module.exports = TadoXApi;
