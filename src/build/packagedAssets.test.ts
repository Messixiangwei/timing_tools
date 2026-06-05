import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("packaged asset paths", () => {
  it("uses relative asset URLs so Electron can load the built app from file://", () => {
    const html = readFileSync(join(process.cwd(), "dist/index.html"), "utf8");

    expect(html).not.toContain('src="/assets/');
    expect(html).not.toContain('href="/assets/');
    expect(html).toContain('src="./assets/');
    expect(html).toContain('href="./assets/');
  });
});
