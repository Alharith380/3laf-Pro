import { describe, expect, it, vi } from "vitest";

describe("mock API", () => {
  it("is enabled by environment flag", async () => {
    vi.stubEnv("NEXT_PUBLIC_MOCK_API", "1");
    const { isMockApiEnabled } = await import("./mock-api");
    expect(isMockApiEnabled()).toBe(true);
  });

  it("logs in an owner fixture and returns the contract shape", async () => {
    vi.stubEnv("NEXT_PUBLIC_MOCK_API", "1");
    const { mockApiRequest } = await import("./mock-api");
    const response = await mockApiRequest<{ user: { role: string }; token: string }>(
      "/auth/login",
      "POST",
      { phone: "+966500000001", password: "Admin#1234" },
    );
    expect(response.user.role).toBe("OWNER");
    expect(response.token).toContain("mock-token");
  });

  it("rejects a pending account before returning a token", async () => {
    vi.stubEnv("NEXT_PUBLIC_MOCK_API", "1");
    const { mockApiRequest } = await import("./mock-api");
    await expect(mockApiRequest(
      "/auth/login",
      "POST",
      { phone: "+966500000021", password: "Admin#1234" },
    )).rejects.toMatchObject({ code: "ACCOUNT_PENDING" });
  });
});
