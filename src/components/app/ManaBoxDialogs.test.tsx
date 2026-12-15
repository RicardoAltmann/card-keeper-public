// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const { from, insert, batch, invalidate } = vi.hoisted(() => ({
  from: vi.fn(), insert: vi.fn(), batch: vi.fn(), invalidate: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: "test-user" } }) }));
vi.mock("@/components/app/AppState", () => ({ useAppState: () => ({ selectedCollectionId: "test-binder" }) }));
vi.mock("@/lib/queries", () => ({
  useCollections: () => ({ data: [{ id: "test-binder", name: "Test binder" }] }),
  useInvalidateCards: () => invalidate,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
vi.mock("@/lib/scryfall", () => ({
  fetchPrintingsBatch: batch,
  fetchById: vi.fn(),
  fetchBySetNumber: vi.fn(),
  ScryfallNotFound: Error,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { ImportManaBoxDialog } from "./ManaBoxDialogs";

it("previews Moxfield matches and exclusions before writing only the matched rows", async () => {
  const id = "34aa30a7-c414-4ccd-a2dc-1fcd0cb5a1ce";
  from.mockImplementation(() => ({
    select: () => ({ eq: () => ({ order: () => ({ range: async () => ({ data: [], error: null }) }) }) }),
    insert,
  }));
  insert.mockResolvedValue({ error: null });
  batch.mockResolvedValue([{ id, name: "Burrenton Forge-Tender", set: "plst", set_name: "The List",
    collector_number: "LRW-7", lang: "en", finishes: ["nonfoil"] }]);
  render(<ImportManaBoxDialog open trigger={null} />);
  const csv = "Count,Name,Edition,Condition,Language,Foil,Collector Number,Proxy\n2,Burrenton Forge-Tender,plst,NM,English,Normal,LRW-7,false\n1,Proxy,lea,NM,English,Normal,101,true";
  const file = new File([csv], "moxfield.csv", { type: "text/csv" });
  Object.defineProperty(file, "text", { value: async () => csv });
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  fireEvent.change(input, { target: { files: [file] } });
  await screen.findByText(/1 ready · Moxfield/);
  expect(screen.getByText(/2 × Burrenton Forge-Tender/)).toBeTruthy();
  expect(screen.getByText(/Line 3: proxy skipped/)).toBeTruthy();
  expect(from).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /Import only matched rows/ }));
  await waitFor(() => expect(insert).toHaveBeenCalledWith([expect.objectContaining({
    user_id: "test-user", collection_id: "test-binder", scryfall_id: id,
    collector_number: "LRW-7", quantity: 2, language: "en", foil: "normal",
  })]));
  expect(invalidate).toHaveBeenCalledOnce();
});

it("checks a pasted Moxfield printing only after explicit metadata, and does not write on preview", async () => {
  from.mockClear(); insert.mockClear(); batch.mockClear();
  batch.mockResolvedValue([{ id: "sketched-id", name: "Sol Ring", set: "c21", set_name: "Commander 2021",
    collector_number: "263", lang: "en", finishes: ["nonfoil"] }]);
  render(<ImportManaBoxDialog open trigger={null} />);
  fireEvent.click(screen.getByRole("button", { name: "Paste from Moxfield" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Text from Copy for Moxfield" }), { target: {
    value: "1 Sol Ring (C21) 263\n2 Sol Ring",
  } });
  const check = screen.getByRole("button", { name: "Check printings" }) as HTMLButtonElement;
  expect(check.disabled).toBe(true);
  fireEvent.change(screen.getByRole("combobox", { name: "Language" }), { target: { value: "en" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Condition" }), { target: { value: "lightly_played" } });
  fireEvent.change(screen.getByRole("combobox", { name: "Unmarked finish" }), { target: { value: "normal" } });
  fireEvent.click(check);
  await screen.findByText(/1 ready · Moxfield/);
  expect(screen.getByText(/C21 #263.*lightly played/)).toBeTruthy();
  expect(screen.getByText(/Line 2: exact set and collector number required/)).toBeTruthy();
  expect(batch).toHaveBeenCalledWith([{ set: "c21", collector_number: "263" }]);
  expect(from).not.toHaveBeenCalled();
});
