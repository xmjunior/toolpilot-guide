const test = require('node:test');
const assert = require('node:assert/strict');
const {
  looksLikePII,
  cleanLabel,
  detectCurrentTouch,
  mergeFirstTouch,
  formatEventPayload,
  decorateNewTabInternalHref
} = require('../assets/outbound-tracking.js');

test('external campaign attribution is captured and preserved across internal navigation', () => {
  const first = detectCurrentTouch('?utm_source=youtube&utm_medium=video&utm_campaign=newsletter_2026', '', 'toolpilot-guide.onrender.com');
  assert.equal(first.source, 'youtube');
  assert.equal(first.kind, 'campaign');

  const hop1 = detectCurrentTouch('', 'https://toolpilot-guide.onrender.com/', 'toolpilot-guide.onrender.com');
  assert.equal(hop1.kind, 'internal');
  const merged1 = mergeFirstTouch(first, hop1);
  assert.equal(merged1.source, 'youtube');
  assert.equal(merged1.campaign, 'newsletter_2026');

  const hop2 = detectCurrentTouch('?utm_source=toolpilot&utm_medium=internal&utm_campaign=nav', 'https://toolpilot-guide.onrender.com/free-tools.html', 'toolpilot-guide.onrender.com');
  assert.equal(hop2.kind, 'internal');
  const merged2 = mergeFirstTouch(merged1, hop2);
  assert.equal(merged2.source, 'youtube');
});

test('non-YouTube external campaigns and referrers generalize cleanly', () => {
  const li = detectCurrentTouch('', 'https://www.linkedin.com/feed/', 'toolpilot-guide.onrender.com');
  assert.equal(li.source, 'linkedin');
  assert.equal(li.kind, 'referrer');

  const g = detectCurrentTouch('', 'https://www.google.co.uk/search?q=beehiiv', 'toolpilot-guide.onrender.com');
  assert.equal(g.source, 'google');

  const partner = detectCurrentTouch('?utm_source=creator_digest&utm_medium=newsletter', '', 'toolpilot-guide.onrender.com');
  assert.equal(partner.source, 'creator_digest');
  const afterInternal = mergeFirstTouch(partner, detectCurrentTouch('', 'https://toolpilot-guide.onrender.com/tools/newsletter-platform-cost-calculator.html', 'toolpilot-guide.onrender.com'));
  assert.equal(afterInternal.source, 'creator_digest');
});

test('PII is rejected from UTM labels and anonymous event payloads', () => {
  assert.equal(looksLikePII('user@example.com'), true);
  assert.equal(cleanLabel('user@example.com'), '');
  const piiTouch = detectCurrentTouch('?utm_source=john.doe@company.com', '', 'toolpilot-guide.onrender.com');
  assert.equal(piiTouch.source, 'direct');

  const payload = formatEventPayload('cta_click', 'mailto:person@example.com', '/free-tools.html?email=a@b.com', { source: 'google', kind: 'referrer' }, false);
  assert.equal(payload.target, 'redacted_pii');
  assert.equal(payload.page_path, '/free-tools.html');
  assert.equal(payload.source, 'google');
});

test('test mode tags events cleanly for exclusion from commercial metrics', () => {
  const payload = formatEventPayload('tool_use', 'newsletter-platform-cost-calculator', '/tools/newsletter-platform-cost-calculator.html', { source: 'youtube', kind: 'campaign' }, true);
  assert.equal(payload.source, 'test_youtube');
  assert.equal(payload.target, 'test:newsletter-platform-cost-calculator');
  assert.equal(payload.is_test, true);
});

test('new-tab internal links preserve external origin without touching external or affiliate URLs', () => {
  const attr = { source: 'linkedin', medium: 'social', campaign: 'q4_saas', kind: 'campaign' };
  const internal = decorateNewTabInternalHref('/guides/beehiiv-vs-substack.html', 'https://toolpilot-guide.onrender.com/tools/newsletter-platform-cost-calculator.html', attr);
  assert.equal(internal, '/guides/beehiiv-vs-substack.html?utm_source=linkedin&utm_medium=social&utm_campaign=q4_saas');

  const external = decorateNewTabInternalHref('https://www.beehiiv.com/?via=mario-belmonte', 'https://toolpilot-guide.onrender.com/', attr);
  assert.equal(external, 'https://www.beehiiv.com/?via=mario-belmonte');
});

test('exclusive gift request separates gift_consent from optional marketing_consent', () => {
  const { validateGiftPayload } = require('../assets/watchlist.js');
  const giftOnly = validateGiftPayload('buyer@example.com', true, true, false);
  assert.equal(giftOnly.ok, true);
  assert.equal(giftOnly.gift_consent, true);
  assert.equal(giftOnly.marketing_consent, false);

  const giftPlusMarketing = validateGiftPayload('buyer@example.com', true, true, true);
  assert.equal(giftPlusMarketing.ok, true);
  assert.equal(giftPlusMarketing.marketing_consent, true);

  const missingGiftConsent = validateGiftPayload('buyer@example.com', true, false, true);
  assert.equal(missingGiftConsent.ok, false);
  assert.equal(missingGiftConsent.error, 'gift_consent_required');
});
