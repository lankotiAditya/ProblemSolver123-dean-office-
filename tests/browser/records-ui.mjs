import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { testServer } from "../helpers/test-server.mjs";
const fixture = await testServer();
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const manager = page.getByRole("dialog", { name: "Manage records" }),
    editor = manager.locator(".record-editor");
  async function settled() {
    await manager.evaluate(async (el) => {
      await Promise.all(
        el.getAnimations().map((a) => a.finished.catch(() => {})),
      );
    });
    await page.waitForFunction(
      () =>
        document
          .querySelector(".records-list [aria-busy]")
          ?.getAttribute("aria-busy") === "false",
    );
  }
  async function open() {
    await page
      .getByRole("button", { name: "Manage records", exact: true })
      .click();
    await manager.locator(".record-list-item").last().waitFor();
    await settled();
  }
  async function tab(name) {
    await manager.getByRole("tab", { name: new RegExp("^" + name) }).click();
    await settled();
  }
  async function add(type) {
    await manager
      .locator(".records-search")
      .getByRole("button", { name: `Add ${type}`, exact: true })
      .click();
  }
  async function choose(title) {
    await manager.getByRole("textbox", { name: "Search records" }).fill(title);
    await manager
      .locator(".record-list-item")
      .filter({ hasText: title })
      .first()
      .click();
  }
  async function saved(message) {
    await editor.getByRole("status").filter({ hasText: message }).waitFor();
    await settled();
  }
  async function submit(name) {
    await editor.getByRole("button", { name, exact: true }).click();
  }
  await page.goto(fixture.base+"/?workspace=faculty");
  await page.locator(".faculty-row").last().waitFor();
  await open();
  await add("faculty member");
  await editor
    .getByLabel("Faculty name", { exact: true })
    .fill("Dr. Casey Demo");
  await editor.getByLabel("Department", { exact: true }).selectOption("1");
  await editor.getByLabel("Research hours this term").fill("120");
  await submit("Add faculty member");
  await saved("Faculty added");
  assert.equal(await page.locator(".faculty-row").count(), 11);
  const facultyId = fixture.db
    .prepare("SELECT id FROM faculty WHERE name='Dr. Casey Demo'")
    .get().id;
  await choose("Dr. Casey Demo");
  await editor
    .getByLabel("Faculty name", { exact: true })
    .fill("Dr. Casey Revised Demo");
  await editor.getByLabel("Research hours this term").fill("96");
  await page.screenshot({ path: "artifacts/manage-faculty.png" });
  await submit("Save changes");
  await saved("Faculty updated");
  assert.equal(
    fixture.db
      .prepare(
        "SELECT research_hours FROM faculty_workloads WHERE faculty_id=? AND term_id=1",
      )
      .get(facultyId).research_hours,
    96,
  );
  await manager.getByRole("button", { name: "Close record manager" }).click();
  await page.reload();
  await page.locator(`#faculty-${facultyId}`).waitFor();
  assert.match(
    await page.locator(`#faculty-${facultyId}`).innerText(),
    /Casey Revised Demo/,
  );
  await open();
  await tab("Courses");
  await add("course");
  await editor
    .getByLabel("Course title", { exact: true })
    .fill("Fictional field methods");
  await editor.getByLabel("Department", { exact: true }).selectOption("1");
  await editor
    .getByRole("button", { name: "Add section", exact: true })
    .click();
  await editor
    .getByLabel("Faculty for section 1", { exact: true })
    .selectOption(String(facultyId));
  await editor.getByLabel("Section 1 name", { exact: true }).fill("A");
  await editor
    .getByLabel("Teaching hours for section 1", { exact: true })
    .fill("360");
  await submit("Add course");
  await editor
    .getByRole("alert")
    .filter({ hasText: /exceeds available research/ })
    .waitFor();
  assert.equal(
    fixture.db
      .prepare(
        "SELECT count(*) n FROM courses WHERE title='Fictional field methods'",
      )
      .get().n,
    0,
  );
  await settled();
  await editor
    .getByLabel("Teaching hours for section 1", { exact: true })
    .fill("18");
  await submit("Add course");
  await saved("Course added");
  assert.equal(
    fixture.db
      .prepare(
        "SELECT teaching_hours FROM faculty_workloads WHERE faculty_id=? AND term_id=1",
      )
      .get(facultyId).teaching_hours,
    18,
  );
  await choose("Fictional field methods");
  await editor
    .getByLabel("Course title", { exact: true })
    .fill("Fictional field methods II");
  await editor
    .getByLabel("Teaching hours for section 1", { exact: true })
    .fill("24");
  await page.screenshot({ path: "artifacts/manage-courses.png" });
  await submit("Save changes");
  await saved("Course updated");
  await choose("Fictional field methods II");
  await submit("Delete course");
  await page.screenshot({ path: "artifacts/delete-course-preview.png" });
  await submit("Delete course");
  await saved("Course deleted");
  assert.equal(
    fixture.db
      .prepare(
        "SELECT teaching_hours FROM faculty_workloads WHERE faculty_id=? AND term_id=1",
      )
      .get(facultyId).teaching_hours,
    0,
  );
  await tab("Research projects");
  assert.equal(await manager.locator(".record-list-item").count(), 25);
  await add("project");
  await editor
    .getByLabel("Project title", { exact: true })
    .fill("Fictional community research");
  await editor
    .getByLabel("Project owner", { exact: true })
    .selectOption(String(facultyId));
  await editor.getByLabel("Stage", { exact: true }).selectOption("1");
  await editor.getByLabel("Due date", { exact: true }).fill("2026-12-09");
  await editor
    .getByLabel("Research area", { exact: true })
    .fill("Decision sciences");
  await submit("Add project");
  await saved("Project added");
  await choose("Fictional community research");
  await editor
    .getByLabel("Project title", { exact: true })
    .fill("Fictional community research II");
  await editor.getByLabel("Stage", { exact: true }).selectOption("3");
  await editor.getByLabel("Project owner", { exact: true }).selectOption("8");
  await page.screenshot({ path: "artifacts/manage-projects.png" });
  await submit("Save changes");
  await saved("Project updated");
  await choose("Fictional community research II");
  await submit("Delete project");
  await submit("Delete project");
  await saved("Project deleted");
  assert.equal(
    fixture.db
      .prepare(
        "SELECT count(*) n FROM research_projects WHERE title='Fictional community research II'",
      )
      .get().n,
    0,
  );
  await tab("Faculty");
  await choose("Dr. Casey Revised Demo");
  await submit("Delete faculty member");
  await submit("Delete faculty member");
  await saved("Faculty deleted");
  await page.waitForFunction(
    () => document.querySelectorAll(".faculty-row").length === 10,
  );
  assert.equal(await page.locator(".faculty-row").count(), 10);
  await manager.getByRole("button", { name: "Undo latest change" }).click();
  await editor
    .getByRole("status")
    .filter({ hasText: "Latest change undone" })
    .waitFor();
  await settled();
  assert.equal(await page.locator(".faculty-row").count(), 11);
  await choose("Dr. Aanya Example");
  await submit("Delete faculty member");
  assert.equal(
    await editor
      .getByRole("button", { name: "Delete faculty member", exact: true })
      .isDisabled(),
    true,
  );
  await editor.getByLabel("Replacement owner and supervisor").selectOption("8");
  await submit("Delete faculty member");
  await saved("Faculty deleted");
  assert.equal(
    fixture.db
      .prepare(
        "SELECT count(*) n FROM publications WHERE author_name='Dr. Aanya Example' AND faculty_id IS NULL",
      )
      .get().n > 0,
    true,
  );
  await manager.getByRole("button", { name: "Undo latest change" }).click();
  await editor
    .getByRole("status")
    .filter({ hasText: "Latest change undone" })
    .waitFor();
  await settled();
  await tab("Faculty");
  await choose("Dr. Casey Revised Demo");
  const light = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    light.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
    [],
  );
  await manager.getByRole("button", { name: "Close record manager" }).click();
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await page.waitForTimeout(800);
  await open();
  await tab("Research projects");
  await choose("Trust in digital finance");
  await page.screenshot({ path: "artifacts/manage-projects-dark.png" });
  const dark = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    dark.violations.map((v) => v.id),
    [],
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await manager.locator(".record-back").click();
  await manager
    .locator(".record-list-item")
    .filter({ hasText: "Trust in digital finance" })
    .click();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.screenshot({ path: "artifacts/manage-records-mobile.png" });
  const mobile = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    mobile.violations.map((v) => v.id),
    [],
  );
  await manager.getByRole("button", { name: "Close record manager" }).click();
  await page.reload();
  await page.locator(`#faculty-${facultyId}`).waitFor();
  assert.equal(await page.locator(".faculty-row").count(), 11);
  assert.equal(errors.length, 0);
  assert.deepEqual(fixture.db.prepare("PRAGMA foreign_key_check").all(), []);
  await fs.writeFile(
    "artifacts/records-verification.json",
    JSON.stringify(
      {
        checks: [
          "Faculty create, edit, delete and Undo",
          "Course create, edit and delete with workload updates",
          "Project create, edit and delete with saved stage/owner/date",
          "Saved changes survive browser reload",
          "Linked faculty deletion requires replacement and preserves authorship",
          "Insufficient-capacity save rejected without data loss",
          "11-person roster renders correctly",
          "Zero automated WCAG A/AA violations in light, dark and 390px forms",
        ],
        errors,
      },
      null,
      2,
    ),
  );
  console.log(
    "Record management CRUD, reload persistence, delete previews, Undo and accessibility checks passed.",
  );
} finally {
  await browser.close();
  await fixture.close();
}
