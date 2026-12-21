// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import TrainingLogClient from "./TrainingLogClient";

const mocks = vi.hoisted(() => ({ refresh: vi.fn(), search: vi.fn(), send: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("./history", () => ({ trainingHistory: mocks.search }));

const first = { focusMove: null, focusCue: null, entries: [], query: "", page: 0, hasMore: false };
const latest = {
  id: "session-1", date: "2024-03-01", sessionType: "nogi", duration: 45, techniques: null, partners: null,
  focusMove: null, focusReps: null, rollsWon: 0, rollsLost: 0, notes: "Try the sweep",
};
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save session" }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.send.mockResolvedValue({ ok: true, json: async () => latest });
  vi.stubGlobal("fetch", mocks.send);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("student training form", () => {
  it("prepares a first log with the local day, offers a focus and undoes just this ID", async () => {
    render(<TrainingLogClient initialHistory={first} />);
    const now = new Date();
    const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, "0")).join("-");
    save();
    const link = await screen.findByRole("link", { name: "Pick my next focus" });
    expect(link.getAttribute("href")).toBe("/student/practice");
    expect(JSON.parse(mocks.send.mock.calls[0][1].body)).toMatchObject({ date: today, duration: 60, sessionType: "gi", requestId: expect.any(String) });
    // Save confirmation can paint before the route refresh has settled.
    const undo = screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement;
    await waitFor(() => expect(undo.disabled).toBe(false));
    fireEvent.click(undo);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Undo" })).toBeNull());
    expect(mocks.send.mock.calls[1]).toEqual(["/api/student/training?id=session-1", { method: "DELETE" }]);
  });

  it("prefills the latest type and duration and retains details and a zero count through a retry", async () => {
    mocks.send.mockRejectedValueOnce(new Error("lost reply"));
    render(<TrainingLogClient initialHistory={{ ...first, entries: [latest], focusMove: "Sweep", focusCue: "Pull" }} />);
    fireEvent.change(screen.getByLabelText("Reps"), { target: { value: "0" } });
    fireEvent.click(screen.getByText("More details"));
    fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Another sweep" } });
    save();
    await screen.findByRole("alert");
    const payload = JSON.parse(mocks.send.mock.calls[0][1].body);
    expect(payload).toMatchObject({ duration: 45, sessionType: "nogi", focusMove: "Sweep", focusReps: 0, notes: "Another sweep" });
    save();
    await screen.findByText(/Session saved/);
    expect(JSON.parse(mocks.send.mock.calls[1][1].body)).toEqual(payload);
    expect(screen.getByText(/Your focus changed/)).toBeTruthy();
    expect((screen.getByLabelText("Notes") as HTMLTextAreaElement).value).toBe("");
    expect((screen.getByLabelText("Reps") as HTMLInputElement).value).toBe("");
    expect(screen.queryByText("Pick my next focus")).toBeNull();
  });

  it("leaves blank reps untracked even when a focus exists", async () => {
    render(<TrainingLogClient initialHistory={{ ...first, focusMove: "Sweep" }} />);
    save();
    await screen.findByText(/Session saved/);
    expect(JSON.parse(mocks.send.mock.calls[0][1].body)).not.toHaveProperty("focusReps");
    expect(screen.queryByText(/Your focus changed/)).toBeNull();
  });

  it("searches the complete history and keeps the selected page on the server", async () => {
    const history = { ...first, query: "sweep", entries: [latest], hasMore: true };
    mocks.search.mockResolvedValueOnce(history).mockResolvedValueOnce({ ...history, page: 1, hasMore: false });
    render(<TrainingLogClient initialHistory={first} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "sweep" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByText("Try the sweep");
    const older = screen.getByRole("button", { name: "Older" }) as HTMLButtonElement;
    await waitFor(() => expect(older.disabled).toBe(false));
    fireEvent.click(older);
    await screen.findByText("Page 2");
    expect(mocks.search.mock.calls).toEqual([["sweep", 0], ["sweep", 1]]);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
