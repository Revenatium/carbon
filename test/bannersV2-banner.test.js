const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const cheerio = require("cheerio");

const SITE_DIR = path.join(__dirname, "site");
const DEST_DIR = path.join(__dirname, ".output");
const HUGO_BIN = path.join(__dirname, "..", "node_modules", ".bin", "hugo");

let $;

beforeAll(() => {
  execFileSync(
    HUGO_BIN,
    ["-s", SITE_DIR, "-d", DEST_DIR, "--themesDir", "../../..", "--quiet"],
    { stdio: "inherit" }
  );
  const html = fs.readFileSync(path.join(DEST_DIR, "index.html"), "utf8");
  $ = cheerio.load(html);
});

afterAll(() => {
  fs.rmSync(DEST_DIR, { recursive: true, force: true });
});

function mediaUrls(scope) {
  const urls = [];
  scope.find("source, img").each((_, el) => {
    const node = $(el);
    if (node.attr("src")) urls.push(node.attr("src"));
    if (node.attr("srcset")) urls.push(node.attr("srcset"));
  });
  return urls;
}

describe("bannersV2-banner media rendering", () => {
  test("desktop=image, mobile=image: only <picture>, no <video>", () => {
    const section = $('[data-testid="both-image"]');
    expect(section.find("video").length).toBe(0);
    expect(section.find("picture").length).toBe(1);
  });

  test("desktop=video, mobile=null: only <video>, never a broken <picture> (the reported bug)", () => {
    const section = $('[data-testid="video-null"]');
    expect(section.find("video").length).toBe(1);
    expect(section.find("picture").length).toBe(0);
  });

  test("desktop=video, mobile=video: only <video>, with both desktop and mobile sources", () => {
    const section = $('[data-testid="video-video"]');
    expect(section.find("video").length).toBe(1);
    expect(section.find("picture").length).toBe(0);
    const html = section.html();
    expect(html).toContain("desktop.mp4");
    expect(html).toContain("mobile.mp4");
  });

  test("desktop=video, mobile=real image: <video> (desktop-only) and <picture> (mobile-only) coexist", () => {
    const section = $('[data-testid="video-image"]');
    expect(section.find("video").length).toBe(1);
    expect(section.find("picture").length).toBe(1);

    const videoWrapper = section.find(".itm-video-background");
    expect(videoWrapper.hasClass("desktop-show")).toBe(true);
    expect(videoWrapper.hasClass("mobile-show")).toBe(false);

    const picture = section.find("picture");
    expect(picture.hasClass("mobile-show")).toBe(true);
    expect(picture.hasClass("desktop-show")).toBe(false);
  });

  test("desktop=image, mobile=video: <picture> (desktop-only) and <video> (mobile-only) coexist", () => {
    const section = $('[data-testid="image-video"]');
    expect(section.find("video").length).toBe(1);
    expect(section.find("picture").length).toBe(1);

    const videoWrapper = section.find(".itm-video-background");
    expect(videoWrapper.hasClass("mobile-show")).toBe(true);
    expect(videoWrapper.hasClass("desktop-show")).toBe(false);

    const picture = section.find("picture");
    expect(picture.hasClass("desktop-show")).toBe(true);
    expect(picture.hasClass("mobile-show")).toBe(false);
  });

  test("no <picture> ever references a video file (.mp4/.webm/.mpeg) in src or srcset", () => {
    $("picture").each((_, el) => {
      mediaUrls($(el)).forEach((url) => {
        expect(url).not.toMatch(/\.(mp4|webm|mpeg)(\?|,|$)/);
      });
    });
  });

  test("every case shows exactly one media element per breakpoint (never both, never neither)", () => {
    ["both-image", "video-null", "video-video", "video-image", "image-video"].forEach(
      (id) => {
        const section = $(`[data-testid="${id}"]`);
        const shown = [
          section.find(".itm-video-background"),
          section.find("picture"),
        ].filter((el) => el.length > 0);

        const desktopShowCount = shown.filter((el) => el.hasClass("desktop-show")).length;
        const mobileShowCount = shown.filter((el) => el.hasClass("mobile-show")).length;

        expect(desktopShowCount).toBe(1);
        expect(mobileShowCount).toBe(1);
      }
    );
  });
});
