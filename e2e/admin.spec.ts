import { expect, test, type Page } from "@playwright/test";
import { expectToast, loginAsAdmin, unique, url, waitToastsGone } from "./helpers";

// Needs DEV_LOGIN=true (dev server only). Each test cleans up the data it creates.
test.describe.configure({ mode: "serial" });

const SET = 9001; // dedicated test set number for main prizes

async function addPrize(page: Page, section: "ใหญ่", name: string, value: string) {
  await page.goto(url("/admin/gifts"));
  const card = page.locator("section").filter({ hasText: `ของรางวัล(${section})` }).first();
  await card.getByRole("button", { name: "เพิ่มรางวัล" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[name=giftname]").fill(name);
  await dialog.locator("select[name=datagroup]").selectOption(value);
  await dialog.getByRole("button", { name: "บันทึก" }).click();
  await expectToast(page, "เพิ่มข้อมูลสำเร็จ");
  await waitToastsGone(page);
}

async function deletePrize(page: Page, name: string) {
  await page.goto(url("/admin/gifts"));
  await page.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name: /^ลบ/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "ลบ" }).click();
  await expectToast(page, "ลบสำเร็จ");
  await waitToastsGone(page);
}

test("main prizes: admin records a winner by card number in a set", async ({ page, request }) => {
  await loginAsAdmin(page);
  const prize = unique("E2E main");
  const winner = unique("E2E-W");

  await page.goto(url("/admin/sets"));
  await page.getByRole("button", { name: "เพิ่มชุดรางวัล" }).click();
  await page.getByRole("dialog").locator("input[name=datagroup]").fill(String(SET));
  await page.getByRole("dialog").getByRole("button", { name: "เพิ่มชุดใหม่" }).click();
  await expectToast(page, "เพิ่มชุดข้อมูลสำเร็จ");
  await waitToastsGone(page);
  await addPrize(page, "ใหญ่", prize, String(SET));

  await page.goto(url(`/admin/sets/${SET}`));
  await page.getByRole("button", { name: new RegExp(prize) }).click();
  await page.getByPlaceholder("เช่น 1001").fill(winner);
  await page.getByRole("button", { name: "บันทึก" }).click();
  await expectToast(page, "บันทึกสำเร็จ");
  await waitToastsGone(page);
  await expect
    .poll(async () => (await (await request.get(url("/api/live"))).json()).gifts.some((g: { name: string }) => g.name === winner), { timeout: 10_000 })
    .toBe(true);

  // Cleanup
  await page.goto(url(`/admin/sets/${SET}`));
  await page.getByRole("button", { name: new RegExp(prize) }).click();
  await page.getByRole("button", { name: `ลบ ${winner}` }).click();
  await page.getByRole("dialog").last().getByRole("button", { name: "ลบ" }).click();
  await expectToast(page, "ลบสำเร็จ");
  await waitToastsGone(page);
  await deletePrize(page, prize);
  await page.goto(url("/admin/sets"));
  await page.getByRole("button", { name: `ลบชุดที่ ${SET}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "ลบ" }).click();
  await expectToast(page, "ลบสำเร็จ");
});

test("prize pictures: upload (resized to WebP), shown everywhere, removed with the prize", async ({ page, request }) => {
  const sharp = (await import("sharp")).default;
  await loginAsAdmin(page);
  const prize = unique("E2E pic");
  const winner = unique("E2E-P");
  // 1600×1200 test photo → server should shrink to fit 800×800 and store WebP
  const photo = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: { r: 255, g: 106, b: 0 } } }).jpeg().toBuffer();

  await page.goto(url("/admin/sets"));
  await page.getByRole("button", { name: "เพิ่มชุดรางวัล" }).click();
  await page.getByRole("dialog").locator("input[name=datagroup]").fill(String(SET));
  await page.getByRole("dialog").getByRole("button", { name: "เพิ่มชุดใหม่" }).click();
  await expectToast(page, /สำเร็จ|มีชุดข้อมูลนี้แล้ว/);
  await waitToastsGone(page);

  // Add a prize with a picture in one go
  await page.goto(url("/admin/gifts"));
  await page.getByRole("button", { name: "เพิ่มรางวัล" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[name=giftname]").fill(prize);
  await dialog.locator("select[name=datagroup]").selectOption(String(SET));
  await dialog.locator("input[type=file]").setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: photo });
  await dialog.getByRole("button", { name: "บันทึก" }).click();
  await expectToast(page, "เพิ่มข้อมูลสำเร็จ");
  await waitToastsGone(page);

  const thumb = page.getByRole("row", { name: new RegExp(prize) }).locator("img");
  await expect(thumb).toBeVisible();
  const src = (await thumb.getAttribute("src"))!;
  expect(src).toMatch(/\/api\/gift-image\/main\/\d+\?v=\d+/);
  const img = await request.get(new URL(src, page.url()).toString());
  expect(img.headers()["content-type"]).toBe("image/webp");
  expect(img.headers()["cache-control"]).toContain("immutable");
  const meta = await sharp(await img.body()).metadata();
  expect([meta.width, meta.height]).toEqual([800, 600]);

  // Shown on the board, then on Live and in search after recording a winner
  await page.goto(url(`/admin/sets/${SET}`));
  const card = page.getByRole("button", { name: new RegExp(prize) });
  await expect(card.locator("img")).toBeVisible();
  await card.click();
  await page.getByPlaceholder("เช่น 1001").fill(winner);
  await page.getByRole("button", { name: "บันทึก" }).click();
  await expectToast(page, "บันทึกสำเร็จ");
  await waitToastsGone(page);
  await expect
    .poll(async () => (await (await request.get(url("/api/live"))).json()).gifts.find((g: { name: string }) => g.name === winner)?.imageUrl ?? null, { timeout: 10_000 })
    .toMatch(/gift-image\/main/);
  await page.goto(url("/th/search"));
  await page.getByRole("searchbox").fill(winner);
  await expect(page.getByRole("img", { name: prize })).toBeVisible({ timeout: 10_000 });

  // Cleanup: winner, prize (its picture goes with it), set
  await page.goto(url(`/admin/sets/${SET}`));
  await page.getByRole("button", { name: new RegExp(prize) }).click();
  await page.getByRole("button", { name: `ลบ ${winner}` }).click();
  await page.getByRole("dialog").last().getByRole("button", { name: "ลบ" }).click();
  await expectToast(page, "ลบสำเร็จ");
  await waitToastsGone(page);
  await deletePrize(page, prize);
  expect((await request.get(new URL(src, page.url()).toString())).status()).toBe(404);
  await page.goto(url("/admin/sets"));
  await page.getByRole("button", { name: `ลบชุดที่ ${SET}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "ลบ" }).click();
  await expectToast(page, "ลบสำเร็จ");
});

test("bulk move: tick several prizes and move them to another set", async ({ page }) => {
  await loginAsAdmin(page);
  const SET2 = SET + 1;
  const names = [unique("E2E mv1"), unique("E2E mv2"), unique("E2E stay")];

  for (const dg of [SET, SET2]) {
    await page.goto(url("/admin/sets"));
    await page.getByRole("button", { name: "เพิ่มชุดรางวัล" }).click();
    await page.getByRole("dialog").locator("input[name=datagroup]").fill(String(dg));
    await page.getByRole("dialog").getByRole("button", { name: "เพิ่มชุดใหม่" }).click();
    await expectToast(page, /สำเร็จ|มีชุดข้อมูลนี้แล้ว/);
    await waitToastsGone(page);
  }
  for (const n of names) await addPrize(page, "ใหญ่", n, String(SET));

  await page.goto(url("/admin/gifts"));
  const main = page.locator("section").filter({ hasText: "ของรางวัล(ใหญ่)" }).first();
  await main.getByPlaceholder("ค้นหาชื่อรางวัล...").fill("E2E m");
  for (const n of names.slice(0, 2)) await main.getByRole("checkbox", { name: `เลือก ${n}` }).check();
  await expect(main.getByText("เลือกแล้ว 2 รายการ")).toBeVisible();
  await main.getByLabel("ชุดปลายทาง").selectOption(String(SET2));
  await main.getByRole("button", { name: "ย้าย", exact: true }).click();
  await expectToast(page, `ย้าย 2 รายการไปชุดที่ ${SET2} แล้ว`);
  await waitToastsGone(page);
  await expect(main.getByText("เลือกแล้ว")).toHaveCount(0);

  await page.goto(url(`/admin/sets/${SET2}`));
  for (const n of names.slice(0, 2)) await expect(page.getByRole("button", { name: new RegExp(n) })).toBeVisible();
  await page.goto(url(`/admin/sets/${SET}`));
  await expect(page.getByRole("button", { name: new RegExp(names[2]) })).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(names[0]) })).toHaveCount(0);

  // Cleanup
  for (const n of names) await deletePrize(page, n);
  for (const dg of [SET, SET2]) {
    await page.goto(url("/admin/sets"));
    await page.getByRole("button", { name: `ลบชุดที่ ${dg}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "ลบ" }).click();
    await expectToast(page, "ลบสำเร็จ");
    await waitToastsGone(page);
  }
});

test("user role cannot open admin-only pages", async ({ page }) => {
  await loginAsAdmin(page, "User");
  await page.goto(url("/admin/users"));
  await expect(page).toHaveURL(/\/admin$/);
  const res = await page.request.get(url("/admin/backup/download"));
  expect(res.status()).toBe(403);
});
