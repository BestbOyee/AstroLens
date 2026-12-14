/**
 * Drive a local Chrome over the DevTools protocol for the checks that jsdom and
 * Vitest cannot do: the accuracy benchmark, motion view, touch drag, and the
 * accessibility settings.
 *
 *   node scripts/browser-check.mjs accuracy     # run /accuracy, print the scores
 *   node scripts/browser-check.mjs sky          # motion headings + touch drag
 *   node scripts/browser-check.mjs settings     # text size, contrast, anchors
 *   node scripts/browser-check.mjs dump <path>  # print a page's visible text
 *
 * Prerequisites: `npm run dev` on http://127.0.0.1:3000 and Chrome started with
 * a debugging port, e.g.
 *
 *   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
 *     --headless=new --remote-debugging-port=9222 \
 *     --user-data-dir=/tmp/astrolens-chrome --window-size=390,844 \
 *     --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader
 *
 * This is a developer aid. Nothing in the app imports it, and no CI job runs it.
 */

const BASE_URL = process.env.BROWSER_CHECK_URL ?? "http://127.0.0.1:3000";
const DEBUG_PORT = Number(process.env.BROWSER_CHECK_PORT ?? 9222);

async function pageTarget() {
  const response = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
  const targets = await response.json();
  const page = targets.find((target) => target.type === "page");
  if (!page) {
    throw new Error("No page target. Start Chrome with --remote-debugging-port.");
  }
  return page;
}

class Cdp {
  #socket;
  #nextId = 1;
  #pending = new Map();
  problems = [];

  constructor(socket) {
    this.#socket = socket;
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);

      if (message.id === undefined) {
        if (message.method === "Runtime.consoleAPICalled") {
          const { type, args } = message.params;
          if (type === "error" || type === "warning") {
            this.problems.push(
              `${type}: ${args.map((arg) => arg.value ?? arg.description ?? arg.type).join(" ")}`,
            );
          }
        }
        if (
          message.method === "Log.entryAdded" &&
          message.params.entry.level === "error"
        ) {
          this.problems.push(`log: ${message.params.entry.text}`);
        }
        return;
      }

      const entry = this.#pending.get(message.id);
      if (!entry) return;
      this.#pending.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message));
      else entry.resolve(message.result);
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    return new Cdp(socket);
  }

  send(method, params = {}) {
    const id = this.#nextId++;
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(
        result.exceptionDetails.exception?.description ??
          result.exceptionDetails.text,
      );
    }
    return result.result.value;
  }

  async navigate(path) {
    await this.send("Page.navigate", { url: `${BASE_URL}${path}` });
    await this.waitFor("document.readyState === 'complete'");
    await this.send("Page.bringToFront");
  }

  async waitFor(expression, timeoutMs = 60_000) {
    const started = Date.now();
    for (;;) {
      const value = await this.evaluate(expression).catch(() => false);
      if (value) return;
      if (Date.now() - started > timeoutMs) {
        throw new Error(`Timed out waiting for: ${expression}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  async touch(type, x, y) {
    await this.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y, radiusX: 8, radiusY: 8 }],
    });
  }

  close() {
    this.#socket.close();
  }
}

const HUD = `
  (() => {
    const lines = document.body.innerText.split("\\n");
    const heading = lines.find((line) => /^\\d+° [NESW]{1,3}$/.test(line.trim()));
    const status = lines.find((line) => line.startsWith("Pitch"));
    return { heading: heading ?? null, status: status ?? null };
  })()
`;

const SET_ONBOARDING = `
  localStorage.setItem("astrolens-onboarding-v1", new Date().toISOString())
`;

async function fireOrientation(cdp, alpha, beta = 85) {
  await cdp.evaluate(`
    window.dispatchEvent(
      new DeviceOrientationEvent("deviceorientationabsolute", {
        alpha: ${alpha},
        beta: ${beta},
        gamma: 0,
        absolute: true,
      }),
    )
  `);
  await new Promise((resolve) => setTimeout(resolve, 1200));
}

const [, , command = "dump", argument] = process.argv;

const target = await pageTarget();
const cdp = await Cdp.connect(target.webSocketDebuggerUrl);
await cdp.send("Page.enable");
await cdp.send("Runtime.enable");
await cdp.send("Log.enable");

try {
  if (command === "dump") {
    await cdp.navigate(argument ?? "/");
    await cdp.waitFor("document.body.innerText.length > 40");
    console.log(await cdp.evaluate("document.body.innerText"));
  } else if (command === "accuracy") {
    await cdp.navigate("/");
    await cdp.evaluate(SET_ONBOARDING);
    await cdp.navigate("/accuracy");
    await cdp.waitFor("document.body.innerText.includes('annotated')");

    console.log(
      (await cdp.evaluate("document.body.innerText"))
        .split("\n")
        .find((line) => line.includes("annotated")),
    );

    await cdp.evaluate(`
      (() => {
        const button = [...document.querySelectorAll("button")]
          .find((item) => item.textContent.trim().startsWith("Run benchmark"));
        if (!button) throw new Error("Run benchmark button not found");
        if (button.disabled) throw new Error("Run benchmark is disabled");
        button.click();
        return true;
      })()
    `);

    await cdp.waitFor(
      "!document.body.innerText.includes('Analyzing') && document.body.innerText.includes('Mean abs. error')",
      240_000,
    );

    console.log(
      await cdp.evaluate(`
        (() => {
          const table = document.querySelector("table");
          const section = table ? table.closest("section") : null;
          return (section ?? document.body).innerText.slice(0, 4000);
        })()
      `),
    );
  } else if (command === "sky") {
    await cdp.navigate("/");
    await cdp.evaluate(SET_ONBOARDING);
    await cdp.navigate("/sky");
    await cdp.waitFor("!!document.querySelector('canvas')", 90_000);
    await new Promise((resolve) => setTimeout(resolve, 1500));

    const report = { manual: await cdp.evaluate(HUD) };

    await cdp.evaluate(`
      (() => {
        const button = [...document.querySelectorAll("button")]
          .find((item) => item.textContent.trim() === "Enable motion");
        if (!button) throw new Error("Enable motion button not found");
        button.click();
        return true;
      })()
    `);

    for (const alpha of [0, 90, 180, 270]) {
      await fireOrientation(cdp, alpha);
      report[`alpha ${alpha}`] = await cdp.evaluate(HUD);
    }

    report.cardOpenAfterMotion = await cdp.evaluate(
      `document.body.innerText.includes("Full details")`,
    );

    await cdp.evaluate(`
      (() => {
        const button = [...document.querySelectorAll("button")]
          .find((item) => item.textContent.trim() === "Stop motion");
        if (!button) throw new Error("Stop motion button not found");
        button.click();
        return true;
      })()
    `);
    await new Promise((resolve) => setTimeout(resolve, 600));

    const box = await cdp.evaluate(`
      (() => {
        const canvas = document.querySelector("canvas");
        const rect = canvas.getBoundingClientRect();
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        };
      })()
    `);

    report.beforeDrag = await cdp.evaluate(HUD);
    await cdp.touch("touchStart", box.x, box.y);
    for (let step = 1; step <= 6; step++) {
      await cdp.touch("touchMove", box.x - step * 18, box.y);
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    await cdp.touch("touchEnd", 0, 0);
    await new Promise((resolve) => setTimeout(resolve, 700));
    report.afterDrag = await cdp.evaluate(HUD);
    report.cardOpenAfterDrag = await cdp.evaluate(
      `document.body.innerText.includes("Full details")`,
    );

    console.log(JSON.stringify(report, null, 2));
  } else if (command === "settings") {
    await cdp.navigate("/");
    await cdp.evaluate(SET_ONBOARDING);
    await cdp.navigate("/settings");

    const anchors = [
      "location",
      "planetarium",
      "navigation",
      "display",
      "preferences",
      "equipment",
      "horizon",
      "data",
    ];

    const missing = [];
    for (const id of anchors) {
      const found = await cdp.evaluate(`!!document.getElementById("${id}")`);
      if (!found) missing.push(id);
    }

    await cdp.navigate("/settings#display");
    await cdp.waitFor('!!document.getElementById("text-size")');

    const before = await cdp.evaluate(
      `({ textSize: document.documentElement.dataset.textSize, contrast: document.documentElement.dataset.contrast })`,
    );

    await cdp.evaluate(`
      (() => {
        const select = document.getElementById("text-size");
        select.value = "xlarge";
        select.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      })()
    `);
    await new Promise((resolve) => setTimeout(resolve, 400));

    const afterTextSize = await cdp.evaluate(
      `document.documentElement.dataset.textSize`,
    );

    await cdp.evaluate(`
      (() => {
        const toggle = [...document.querySelectorAll("input[type=checkbox]")]
          .find((input) =>
            (input.closest("label")?.innerText ?? "").trim().startsWith("High contrast"),
          );
        if (!toggle) throw new Error("High contrast toggle not found");
        toggle.click();
        return true;
      })()
    `);
    await new Promise((resolve) => setTimeout(resolve, 400));

    const afterContrast = await cdp.evaluate(
      `document.documentElement.dataset.contrast`,
    );

    console.log(
      JSON.stringify(
        { missingAnchors: missing, before, afterTextSize, afterContrast },
        null,
        2,
      ),
    );
  } else if (command === "equipment") {
    await cdp.navigate("/");
    await cdp.evaluate(SET_ONBOARDING);
    await cdp.evaluate(
      `localStorage.removeItem("astrolens-equipment-v1")`,
    );
    await cdp.navigate("/equipment");
    await cdp.waitFor("document.body.innerText.includes('Browse catalog')");

    const report = {};

    const clickButton = (label) =>
      cdp.evaluate(`
        (() => {
          const button = [...document.querySelectorAll("button")].find(
            (item) => item.textContent.trim() === ${JSON.stringify(label)} || item.textContent.trim().startsWith(${JSON.stringify(label)}),
          );
          if (!button) throw new Error("Button not found: " + ${JSON.stringify(label)});
          button.click();
          return true;
        })()
      `);

    // Browse: search, open the detail, add two items.
    await cdp.evaluate(`
      (() => {
        const input = document.getElementById("equipment-search");
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value",
        ).set;
        setter.call(input, "heritage");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      })()
    `);
    await new Promise((resolve) => setTimeout(resolve, 400));
    report.searchResults = await cdp.evaluate(
      `[...document.querySelectorAll("ul li button")].length`,
    );

    await cdp.evaluate(`document.querySelector("ul li button").click()`);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await clickButton("Add to my equipment");
    await new Promise((resolve) => setTimeout(resolve, 300));
    report.telescopeAdded = await cdp.evaluate(
      `document.body.innerText.includes("In my equipment")`,
    );

    await cdp.evaluate(`
      (() => {
        const input = document.getElementById("equipment-search");
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value",
        ).set;
        setter.call(input, "plossl 25");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        return true;
      })()
    `);
    await new Promise((resolve) => setTimeout(resolve, 400));
    await cdp.evaluate(`document.querySelector("ul li button").click()`);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await clickButton("Add to my equipment");
    await new Promise((resolve) => setTimeout(resolve, 300));

    // My equipment: both items are listed.
    await cdp.evaluate(`
      [...document.querySelectorAll("[role=tab]")]
        .find((tab) => tab.textContent.trim() === "My equipment")
        .click()
    `);
    await new Promise((resolve) => setTimeout(resolve, 400));
    report.myEquipmentListed = await cdp.evaluate(
      `document.body.innerText.includes("Heritage 130P") && document.body.innerText.includes("25 mm Plössl")`,
    );

    // Setups: create one and activate it.
    await cdp.evaluate(`
      [...document.querySelectorAll("[role=tab]")]
        .find((tab) => tab.textContent.trim() === "Setups")
        .click()
    `);
    await new Promise((resolve) => setTimeout(resolve, 400));
    await clickButton("New setup");
    await new Promise((resolve) => setTimeout(resolve, 300));

    report.setupCreated = await cdp.evaluate(`
      (() => {
        const name = [...document.querySelectorAll("input")].find(
          (input) => input.placeholder === "Visual deep-sky",
        );
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value",
        ).set;
        setter.call(name, "Visual deep-sky");
        name.dispatchEvent(new Event("input", { bubbles: true }));

        const selects = [...document.querySelectorAll("select")].filter((select) =>
          select.closest(".space-y-2") || true,
        );
        const values = [...new Set(selects.flatMap((select) => [...select.options].map((option) => option.value)).filter((value) => value.startsWith("item-")) )];
        selects.forEach((select, index) => {
          const value = select.options.length > 1 ? select.options[1].value : "";
          if (!value) return;
          const nativeSetter = Object.getOwnPropertyDescriptor(
            window.HTMLSelectElement.prototype,
            "value",
          ).set;
          nativeSetter.call(select, value);
          select.dispatchEvent(new Event("change", { bubbles: true }));
        });
        return values.length;
      })()
    `);
    await new Promise((resolve) => setTimeout(resolve, 300));
    await clickButton("Save setup");
    await new Promise((resolve) => setTimeout(resolve, 400));
    report.setupListed = await cdp.evaluate(
      `document.body.innerText.includes("Visual deep-sky")`,
    );

    await clickButton("Activate");
    await new Promise((resolve) => setTimeout(resolve, 400));
    report.activatedNotice = await cdp.evaluate(
      `document.body.innerText.split("\\n").find((line) => line.includes("now active")) ?? null`,
    );

    // Persistence: reload and read back storage.
    await cdp.navigate("/equipment");
    await cdp.waitFor("document.body.innerText.includes('personal')");
    report.storageAfterReload = await cdp.evaluate(`
      (() => {
        const raw = localStorage.getItem("astrolens-equipment-v1");
        const parsed = raw ? JSON.parse(raw) : null;
        return {
          items: parsed?.items?.length ?? 0,
          configurations: parsed?.configurations?.length ?? 0,
          active: parsed?.activeConfigurationId !== null,
        };
      })()
    `);

    // Phase E: the performance card and the dome field indicator.
    await cdp.navigate("/equipment");
    await cdp.waitFor("document.body.innerText.includes('personal')");
    report.performance = await cdp.evaluate(`
      document.body.innerText.toLowerCase().includes("active setup performance")
        ? document.body.innerText
            .split("\\n")
            .map((line) => line.trim())
            .filter((line) =>
              /magnification|true field|exit pupil|dawes|focal ratio|compatibility|26×|1\\.92°|5\\.0 mm/i.test(
                line,
              ),
            )
            .slice(0, 14)
            .join(" | ")
        : null
    `);

    await cdp.navigate("/sky");
    await cdp.waitFor(
      "document.body.innerText.toLowerCase().includes('layers')",
    );
    report.fieldButton = await cdp.evaluate(`
      (() => {
        const button = [...document.querySelectorAll("button")].find(
          (item) => item.textContent.trim() === "Field",
        );
        return button ? button.getAttribute("aria-pressed") : null;
      })()
    `);
    await cdp.evaluate(`
      (() => {
        const button = [...document.querySelectorAll("button")].find(
          (item) => item.textContent.trim() === "Field",
        );
        if (!button) throw new Error("Field layer button not found");
        button.click();
        return true;
      })()
    `);
    await new Promise((resolve) => setTimeout(resolve, 400));
    report.fieldHud = await cdp.evaluate(`
      document.body.innerText
        .split("\\n")
        .map((line) => line.trim())
        .find((line) => line.includes("Eyepiece field")) ?? null
    `);

    console.log(JSON.stringify(report, null, 2));
  } else {
    throw new Error(`Unknown command: ${command}`);
  }

  if (cdp.problems.length > 0) {
    console.log("--- console problems ---");
    console.log(cdp.problems.join("\n"));
  }
} finally {
  cdp.close();
}
