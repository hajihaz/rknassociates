const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../assets/shared.js'), 'utf8');
const handler = source.match(/  function initQuoteForm\(\) \{[\s\S]*?(?=  \/\/ ============= CURRENT YEAR)/)?.[0];
assert.ok(handler, 'Load the deployed quote form handler');

function fixture(reply, lang = 'en', action = 'https://api.web3forms.com/submit') {
  const state = { values: { name: 'Test customer', message: 'Keep this text' }, posts: 0, resets: 0 };
  const make = () => ({
    hidden: false, children: [], attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    append(...nodes) { this.children.push(...nodes); },
  });
  const success = {
    ...make(), visible: false,
    classList: { add() { success.visible = true; }, remove() { success.visible = false; } },
  };
  const submit = { disabled: false };
  const form = {
    action, children: [],
    append(el) { this.children.push(el); },
    querySelector(selector) {
      if (selector === '.form-success') return success;
      if (selector === 'button[type=submit]') return submit;
      if (selector.startsWith('[name=')) return { value: state.values[selector.slice(6, -1)] };
    },
    addEventListener(event, fn) { assert.equal(event, 'submit'); state.onSubmit = fn; },
    reset() { state.resets++; state.values.name = ''; state.values.message = ''; },
  };
  const timers = new Map();
  let id = 0;
  vm.runInNewContext(handler + '\ninitQuoteForm()', {
    document: {
      querySelectorAll: () => [form], createElement: make,
      createTextNode: (value) => ({ textContent: value }),
    },
    window: { RKN_I18N: { en: { form_success: 'Provider accepted' }, ta: { form_success: 'கோரிக்கை பெறப்பட்டது' } } },
    getCurrentLang: () => lang,
    URL, FormData: class { constructor(el) { assert.equal(el, form); } },
    fetch: async (_url, options) => {
      state.posts++;
      assert.equal(options.method, 'POST');
      return reply();
    },
    clearTimeout: (timer) => timers.delete(timer),
    setTimeout: (callback) => { timers.set(++id, callback); return id; },
    console: { warn() {} },
  });
  return { state, form, success, submit, get error() { return form.children[0]; }, send: () => state.onSubmit({ preventDefault() {} }) };
}

const response = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('provider acceptance alone clears the form and shows translated success', async () => {
  const f = fixture(() => response(200, { success: true }), 'ta');
  await f.send();
  assert.equal(f.state.posts, 1);
  assert.equal(f.state.resets, 1);
  assert.equal(f.success.visible, true);
  assert.equal(f.success.textContent, 'கோரிக்கை பெறப்பட்டது');
  assert.equal(f.submit.disabled, false);
  assert.equal(f.error.hidden, true);
});

for (const [label, reply, expected] of [
  ['HTTP 400', () => response(400, {success: false}), /wasn’t sent/],
  ['HTTP 429', () => response(429, {success: true}), /wasn’t sent/],
  ['HTTP 200 with rejection', () => response(200, {success: false}), /wasn’t sent/],
  ['HTTP 200 with invalid JSON', () => ({ ...response(200), json: async () => { throw new SyntaxError(); } }), /couldn’t confirm/],
  ['HTTP 502', () => response(502, {success: false}), /couldn’t confirm/],
  ['network failure', () => { throw new Error('offline'); }, /couldn’t confirm/],
]) {
  test(label + ' preserves inputs and never displays success', async () => {
    const f = fixture(reply);
    await f.send();
    assert.equal(f.state.posts, 1);
    assert.equal(f.state.resets, 0);
    assert.equal(f.state.values.message, 'Keep this text');
    assert.equal(f.success.visible, false);
    assert.equal(f.submit.disabled, false);
    assert.equal(f.error.hidden, false);
    assert.equal(f.error.attributes.role, 'alert');
    assert.match(f.error.children[0].textContent, expected);
    assert.match(f.error.children[2].href, /^mailto:/);
  });
}

test('rejection is localized in Tamil and retains the direct-email link', async () => {
  const f = fixture(() => response(400, { success: false }), 'ta');
  await f.send();
  assert.match(f.error.children[0].textContent, /அனுப்பப்படவில்லை/);
  assert.match(f.error.children[2].textContent, /மின்னஞ்சல்/);
});

test('no request is sent to a non-provider target', async () => {
  const f = fixture(() => assert.fail('Unexpected fetch'), 'en', 'https://api.web3forms.com.invalid/submit');
  await f.send();
  assert.equal(f.state.posts, 0);
  assert.equal(f.state.resets, 0);
  assert.equal(f.error.hidden, false);
});

test('single in-flight submission and manual recovery after an ambiguous result', async () => {
  let release;
  const f = fixture(() => f.state.posts === 1 ? new Promise(resolve => { release = resolve; }) : response(200, { success: true }));
  const first = f.send();
  assert.equal(f.submit.disabled, true);
  await f.send();
  assert.equal(f.state.posts, 1);
  release(response(502, null));
  await first;
  assert.equal(f.state.resets, 0);
  assert.equal(f.error.hidden, false);
  await f.send();
  assert.equal(f.state.posts, 2);
  assert.equal(f.state.resets, 1);
  assert.equal(f.error.hidden, true);
});
