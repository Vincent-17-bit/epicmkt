import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// vercel.json sends /b/... to the link-preview function only for crawlers; everyone else gets the static page from the CDN.
const config = JSON.parse(readFileSync(resolve(process.cwd(), "vercel.json"), "utf8"));
const previewRules = config.rewrites.filter((r) => r.destination.startsWith("/api/preview"));
const rule = previewRules[0].has[0];
const isCrawler = (ua) => new RegExp(`^${rule.value}$`).test(ua);

const CRAWLERS = [
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  "WhatsApp/2.23.20.0 A",
  "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  "Twitterbot/1.0",
  "TelegramBot (like TwitterBot)",
  "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
  "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
  "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
  "Pinterest/0.2 (+http://www.pinterest.com/bot.html)",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1)",
  "Mozilla/5.0 (compatible; Google-InspectionTool/1.0)",
  "SkypeUriPreview Preview/0.5",
  "Mozilla/5.0 (compatible; GPTBot/1.0; +https://openai.com/gptbot)"
];
const PEOPLE = [
  "Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0",
  "Mozilla/5.0 (Linux; Android 12; Tecno KG5) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Mobile Safari/537.36 OPR/76.2",
  "Mozilla/5.0 (Linux; Android 11; itel A56) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/87.0.4280.141 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/430.0.0.0;]",
  "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/9.1",
  "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 Instagram 300.0 Android",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0"
];

describe("which visits use the link-preview function", () => {
  it("covers the store page and the product page, both with the same rule", () => {
    expect(previewRules.map((r) => r.source)).toEqual(["/b/:slug/i/:itemId", "/b/:slug"]);
    expect(previewRules[1].has).toEqual(previewRules[0].has);
  });
  it.each(CRAWLERS)("crawler: %s", (ua) => expect(isCrawler(ua)).toBe(true));
  it.each(PEOPLE)("person: %s", (ua) => expect(isCrawler(ua)).toBe(false));
  it("a visit with no user agent is a person", () => expect(isCrawler("")).toBe(false));
  it("the catch-all still serves the static page last, so people on /b/... get it", () => {
    const last = config.rewrites.at(-1);
    expect(last.destination).toBe("/index.html");
    expect(config.rewrites.indexOf(last)).toBeGreaterThan(config.rewrites.indexOf(previewRules[1]));
  });
});
