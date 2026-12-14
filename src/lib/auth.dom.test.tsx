// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";

type AuthListener = (event: string, session: Session | null) => void;

const unsubscribe = vi.fn();
const onAuthStateChange =
  vi.fn<(cb: AuthListener) => { data: { subscription: { unsubscribe: () => void } } }>();
const getSession = vi.fn<() => Promise<{ data: { session: Session | null } }>>();
const signOut = vi.fn<() => Promise<void>>();
let lastListener: AuthListener | null = null;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: AuthListener) => onAuthStateChange(cb),
      getSession: () => getSession(),
      signOut: () => signOut(),
    },
  },
}));

const { AuthProvider, useAuth } = await import("./auth");

beforeEach(() => {
  unsubscribe.mockClear();
  onAuthStateChange.mockReset();
  getSession.mockReset();
  signOut.mockReset();
  lastListener = null;

  onAuthStateChange.mockImplementation((cb) => {
    lastListener = cb;
    return { data: { subscription: { unsubscribe } } };
  });
  getSession.mockResolvedValue({ data: { session: null } });
  signOut.mockResolvedValue();
});

function buildWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(qc, "invalidateQueries");
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
  return { wrapper, invalidate };
}

const fakeSession = (id: string): Session =>
  ({
    access_token: "tok",
    refresh_token: "ref",
    expires_in: 3600,
    token_type: "bearer",
    user: { id, email: `${id}@example.com` },
  }) as unknown as Session;

describe("AuthProvider", () => {
  it("starts in a loading state and resolves to no session when getSession is empty", async () => {
    const { wrapper } = buildWrapper();
    const { result } = renderHook(() => useAuth(), { wrapper });

    expect(result.current.loading).toBe(true);
    expect(result.current.session).toBeNull();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toBeNull();
    expect(result.current.user).toBeNull();
  });

  it("exposes the session and user when getSession resolves with one", async () => {
    getSession.mockResolvedValue({ data: { session: fakeSession("user-1") } });
    const { wrapper } = buildWrapper();
    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).not.toBeNull();
    expect(result.current.user?.id).toBe("user-1");
  });

  it("updates session and invalidates queries when auth state changes", async () => {
    const { wrapper, invalidate } = buildWrapper();
    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(lastListener).not.toBeNull();

    act(() => lastListener!("SIGNED_IN", fakeSession("user-2")));
    expect(result.current.user?.id).toBe("user-2");
    expect(invalidate).toHaveBeenCalled();

    act(() => lastListener!("SIGNED_OUT", null));
    expect(result.current.session).toBeNull();
    expect(result.current.user).toBeNull();
  });

  it("unsubscribes from auth changes on unmount", async () => {
    const { wrapper } = buildWrapper();
    const { result, unmount } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("signOut delegates to supabase.auth.signOut", async () => {
    const { wrapper } = buildWrapper();
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.signOut();
    });
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});

describe("useAuth outside of AuthProvider", () => {
  it("returns the default unauthenticated context", () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current.session).toBeNull();
    expect(result.current.user).toBeNull();
    expect(result.current.loading).toBe(true);
    expect(typeof result.current.signOut).toBe("function");
  });
});
