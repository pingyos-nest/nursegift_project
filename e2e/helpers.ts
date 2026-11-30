import { expect, type Page } from "@playwright/test";

/** Relative paths: resolved against baseURL (which includes the /dev/nursegift basePath). */
export const url = (path: string) => path.replace(/^\//, "");

/**
 * Dev server: clicks the DEV LOGIN buttons (DEV_LOGIN=true).
 * Production build: set E2E_ADMIN_SESSION / E2E_USER_SESSION to a sealed `gift_admin` cookie value instead.
 */
export async function loginAsAdmin(page: Page, role: "Admin" | "User" = "Admin") {
  const sealed = role === "Admin" ? process.env.E2E_ADMIN_SESSION : process.env.E2E_USER_SESSION;
  if (sealed) {
    const base = new URL(process.env.BASE_URL ?? "http://localhost:3000/dev/nursegift");
    await page.context().addCookies([{ name: "gift_admin", value: sealed, domain: base.hostname, path: base.pathname.replace(/\/$/, "") || "/" }]);
    await page.goto(url("/admin"));
  } else {
    await page.goto(url("/admin/login"));
    await page.getByRole("button", { name: role, exact: true }).click();
  }
  await expect(page).toHaveURL(/\/admin$/);
}

export async function expectToast(page: Page, text: string | RegExp) {
  await expect(page.locator("[role=status]").filter({ hasText: text }).last()).toBeVisible({ timeout: 10_000 });
}

export async function waitToastsGone(page: Page) {
  await expect(page.locator("[role=status]")).toHaveCount(0, { timeout: 10_000 });
}

export const unique = (prefix: string) => `${prefix}-${Date.now().toString(36)}`;
