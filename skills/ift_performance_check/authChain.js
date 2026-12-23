#!/usr/bin/env node
'use strict';

/**
 * authChain.js — Полная цепочка авторизации Sberbank SBOL.
 *
 *   Шаг 1: GET  /CSAFront/index.do        — куки сессии
 *   Шаг 2: POST /WebTestApp/srp6a          — генерация SRP ключа A
 *   Шаг 3: POST /authMainJson.do           — BEGIN, получаем srp_B + token
 *   Шаг 4: POST /WebTestApp/srp6a          — вычисляем SRP proof M
 *   Шаг 5: POST /authMainJson.do           — NEXT, получаем NEED_CONFIRM
 *   Шаг 6: POST /authMainJson.do           — SMS confirmation
 *   Шаг 7: POST /api/v1/auth               — финальный redirect с AuthToken
 */

var https = require('https');

// ═══════════════════════════════════════════════════════════════════════════
// CONFIG
// ═══════════════════════════════════════════════════════════════════════════

var login = process.env.LOGIN;
var password = process.env.PASSWORD;

if (!login || !password) {
  console.log('USAGE: LOGIN=xxx PASSWORD=yyy node authChain.js');
  console.log('');
  console.log('Required env vars:');
  console.log('  LOGIN    — username');
  console.log('  PASSWORD — password');
  console.log('');
  console.log('Optional:');
  console.log('  SMS_CODE — SMS confirmation code (default: 55098)');
  console.log('  N        — SRP N parameter (default: embedded)');
  process.exit(1);
}

var CFG = {
  login:    login,
  password: password,
  smsCode:  process.env.SMS_CODE || '55098',
  N:        process.env.N ||
    'AC6BDB41324A9A9BF166DE5E1389582FAF72B6651987EE07FC3192943DB56050A37329CBB4A099ED8193E0757767A13DD52312AB4B03310DCD7F48A9DA04FD50E8083969EDB767B0CF6095179A163AB3661A05FBD5FAAAE82918A9962F0B93B855F97993EC975EEAA80D740ADBF4FF747359D041D5C33EA71D281E446B14773BCA97B43A23FB801676BD207A436C6481F1D2B9078717461A5B9D32E688F87748544523B524B0D57D5EA77A2775D2ECFA032CFBDBF52FB3786160279004E57AE6AF874E7303CE53299CCC041C7BC308D82A5698F3A8D0C38271AE35F8E9DBFBB694B5C803D89F7AE435DE236D525F54759B65E372FCD68EF20FA7111F9E4AFF73',
  srpg:     '2',
  csaUrl:   'https://ift-csa.testonline.sberbank.ru:4456/CSAFront/index.do',
  csaHost:  'https://ift-csa.testonline.sberbank.ru:4456/CSAFront',
  srpUrl:   'http://tslds-esa001279.delta.sbrf.ru:9080/WebTestApp/srp6a',
};

// ═══════════════════════════════════════════════════════════════════════════
// HTTPS agent (self-signed certs)
// ═══════════════════════════════════════════════════════════════════════════

var httpsAgent = new https.Agent({ rejectUnauthorized: false, keepAlive: true });

// ═══════════════════════════════════════════════════════════════════════════
// Cookie jar
// ═══════════════════════════════════════════════════════════════════════════

var jar = new Map();

function collectCookies(setCookie) {
  if (!setCookie) return;
  var arr = Array.isArray(setCookie) ? setCookie : [setCookie];
  for (var i = 0; i < arr.length; i++) {
    var m = arr[i].match(/^([^=]+)=([^;]+)/);
    if (m) jar.set(m[1].trim(), m[2].trim());
  }
}

function cookieStr() {
  return [...jar.entries()].map(function(e) { return e[0] + '=' + e[1]; }).join('; ');
}

// ═══════════════════════════════════════════════════════════════════════════
// HTTP request — full copy of standalone
// ═══════════════════════════════════════════════════════════════════════════

function httpRequest(url, method, body, extraHeaders) {
  method = method || 'GET';
  body = body || '';
  extraHeaders = extraHeaders || {};

  var headers = {
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36',
    'Accept-Encoding': 'identity',
    'Connection': 'keep-alive',
    'Cache-Control': 'max-age=0',
  };

  for (var k in extraHeaders) {
    if (extraHeaders.hasOwnProperty(k)) headers[k] = extraHeaders[k];
  }

  var options = {
    method: method,
    headers: headers,
    redirect: 'manual',
    agent: function(parsedUrl) {
      return parsedUrl.protocol === 'https:' ? httpsAgent : undefined;
    },
  };

  if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
    headers['Content-Type'] = 'application/json';
    options.body = body;
  }

  return fetch(url, options).then(function(response) {
    return response.arrayBuffer().then(function(arrayBuffer) {
      var responseText;
      try { responseText = new TextDecoder('utf-8').decode(arrayBuffer); }
      catch (e) { responseText = new TextDecoder('windows-1251').decode(arrayBuffer); }

      var cookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
      collectCookies(cookies);

      var allHeaders = {};
      response.headers.forEach(function(val, key) { allHeaders[key] = val; });

      return { statusCode: response.status, body: responseText, headers: allHeaders };
    });
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// SRP Generator client — separate from httpRequest (different headers)
// ═══════════════════════════════════════════════════════════════════════════

function callSrpGenerator(url, params) {
  var body = JSON.stringify(params);
  var options = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36',
      'Accept-Encoding': 'identity',
    },
    body: body,
    redirect: 'manual',
    agent: function(parsedUrl) {
      return parsedUrl.protocol === 'https:' ? httpsAgent : undefined;
    },
  };

  return fetch(url, options).then(function(response) {
    return response.text().then(function(text) { return JSON.parse(text); });
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// Deviceprint
// ═══════════════════════════════════════════════════════════════════════════

function generateDeviceprint() {
  return 'version=' + encodeURIComponent('1.7.3')
    + '&pm_br=' + encodeURIComponent('Chrome')
    + '&pm_brmjv=' + encodeURIComponent('117')
    + '&iframed=' + encodeURIComponent('0')
    + '&lang=' + encodeURIComponent('ru-RU')
    + '&scr_srsz=' + encodeURIComponent('1920x1080')
    + '&cd=' + encodeURIComponent('24')
    + '&tz=' + encodeURIComponent('Europe/Moscow')
    + '&plat=' + encodeURIComponent('Linux x86_64')
    + '&hcc=' + encodeURIComponent('8')
    + '&ntp=' + encodeURIComponent('0')
    + '&vendor=' + encodeURIComponent('Google Inc.')
    + '&product=' + encodeURIComponent('Gecko')
    + '&av=' + encodeURIComponent('5.0 (Macintosh; Intel Mac OS X 10_15_7)')
    + '&ua=' + encodeURIComponent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36')
    + '&plugins_len=' + encodeURIComponent('0')
    + '&cookie_enabled=' + encodeURIComponent('1')
    + '&dnt=' + encodeURIComponent('Unset')
    + '&pdf=' + encodeURIComponent('0')
    + '&webrtc_ihp=' + encodeURIComponent('default_public_interface_only')
    + '&webgl=' + encodeURIComponent('1');
}

// ═══════════════════════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════════════════════

function run() {

  // ── Шаг 1: Куки сессии ──────────────────────────────────────────────
  console.log('');
  console.log('=== SBOL Auth Chain ===');
  console.log('');
  console.log('Шаг 1: Получение куки сессии...');

  return httpRequest(CFG.csaUrl, 'GET', '').then(function(res) {
    console.log('  OK  cookies =', [...jar.keys()]);

    // ── Шаг 2: Генерация SRP ключа A ──────────────────────────────────
    console.log('Шаг 2: Генерация SRP ключа A...');
    return callSrpGenerator(CFG.srpUrl, { g: CFG.srpg, N: CFG.N, generate_a: true })
      .then(function(srp1) {
        console.log('  OK  A =', srp1.A.substring(0, 16) + '...');

        // ── Шаг 3: BEGIN auth ─────────────────────────────────────────
        console.log('Шаг 3: BEGIN auth...');
        var p3 = new URLSearchParams({
          operation: 'button.begin',
          login: CFG.login,
          pageInputType: 'INDEX',
          storeLogin: 'true',
          srp_A: srp1.A,
        });

        return httpRequest(
          CFG.csaHost + '/authMainJson.do?' + p3.toString(), 'POST', '', { Cookie: cookieStr() }
        ).then(function(res) {
          var j2 = JSON.parse(res.body);
          console.log('  OK  token =', (j2.token || '').substring(0, 8));

          // ── Шаг 4: Вычисление SRP proof M ───────────────────────────
          console.log('Шаг 4: Вычисление SRP proof M...');
          return callSrpGenerator(CFG.srpUrl, {
            N: CFG.N, g: CFG.srpg,
            a: srp1.a,
            salt: j2.srpInfo && j2.srpInfo.srp_s,
            B: j2.srpInfo && j2.srpInfo.srp_B,
            password: CFG.password,
          }).then(function(srp3) {
            console.log('  OK  clientM =', (srp3.clientM || '').substring(0, 16));

            // ── Шаг 5: NEXT auth ──────────────────────────────────────
            console.log('Шаг 5: NEXT auth...');
            var token = j2.token;
            var p5 = new URLSearchParams({
              deviceprint: '',
              'org.apache.struts.taglib.html.TOKEN': token,
              operation: 'button.next',
              login: CFG.login,
              pageInputType: 'INDEX',
              storeLogin: 'true',
              srp_M: srp3.clientM,
              token: token,
            });

            return httpRequest(
              CFG.csaHost + '/authMainJson.do?' + p5.toString(), 'POST', '', { Cookie: cookieStr() }
            ).then(function(res) {
              var j4 = JSON.parse(res.body);
              console.log('  state =', j4.state || 'N/A');

              // ── Шаг 6: SMS confirmation ─────────────────────────────
              if (j4.state === 'NEED_CONFIRM' || (j4.fields && j4.fields.isUseAuthConfirm)) {
                console.log('Шаг 6: SMS подтверждение...');
                var p6 = new URLSearchParams({
                  deviceprint: '',
                  'org.apache.struts.taglib.html.TOKEN': j4.token,
                  operation: 'button.next',
                  confirmPassword: CFG.smsCode,
                  token: j4.token,
                  pageInputType: 'INDEX',
                });

                return httpRequest(
                  CFG.csaHost + '/authMainJson.do?' + p6.toString(), 'POST', '', { Cookie: cookieStr() }
                ).then(function(smsRes) {
                  var j5 = JSON.parse(smsRes.body);
                  console.log('  OK  pinInfo =', !!j5.pinInfo);

                  // ── Шаг 7: Финальный redirect ─────────────────────────
                  console.log('Шаг 7: Получение финального redirect...');
                  var csrf = smsRes.headers['x-csrf-token'];
                  if (!csrf) { console.log('  ERROR: нет X-CSRF-Token'); process.exit(1); }

                  return httpRequest(
                    CFG.csaHost + '/api/v1/auth', 'POST',
                    JSON.stringify({ deviceprint: generateDeviceprint() }),
                    {
                      Cookie: cookieStr(),
                      'Content-Type': 'application/json',
                      'X-CSRF-Token': csrf,
                      'Rq-Uid': '44429313-8a92-4bd4-85af-53cb3408a9d2',
                      'Process-ID': '30611e341de0028c6eca381fbb0c61a1',
                    }
                  ).then(function(apiRes) {
                    var apiJson = JSON.parse(apiRes.body);
                    console.log('  OK  redirect =', apiJson.redirect);

                    console.log('');
                    console.log('=== SUCCESS ===');
                    console.log('Redirect:', apiJson.redirect);
                    console.log('=== === === === ===');
                    console.log('');
                  });
                });

              } else if (j4.redirect) {
                console.log('');
                console.log('=== SUCCESS (direct) ===');
                console.log('Redirect:', j4.redirect);
                console.log('=== === === === === ===');
                console.log('');

              } else {
                console.log('');
                console.log('=== FAILED ===');
                console.log('state =', j4.state);
                console.log('error =', JSON.stringify(j4.error));
                console.log('=== ====== ===');
                console.log('');
                process.exit(1);
              }
            });
          });
        });
      });
  }).catch(function(err) {
    console.log('ERROR:', err.message);
    process.exit(1);
  });
}

run();
