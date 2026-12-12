import { describe, it, expect } from "vitest";
import { validateChatMediaFile, MAX_UPLOAD_BYTES } from "@/lib/mediaUpload";

describe("validateChatMediaFile", () => {
  it("accepts PNG/JPEG/WEBP images under 10 MB and sanitizes filenames", () => {
    const res = validateChatMediaFile({
      name: "foto clínica #1.png",
      type: "image/png",
      size: 500_000,
    });
    expect(res.valid).toBe(true);
    if (res.valid) {
      expect(res.mediaType).toBe("image");
      expect(res.safeName).toMatch(/^[a-z0-9._-]+$/i);
    }
  });

  it("accepts PDF documents under 10 MB", () => {
    const res = validateChatMediaFile({
      name: "Presupuesto 2026.pdf",
      type: "application/pdf",
      size: 1_200_000,
    });
    expect(res.valid).toBe(true);
    if (res.valid) {
      expect(res.mediaType).toBe("document");
    }
  });

  it("rejects unsupported MIME types like executables", () => {
    const res = validateChatMediaFile({
      name: "virus.exe",
      type: "application/x-msdownload",
      size: 1024,
    });
    expect(res.valid).toBe(false);
  });

  it("rejects files larger than 10 MB", () => {
    const res = validateChatMediaFile({
      name: "catalogo-grande.pdf",
      type: "application/pdf",
      size: MAX_UPLOAD_BYTES + 1,
    });
    expect(res.valid).toBe(false);
  });

  it("rejects empty files (0 bytes)", () => {
    const res = validateChatMediaFile({
      name: "vacio.png",
      type: "image/png",
      size: 0,
    });
    expect(res.valid).toBe(false);
  });
});
