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

test("user role cannot open admin-only pages", async ({ page }) => {
  await loginAsAdmin(page, "User");
  await page.goto(url("/admin/users"));
  await expect(page).toHaveURL(/\/admin$/);
  const res = await page.request.get(url("/admin/backup/download"));
  expect(res.status()).toBe(403);
});
