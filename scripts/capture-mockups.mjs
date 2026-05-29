/**
 * Captures Figma-ready PNG mockups of all three UI states.
 * Run with:  node scripts/capture-mockups.mjs
 * Output:    mockups/  (three PNG files at 375×812 mobile viewport)
 */

import puppeteer from 'puppeteer';
import { mkdir } from 'fs/promises';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(__dirname, '../mockups');
const BASE = 'http://localhost:3000';

// Viewport: iPhone 14 Pro — common Figma mobile frame size
const VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 2 };

const MOCK_HISTORY = JSON.stringify([
  { id: 'h1', title: 'What are your best-selling engraveable blanks for awards and gifts?', createdAt: Date.now() - 86400000 * 2, updatedAt: Date.now() - 86400000 * 2, messages: [], ratings: {} },
  { id: 'h2', title: 'What plastic sheet do you recommend for indoor ADA-compliant signs?', createdAt: Date.now() - 86400000,     updatedAt: Date.now() - 86400000,     messages: [], ratings: {} },
  { id: 'h3', title: "Blanks for laser vs rotary engraving — what's the difference?",      createdAt: Date.now() - 3600000 * 3,  updatedAt: Date.now() - 3600000 * 3,  messages: [], ratings: {} },
  { id: 'h4', title: 'Do you carry Rowmark EXT? What colors are available?',               createdAt: Date.now() - 3600000,      updatedAt: Date.now() - 3600000,      messages: [], ratings: {} },
  { id: 'h5', title: 'How much are your mugs?',                                            createdAt: Date.now() - 1800000,      updatedAt: Date.now() - 1800000,      messages: [], ratings: {} },
]);

async function capture(page, filename, setup) {
  await page.goto(BASE, { waitUntil: 'networkidle2' });
  if (setup) await setup(page);
  await new Promise(r => setTimeout(r, 400)); // let animations settle
  await page.screenshot({ path: `${OUT_DIR}/${filename}`, fullPage: false });
  console.log(`✓  mockups/${filename}`);
}

(async () => {
  await mkdir(OUT_DIR, { recursive: true });

  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewport(VIEWPORT);

  // ── 1. Empty / welcome state ───────────────────────────────────────────────
  await capture(page, '1-empty-state.png');

  // ── 2. History drawer open ─────────────────────────────────────────────────
  await capture(page, '2-history-drawer.png', async (p) => {
    await p.evaluate((history) => {
      localStorage.setItem('shopping_assistant_history', history);
    }, MOCK_HISTORY);
    await p.reload({ waitUntil: 'networkidle2' });
    await p.waitForSelector('button[aria-label="Open chat history"]');
    await p.click('button[aria-label="Open chat history"]');
    await new Promise(r => setTimeout(r, 350)); // slide-in animation
  });

  // ── 3. Active chat with messages ───────────────────────────────────────────
  await capture(page, '3-chat-active.png', async (p) => {
    await p.evaluate((history) => {
      localStorage.setItem('shopping_assistant_history', history);
    }, MOCK_HISTORY);
    await p.reload({ waitUntil: 'networkidle2' });

    // Inject mock message bubbles directly into the DOM for the screenshot
    await p.evaluate(() => {
      const main = document.querySelector('main');
      const emptyState = main?.querySelector('.flex.flex-col.items-center.justify-center');
      if (emptyState) emptyState.style.display = 'none';

      const bag = `<svg xmlns="http://www.w3.org/2000/svg" style="width:14px;height:14px;color:white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`;

      const thread = [
        { role: 'user', html: 'How much are your mugs?' },
        { role: 'assistant', html: `<p style="margin:0 0 8px">Great news — we carry a nice variety of mugs! Here's a snapshot:</p><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="background:#3A6CB5;color:white"><th style="padding:6px 10px;text-align:left">Product</th><th style="padding:6px 10px;text-align:left">Price</th></tr></thead><tbody><tr style="border-bottom:1px solid rgba(58,108,181,.1)"><td style="padding:6px 10px"><strong>Economy White Sublimation Mug</strong></td><td style="padding:6px 10px">$49.03–$80.95</td></tr><tr style="background:rgba(58,108,181,.05)"><td style="padding:6px 10px"><strong>11oz Inner Color Mugs</strong></td><td style="padding:6px 10px">$33.40–$100.21</td></tr><tr><td style="padding:6px 10px"><strong>Color-Changing 11oz Ceramic Mug</strong></td><td style="padding:6px 10px">$5.18 ea</td></tr></tbody></table><p style="margin:8px 0 0">We have <strong>55 mug options</strong> in total. Would you like to filter by size or style?</p>` },
        { role: 'user', html: "What's the best for a sublimation beginner?" },
        { role: 'assistant', html: `For beginners I'd recommend the <strong>Economy White Sublimation Mug</strong>:<br><br>• Budget-friendly starting at $49.03/case<br>• Standard 11oz — most popular size<br>• Vivid, true-to-color results<br>• Works with any sublimation printer &amp; mug press<br><br>Want to see compatible sublimation paper or equipment too?` },
      ];

      const wrapper = document.createElement('div');
      wrapper.id = 'mock-thread';
      wrapper.innerHTML = thread.map(({ role, html }) => {
        const isUser = role === 'user';
        return `<div style="display:flex;gap:10px;justify-content:${isUser ? 'flex-end' : 'flex-start'};margin-bottom:16px">
          ${!isUser ? `<div style="flex:none;width:28px;height:28px;background:#1B3060;border-radius:50%;display:flex;align-items:center;justify-content:center;margin-top:4px">${bag}</div>` : ''}
          <div style="max-width:78%;background:${isUser ? '#1B3060' : 'white'};color:${isUser ? 'white' : '#1B3060'};border-radius:${isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px'};padding:10px 16px;font-size:13px;line-height:1.6;box-shadow:0 1px 3px rgba(0,0,0,.12)">${html}
            ${!isUser ? `<div style="display:flex;align-items:center;gap:6px;margin-top:8px;padding-top:6px;border-top:1px solid rgba(58,108,181,.12);font-size:11px;color:rgba(27,48,96,.4)"><span>👍</span><span>👎</span><span style="margin-left:2px">Was this helpful?</span></div>` : ''}
          </div>
        </div>`;
      }).join('');
      main?.prepend(wrapper);
    });
  });

  await browser.close();
  console.log('\nAll mockups saved to  ./mockups/');
  console.log('Import into Figma:  File → Import  (or drag the PNGs onto the canvas)');
})();
