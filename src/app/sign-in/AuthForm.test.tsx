// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import AuthForm from "./AuthForm";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it.each(["sign-in", "sign-up"] as const)("keeps an invitation when switching from %s and never submits by GET", async (mode) => {
  const signup = mode === "sign-up";
  const fetch = vi.fn(async () => ({ ok: false, json: async () => ({ error: "Check your details" }) }));
  vi.stubGlobal("fetch", fetch);
  const { container } = render(<AuthForm mode={mode} next="/join/academy" />);
  const form = container.querySelector("form")!;
  expect(form.method).toBe("post");
  expect(screen.getByRole("link", { name: signup ? "Sign in" : "Start free" }).getAttribute("href"))
    .toBe(`${signup ? "/sign-in" : "/student/sign-up"}?next=%2Fjoin%2Facademy`);

  if (signup) {
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Student" } });
    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Example" } });
  }
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "student@example.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  fireEvent.submit(form);
  expect((await screen.findByRole("alert")).textContent).toBe("Check your details");
  expect(fetch).toHaveBeenCalledWith(signup ? "/api/auth/student-signup" : "/api/auth/login", expect.objectContaining({
    method: "POST",
    body: JSON.stringify({
      ...(signup ? { firstName: "Student", lastName: "Example" } : {}),
      email: "student@example.test", password: "test-password",
    }),
  }));
});
