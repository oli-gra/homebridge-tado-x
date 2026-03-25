#!/usr/bin/env node
'use strict';

/**
 * Tado X Device Authorisation
 * Run this once to authenticate with Tado and save tokens.
 *
 * Usage:
 *   node authorise.js <homeId> [tokenPath]
 *
 * Examples:
 *   node authorise.js 123456
 *   node authorise.js 123456 /var/lib/homebridge/tado_tokens.json
 *
 * To find your homeId:
 *   Log in at https://app.tado.com and look at the URL:
 *   https://app.tado.com/en/main/home/x/rooms -> the number after /home/ is your homeId
 */

const path = require('path');

const homeId = process.argv[2];
const tokenPath = process.argv[3] ||
  path.join(process.env.HOME || '/var/lib/homebridge', 'tado_tokens.json');

if (!homeId) {
  console.error('\nUsage: node authorise.js <homeId> [tokenPath]');
  console.error('Example: node authorise.js 123456 /var/lib/homebridge/tado_tokens.json\n');
  console.error('To find your homeId, log in at https://app.tado.com and check the URL.\n');
  process.exit(1);
}

const TadoXApi = require('./api');
const api = new TadoXApi(homeId, tokenPath, console);

(async () => {
  console.log('\n=== Tado X Authorisation ===\n');

  const device = await api.startDeviceAuth();

  console.log('User code:  ' + device.user_code);
  console.log('\nOpen this URL in your browser:\n');
  console.log('  ' + device.verification_uri_complete + '\n');
  console.log('Log in with your Tado account and approve the request.');
  console.log('Waiting... (expires in ' + device.expires_in + 's)\n');

  try {
    const tokens = await api.pollForToken(device.device_code, device.interval || 5);
    console.log('\n\u2713 Authorised successfully!');
    console.log('  Tokens saved to: ' + tokenPath);
    console.log('  User ID: ' + tokens.userId);
    console.log('\nYou can now start or restart Homebridge.\n');
  } catch(e) {
    console.error('\n\u2717 Authorisation failed:', e.message);
    process.exit(1);
  }
})();
