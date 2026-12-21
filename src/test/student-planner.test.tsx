// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import TrainingPlanClient from "@/app/student/(portal)/schedule/TrainingPlanClient";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

function renderDay(sessions: Array<string | null> = []) {
  const today = new Date();
  const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    .map((n) => n.toString().padStart(2, "0")).join("-");
  render(<TrainingPlanClient
    initialDay={date}
    initialPlans={[{ date, morning: true, noon: false, afternoon: false, gym: null }]}
    initialSessions={sessions.map((plannerId) => ({ date, plannerId }))}
    sharing={false} hasConsent={false} membership={null} friendPlans={[]}
  />);
  return date;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Planner log actions", () => {
  it("retries a lost response with the same identifier and sends the local calendar day", async () => {
    const send = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({
      ok: true, json: async () => ({ id: "planner-42" }),
    });
    vi.stubGlobal("fetch", send);
    const date = renderDay();
    const mark = screen.getByTitle("Log a 60-minute class");
    fireEvent.click(mark);
    await screen.findByRole("alert");
    fireEvent.click(mark);
    await screen.findByTitle("Undo planner session");
    const payload = JSON.parse(send.mock.calls[0][1].body);
    expect(payload).toEqual({ date, duration: 60, sessionType: "class", source: "planner", requestId: expect.any(String) });
    expect(JSON.parse(send.mock.calls[1][1].body)).toEqual(payload);
  });

  it("undo targets only the planner session and keeps same-day manual completion", async () => {
    const send = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", send);
    vi.stubGlobal("confirm", () => true);
    renderDay([null, "planner-42"]);
    fireEvent.click(screen.getByTitle("Undo planner session"));
    await waitFor(() => expect(screen.queryByTitle("Undo planner session")).toBeNull());
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("/api/student/training?id=planner-42", { method: "DELETE" });
    expect(screen.getByText("Completed")).toBeTruthy();
    expect(screen.queryByTitle("Log a 60-minute class")).toBeNull();
  });

  it("leaves the session visible on a failed undo and gives a retry", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    vi.stubGlobal("confirm", () => true);
    renderDay(["planner-42"]);
    fireEvent.click(screen.getByTitle("Undo planner session"));
    await screen.findByRole("alert");
    expect(screen.getByTitle("Undo planner session")).toBeTruthy();
    expect(screen.getByText("Completed")).toBeTruthy();
  });
});
