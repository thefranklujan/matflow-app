// @vitest-environment jsdom
import { renderToString } from "react-dom/server";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import FocusEditor from "./FocusEditor";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("blocks native form submission before hydration and enables logging after the first save", async () => {
  const doc = new DOMParser().parseFromString(renderToString(<FocusEditor initial={null} />), "text/html");
  expect(doc.querySelector("form fieldset")?.hasAttribute("disabled")).toBe(true);

  const fetch = vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ focus: { move: "Knee cut", cue: null } }),
  });
  vi.stubGlobal("fetch", fetch);
  render(<FocusEditor initial={null} />);
  fireEvent.change(screen.getByLabelText("Move"), { target: { value: "Knee cut" } });
  fireEvent.click(screen.getByRole("button", { name: "Save focus" }));
  expect((await screen.findByRole("link", { name: "Log training" })).getAttribute("href")).toBe("/student/training");
  expect(fetch).toHaveBeenCalledWith("/api/student/practice", expect.objectContaining({ method: "PUT" }));
  expect(refresh).toHaveBeenCalledTimes(1);
});
