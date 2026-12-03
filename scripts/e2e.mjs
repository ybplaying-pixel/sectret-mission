// End-to-end smoke test: several players on separate "phones" play a full party
// game and a quick-rounds game through the real UI.
// Usage: node scripts/e2e.mjs [baseUrl] [screenshotDir]
// Needs the app running against a database (local stack or a Supabase test project)
// and Chrome/Chromium (set CHROME_PATH if it isn't at /usr/bin/google-chrome).
import { chromium } from "playwright";
import fs from "node:fs";
import pg from "pg";

const BASE = process.argv[2] ?? "http://127.0.0.1:3000";
const SHOTS = process.argv[3] ?? "e2e-shots";
fs.mkdirSync(SHOTS, { recursive: true });
const db = process.env.E2E_DB !== "0"
  ? new pg.Pool({ host: "127.0.0.1", port: 54322, user: "postgres", database: process.env.LOCAL_DB ?? "secret_mission" })
  : null;

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
const errors = [];

async function phone(name) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false });
  const page = await ctx.newPage();
  page.on("dialog", (d) => d.accept());
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/websocket|realtime/i.test(m.text())) errors.push(`${name} console: ${m.text()}`);
  });
  return page;
}

const shot = (page, file) => page.screenshot({ path: `${SHOTS}/${file}.png`, fullPage: false });
const step = (msg) => console.log(`• ${msg}`);

async function holdSeal(page, file) {
  const seal = page.getByRole("button", { name: /Press and hold/ }).first();
  const box = await seal.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(350);
  if (file) await shot(page, file);
  await page.mouse.up();
}

async function create(page, name, mode) {
  await page.goto(`${BASE}/create`);
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Game title").fill(mode === "quick" ? "Quick drinks" : "Saturday at Noor's");
  if (mode === "quick") await page.getByRole("button", { name: /Quick rounds/ }).click();
  await page.getByRole("button", { name: "Create game" }).click();
  await page.waitForURL(/\/game\//);
  await page.getByText("Game code").waitFor();
  return (await page.getByLabel(/^Game code/).textContent()).trim();
}

async function join(page, code, name) {
  await page.goto(`${BASE}/join?code=${code}`);
  await page.getByLabel("Your name").fill(name);
  await page.getByRole("button", { name: "Join game" }).click();
  await page.waitForURL(/\/game\//);
  await page.getByRole("heading", { name: "Players" }).waitFor();
}

async function enableTestMode(host, extra) {
  await host.getByRole("button", { name: "Change" }).click();
  await host.getByRole("switch", { name: /Test mode/ }).click();
  if (extra) await extra(host);
  await host.getByRole("button", { name: "Save settings" }).click();
  await host.getByText("Test mode").first().waitFor();
}

// ---------------------------------------------------------------- party game
{
  step("party: welcome screen");
  const noor = await phone("Noor");
  await noor.goto(BASE);
  await shot(noor, "01-welcome");
  await holdSeal(noor, "02-welcome-peek");

  step("party: create + join");
  const code = await create(noor, "Noor", "party");
  const players = { Noor: noor };
  for (const n of ["Tim", "Lisa", "Jesse"]) {
    players[n] = await phone(n);
    await join(players[n], code, n);
  }
  await players.Lisa.getByRole("button", { name: "I'm ready" }).click();
  await enableTestMode(noor);
  await noor.getByText("Lisa").waitFor();
  await noor.waitForTimeout(3000);
  await shot(noor, "03-lobby-host");
  await shot(players.Tim, "04-lobby-player");

  step("party: start");
  await noor.getByRole("button", { name: "Start the game" }).click();
  for (const [n, p] of Object.entries(players)) {
    await p.getByRole("tab", { name: "Mission" }).waitFor({ timeout: 15000 });
    if (n === "Noor") {
      await shot(p, "05-mission-sealed");
      await holdSeal(p, "06-mission-revealed");
    }
  }

  step("party: Tim accuses Lisa, Lisa admits");
  const lisaMission = await players.Lisa.locator("h1").first().textContent();
  await players.Tim.getByRole("tab", { name: "Accuse" }).click();
  await players.Tim.getByRole("button", { name: /Accuse someone/ }).click();
  await players.Tim.getByRole("dialog").getByRole("button", { name: "Lisa" }).click();
  await players.Tim.getByRole("dialog").locator("textarea").fill("I think you have to make someone laugh");
  await shot(players.Tim, "07-accuse-sheet");
  await players.Tim.getByRole("button", { name: "Accuse Lisa" }).click();
  await players.Lisa.getByText("Tim is accusing you", { exact: true }).waitFor({ timeout: 15000 });
  await players.Lisa.getByText("“I think you have to make someone laugh”").first().waitFor({ timeout: 15000 });
  await shot(players.Lisa, "08-accused");
  await players.Lisa.getByRole("button", { name: "They got me" }).click();
  await players.Tim.getByText("You caught Lisa").waitFor({ timeout: 15000 });
  const revealed = await players.Tim.getByText(/Their mission was/).textContent();
  if (!revealed.includes(lisaMission.trim())) throw new Error(`revealed mission mismatch: ${revealed} vs ${lisaMission}`);
  await shot(players.Tim, "09-accusation-correct");

  step("party: secrecy check in Jesse's DOM");
  const jesseHtml = await players.Jesse.content();
  if (jesseHtml.includes(lisaMission.trim())) throw new Error("Jesse's page contains Lisa's mission");

  step("party: Jesse accuses Noor, Noor denies");
  await players.Jesse.getByRole("tab", { name: "Accuse" }).click();
  await players.Jesse.getByRole("button", { name: /Accuse someone/ }).click();
  await players.Jesse.getByRole("dialog").getByRole("button", { name: "Noor" }).click();
  await players.Jesse.getByRole("dialog").locator("textarea").fill("Hum a song three times");
  await players.Jesse.getByRole("button", { name: "Accuse Noor" }).click();
  await noor.getByText("Jesse is accusing you", { exact: true }).waitFor({ timeout: 15000 });
  await noor.getByRole("button", { name: "Wrong guess" }).click();
  await players.Jesse.getByText("Noor: wrong guess").waitFor({ timeout: 15000 });

  step("party: Noor and Tim complete missions");
  for (const n of ["Noor", "Tim"]) {
    const p = players[n];
    await p.getByRole("tab", { name: "Mission" }).click();
    await p.getByRole("button", { name: "I completed my mission" }).click();
    await p.getByRole("button", { name: "Yes, I did it" }).click();
    await p.getByText(/XP/).first().waitFor();
  }
  await noor.waitForTimeout(800);
  await shot(noor, "10-after-completion");
  await noor.getByRole("tab", { name: "Logbook" }).click();
  await shot(noor, "11-logbook");

  step("party: end + wrapped");
  await noor.getByRole("button", { name: "End game" }).click();
  for (const p of Object.values(players)) await p.getByRole("heading", { name: "Game over" }).waitFor({ timeout: 15000 });
  await shot(players.Tim, "12-game-over");
  await players.Tim.getByRole("link", { name: "Watch the reveal" }).click();
  await players.Tim.getByText("Here's what really happened.").waitFor();
  for (let i = 0; i < 30; i++) {
    await shot(players.Tim, `13-wrapped-${String(i).padStart(2, "0")}`);
    const next = players.Tim.getByRole("button", { name: /Tap to continue/ });
    if (!(await next.isVisible())) break;
    await next.click();
    await players.Tim.waitForTimeout(500);
  }
  for (const p of Object.values(players)) await p.context().close();
}

// ---------------------------------------------------------------- quick rounds
{
  step("quick: create + join 3 players");
  const host = await phone("Sam");
  const code = await create(host, "Sam", "quick");
  const players = { Sam: host };
  for (const n of ["Mo", "Eva"]) {
    players[n] = await phone(n);
    await join(players[n], code, n);
  }
  await enableTestMode(host);
  await host.getByText("Eva").waitFor();
  await shot(host, "20-quick-lobby");
  await host.getByRole("button", { name: "Start the game" }).click();
  for (const p of Object.values(players)) await p.getByText("Who's the agent?").waitFor({ timeout: 15000 });

  // find (or force by skipping rounds) a round with an agent
  let holderName = null;
  for (let i = 0; i < 12 && !holderName; i++) {
    if (db) {
      const r = await db.query(`select gp.display_name from round_roles rr join game_rounds r on r.id = rr.round_id
        join game_participants gp on gp.id = rr.participant_id join games g on g.id = r.game_id
        where g.code = $1 and r.status = 'active' and rr.role = 'holder'`, [code]);
      holderName = r.rows[0]?.display_name ?? null;
    }
    if (!holderName) {
      await host.getByRole("button", { name: "End round now" }).click();
      await host.waitForTimeout(1500);
    }
  }
  if (!holderName) throw new Error("no agent round found");
  step(`quick: agent is ${holderName}`);
  const agent = players[holderName];
  const others = Object.entries(players).filter(([n]) => n !== holderName);

  await holdSeal(agent, "21-quick-agent-choice");
  await agent.getByRole("button", { name: "Keep it open" }).click();
  await agent.locator("button", { hasText: "XP" }).first().click();
  await agent.getByRole("button", { name: "I pulled it off" }).waitFor({ timeout: 15000 });
  await shot(agent, "22-quick-agent-mission");
  await agent.getByRole("button", { name: "I pulled it off" }).click();
  await holdSeal(others[0][1], "23-quick-other-role");

  // first other player guesses right, second guesses wrong
  const [aName, aPage] = others[0];
  const [, bPage] = others[1];
  await aPage.getByRole("button", { name: /Accuse someone/ }).click();
  await aPage.getByRole("dialog").getByRole("button", { name: holderName }).click();
  await aPage.getByRole("dialog").locator("textarea").fill("I know your mission");
  await aPage.getByRole("button", { name: `Accuse ${holderName}` }).click();
  await aPage.getByText(`You accused ${holderName}`).waitFor();
  // the agent reads the guess and admits it
  await agent.getByText("“I know your mission”").waitFor({ timeout: 15000 });
  await agent.getByRole("button", { name: "They got me" }).click();
  await aPage.getByText(/admitted it/).first().waitFor({ timeout: 15000 });
  await bPage.getByRole("button", { name: /Accuse someone/ }).click();
  await bPage.getByRole("dialog").getByRole("button", { name: aName }).click();
  await bPage.getByRole("dialog").locator("textarea").fill("You are the agent");
  await bPage.getByRole("button", { name: `Accuse ${aName}` }).click();
  await aPage.getByRole("button", { name: "Wrong guess" }).click();

  await host.getByRole("button", { name: "End round now" }).click();
  for (const p of Object.values(players)) await p.getByText(/Round \d+ result/).first().waitFor({ timeout: 15000 });
  await aPage.waitForTimeout(500);
  await shot(aPage, "24-quick-round-result");

  step("quick: end + wrapped");
  await host.getByRole("button", { name: "End game" }).click();
  await host.getByRole("heading", { name: "Game over" }).waitFor({ timeout: 15000 });
  await host.getByRole("link", { name: "Watch the reveal" }).click();
  await host.getByText("Here's what really happened.").waitFor();
  for (let i = 0; i < 20; i++) {
    const next = host.getByRole("button", { name: /Tap to continue/ });
    if (!(await next.isVisible())) break;
    if (await host.getByText("Round by round").isVisible()) await shot(host, "25-quick-wrapped-rounds");
    await next.click();
    await host.waitForTimeout(450);
  }
  await shot(host, "26-quick-wrapped-final");
}

await browser.close();
await db?.end();
if (errors.length) {
  console.log("\nBrowser errors:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("\nE2E passed");
