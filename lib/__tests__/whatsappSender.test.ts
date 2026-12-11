import { describe, it, expect } from "vitest";
import {
  resolveIncomingWhatsAppSender,
  buildWhatsAppRecipientPayload,
} from "@/lib/whatsappSender";

describe("resolveIncomingWhatsAppSender", () => {
  it("resolves standard phone number from msg.from", () => {
    const res = resolveIncomingWhatsAppSender({ from: "584124811591" }, { wa_id: "584124811591" });
    expect(res).toEqual({
      recipientType: "phone",
      contactKey: "+584124811591",
      sendTarget: "584124811591",
    });
  });

  it("falls back to contactProfile.wa_id when msg.from is missing", () => {
    const res = resolveIncomingWhatsAppSender({}, { wa_id: "555195098805" });
    expect(res).toEqual({
      recipientType: "phone",
      contactKey: "+555195098805",
      sendTarget: "555195098805",
    });
  });

  it("resolves Meta BSUID (from_user_id) without producing +undefined", () => {
    const res = resolveIncomingWhatsAppSender(
      { from: undefined, from_user_id: "VE.13491208655302741918" },
      { user_id: "VE.13491208655302741918" }
    );
    expect(res).toEqual({
      recipientType: "bsuid",
      contactKey: "bsuid:VE.13491208655302741918",
      sendTarget: "bsuid:VE.13491208655302741918",
    });
  });

  it("returns null when neither phone nor BSUID is present (never +undefined)", () => {
    const res = resolveIncomingWhatsAppSender({}, {});
    expect(res).toBeNull();
  });
});

describe("buildWhatsAppRecipientPayload", () => {
  it("builds { to } for E.164 phone strings", () => {
    expect(buildWhatsAppRecipientPayload("+584124811591")).toEqual({ to: "584124811591" });
    expect(buildWhatsAppRecipientPayload("+555195098805")).toEqual({ to: "555195098805" });
  });

  it("builds { recipient } for bsuid: targets and raw BSUIDs", () => {
    expect(buildWhatsAppRecipientPayload("bsuid:VE.13491208655302741918")).toEqual({
      recipient: "VE.13491208655302741918",
    });
    expect(buildWhatsAppRecipientPayload("US.9988776655443322")).toEqual({
      recipient: "US.9988776655443322",
    });
  });

  it("rejects corrupted +undefined or empty recipients", () => {
    expect(buildWhatsAppRecipientPayload("+undefined")).toBeNull();
    expect(buildWhatsAppRecipientPayload("")).toBeNull();
    expect(buildWhatsAppRecipientPayload("123")).toBeNull();
  });
});
