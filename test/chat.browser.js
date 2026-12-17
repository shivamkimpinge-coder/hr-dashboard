import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const browserTransport = async (url) => {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  const waiting = new Map();
  let serial = 0;
  ws.addEventListener("message", (event) => {
    const { id, result, error } = JSON.parse(event.data);
    const pending = waiting.get(id);
    if (!pending) return;
    waiting.delete(id);
    if (error) pending.reject(new Error(error.message));
    else pending.resolve(result);
  });
  ws.addEventListener("close", () => {
    for (const pending of waiting.values()) pending.reject(new Error("Browser connection closed"));
    waiting.clear();
  });
  return {
    close: () => ws.close(),
    command: (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++serial;
      waiting.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    }),
  };
};

async function page(browser, base, account) {
  const { browserContextId } = await browser.command("Target.createBrowserContext");
  const { targetId } = await browser.command("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await browser.command("Target.attachToTarget", { targetId, flatten: true });
  const call = (method, params) => browser.command(method, params, sessionId);
  await call("Page.enable");
  await call("Page.addScriptToEvaluateOnNewDocument", {
    source: `if (location.origin === ${JSON.stringify(base)}) {
      localStorage.setItem('Token', ${JSON.stringify(account.token)});
      localStorage.setItem('hrCurrentUser', ${JSON.stringify(JSON.stringify(account.user))});
    }`,
  });

  const evaluate = async (fn, ...args) => {
    const result = await call("Runtime.evaluate", { expression: `(${fn})(...${JSON.stringify(args)})`, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  return {
    evaluate,
    navigate: (path) => call("Page.navigate", { url: base + path }),
    reload: () => call("Page.reload"),
    mobile: () => call("Emulation.setDeviceMetricsOverride", { width: 390, height: 780, deviceScaleFactor: 1, mobile: true }),
    visible: (selector) => evaluate((selector) => {
      const element = document.querySelector(selector);
      return Boolean(element?.checkVisibility());
    }, selector),
    click: (selector) => evaluate((selector) => document.querySelector(selector).click(), selector),
    clickText: (selector, text) => evaluate((selector, text) => {
      const match = [...document.querySelectorAll(selector)].find((button) => button.textContent.includes(text));
      if (!match) return false;
      match.click();
      return true;
    }, selector, text),
    input: (selector, value) => evaluate((selector, value) => {
      const element = document.querySelector(selector);
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value").set.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }, selector, value),
    text: (selector, value) => evaluate((selector, value) => document.querySelector(selector)?.textContent.includes(value), selector, value),
  };
}

export default async function exerciseBrowser({ base, profileDir, accounts, until, conversationId }) {
  const address = await until(async () => {
    const [port, path] = (await readFile(join(profileDir, "DevToolsActivePort"), "utf8")).trim().split("\n");
    return path && `ws://127.0.0.1:${port}${path}`;
  }, 12000);
  const browser = await browserTransport(address);
  try {
    const [employee, coworker] = await Promise.all(accounts.map((account) => page(browser, base, account)));
    await employee.navigate("/dashboard/messages");
    await coworker.navigate(`/dashboard/messages/${conversationId}`);
    const input = "textarea[aria-label=Message]";
    await until(() => employee.visible('button[aria-label="New conversation"]'), 12000);
    await employee.click('button[aria-label="New conversation"]');
    await until(() => employee.visible('input[aria-label="Find a coworker"]'));
    await employee.input('input[aria-label="Find a coworker"]', "colleague@chat.test");
    await until(() => employee.clickText(".chat-list button.chat-row", "colleague@chat.test"));
    await until(() => employee.visible(input));
    await until(() => coworker.visible(input));
    await employee.input(input, "Browser test delivery");
    await employee.click('button[aria-label="Choose emoji"]');
    assert.equal(await employee.clickText(".chat-emoji-picker button", "😀"), true);
    await employee.click('button[aria-label="Send message"]');
    await until(() => coworker.text(".chat-history", "Browser test delivery"));
    await until(() => employee.text(".chat-history", "😀"));
    await coworker.reload();
    await until(() => coworker.text(".chat-history", "Browser test delivery"), 12000);
    await coworker.click('button[title="Search messages"]');
    await until(() => coworker.visible('.chat-message-search input'));
    await coworker.input('.chat-message-search input', "Browser test delivery");
    await until(() => coworker.text(".chat-search-results", "Browser test delivery"));
    await coworker.mobile();
    await coworker.click('button[aria-label="Close message search"]');
    await until(() => coworker.visible('button[aria-label="Back to conversations"]'));
    await coworker.click('button[aria-label="Back to conversations"]');
    await until(() => coworker.visible(".chat-sidebar"));
    assert.equal(await coworker.visible(".chat-window"), false);

    await employee.click('[aria-label="New group"]');
    await until(() => employee.visible(".chat-dialog[open]"));
    await employee.input('.chat-dialog input[maxlength="100"]', "Browser planning");
    await employee.input('.chat-dialog input[aria-label="Find a coworker"]', "colleague");
    await until(() => employee.clickText(".chat-dialog button.chat-row", "colleague@chat.test"));
    assert.equal(await employee.clickText(".chat-dialog button[type=submit]", "Create group"), true);
    await until(() => employee.text(".chat-thread-title", "Browser planning"));
    assert.equal(await employee.visible('[aria-label="Manage group"]'), true);
  } finally {
    browser.close();
  }
};
